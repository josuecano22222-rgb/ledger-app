// Persistent, locally encrypted storage for "Remember credentials" on the login
// screen. Ciphertext lives in localStorage; the non-extractable AES-GCM key lives
// in IndexedDB so the app can decrypt on future launches without exposing a
// plain-text password (or a key stored next to the ciphertext).

const STORAGE_KEY = 'ledger_saved_credentials'
const DB_NAME = 'ledger-credential-key-store'
const STORE_NAME = 'keys'
const KEY_ID = 'credentials-aes-gcm-key'

function assertSupported() {
  if (!globalThis.crypto?.subtle || typeof indexedDB === 'undefined') {
    throw new Error('Secure credential storage is unavailable.')
  }
}

function openDb() {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(DB_NAME, 1)
    req.onupgradeneeded = () => {
      const db = req.result
      if (!db.objectStoreNames.contains(STORE_NAME)) db.createObjectStore(STORE_NAME)
    }
    req.onsuccess = () => resolve(req.result)
    req.onerror = () => reject(req.error)
  })
}

async function readKey() {
  const db = await openDb()
  try {
    return await new Promise((resolve, reject) => {
      const req = db.transaction(STORE_NAME, 'readonly').objectStore(STORE_NAME).get(KEY_ID)
      req.onsuccess = () => resolve(req.result ?? null)
      req.onerror = () => reject(req.error)
    })
  } finally {
    db.close()
  }
}

async function writeKey(key) {
  const db = await openDb()
  try {
    await new Promise((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, 'readwrite')
      tx.objectStore(STORE_NAME).put(key, KEY_ID)
      tx.oncomplete = () => resolve()
      tx.onerror = () => reject(tx.error)
      tx.onabort = () => reject(tx.error)
    })
  } finally {
    db.close()
  }
}

async function getOrCreateKey() {
  const existing = await readKey()
  if (existing) return existing
  const key = await globalThis.crypto.subtle.generateKey(
    { name: 'AES-GCM', length: 256 },
    false,
    ['encrypt', 'decrypt']
  )
  await writeKey(key)
  return key
}

function bytesToBase64(bytes) {
  let binary = ''
  const chunk = 0x8000
  for (let i = 0; i < bytes.length; i += chunk) {
    binary += String.fromCharCode(...bytes.subarray(i, i + chunk))
  }
  return btoa(binary)
}

function base64ToBytes(b64) {
  const binary = atob(b64)
  const bytes = new Uint8Array(binary.length)
  for (let i = 0; i < binary.length; i += 1) bytes[i] = binary.charCodeAt(i)
  return bytes
}

export async function saveCredentials(username, password) {
  assertSupported()
  const key = await getOrCreateKey()
  const iv = globalThis.crypto.getRandomValues(new Uint8Array(12))
  const payload = new TextEncoder().encode(
    JSON.stringify({
      username: String(username ?? ''),
      password: String(password ?? ''),
      savedAt: new Date().toISOString()
    })
  )
  const cipher = await globalThis.crypto.subtle.encrypt({ name: 'AES-GCM', iv }, key, payload)
  localStorage.setItem(
    STORAGE_KEY,
    JSON.stringify({ iv: bytesToBase64(iv), data: bytesToBase64(new Uint8Array(cipher)) })
  )
}

export async function loadSavedCredentials() {
  try {
    assertSupported()
    const raw = localStorage.getItem(STORAGE_KEY)
    if (!raw) return null
    const { iv, data } = JSON.parse(raw)
    if (!iv || !data) return null
    const key = await getOrCreateKey()
    const plain = await globalThis.crypto.subtle.decrypt(
      { name: 'AES-GCM', iv: base64ToBytes(iv) },
      key,
      base64ToBytes(data)
    )
    const parsed = JSON.parse(new TextDecoder().decode(plain))
    if (typeof parsed.username !== 'string' || typeof parsed.password !== 'string') return null
    return parsed
  } catch {
    // Missing key, corrupted ciphertext, or unavailable crypto: start clean.
    clearSavedCredentials()
    return null
  }
}

/**
 * Keep the stored password in sync after a forced or manual password change.
 * Only touches the saved entry when it belongs to the same username, so a
 * change on another account never overwrites what this device remembers.
 */
export async function syncSavedPassword(username, newPassword) {
  const saved = await loadSavedCredentials()
  if (!saved) return null
  if (saved.username.toLowerCase() !== String(username ?? '').toLowerCase()) return saved
  await saveCredentials(saved.username, newPassword)
  return { ...saved, password: String(newPassword ?? '') }
}

export function clearSavedCredentials() {
  try {
    localStorage.removeItem(STORAGE_KEY)
  } catch {
    // ignore storage errors
  }
}
