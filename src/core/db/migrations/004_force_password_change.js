export const id = 4
export const name = 'force_password_change'

// Accounts that still rely on a default/known password must change it before
// they can reach any data. The flag is cleared by the auth service once a new
// password is set.
export function up(db) {
  db.exec('ALTER TABLE users ADD COLUMN must_change_password INTEGER NOT NULL DEFAULT 0;')
}
