import test from 'node:test'
import assert from 'node:assert/strict'
import initSqlJs from 'sql.js'
import { createCapacitorPlatform } from '../src/platform/capacitor/index.js'
import { wireLedger } from '../src/core/wire.js'
import { runMigrations } from '../src/core/db/migrate.js'
import { wrapSqlJs } from '../src/core/db/adapters/sqljs.js'
import { closeDb, resetDb } from '../src/core/db/connection.js'
import { bcrypt } from './helpers.js'

const DB_FILE = 'ledger.db'
const BACKUP_DIR = 'backups'

function bytesToBase64(bytes) {
  let binary = ''
  const chunk = 0x8000
  for (let i = 0; i < bytes.length; i += chunk) binary += String.fromCharCode(...bytes.subarray(i, i + chunk))
  return btoa(binary)
}

function base64ToBytes(b64) {
  const binary = atob(b64)
  const out = new Uint8Array(binary.length)
  for (let i = 0; i < binary.length; i += 1) out[i] = binary.charCodeAt(i)
  return out
}

function makeFilesystemStub({ readError = null } = {}) {
  const files = new Map()
  const writes = []
  const notFound = () => {
    const err = new Error('File not found')
    err.code = 'FILE_NOT_FOUND'
    return err
  }
  const fs = {
    files,
    writes,
    async readFile({ path }) {
      if (readError) throw readError
      if (!files.has(path)) throw notFound()
      return { data: bytesToBase64(files.get(path)) }
    },
    async writeFile({ path, data }) {
      writes.push(path)
      files.set(path, typeof data === 'string' ? base64ToBytes(data) : new Uint8Array(data))
    },
    async stat({ path }) {
      if (!files.has(path)) throw notFound()
      return { size: files.get(path).length, mtime: Date.now() }
    },
    async mkdir() {},
    async readdir({ path }) {
      const prefix = `${path}/`
      const entries = []
      for (const name of files.keys()) {
        if (name.startsWith(prefix)) {
          const rest = name.slice(prefix.length)
          if (!rest.includes('/')) entries.push({ name: rest })
        }
      }
      return { files: entries }
    },
    async rename({ from, to }) {
      if (!files.has(from)) throw notFound()
      files.set(to, files.get(from))
      files.delete(from)
    },
    async getUri({ path }) {
      return { uri: `file:///${path}` }
    },
    async deleteFile({ path }) {
      files.delete(path)
    }
  }
  return fs
}

async function makeSqlFactory() {
  return initSqlJs()
}

function countRows(sqlFactory, bytes) {
  const db = bytes ? new sqlFactory.Database(bytes) : new sqlFactory.Database()
  try {
    const res = db.exec('SELECT COUNT(*) as c FROM transactions')
    return res[0]?.values[0][0] ?? 0
  } finally {
    db.close()
  }
}

test('C-03: mobile must fail closed when the database file exists but cannot be read', async () => {
  const readError = Object.assign(new Error('EACCES: permission denied'), { code: 'EACCES' })
  const filesystem = makeFilesystemStub({ readError })
  const SQL = await makeSqlFactory()
  const platform = createCapacitorPlatform({ filesystem, sqlFactory: SQL })

  await assert.rejects(() => platform.openDatabase(), /EACCES/)
  assert.equal(filesystem.writes.length, 0, 'must never create or overwrite a database on read failure')
})

test('H-01: mobile restore leaves a usable database with restored data and no stale overwrite', async () => {
  const SQL = await makeSqlFactory()
  const filesystem = makeFilesystemStub()
  const platform = createCapacitorPlatform({ filesystem, sqlFactory: SQL })

  await resetDb(platform)
  const deps = wireLedger(platform)
  deps.db
    .prepare("UPDATE users SET password_hash = ?, must_change_password = 0 WHERE username = 'admin'")
    .run(bcrypt.hashSync('OwnerPass123!', 10))
  for (let i = 0; i < 5; i += 1) {
    deps.db
      .prepare('INSERT INTO transactions (name, amount, type, tx_date) VALUES (?, ?, ?, ?)')
      .run(`Live ${i}`, 10, 'expense', '2026-12-01')
  }
  await platform.persistDatabase(platform.getNativeDatabase())
  assert.equal(countRows(SQL, filesystem.files.get(DB_FILE)), 5)

  // A valid 1-row backup file placed where the app stores backups.
  const backupDb = new SQL.Database()
  runMigrations(wrapSqlJs(backupDb))
  backupDb.run(
    "INSERT INTO transactions (name, amount, type, tx_date) VALUES ('Restored', 42, 'income', '2026-12-02')"
  )
  filesystem.files.set(`${BACKUP_DIR}/one-row.db`, backupDb.export())
  backupDb.close()

  const restoreRes = await deps.backupService.restore({ id: 1, role: 'administrator' }, 'one-row.db')
  assert.equal(restoreRes.ok, true)
  assert.equal(restoreRes.requiresRestart, true)

  // Any leftover debounced write from the previous data set must not land.
  await new Promise((r) => setTimeout(r, 400))
  assert.equal(countRows(SQL, filesystem.files.get(DB_FILE)), 1, 'restored file must not be overwritten by stale data')
  assert.ok(
    [...filesystem.files.keys()].some((key) => key.startsWith(`${BACKUP_DIR}/pre-restore-`)),
    'a safety backup of the previous data must exist'
  )

  // Reopen from scratch: the app must be usable and show restored data.
  closeDb()
  const reloadedPlatform = createCapacitorPlatform({ filesystem, sqlFactory: SQL })
  await resetDb(reloadedPlatform)
  const reloadedDeps = wireLedger(reloadedPlatform)
  const restoredRows = reloadedDeps.txRepo.search({})
  const rows = Array.isArray(restoredRows) ? restoredRows : restoredRows.rows
  assert.equal(rows.length, 1, 'reloaded app must see the restored transaction')
  assert.equal(rows[0].name, 'Restored')
})

test('Pre-migration backup is written consistently on mobile too', async () => {
  const SQL = await makeSqlFactory()
  const filesystem = makeFilesystemStub()

  // A legacy database that only knows migrations 1–3.
  const legacyDb = new SQL.Database()
  runMigrations(wrapSqlJs(legacyDb))
  // Roll the schema back so migration 4 is still pending (pre-2.13.0 database).
  legacyDb.run('DELETE FROM migrations WHERE id = 4')
  legacyDb.run('ALTER TABLE users DROP COLUMN must_change_password')
  legacyDb.run("INSERT INTO users (full_name, username, password_hash, role) VALUES ('Owner','admin','x','administrator')")
  legacyDb.run("INSERT INTO transactions (name, amount, type, tx_date) VALUES ('Legacy', 5, 'expense', '2026-12-01')")
  filesystem.files.set(DB_FILE, legacyDb.export())
  legacyDb.close()

  const platform = createCapacitorPlatform({ filesystem, sqlFactory: SQL })
  await resetDb(platform)

  const backupKeys = [...filesystem.files.keys()].filter((key) => key.startsWith(`${BACKUP_DIR}/pre-migration-`))
  assert.equal(backupKeys.length, 1, 'a pre-migration backup must exist on mobile')

  const checkDb = new SQL.Database(filesystem.files.get(backupKeys[0]))
  try {
    const rows = checkDb.exec('SELECT COUNT(*) FROM transactions')
    assert.equal(rows[0].values[0][0], 1, 'pre-migration backup must contain existing rows')
  } finally {
    checkDb.close()
  }
  closeDb()
})
