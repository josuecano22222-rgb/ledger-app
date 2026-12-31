export function createAuditRepository(db) {
  return {
    record({ userId, action, entityType, entityId, oldValue, newValue }) {
      db.prepare(
        `INSERT INTO audit_log (user_id, action, entity_type, entity_id, old_value, new_value)
         VALUES (?, ?, ?, ?, ?, ?)`
      ).run(
        userId ?? null,
        action,
        entityType,
        entityId ?? null,
        oldValue ? JSON.stringify(oldValue) : null,
        newValue ? JSON.stringify(newValue) : null
      )
    },

    list({ limit = 200, entityType = null } = {}) {
      if (entityType) {
        return db
          .prepare(
            `SELECT a.*, u.full_name, u.username FROM audit_log a
             LEFT JOIN users u ON u.id = a.user_id
             WHERE a.entity_type = ?
             ORDER BY a.created_at DESC LIMIT ?`
          )
          .all(entityType, limit)
      }
      return db
        .prepare(
          `SELECT a.*, u.full_name, u.username FROM audit_log a
           LEFT JOIN users u ON u.id = a.user_id
           ORDER BY a.created_at DESC LIMIT ?`
        )
        .all(limit)
    }
  }
}
