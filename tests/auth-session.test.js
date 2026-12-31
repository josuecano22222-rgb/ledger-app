import test from 'node:test'
import assert from 'node:assert/strict'
import Database from 'better-sqlite3'
import bcrypt from 'bcryptjs'
import { runMigrations } from '../src/core/db/migrate.js'
import { createUsersRepository } from '../src/core/db/repositories/users-repository.js'
import { createAuditRepository } from '../src/core/db/repositories/audit-repository.js'
import { createAuthService } from '../src/core/services/auth-service.js'
import { initDb, resetDb } from '../src/core/db/connection.js'
import { createElectronLikePlatform, cleanDir } from './helpers.js'

function makeAuthDb() {
  const db = new Database(':memory:')
  db.pragma('foreign_keys = ON')
  runMigrations(db)
  const usersRepo = createUsersRepository(db)
  const auditRepo = createAuditRepository(db)
  const auth = createAuthService({ usersRepo, auditRepo, db })
  return { db, usersRepo, auditRepo, auth }
}

test('H-03: expired sessions are rejected and password change revokes other sessions', () => {
  const { db, usersRepo, auth } = makeAuthDb()
  const hash = bcrypt.hashSync('OwnerPass123!', 10)
  const id = usersRepo.insert({ fullName: 'Owner', username: 'admin', passwordHash: hash, role: 'administrator' }).id

  const first = auth.login('admin', 'OwnerPass123!')
  assert.equal(first.ok, true)
  const second = auth.login('admin', 'OwnerPass123!')
  assert.equal(second.ok, true)
  assert.ok(auth.getUserForToken(second.token))

  // Change password keeping the current session, revoking others.
  const changed = auth.changePassword(id, 'OwnerPass123!', 'NewPass456!', first.token)
  assert.equal(changed.ok, true)
  assert.equal(auth.getUserForToken(first.token)?.id, id)
  assert.equal(auth.getUserForToken(second.token), null, 'other sessions must be revoked')

  // Simulate an expired session (1 minute past expiry, both epoch and ISO formats).
  for (const expired of [String(Date.now() - 60_000), '2020-01-01T00:00:00.000Z']) {
    const session = auth.login('admin', 'NewPass456!')
    assert.equal(session.ok, true)
    db.prepare('UPDATE sessions SET expires_at = ? WHERE token = ?').run(expired, session.token)
    assert.equal(auth.getUserForToken(session.token), null, `expired session (${expired}) must be rejected`)
  }
  db.close()
})

test('H-05: fresh install has no default password and requires owner setup', async () => {
  const platform = createElectronLikePlatform()
  try {
    await resetDb(platform)
    await initDb(platform)
    const db = platform.opened
    const usersRepo = createUsersRepository(db)
    const auditRepo = createAuditRepository(db)
    const auth = createAuthService({ usersRepo, auditRepo, db })

    const raw = db.prepare("SELECT password_hash FROM users WHERE username = 'admin'").get()
    assert.ok(raw?.password_hash)
    assert.equal(bcrypt.compareSync('admin123', raw.password_hash), false, 'no default password on fresh install')

    const blocked = auth.login('admin', 'admin123')
    assert.equal(blocked.ok, false)

    assert.equal(auth.setupOwner({ password: 'admin123', confirmPassword: 'admin123' }).ok, false)
    assert.equal(auth.setupOwner({ password: 'short', confirmPassword: 'short' }).ok, false)
    assert.equal(auth.setupOwner({ password: 'OwnerPass123!', confirmPassword: 'OtherPass123!' }).ok, false)

    const setup = auth.setupOwner({ password: 'OwnerPass123!', confirmPassword: 'OwnerPass123!' })
    assert.equal(setup.ok, true)
    const login = auth.login('admin', 'OwnerPass123!')
    assert.equal(login.ok, true)
  } finally {
    cleanDir(platform.getUserDataPath())
  }
})

test('H-05: existing install with admin123 forces password change before any data access', () => {
  const { db, usersRepo, auth } = makeAuthDb()
  const id = usersRepo.insert({
    fullName: 'Owner',
    username: 'admin',
    passwordHash: bcrypt.hashSync('admin123', 10),
    role: 'administrator'
  }).id

  const attempt = auth.login('admin', 'admin123')
  assert.equal(attempt.ok, false)
  assert.equal(attempt.requiresPasswordChange, true)
  assert.equal(attempt.token, undefined)

  const bad = auth.completePasswordChange({
    username: 'admin',
    currentPassword: 'admin123',
    newPassword: 'admin123'
  })
  assert.equal(bad.ok, false, 'admin123 must be rejected as a new password')

  const done = auth.completePasswordChange({
    username: 'admin',
    currentPassword: 'admin123',
    newPassword: 'OwnerPass123!'
  })
  assert.equal(done.ok, true)
  assert.equal(auth.login('admin', 'admin123').ok, false)
  assert.equal(auth.login('admin', 'OwnerPass123!').ok, true)
  assert.equal(typeof id, 'number')
  db.close()
})
