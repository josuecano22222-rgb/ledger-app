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
      db.prepare('UPDATE users SET role = ? WHERE id = ?').run(role, id)
      return this.findById(id)
    },

    setActive(id, isActive) {
      db.prepare('UPDATE users SET is_active = ? WHERE id = ?').run(isActive ? 1 : 0, id)
      return this.findById(id)
    },

    updatePasswordHash(id, passwordHash) {
      db.prepare('UPDATE users SET password_hash = ? WHERE id = ?').run(passwordHash, id)
    },

    touchLastLogin(id) {
      db.prepare("UPDATE users SET last_login_at = datetime('now') WHERE id = ?").run(id)
    }
  }
}
