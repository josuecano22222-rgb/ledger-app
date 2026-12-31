import bcrypt from 'bcryptjs'
import { randomToken } from '../util/random-token.js'
import { ROLES } from '../../shared/permissions.js'
import { OWNER_SETUP_KEY } from '../db/connection.js'

const SESSION_TTL_HOURS = 12
const MIN_PASSWORD_LENGTH = 8
const OWNER_USERNAME = 'admin'
/** The pre-2.13.0 default. Never accepted as a login or as a new password. */
export const DEFAULT_PASSWORD = 'admin123'

export function createAuthService({ usersRepo, auditRepo, db }) {
  function isDefaultPassword(password) {
    return String(password ?? '').trim().toLowerCase() === DEFAULT_PASSWORD
  }

  function validateNewPassword(newPassword, confirmPassword) {
    if (!newPassword || String(newPassword).length < MIN_PASSWORD_LENGTH) {
      return { ok: false, error: `Password must be at least ${MIN_PASSWORD_LENGTH} characters.` }
    }
    if (isDefaultPassword(newPassword)) {
      return { ok: false, error: 'That password is not allowed. Choose a different one.' }
    }
    if (confirmPassword !== undefined && newPassword !== confirmPassword) {
      return { ok: false, error: 'The passwords do not match.' }
    }
    return { ok: true }
  }

  function setupRequired() {
    const row = db.prepare('SELECT value FROM app_settings WHERE key = ?').get(OWNER_SETUP_KEY)
    return row?.value === '1'
  }

  /** First run: the owner picks the password for the built-in "admin" account. */
  function setupOwner({ password, confirmPassword } = {}) {
    if (!setupRequired()) {
      return { ok: false, error: 'An owner account is already configured.' }
    }
    const validation = validateNewPassword(password, confirmPassword)
    if (!validation.ok) return validation

    const user = usersRepo.findByUsername(OWNER_USERNAME)
    if (!user) return { ok: false, error: 'Owner account is missing.' }

    const hash = bcrypt.hashSync(password, 10)
    usersRepo.updatePasswordHash(user.id, hash)
    db.prepare('UPDATE users SET must_change_password = 0 WHERE id = ?').run(user.id)
    db.prepare('DELETE FROM app_settings WHERE key = ?').run(OWNER_SETUP_KEY)
    db.prepare('DELETE FROM sessions WHERE user_id = ?').run(user.id)
    auditRepo.record({
      userId: user.id,
      action: 'owner_password_setup',
      entityType: 'user',
      entityId: user.id
    })
    return { ok: true }
  }

  function login(username, password) {
    const user = usersRepo.findByUsername(username)
    if (!user || !user.is_active) {
      return { ok: false, error: 'Invalid username or password.' }
    }

    const valid = bcrypt.compareSync(password ?? '', user.password_hash)
    if (!valid) {
      auditRepo.record({
        userId: user.id,
        action: 'login_failed',
        entityType: 'user',
        entityId: user.id
      })
      return { ok: false, error: 'Invalid username or password.' }
    }

    // Enforce in the service layer, not only in the UI: no session is issued
    // while the account still uses a default or an administrator-set password.
    if (user.must_change_password || isDefaultPassword(password)) {
      if (!user.must_change_password) {
        db.prepare('UPDATE users SET must_change_password = 1 WHERE id = ?').run(user.id)
      }
      auditRepo.record({
        userId: user.id,
        action: 'password_change_required',
        entityType: 'user',
        entityId: user.id
      })
      return {
        ok: false,
        requiresPasswordChange: true,
        username: user.username,
        error: 'You must choose a new password before signing in.'
      }
    }

    const token = randomToken(32)
    const expiresAt = new Date(Date.now() + SESSION_TTL_HOURS * 3600 * 1000).toISOString()

    db.prepare('INSERT INTO sessions (token, user_id, expires_at) VALUES (?, ?, ?)').run(
      token,
      user.id,
      expiresAt
    )

    usersRepo.touchLastLogin(user.id)
    auditRepo.record({ userId: user.id, action: 'login', entityType: 'user', entityId: user.id })

    return { ok: true, token, user: sanitizeUser(user) }
  }

  function logout(token) {
    db.prepare('DELETE FROM sessions WHERE token = ?').run(token)
    return { ok: true }
  }

  function parseExpiry(value) {
    if (value == null) return NaN
    if (typeof value === 'number') return value
    const text = String(value).trim()
    if (/^\d+$/.test(text)) return Number(text)
    // SQLite datetime('now') yields "YYYY-MM-DD HH:MM:SS" in UTC.
    const normalized = /^\d{4}-\d{2}-\d{2} \d{2}:\d{2}:\d{2}$/.test(text)
      ? `${text.replace(' ', 'T')}Z`
      : text
    return Date.parse(normalized)
  }

  function getUserForToken(token) {
    if (!token) return null
    const session = db.prepare('SELECT * FROM sessions WHERE token = ?').get(token)
    if (!session) return null

    const expiresAt = parseExpiry(session.expires_at)
    if (!Number.isFinite(expiresAt) || expiresAt <= Date.now()) {
      db.prepare('DELETE FROM sessions WHERE token = ?').run(token)
      return null
    }

    const user = usersRepo.findById(session.user_id)
    if (!user || !user.is_active) return null
    return sanitizeUser(user)
  }

  function revokeSessions(userId, keepToken = null) {
    if (keepToken) {
      db.prepare('DELETE FROM sessions WHERE user_id = ? AND token != ?').run(userId, keepToken)
    } else {
      db.prepare('DELETE FROM sessions WHERE user_id = ?').run(userId)
    }
  }

  function applyNewPassword(userId, newPassword, { keepToken = null, action } = {}) {
    const hash = bcrypt.hashSync(newPassword, 10)
    usersRepo.updatePasswordHash(userId, hash)
    db.prepare('UPDATE users SET must_change_password = 0 WHERE id = ?').run(userId)
    revokeSessions(userId, keepToken)
    auditRepo.record({ userId, action, entityType: 'user', entityId: userId })
  }

  /** Signed-in password change. Other sessions are revoked. */
  function changePassword(userId, currentPassword, newPassword, currentToken = null) {
    const user = usersRepo.findById(userId)
    if (!user) return { ok: false, error: 'User not found.' }

    const valid = bcrypt.compareSync(currentPassword ?? '', user.password_hash)
    if (!valid) return { ok: false, error: 'Current password is incorrect.' }

    const validation = validateNewPassword(newPassword)
    if (!validation.ok) return validation

    applyNewPassword(userId, newPassword, { keepToken: currentToken, action: 'password_changed' })
    return { ok: true }
  }

  /**
   * Forced change for accounts still using a known default: allowed without a
   * session, but only with the current (default) password.
   */
  function completePasswordChange({ username, currentPassword, newPassword, confirmPassword } = {}) {
    const user = usersRepo.findByUsername(username)
    if (!user || !user.is_active) return { ok: false, error: 'Invalid username or password.' }

    const valid = bcrypt.compareSync(currentPassword ?? '', user.password_hash)
    if (!valid) return { ok: false, error: 'Current password is incorrect.' }

    const validation = validateNewPassword(newPassword, confirmPassword)
    if (!validation.ok) return validation

    applyNewPassword(user.id, newPassword, { action: 'password_changed_forced' })
    return { ok: true, user: sanitizeUser(usersRepo.findById(user.id)) }
  }

  function registerUser(actingUser, { fullName, username, password, role }) {
    if (actingUser.role !== ROLES.ADMINISTRATOR) {
      return { ok: false, error: 'Only an administrator can create users.' }
    }
    if (usersRepo.findByUsername(username)) {
      return { ok: false, error: 'That username is already taken.' }
    }
    const validation = validateNewPassword(password)
    if (!validation.ok) return validation

    const hash = bcrypt.hashSync(password, 10)
    const user = usersRepo.insert({ fullName, username, passwordHash: hash, role })
    auditRepo.record({
      userId: actingUser.id,
      action: 'user_created',
      entityType: 'user',
      entityId: user.id,
      newValue: { username, role }
    })
    return { ok: true, user: sanitizeUser(user) }
  }

  return {
    login,
    logout,
    getUserForToken,
    changePassword,
    completePasswordChange,
    registerUser,
    setupOwner,
    setupRequired,
    revokeSessions
  }
}

function sanitizeUser(user) {
  return {
    id: user.id,
    fullName: user.full_name,
    username: user.username,
    role: user.role,
    isActive: !!user.is_active,
    lastLoginAt: user.last_login_at,
    mustChangePassword: !!user.must_change_password
  }
}
