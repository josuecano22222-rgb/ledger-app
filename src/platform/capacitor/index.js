import { Filesystem, Directory } from '@capacitor/filesystem'
import { Share } from '@capacitor/share'
import { wrapSqlJs } from '../../core/db/adapters/sqljs.js'
import { pickSaveFileOnDevice } from './save-file.js'

const DB_FILE = 'ledger.db'
const BACKUP_DIR = 'backups'
const WASM_FILE = 'sql-wasm-browser.wasm'

let sqlFactory = null
let persistTimer = null
let persistQueue = Promise.resolve()
// Bumped on restore so that any in-flight/debounced write from the old data
// set can never overwrite a freshly restored database.
let persistGeneration = 0

function joinPath(...parts) {
  return parts.filter(Boolean).join('/').replace(/\/+/g, '/')
}

function extname(filePath) {
  const base = filePath.split('/').pop() ?? filePath
  const idx = base.lastIndexOf('.')
  return idx >= 0 ? base.slice(idx) : ''
}

function basename(filePath) {
  return filePath.split('/').pop() ?? filePath
}

function wasmUrl(file) {
  return new URL(file, window.location.href).href
}

async function ensureSql(providedFactory = null) {
  if (providedFactory) return providedFactory
  if (sqlFactory) return sqlFactory

  const initWasm = (await import('sql.js/dist/sql-wasm-browser.js')).default
  sqlFactory = await initWasm({
    locateFile: (file) => wasmUrl(file === 'sql-wasm-browser.wasm' ? WASM_FILE : file)
  })
  return sqlFactory
}

function uint8ToBase64(bytes) {
  let binary = ''
  const chunk = 0x8000
  for (let i = 0; i < bytes.length; i += chunk) {
    binary += String.fromCharCode(...bytes.subarray(i, i + chunk))
  }
  return btoa(binary)
}

function base64ToUint8(base64) {
  const binary = atob(base64)
  const bytes = new Uint8Array(binary.length)
  for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i)
  return bytes
}

const SQLITE_HEADER = 'SQLite format 3'

function looksLikeSqlite(bytes) {
  if (!bytes || bytes.length < 16) return false
  let header = ''
  for (let i = 0; i < SQLITE_HEADER.length; i += 1) header += String.fromCharCode(bytes[i])
  return header === SQLITE_HEADER
}

function isMissingFileError(err) {
  const text = `${err?.code ?? ''} ${err?.message ?? ''}`.toLowerCase()
  return text.includes('not_found') || text.includes('does not exist') || text.includes('no such file')
}

function ensureUsableDatabaseBytes(bytes, label) {
  if (!looksLikeSqlite(bytes)) {
    throw new Error(
      `${label} is not a readable SQLite database. It was left untouched; restore a backup from Settings.`
    )
  }
  return bytes
}

function makeFileAccess(filesystem) {
  async function readDbFile() {
    let result
    try {
      result = await filesystem.readFile({ path: DB_FILE, directory: Directory.Data })
    } catch (err) {
      if (isMissingFileError(err)) return null
      // Never conflate "cannot read" with "does not exist": returning null here
      // would create an empty database on top of unreadable user data.
      const error = new Error(`Unable to read the ledger database: ${err?.message ?? err}`)
      error.code = err?.code ?? 'DB_READ_FAILED'
      throw error
    }
    const bytes = base64ToUint8(result.data)
    if (!bytes.length) return null
    return ensureUsableDatabaseBytes(bytes, 'The ledger database')
  }

  async function writeDbFile(bytes) {
    const temp = `${DB_FILE}.tmp`
    await filesystem.writeFile({ path: temp, data: uint8ToBase64(bytes), directory: Directory.Data })
    await filesystem.rename({ from: temp, to: DB_FILE, directory: Directory.Data })
  }

  return { readDbFile, writeDbFile }
}

async function ensureBackupDir() {
  try {
    await Filesystem.mkdir({
      path: BACKUP_DIR,
      directory: Directory.Data,
      recursive: true
    })
  } catch {
    // Directory may already exist.
  }
}

const EXPORTS_DIR = 'exports'

async function ensureExportsDir(directory = Directory.Data) {
  try {
    await Filesystem.mkdir({
      path: EXPORTS_DIR,
      directory,
      recursive: true
    })
  } catch {
    // Directory may already exist.
  }
}

