import Database from 'better-sqlite3'
import fs from 'fs'
import path from 'path'

/**
 * Consistent, WAL-inclusive snapshot of an open better-sqlite3 database.
 * `VACUUM INTO` writes a standalone database file containing every committed
 * transaction, including pages that still live in the -wal file, which a plain
 * file copy silently loses.
 */
export function backupDatabaseFile(nativeDb, destPath) {
  if (!nativeDb) throw new Error('Database is not open.')
  fs.mkdirSync(path.dirname(destPath), { recursive: true })
  if (fs.existsSync(destPath)) fs.unlinkSync(destPath)
  nativeDb.prepare('VACUUM INTO ?').run(destPath)
  const stat = fs.statSync(destPath)
  if (!stat.size) throw new Error('Backup file is empty.')
  return { path: destPath, size: stat.size }
}

/** Check a candidate backup before it is allowed to replace live data. */
export function validateDatabaseFile(filePath, requiredTables = ['users', 'transactions', 'migrations']) {
  if (!filePath || !fs.existsSync(filePath)) {
    return { ok: false, error: 'Backup file not found.' }
  }
  let db
  try {
    db = new Database(filePath, { readonly: true, fileMustExist: true })
  } catch {
    return { ok: false, error: 'Backup file is not a readable SQLite database.' }
  }
  try {
    const integrity = db.pragma('integrity_check', { simple: true })
    if (integrity !== 'ok') {
      return { ok: false, error: `Backup failed its integrity check (${integrity}).` }
    }
    const tables = new Set(
      db
        .prepare("SELECT name FROM sqlite_master WHERE type = 'table'")
        .all()
        .map((row) => row.name)
    )
    const missing = requiredTables.filter((name) => !tables.has(name))
    if (missing.length) {
      return { ok: false, error: `Backup is missing required tables: ${missing.join(', ')}.` }
    }
    return { ok: true }
  } catch (err) {
    return { ok: false, error: err?.message || 'Backup could not be validated.' }
  } finally {
    db.close()
  }
}

/** Replace the live database file, clearing stale WAL/SHM sidecars first. */
export function replaceDatabaseFile(srcPath, dbPath) {
  for (const suffix of ['-wal', '-shm']) {
    const sidecar = `${dbPath}${suffix}`
    if (fs.existsSync(sidecar)) fs.unlinkSync(sidecar)
  }
  if (fs.existsSync(dbPath)) fs.unlinkSync(dbPath)
  fs.copyFileSync(srcPath, dbPath)
  return fs.statSync(dbPath).size
}
