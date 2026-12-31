// Repository layer: thin wrappers around SQL. No business rules here —
// that belongs in services. Repositories only know how to read/write rows.

export function createUsersRepository(db) {
  return {
    findByUsername(username) {
      return db.prepare('SELECT * FROM users WHERE username = ?').get(username)
    },

    findById(id) {
      return db.prepare('SELECT * FROM users WHERE id = ?').get(id)
    },

    listAll() {
      return db
        .prepare(
          'SELECT id, full_name, username, role, is_active, created_at, last_login_at FROM users ORDER BY created_at ASC'
        )
        .all()
    },

    insert({ fullName, username, passwordHash, role }) {
      const result = db
        .prepare(
          'INSERT INTO users (full_name, username, password_hash, role) VALUES (?, ?, ?, ?)'
        )
        .run(fullName, username, passwordHash, role)
      return this.findById(result.lastInsertRowid)
    },

    updateRole(id, role) {
      // Refuse to remove the last active administrator (atomic check + update).
      const result = db
        .prepare(
          `UPDATE users SET role = ?
           WHERE id = ? AND NOT (
             role = 'administrator' AND is_active = 1 AND ? != 'administrator'
             AND (SELECT COUNT(*) FROM users WHERE role = 'administrator' AND is_active = 1) <= 1
           )`
        )
        .run(role, id, role)
      return { changes: result.changes, user: result.changes ? this.findById(id) : null }
    },

    setActive(id, isActive) {
      const active = isActive ? 1 : 0
      const result = db
        .prepare(
          `UPDATE users SET is_active = ?
           WHERE id = ? AND NOT (
             role = 'administrator' AND is_active = 1 AND ? = 0
             AND (SELECT COUNT(*) FROM users WHERE role = 'administrator' AND is_active = 1) <= 1
           )`
        )
        .run(active, id, active)
      return { changes: result.changes, user: result.changes ? this.findById(id) : null }
    },

    updatePasswordHash(id, passwordHash) {
      db.prepare('UPDATE users SET password_hash = ? WHERE id = ?').run(passwordHash, id)
    },

    touchLastLogin(id) {
      db.prepare("UPDATE users SET last_login_at = datetime('now') WHERE id = ?").run(id)
    }
  }
}
