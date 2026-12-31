export function createSettingsRepository(db) {
  return {
    getAll() {
      const rows = db.prepare('SELECT key, value FROM app_settings').all()
      return Object.fromEntries(rows.map((r) => [r.key, r.value]))
    },

    get(key) {
      const row = db.prepare('SELECT value FROM app_settings WHERE key = ?').get(key)
      return row?.value ?? null
    },

    set(key, value) {
      db.prepare(
        `INSERT INTO app_settings (key, value, updated_at) VALUES (?, ?, datetime('now'))
         ON CONFLICT(key) DO UPDATE SET value = excluded.value, updated_at = datetime('now')`
      ).run(key, String(value))
    },

    setMany(entries) {
      const stmt = db.prepare(
        `INSERT INTO app_settings (key, value, updated_at) VALUES (?, ?, datetime('now'))
         ON CONFLICT(key) DO UPDATE SET value = excluded.value, updated_at = datetime('now')`
      )
      const tx = db.transaction((items) => {
        for (const [key, value] of Object.entries(items)) {
          stmt.run(key, String(value))
        }
      })
      tx(entries)
    }
  }
}

export function createFilterPresetsRepository(db) {
  return {
    listByUser(userId) {
      return db
        .prepare('SELECT * FROM filter_presets WHERE user_id = ? ORDER BY name ASC')
        .all(userId)
        .map((r) => ({ ...r, filters: JSON.parse(r.filters) }))
    },

    save({ userId, name, filters, id = null }) {
      if (id) {
        const result = db
          .prepare('UPDATE filter_presets SET name = ?, filters = ? WHERE id = ? AND user_id = ?')
          .run(name, JSON.stringify(filters), id, userId)
        if (!result.changes) return null
        return db
          .prepare('SELECT * FROM filter_presets WHERE id = ? AND user_id = ?')
          .get(id, userId)
      }
      const result = db
        .prepare('INSERT INTO filter_presets (user_id, name, filters) VALUES (?, ?, ?)')
        .run(userId, name, JSON.stringify(filters))
      return db.prepare('SELECT * FROM filter_presets WHERE id = ?').get(result.lastInsertRowid)
    },

    delete(userId, id) {
      return db.prepare('DELETE FROM filter_presets WHERE id = ? AND user_id = ?').run(id, userId).changes > 0
    }
  }
}

export function createRecurringRepository(db) {
  return {
    list() {
      return db
        .prepare('SELECT * FROM recurring_transactions WHERE is_active = 1 ORDER BY next_date ASC')
        .all()
    },

    findById(id) {
      return db.prepare('SELECT * FROM recurring_transactions WHERE id = ?').get(id)
    },

    insert({ name, amount, type, notes, colorLabel, frequency, nextDate, createdBy }) {
      const result = db
        .prepare(
          `INSERT INTO recurring_transactions (name, amount, type, notes, color_label, frequency, next_date, created_by)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?)`
        )
        .run(name, amount, type, notes ?? '', colorLabel ?? null, frequency, nextDate, createdBy ?? null)
      return this.findById(result.lastInsertRowid)
    },

    update(id, fields) {
      const current = this.findById(id)
      if (!current) return null
      db.prepare(
        `UPDATE recurring_transactions SET name = ?, amount = ?, type = ?, notes = ?, color_label = ?,
         frequency = ?, next_date = ?, is_active = ? WHERE id = ?`
      ).run(
        fields.name ?? current.name,
        fields.amount ?? current.amount,
        fields.type ?? current.type,
        fields.notes ?? current.notes,
        fields.colorLabel ?? fields.color_label ?? current.color_label,
        fields.frequency ?? current.frequency,
        fields.nextDate ?? fields.next_date ?? current.next_date,
        fields.isActive ?? fields.is_active ?? current.is_active,
        id
      )
      return this.findById(id)
    },

    softDelete(id) {
      db.prepare('UPDATE recurring_transactions SET is_active = 0 WHERE id = ?').run(id)
    },

    dueToday() {
      return db
        .prepare(
          `SELECT * FROM recurring_transactions WHERE is_active = 1 AND next_date <= date('now')`
        )
        .all()
    }
  }
}
