import * as m001 from './migrations/001_initial_schema.js'
import * as m002 from './migrations/002_extended_features.js'
import * as m003 from './migrations/003_default_light_theme.js'
import * as m004 from './migrations/004_force_password_change.js'

const MIGRATIONS = [m001, m002, m003, m004]

export function pendingMigrations(db) {
  db.exec(`
    CREATE TABLE IF NOT EXISTS migrations (
      id         INTEGER PRIMARY KEY,
      name       TEXT NOT NULL,
      applied_at TEXT NOT NULL DEFAULT (datetime('now'))
    );
  `)
  const applied = new Set(db.prepare('SELECT id FROM migrations').all().map((r) => r.id))
  return MIGRATIONS.filter((m) => !applied.has(m.id))
}

export function runMigrations(db, { onBeforeMigrate } = {}) {
  const pending = pendingMigrations(db)
  if (pending.length && typeof onBeforeMigrate === 'function') {
    onBeforeMigrate({ pending: pending.map((m) => ({ id: m.id, name: m.name })) })
  }

  for (const migration of pending) {
    const run = db.transaction(() => {
      migration.up(db)
      db.prepare('INSERT INTO migrations (id, name) VALUES (?, ?)').run(
        migration.id,
        migration.name
      )
    })
    run()
    console.log(`[db] applied migration ${migration.id}: ${migration.name}`)
  }
}

export const MIGRATION_COUNT = MIGRATIONS.length