export function createCapacitorPlatform(options = {}) {
  const filesystem = options.filesystem ?? Filesystem
  const fileAccess = makeFileAccess(filesystem)
  let activeNative = null
  let restoredAt = 0
  const virtualFiles = new Map()

  function cancelScheduledPersist() {
    if (persistTimer) clearTimeout(persistTimer)
    persistTimer = null
  }

  function schedulePersist(nativeDb) {
    cancelScheduledPersist()
    const generation = persistGeneration
    persistTimer = setTimeout(() => {
      persistTimer = null
      if (generation !== persistGeneration) return
      let snapshot
      try {
        snapshot = nativeDb.export()
      } catch {
        // The database was closed (restore/reload) after this write was queued.
        return
      }
      persistQueue = persistQueue
        .then(() => {
          if (generation !== persistGeneration) return
          if (Date.now() - restoredAt < 50) return
          return fileAccess.writeDbFile(snapshot)
        })
        .catch((err) => {
          console.error('[capacitor] failed to persist database', err)
        })
    }, 250)
  }

  const fsApi = {
    existsSync(filePath) {
      if (virtualFiles.has(filePath)) return true
      return false
    },
    mkdirSync() {},
    readFileSync(filePath, encoding = 'utf8') {
      if (virtualFiles.has(filePath)) {
        const value = virtualFiles.get(filePath)
        if (value instanceof Uint8Array || (typeof Buffer !== 'undefined' && Buffer.isBuffer(value))) {
          if (encoding === 'utf8' || encoding === 'utf-8') {
            // Binary Excel/PDF payloads must be returned as bytes when no explicit text decode is needed.
            // Callers that pass encoding still get the raw buffer for non-text formats.
            return value
          }
          return value
        }
        return value
      }
      throw new Error(`File not found: ${filePath}`)
    },
    writeFileSync(filePath, data) {
      virtualFiles.set(filePath, data)
    },
    copyFileSync() {
      throw new Error('copyFileSync is not supported on mobile. Use platform backup APIs.')
    },
    readdirSync() {
      return []
    },
    statSync() {
      return { size: 0, mtime: new Date() }
    },
    basename,
    join: joinPath,
    extname
  }

  return {
    name: 'capacitor',
    getUserDataPath() {
      return 'capacitor-data'
    },
    fs: fsApi,
    dialogs: {
      async pickImportFile({ filters }) {
        return new Promise((resolve) => {
          const input = document.createElement('input')
          input.type = 'file'
          input.accept = (filters ?? [])
            .flatMap((group) => group.extensions.map((ext) => `.${ext}`))
            .join(',')
          input.style.display = 'none'
          document.body.appendChild(input)
          input.addEventListener('change', async () => {
            const file = input.files?.[0]
            input.remove()
            if (!file) {
              resolve(null)
              return
            }
            const name = file.name || 'import.bin'
            const ext = extname(name).slice(1).toLowerCase()
            const filePath = `virtual://import/${name}`
            if (ext === 'xlsx' || ext === 'xls') {
              const buffer = new Uint8Array(await file.arrayBuffer())
              virtualFiles.set(filePath, buffer)
            } else {
              virtualFiles.set(filePath, await file.text())
            }
            resolve([filePath])
          })
          input.click()
        })
      },
      showOpenDialog() {
        return null
      },
      showSaveDialog() {
        return null
      },
      async pickSaveFile({ content, filename, mimeType, encoding = 'utf8' }) {
        return pickSaveFileOnDevice({ content, filename, mimeType, encoding })
      }
    },
    async openDatabase() {
      const SQL = await ensureSql(options.sqlFactory ?? null)
      // readDbFile() distinguishes "no database yet" (null) from "could not be
      // read" (throws) so an unreadable file is never replaced by an empty one.
      const existing = await fileAccess.readDbFile()
      const native = existing ? new SQL.Database(existing) : new SQL.Database()
      native.run('PRAGMA foreign_keys = ON')
      activeNative = native
      const adapter = wrapSqlJs(native, { onPersist: schedulePersist })
      return { native, adapter, dbPath: DB_FILE }
    },
    getNativeDatabase() {
      return activeNative
    },
    closeDatabase() {
      cancelScheduledPersist()
      persistGeneration += 1
      try {
        activeNative?.close()
      } catch {
        // already closed
      }
      activeNative = null
    },
    async persistDatabase(nativeDb) {
      if (!nativeDb) return
      await fileAccess.writeDbFile(nativeDb.export())
    },
    async reloadDatabase() {
      const SQL = await ensureSql(options.sqlFactory ?? null)
      const existing = await fileAccess.readDbFile()
      const native = existing ? new SQL.Database(existing) : new SQL.Database()
      native.run('PRAGMA foreign_keys = ON')
      activeNative = native
      return {
        native,
        adapter: wrapSqlJs(native, { onPersist: schedulePersist })
      }
    },
    async backupDatabase(filename) {
      await ensureBackupDir()
      const bytes = activeNative ? activeNative.export() : await fileAccess.readDbFile()
      if (!bytes) throw new Error('Database file not found.')
      await filesystem.writeFile({
        path: joinPath(BACKUP_DIR, basename(filename)),
        data: uint8ToBase64(bytes),
        directory: Directory.Data
      })
      return { filename: basename(filename), size: bytes.length }
    },
    async createBackupCopy(filename) {
      await ensureBackupDir()
      // Export the live image so uncommitted-to-disk changes are included.
      const bytes = activeNative ? activeNative.export() : await fileAccess.readDbFile()
      if (!bytes) throw new Error('Database file not found.')
      await filesystem.writeFile({
        path: joinPath(BACKUP_DIR, filename),
        data: uint8ToBase64(bytes),
        directory: Directory.Data
      })
      return bytes.length
    },
    async listBackupFiles() {
      await ensureBackupDir()
      try {
        const listing = await Filesystem.readdir({
          path: BACKUP_DIR,
          directory: Directory.Data
        })
        const backups = []
        for (const entry of listing.files ?? []) {
          if (!entry.name.endsWith('.db')) continue
          const stat = await Filesystem.stat({
            path: joinPath(BACKUP_DIR, entry.name),
            directory: Directory.Data
          })
          backups.push({
            filename: entry.name,
            size: stat.size ?? 0,
            createdAt: stat.mtime ? new Date(stat.mtime).toISOString() : new Date().toISOString()
          })
        }
        return backups.sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt))
      } catch {
        return []
      }
    },
    async restoreBackupFile(filename) {
      await ensureBackupDir()
      if (!filename || basename(filename) !== filename) {
        throw new Error('Invalid backup file name.')
      }

      const restoredResult = await filesystem.readFile({
        path: joinPath(BACKUP_DIR, basename(filename)),
        directory: Directory.Data
      })
      const restored = ensureUsableDatabaseBytes(
        base64ToUint8(restoredResult.data),
        'The selected backup file'
      )

      // Stop the debounced writer before touching the file so stale data can
      // never land on top of the restored database.
      cancelScheduledPersist()
      persistGeneration += 1
      try {
        await persistQueue
      } catch {
        // ignore earlier write errors
      }

      const safety = `pre-restore-${Date.now()}.db`
      const current = activeNative ? activeNative.export() : await fileAccess.readDbFile()
      if (current) {
        await filesystem.writeFile({
          path: joinPath(BACKUP_DIR, safety),
          data: uint8ToBase64(current),
          directory: Directory.Data
        })
      }

      // Release the open handle before replacing the file.
      try {
        activeNative?.close()
      } catch {
        // ignore close errors
      }
      activeNative = null

      await fileAccess.writeDbFile(restored)
      restoredAt = Date.now()

      if (sqlFactory && !options.sqlFactory) {
        // Reopen so the app is immediately usable (H-01).
        const SQL = await ensureSql()
        const native = new SQL.Database(restored)
        native.run('PRAGMA foreign_keys = ON')
        activeNative = native
      }
      return { safetyBackup: safety, reopened: activeNative }
    },
    async saveExportedFile({ content, filename, encoding = 'utf8' }) {
      await ensureExportsDir(Directory.Data)
      const path = `${EXPORTS_DIR}/${filename}`
      const writeOpts = {
        path,
        data: content,
        directory: Directory.Data
      }
      if (encoding === 'base64') {
        // Binary (xlsx/pdf): Capacitor expects base64 with no UTF-8 encoding flag.
      } else {
        writeOpts.encoding = 'utf8'
      }
      await Filesystem.writeFile(writeOpts)
      const uri = await Filesystem.getUri({
        path,
        directory: Directory.Data
      })
      return {
        path,
        displayPath: `Ledger App/exports/${filename}`,
        filename,
        uri: uri.uri,
        directory: 'Data',
        savedInApp: true
      }
    },
    async listExportFiles() {
      await ensureExportsDir(Directory.Data)
      try {
        const listing = await Filesystem.readdir({
          path: EXPORTS_DIR,
          directory: Directory.Data
        })
        const files = []
        for (const entry of listing.files ?? []) {
          const stat = await Filesystem.stat({
            path: `${EXPORTS_DIR}/${entry.name}`,
            directory: Directory.Data
          })
          files.push({
            filename: entry.name,
            path: `${EXPORTS_DIR}/${entry.name}`,
            size: stat.size ?? 0,
            modifiedAt: stat.mtime ? new Date(stat.mtime).toISOString() : new Date().toISOString()
          })
        }
        return files.sort((a, b) => new Date(b.modifiedAt) - new Date(a.modifiedAt))
      } catch {
        return []
      }
    },
    async shareExportedFile({ content, filename, mimeType, encoding = 'utf8' }) {
      const path = `exports/${filename}`
      const writeOpts = {
        path,
        data: content,
        directory: Directory.Cache
      }
      if (encoding !== 'base64') {
        writeOpts.encoding = 'utf8'
      }
      await Filesystem.writeFile(writeOpts)
      const uri = await Filesystem.getUri({
        path,
        directory: Directory.Cache
      })
      await Share.share({
        title: filename,
        text: filename,
        url: uri.uri,
        dialogTitle: filename
      })
      return uri.uri
    },
    async pickSaveFile({ content, filename, mimeType, encoding = 'utf8' }) {
      return pickSaveFileOnDevice({ content, filename, mimeType, encoding })
    }
  }
}
