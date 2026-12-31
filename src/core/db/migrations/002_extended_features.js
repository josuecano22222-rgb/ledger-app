export const id = 2
export const name = 'extended_features'

export function up(db) {
  db.exec(`
    CREATE TABLE IF NOT EXISTS app_settings (
      key        TEXT PRIMARY KEY,
      value      TEXT NOT NULL,
      updated_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS recurring_transactions (
      id          INTEGER PRIMARY KEY AUTOINCREMENT,
      name        TEXT NOT NULL,
      amount      REAL NOT NULL,
      type        TEXT NOT NULL CHECK (type IN ('income','expense')),
      notes       TEXT DEFAULT '',
      color_label TEXT,
      frequency   TEXT NOT NULL CHECK (frequency IN ('daily','weekly','monthly','quarterly','yearly')),
      next_date   TEXT NOT NULL,
      is_active   INTEGER NOT NULL DEFAULT 1,
      created_by  INTEGER REFERENCES users(id),
      created_at  TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS filter_presets (
      id         INTEGER PRIMARY KEY AUTOINCREMENT,
      user_id    INTEGER NOT NULL REFERENCES users(id),
      name       TEXT NOT NULL,
      filters    TEXT NOT NULL,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE INDEX IF NOT EXISTS idx_recurring_next ON recurring_transactions(next_date, is_active);
    CREATE INDEX IF NOT EXISTS idx_filter_presets_user ON filter_presets(user_id);
  `)

  const defaults = {
    company_name: 'Ledger Corp',
    company_logo: '',
    currency: 'USD',
    fiscal_year_start: '01-01',
    theme: 'light',
    backup_schedule: 'weekly',
    session_timeout_hours: '12',
    locale: 'en'
  }

  const insert = db.prepare(
    'INSERT OR IGNORE INTO app_settings (key, value) VALUES (?, ?)'
  )
  for (const [key, value] of Object.entries(defaults)) {
    insert.run(key, value)
  }
}
