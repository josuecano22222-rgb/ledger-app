import bcrypt from 'bcryptjs'
import { randomToken } from '../util/random-token.js'
import { pendingMigrations, runMigrations } from './migrate.js'

let dbInstance = null
let nativeDbRef = null
let platformRef = null
let dbInitPromise = null
let pendingBackupPromise = null

const OWNER_SETUP_KEY = 'owner_setup_required'

function applyOpened(platform, opened) {
  platformRef = platform
  dbInstance = opened.adapter
  nativeDbRef = opened.native

  backupBeforeMigrations(platform)
  runMigrations(dbInstance)
  seedOwnerAccountIfEmpty(dbInstance)
  flagInsecureDefaultPasswords(dbInstance)
  return dbInstance
}

/**
 * Keep a consistent copy of the database before any schema change so a failed
 * or unwanted migration can always be rolled back. Uses the platform's
 * WAL-aware backup on desktop; on mobile the exported image is written out.
 */
function backupBeforeMigrations(platform) {
  let pending = []
  try {
    pending = pendingMigrations(dbInstance)
  } catch (err) {
    console.error('[db] could not inspect migrations', err)
    return
  }
  if (!pending.length) return

  const filename = `pre-migration-${new Date().toISOString().replace(/[:.]/g, '-')}.db`
  try {
    if (typeof platform.backupDatabaseSync === 'function') {
      platform.backupDatabaseSync(filename)
      console.log(`[db] pre-migration backup written: ${filename}`)
    } else if (typeof platform.backupDatabase === 'function') {
      pendingBackupPromise = Promise.resolve(platform.backupDatabase(filename))
        .then(() => console.log(`[db] pre-migration backup written: ${filename}`))
        .catch((err) => console.error('[db] pre-migration backup failed', err))
    }
  } catch (err) {
    console.error('[db] pre-migration backup failed', err)
  }
}

export async function initDb(platform) {
  if (dbInstance) return dbInstance
  if (!platform) throw new Error('Platform is required to initialize the database.')

  if (!dbInitPromise) {
    dbInitPromise = Promise.resolve(platform.openDatabase()).then((opened) => applyOpened(platform, opened))
  }

  const db = await dbInitPromise
  if (pendingBackupPromise) {
    const backup = pendingBackupPromise
    pendingBackupPromise = null
    await backup
  }
  return db
}

export function getDb(platform) {
  if (dbInstance) return dbInstance
  if (!platform) throw new Error('Platform is required to initialize the database.')

  const opened = platform.openDatabase()
  if (opened && typeof opened.then === 'function') {
    opened.catch(() => {})
    throw new Error('Database not initialized. Call initDb(platform) before using the app on mobile.')
  }

  return applyOpened(platform, opened)
}

/** Close the current connection without reopening (used before replacing the file). */
export function closeDb() {
  try {
    if (dbInstance?.close) dbInstance.close()
  } catch (err) {
    console.error('[db] failed to close database', err)
  }
  dbInstance = null
  nativeDbRef = null
  dbInitPromise = null
}

export async function resetDb(platform) {
  closeDb()
  return initDb(platform ?? platformRef)
}

export function getNativeDb() {
  return nativeDbRef
}

/**
 * A brand new installation has no usable password: the owner account exists so
 * that startup routines keep working, but its hash is a random secret the app
 * never reveals, and the setup flag forces the owner to choose a password.
 */
function seedOwnerAccountIfEmpty(db) {
  const userCount = db.prepare('SELECT COUNT(*) as c FROM users').get().c
  if (userCount > 0) return

  const unusablePassword = randomToken(48)
  const hash = bcrypt.hashSync(unusablePassword, 10)

  db.prepare(
    `INSERT INTO users (full_name, username, password_hash, role, must_change_password)
     VALUES (?, ?, ?, ?, 1)`
  ).run('Administrator', 'admin', hash, 'administrator')

  db.prepare(
    `INSERT INTO app_settings (key, value, updated_at) VALUES (?, '1', datetime('now'))
     ON CONFLICT(key) DO UPDATE SET value = '1', updated_at = datetime('now')`
  ).run(OWNER_SETUP_KEY)

  console.log('[db] First run: no default password. The owner must set one before signing in.')
}

/** Upgrade path: any account still using the old default must change it at once. */
function flagInsecureDefaultPasswords(db) {
  let rows = []
  try {
    rows = db
      .prepare("SELECT id, password_hash FROM users WHERE is_active = 1 AND must_change_password = 0")
      .all()
  } catch (err) {
    console.error('[db] could not check default passwords', err)
    return
  }
  const flagged = []
  for (const row of rows) {
    if (row.password_hash && bcrypt.compareSync('admin123', row.password_hash)) flagged.push(row.id)
  }
  if (!flagged.length) return
  const stmt = db.prepare('UPDATE users SET must_change_password = 1 WHERE id = ?')
  for (const id of flagged) stmt.run(id)
  console.warn(`[db] ${flagged.length} account(s) still use the default password and must change it.`)
}

export { OWNER_SETUP_KEY }
