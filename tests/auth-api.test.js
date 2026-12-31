import test from 'node:test'
import assert from 'node:assert/strict'
import { initDb, resetDb } from '../src/core/db/connection.js'
import { wireLedger } from '../src/core/wire.js'
import { createLedgerApi } from '../src/core/api/create-api.js'
import bcrypt from 'bcryptjs'
import { cleanDir, createElectronLikePlatform } from './helpers.js'

test('H-05: first-run setup is exposed through the API and unlocks the app', async () => {
  const platform = createElectronLikePlatform()
  try {
    await resetDb(platform)
    await initDb(platform)
    const api = createLedgerApi(wireLedger(platform))

    const status = await api.auth.setupRequired()
    assert.equal(status.ok, true)
    assert.equal(status.setupRequired, true)

    const blocked = await api.auth.login({ username: 'admin', password: 'admin123' })
    assert.equal(blocked.ok, false)

    const mismatch = await api.auth.setupOwner({ password: 'OwnerPass123!', confirmPassword: 'nope' })
    assert.equal(mismatch.ok, false)

    const setup = await api.auth.setupOwner({
      password: 'OwnerPass123!',
      confirmPassword: 'OwnerPass123!'
    })
    assert.equal(setup.ok, true)
    assert.equal((await api.auth.setupRequired()).setupRequired, false)

    const login = await api.auth.login({ username: 'admin', password: 'OwnerPass123!' })
    assert.equal(login.ok, true)
    assert.equal('password_hash' in login.user, false)
  } finally {
    cleanDir(platform.getUserDataPath())
  }
})

test('H-05/H-03: forced change through the API revokes other sessions and issues no token first', async () => {
  const platform = createElectronLikePlatform()
  try {
    await resetDb(platform)
    await initDb(platform)
    const deps = wireLedger(platform)
    const api = createLedgerApi(deps)

    // Simulate an upgraded install that still uses the old default password.
    deps.usersRepo.updatePasswordHash(
      deps.usersRepo.findByUsername('admin').id,
      bcrypt.hashSync('admin123', 10)
    )

    const attempt = await api.auth.login({ username: 'admin', password: 'admin123' })
    assert.equal(attempt.ok, false)
    assert.equal(attempt.requiresPasswordChange, true)
    assert.equal(attempt.token, undefined)

    const rejected = await api.auth.completePasswordChange({
      username: 'admin',
      currentPassword: 'admin123',
      newPassword: 'admin123'
    })
    assert.equal(rejected.ok, false)

    const changed = await api.auth.completePasswordChange({
      username: 'admin',
      currentPassword: 'admin123',
      newPassword: 'OwnerPass123!',
      confirmPassword: 'OwnerPass123!'
    })
    assert.equal(changed.ok, true)

    const login = await api.auth.login({ username: 'admin', password: 'OwnerPass123!' })
    assert.equal(login.ok, true)

    const other = await api.auth.login({ username: 'admin', password: 'OwnerPass123!' })
    assert.equal(other.ok, true)

    const manual = await api.auth.changePassword({
      token: login.token,
      currentPassword: 'OwnerPass123!',
      newPassword: 'AnotherPass456!'
    })
    assert.equal(manual.ok, true)
    assert.equal((await api.auth.currentUser({ token: login.token })).ok, true)
    assert.equal((await api.auth.currentUser({ token: other.token })).ok, false, 'other sessions revoked')
  } finally {
    cleanDir(platform.getUserDataPath())
  }
})
