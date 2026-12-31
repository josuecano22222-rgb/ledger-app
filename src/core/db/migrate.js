import * as m001 from './migrations/001_initial_schema.js'
import * as m002 from './migrations/002_extended_features.js'
import * as m003 from './migrations/003_default_light_theme.js'

const MIGRATIONS = [m001, m002, m003]

export function runMigrations(db) {
  db.exec(`
    CREATE TABLE IF NOT EXISTS migrations (
      id         INTEGER PRIMARY KEY,
      name       TEXT NOT NULL,
      applied_at TEXT NOT NULL DEFAULT (datetime('now'))
    );
  `)

  const applied = new Set(db.prepare('SELECT id FROM migrations').all().map((r) => r.id))

  for (const migration of MIGRATIONS) {
    if (applied.has(migration.id)) continue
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
