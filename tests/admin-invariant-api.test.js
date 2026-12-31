import test from 'node:test'
import assert from 'node:assert/strict'
import { initDb, resetDb } from '../src/core/db/connection.js'
import { wireLedger } from '../src/core/wire.js'
import { createLedgerApi } from '../src/core/api/create-api.js'
import bcrypt from 'bcryptjs'
import { cleanDir, createElectronLikePlatform } from './helpers.js'

async function setupApi() {
  const platform = createElectronLikePlatform()
  await resetDb(platform)
  const db = await initDb(platform)
  const hash = bcrypt.hashSync('OwnerPass123!', 10)
  // Replace the seeded admin hash with a non-default password for test logins.
  db.prepare(
    "UPDATE users SET password_hash = ?, must_change_password = 0 WHERE username = 'admin'"
  ).run(hash)
  db.prepare("DELETE FROM app_settings WHERE key = 'owner_setup_required'").run()
  const adminId = db.prepare("SELECT id FROM users WHERE username = 'admin'").get().id
  const deps = wireLedger(platform)
  const api = createLedgerApi(deps)
  const login = await api.auth.login({ username: 'admin', password: 'OwnerPass123!' })
  assert.equal(login.ok, true)
  return { platform, db, deps, api, token: login.token, adminId }
}

test('H-04: the last active administrator cannot be demoted or deactivated', async () => {
  const { platform, api, token, adminId, db } = await setupApi()
  try {
    const demote = await api.users.updateRole({ token, userId: adminId, role: 'viewer' })
    assert.equal(demote.ok, false, 'demoting the only admin must be rejected')
    const deactivate = await api.users.setActive({ token, userId: adminId, isActive: false })
    assert.equal(deactivate.ok, false, 'deactivating the only admin must be rejected')

    const stillAdmin = db.prepare('SELECT role, is_active FROM users WHERE id = ?').get(adminId)
    assert.equal(stillAdmin.role, 'administrator')
    assert.equal(stillAdmin.is_active, 1)

    // With a second admin, demoting the first is allowed.
    const second = await api.auth.registerUser({
      token,
      fullName: 'Second Admin',
      username: 'admin2',
      password: 'OwnerPass456!',
      role: 'administrator'
    })
    assert.equal(second.ok, true)
    const okDemote = await api.users.updateRole({ token, userId: adminId, role: 'manager' })
    assert.equal(okDemote.ok, true)
  } finally {
    cleanDir(platform.getUserDataPath())
  }
})

test('H-12: user management responses never expose password_hash', async () => {
  const { platform, api, token, adminId } = await setupApi()
  try {
    const created = await api.auth.registerUser({
      token,
      fullName: 'Manager',
      username: 'manager1',
      password: 'ManagerPass1!',
      role: 'manager'
    })
    assert.equal(created.ok, true)
    assert.equal('password_hash' in created.user, false)

    const roleRes = await api.users.updateRole({ token, userId: adminId, role: 'administrator' })
    assert.equal('password_hash' in roleRes.user, false)

    const activeRes = await api.users.setActive({ token, userId: adminId, isActive: true })
    assert.equal('password_hash' in activeRes.user, false)
  } finally {
    cleanDir(platform.getUserDataPath())
  }
})

test('M-10: users can read and change only their own filter presets', async () => {
  const { platform, api, token } = await setupApi()
  try {
    const adminPreset = await api.presets.save({
      token,
      name: 'Admin Preset',
      filters: { type: 'income' }
    })
    assert.equal(adminPreset.ok, true)

    const created = await api.auth.registerUser({
      token,
      fullName: 'Viewer',
      username: 'viewer1',
      password: 'ViewerPass1!',
      role: 'viewer'
    })
    assert.equal(created.ok, true)
    const viewerLogin = await api.auth.login({ username: 'viewer1', password: 'ViewerPass1!' })
    assert.equal(viewerLogin.ok, true)
    const viewerToken = viewerLogin.token

    const viewerPresets = await api.presets.list({ token: viewerToken })
    assert.equal(viewerPresets.ok, true)
    assert.equal(viewerPresets.presets.length, 0, 'viewer must not see admin presets')

    const hijackSave = await api.presets.save({
      token: viewerToken,
      id: adminPreset.preset.id,
      name: 'Hijacked',
      filters: { type: 'expense' }
    })
    assert.equal(hijackSave.ok, false, 'viewer must not modify another user preset')

    const hijackDelete = await api.presets.delete({ token: viewerToken, id: adminPreset.preset.id })
    assert.equal(hijackDelete.ok, false, 'viewer must not delete another user preset')

    const adminPresets = await api.presets.list({ token })
    assert.equal(adminPresets.presets[0].name, 'Admin Preset')
  } finally {
    cleanDir(platform.getUserDataPath())
  }
})
