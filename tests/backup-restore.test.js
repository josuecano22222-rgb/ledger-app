import test from 'node:test'
import assert from 'node:assert/strict'
import Database from 'better-sqlite3'
import bcrypt from 'bcryptjs'
import { closeDb, initDb, resetDb } from '../src/core/db/connection.js'
import { wireLedger } from '../src/core/wire.js'
import { runMigrations } from '../src/core/db/migrate.js'
import {
  cleanDir, createElectronLikePlatform, insertTransaction, rawDatabase, tempDir, transactionCount
} from './helpers.js'

const admin = { id: 1, role: 'administrator' }

function makeValidBackup(pathToDb, rows = ['Backup Only']) {
  const db = new Database(pathToDb)
  runMigrations(db)
  for (const name of rows) insertTransaction(db, { name })
  db.close()
}

test('C-01: desktop backup contains committed WAL data and is a valid SQLite database', async () => {
  const platform = createElectronLikePlatform()
  try {
    await resetDb(platform)
    const db = await initDb(platform)
    for (let i = 0; i < 5; i += 1) insertTransaction(db, { name: `Live ${i}` })
    assert.equal(transactionCount(db), 5)
    assert.ok(platform.fs.existsSync(`${platform.getUserDataPath()}/ledger.db-wal`))

    const deps = wireLedger(platform)
    const created = await deps.backupService.create(admin)
    assert.ok(created.filename)

    const backupPath = platform.fs.join(platform.getUserDataPath(), 'backups', created.filename)
    const check = new Database(backupPath, { readonly: true })
    try {
      assert.equal(check.pragma('integrity_check', { simple: true }), 'ok')
      assert.equal(transactionCount(check), 5, 'backup must include all 5 WAL-committed rows')
    } finally {
      check.close()
    }
  } finally {
    cleanDir(platform.getUserDataPath())
  }
})

test('C-02: desktop restore replaces live database and requests relaunch', async () => {
  const platform = createElectronLikePlatform()
  try {
    await resetDb(platform)
    const db = await initDb(platform)
    for (let i = 0; i < 5; i += 1) insertTransaction(db, { name: `Live ${i}` })

    const deps = wireLedger(platform)
    const backupDir = platform.fs.join(platform.getUserDataPath(), 'backups')
    platform.fs.mkdirSync(backupDir, { recursive: true })
    const oneRowBackup = platform.fs.join(backupDir, 'one-row.db')
    makeValidBackup(oneRowBackup, ['Restored'])

    const res = await deps.backupService.restore(admin, 'one-row.db')
    assert.equal(res.ok, true)
    assert.equal(res.requiresRestart, true)
    assert.ok(platform.relaunchCount >= 1, 'desktop restore must trigger app relaunch')

    // Simulate relaunch: open the file fresh.
    const reopened = rawDatabase(platform.getUserDataPath())
    try {
      assert.equal(transactionCount(reopened), 1, 'restored database must replace live data')
      assert.equal(reopened.prepare('SELECT name FROM transactions').get().name, 'Restored')
      assert.equal(reopened.pragma('integrity_check', { simple: true }), 'ok')
    } finally {
      reopened.close()
    }
  } finally {
    cleanDir(platform.getUserDataPath())
  }
})

test('Pre-migration consistent backup is created before schema changes', async () => {
  const dir = tempDir('ledger-migrate-')
  try {
    // Legacy database that only knows the first two migrations.
    const legacy = new Database(`${dir}/ledger.db`)
    legacy.exec(`
      CREATE TABLE migrations (
        id INTEGER PRIMARY KEY, name TEXT NOT NULL, applied_at TEXT NOT NULL DEFAULT (datetime('now'))
      );
      CREATE TABLE app_settings (key TEXT PRIMARY KEY, value TEXT, updated_at TEXT);
      CREATE TABLE users (
        id INTEGER PRIMARY KEY, full_name TEXT, username TEXT UNIQUE, password_hash TEXT,
        role TEXT, is_active INTEGER DEFAULT 1, created_at TEXT, last_login_at TEXT
      );
      CREATE TABLE transactions (
        id INTEGER PRIMARY KEY, name TEXT, amount REAL, type TEXT, tx_date TEXT, notes TEXT,
        color_label TEXT, created_by INTEGER, created_at TEXT, updated_at TEXT, is_deleted INTEGER DEFAULT 0
      );
      INSERT INTO migrations (id, name) VALUES (1, 'initial_schema'), (2, 'extended_features');
    `)
    insertTransaction(legacy, { name: 'Before migration' })
    legacy.close()

    const platform = createElectronLikePlatform(dir)
    await resetDb(platform)

    const backupDir = platform.fs.join(dir, 'backups')
    const files = platform.fs.existsSync(backupDir)
      ? platform.fs.readdirSync(backupDir).filter((f) => f.startsWith('pre-migration-'))
      : []
    assert.ok(files.length >= 1, 'a consistent pre-migration backup must exist')

    const check = new Database(platform.fs.join(backupDir, files[0]), { readonly: true })
    try {
      assert.equal(check.pragma('integrity_check', { simple: true }), 'ok')
      assert.equal(transactionCount(check), 1, 'pre-migration backup must contain existing data')
      assert.ok(
        check.prepare('SELECT MAX(id) AS m FROM migrations').get().m < 4,
        'backup must be taken before new migrations are applied'
      )
    } finally {
      check.close()
    }
  } finally {
    closeDb()
    cleanDir(dir)
  }
})

test('H-05: restoring a pre-2.13.0 backup that still contains the default password forces a change', async () => {
  const platform = createElectronLikePlatform()
  try {
    await resetDb(platform)
    const backupDir = platform.fs.join(platform.getUserDataPath(), 'backups')
    platform.fs.mkdirSync(backupDir, { recursive: true })
    const oldBackup = platform.fs.join(backupDir, 'old-default.db')

    const legacy = new Database(oldBackup)
    runMigrations(legacy)
    legacy
      .prepare(
        "INSERT INTO users (full_name, username, password_hash, role, must_change_password) VALUES ('Administrator','admin',?, 'administrator', 0)"
      )
      .run(bcrypt.hashSync('admin123', 10))
    legacy.close()

    const deps = wireLedger(platform)
    await deps.backupService.restore(admin, 'old-default.db')

    const reopened = rawDatabase(platform.getUserDataPath())
    try {
      assert.equal(reopened.prepare('SELECT must_change_password FROM users WHERE username = ?').get('admin').must_change_password, 1)
    } finally {
      reopened.close()
    }

    const freshDeps = wireLedger(platform)
    const loginResult = freshDeps.authService.login('admin', 'admin123')
    assert.equal(loginResult.ok, false)
    assert.equal(loginResult.requiresPasswordChange, true)
  } finally {
    closeDb()
    cleanDir(platform.getUserDataPath())
  }
})
