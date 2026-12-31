import test from 'node:test'
import assert from 'node:assert/strict'
import 'fake-indexeddb/auto'
import {
  saveCredentials,
  loadSavedCredentials,
  syncSavedPassword,
  clearSavedCredentials
} from '../src/renderer/src/lib/saved-credentials.js'

const store = new Map()
globalThis.localStorage = {
  getItem: (k) => store.get(k) ?? null,
  setItem: (k, v) => store.set(k, String(v)),
  removeItem: (k) => store.delete(k)
}

test('Saved credentials follow forced or manual password changes for the same username', async () => {
  clearSavedCredentials()
  await saveCredentials('admin', 'admin123')
  await syncSavedPassword('admin', 'NewOwnerPass123!')
  const updated = await loadSavedCredentials()
  assert.equal(updated.username, 'admin')
  assert.equal(updated.password, 'NewOwnerPass123!')

  // A password change for another account must not touch saved credentials.
  await syncSavedPassword('someoneelse', 'DifferentPass1!')
  assert.equal((await loadSavedCredentials()).password, 'NewOwnerPass123!')
  clearSavedCredentials()
})
