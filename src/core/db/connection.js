import bcrypt from 'bcryptjs'
import { runMigrations } from './migrate.js'

let dbInstance = null
let nativeDbRef = null
let platformRef = null
let dbInitPromise = null

function applyOpened(platform, opened) {
  platformRef = platform
  dbInstance = opened.adapter
  nativeDbRef = opened.native
  runMigrations(dbInstance)
  seedFirstAdminIfEmpty(dbInstance)
  return dbInstance
}

export async function initDb(platform) {
  if (dbInstance) return dbInstance
  if (!platform) throw new Error('Platform is required to initialize the database.')

  if (!dbInitPromise) {
    dbInitPromise = Promise.resolve(platform.openDatabase()).then((opened) => applyOpened(platform, opened))
  }

  return dbInitPromise
}

export function getDb(platform) {
  if (dbInstance) return dbInstance
  if (!platform) throw new Error('Platform is required to initialize the database.')

  const opened = platform.openDatabase()
  if (opened && typeof opened.then === 'function') {
    throw new Error('Database not initialized. Call initDb(platform) before using the app on mobile.')
  }

  return applyOpened(platform, opened)
}

export async function resetDb(platform) {
  if (dbInstance?.close) dbInstance.close()
  dbInstance = null
  nativeDbRef = null
  dbInitPromise = null
  return initDb(platform ?? platformRef)
}

export function getNativeDb() {
  return nativeDbRef
}

function seedFirstAdminIfEmpty(db) {
  const userCount = db.prepare('SELECT COUNT(*) as c FROM users').get().c
  if (userCount > 0) return

  const defaultUsername = 'admin'
  const defaultPassword = 'admin123'
  const hash = bcrypt.hashSync(defaultPassword, 10)

  db.prepare(
    `INSERT INTO users (full_name, username, password_hash, role) VALUES (?, ?, ?, ?)`
  ).run('Administrator', defaultUsername, hash, 'administrator')

  console.log('============================================')
  console.log(' First run: default admin account created')
  console.log(`   username: ${defaultUsername}`)
  console.log(`   password: ${defaultPassword}`)
  console.log(' Please log in and change this password immediately.')
  console.log('============================================')
}
