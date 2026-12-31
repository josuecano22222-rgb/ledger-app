import { Filesystem, Directory } from '@capacitor/filesystem'
import { Share } from '@capacitor/share'
import { wrapSqlJs } from '../../core/db/adapters/sqljs.js'
import { pickSaveFileOnDevice } from './save-file.js'

const DB_FILE = 'ledger.db'
const BACKUP_DIR = 'backups'
const WASM_FILE = 'sql-wasm-browser.wasm'

let sqlFactory = null
let persistTimer = null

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

async function ensureSql() {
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

async function readDbBytes() {
  try {
    const result = await Filesystem.readFile({
      path: DB_FILE,
      directory: Directory.Data
    })
    return base64ToUint8(result.data)
  } catch {
    return null
  }
}

async function writeDbBytes(bytes) {
  await Filesystem.writeFile({
    path: DB_FILE,
    data: uint8ToBase64(bytes),
    directory: Directory.Data
  })
}

function schedulePersist(nativeDb) {
  clearTimeout(persistTimer)
  persistTimer = setTimeout(() => {
    writeDbBytes(nativeDb.export()).catch((err) => {
      console.error('[capacitor] failed to persist database', err)
    })
  }, 250)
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

export function createCapacitorPlatform() {
  const virtualFiles = new Map()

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
      const SQL = await ensureSql()
      const existing = await readDbBytes()
      const native = existing ? new SQL.Database(existing) : new SQL.Database()
      native.run('PRAGMA foreign_keys = ON')
      const adapter = wrapSqlJs(native, { onPersist: schedulePersist })
      return { native, adapter, dbPath: DB_FILE }
    },
    async persistDatabase(nativeDb) {
      if (!nativeDb) return
      await writeDbBytes(nativeDb.export())
    },
    async reloadDatabase() {
      const SQL = await ensureSql()
      const existing = await readDbBytes()
      const native = existing ? new SQL.Database(existing) : new SQL.Database()
      native.run('PRAGMA foreign_keys = ON')
      return {
        native,
        adapter: wrapSqlJs(native, { onPersist: schedulePersist })
      }
    },
    async createBackupCopy(filename) {
      await ensureBackupDir()
      const bytes = await readDbBytes()
      if (!bytes) throw new Error('Database file not found.')
      await Filesystem.writeFile({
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
      const safety = `pre-restore-${Date.now()}.db`
      const current = await readDbBytes()
      if (current) {
        await Filesystem.writeFile({
          path: joinPath(BACKUP_DIR, safety),
          data: uint8ToBase64(current),
          directory: Directory.Data
        })
      }
      const restored = await Filesystem.readFile({
        path: joinPath(BACKUP_DIR, basename(filename)),
        directory: Directory.Data
      })
      await writeDbBytes(base64ToUint8(restored.data))
      return { safetyBackup: safety }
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
