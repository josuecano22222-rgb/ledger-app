import Database from 'better-sqlite3'
import bcrypt from 'bcryptjs'
import fs from 'fs'
import os from 'os'
import path from 'path'
import { runMigrations } from '../src/core/db/migrate.js'
import {
  backupDatabaseFile,
  replaceDatabaseFile,
  validateDatabaseFile
} from '../src/platform/electron/sqlite-file-ops.js'

export function tempDir(prefix = 'ledger-test-') {
  return fs.mkdtempSync(path.join(os.tmpdir(), prefix))
}

/** Real better-sqlite3 platform with the same WAL settings as desktop Electron. */
export function createElectronLikePlatform(dir = tempDir()) {
  let relaunchCount = 0
  let opened = null
  const platform = {
    name: 'electron',
    getUserDataPath: () => dir,
    fs: {
      existsSync: fs.existsSync.bind(fs),
      mkdirSync: fs.mkdirSync.bind(fs),
      readFileSync: fs.readFileSync.bind(fs),
      writeFileSync: fs.writeFileSync.bind(fs),
      rmSync: fs.rmSync.bind(fs),
      copyFileSync: fs.copyFileSync.bind(fs),
      renameSync: fs.renameSync.bind(fs),
      unlinkSync: fs.unlinkSync.bind(fs),
      readdirSync: fs.readdirSync.bind(fs),
      statSync: fs.statSync.bind(fs),
      basename: path.basename.bind(path),
      join: path.join.bind(path),
      extname: path.extname.bind(path)
    },
    dialogs: { showOpenDialog: () => null, showSaveDialog: () => null },
    pdf: { printToPdf: async () => Buffer.from('') },
    openDatabase() {
      if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true })
      const dbPath = path.join(dir, 'ledger.db')
      const native = new Database(dbPath)
      native.pragma('journal_mode = WAL')
      native.pragma('foreign_keys = ON')
      opened = native
      return { native, adapter: native, dbPath }
    },
    persistDatabase: async () => {},
    reloadDatabase: async () => null,
    getNativeDatabase: () => opened,
    backupDatabase(filename) {
      const destination = path.join(dir, 'backups', path.basename(filename))
      const result = backupDatabaseFile(opened, destination)
      return { filename: path.basename(filename), size: result.size }
    },
    backupDatabaseSync(filename) {
      return this.backupDatabase(filename)
    },
    validateDatabaseFile(filePath) {
      return validateDatabaseFile(filePath)
    },
    replaceDatabaseFromFile(srcPath) {
      return replaceDatabaseFile(srcPath, path.join(dir, 'ledger.db'))
    },
    closeDatabase() {
      if (opened?.open) opened.close()
      opened = null
    },
    dbPath() {
      return path.join(dir, 'ledger.db')
    },
    relaunch() {
      relaunchCount += 1
    },
    get relaunchCount() {
      return relaunchCount
    },
    get opened() {
      return opened
    }
  }
  return platform
}

export function rawDatabase(dir) {
  return new Database(path.join(dir, 'ledger.db'))
}

export function insertTransaction(db, { name = 'Test', amount = 10, type = 'expense', txDate = '2026-12-01' } = {}) {
  return db
    .prepare('INSERT INTO transactions (name, amount, type, tx_date) VALUES (?, ?, ?, ?)')
    .run(name, amount, type, txDate).lastInsertRowid
}

export function transactionCount(db) {
  return db.prepare('SELECT COUNT(*) as c FROM transactions').get().c
}

export function cleanDir(dir) {
  try {
    fs.rmSync(dir, { recursive: true, force: true })
  } catch {
    // ignore
  }
}

export function createAdminWithPassword(db, password = 'OwnerPass123!', username = 'admin') {
  const hash = bcrypt.hashSync(password, 10)
  return db
    .prepare('INSERT INTO users (full_name, username, password_hash, role) VALUES (?, ?, ?, ?)')
    .run('Owner', username, hash, 'administrator').lastInsertRowid
}

export function inMemoryDb() {
  const db = new Database(':memory:')
  db.pragma('foreign_keys = ON')
  runMigrations(db)
  return db
}

export { Database, bcrypt, fs, path, os, runMigrations }
