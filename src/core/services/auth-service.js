import bcrypt from 'bcryptjs'
import { randomToken } from '../util/random-token.js'
import { ROLES } from '../../shared/permissions.js'

const SESSION_TTL_HOURS = 12

export function createAuthService({ usersRepo, auditRepo, db }) {
  function login(username, password) {
    const user = usersRepo.findByUsername(username)
    if (!user || !user.is_active) {
      return { ok: false, error: 'Invalid username or password.' }
    }

    const valid = bcrypt.compareSync(password, user.password_hash)
    if (!valid) {
      auditRepo.record({
        userId: user.id,
        action: 'login_failed',
        entityType: 'user',
        entityId: user.id
      })
      return { ok: false, error: 'Invalid username or password.' }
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

  function getUserForToken(token) {
    if (!token) return null
    const session = db
      .prepare("SELECT * FROM sessions WHERE token = ? AND expires_at > datetime('now')")
      .get(token)
    if (!session) return null
    const user = usersRepo.findById(session.user_id)
    if (!user || !user.is_active) return null
    return sanitizeUser(user)
  }

  function changePassword(userId, currentPassword, newPassword) {
    const user = usersRepo.findById(userId)
    if (!user) return { ok: false, error: 'User not found.' }

    const valid = bcrypt.compareSync(currentPassword, user.password_hash)
    if (!valid) return { ok: false, error: 'Current password is incorrect.' }

    if (!newPassword || newPassword.length < 8) {
      return { ok: false, error: 'New password must be at least 8 characters.' }
    }

    const hash = bcrypt.hashSync(newPassword, 10)
    usersRepo.updatePasswordHash(userId, hash)
    auditRepo.record({ userId, action: 'password_changed', entityType: 'user', entityId: userId })
    return { ok: true }
  }

  function registerUser(actingUser, { fullName, username, password, role }) {
    if (actingUser.role !== ROLES.ADMINISTRATOR) {
      return { ok: false, error: 'Only an administrator can create users.' }
    }
    if (usersRepo.findByUsername(username)) {
      return { ok: false, error: 'That username is already taken.' }
    }
    if (!password || password.length < 8) {
      return { ok: false, error: 'Password must be at least 8 characters.' }
    }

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

  return { login, logout, getUserForToken, changePassword, registerUser }
}

function sanitizeUser(user) {
  return {
    id: user.id,
    fullName: user.full_name,
    username: user.username,
    role: user.role,
    isActive: !!user.is_active,
    lastLoginAt: user.last_login_at
  }
}
