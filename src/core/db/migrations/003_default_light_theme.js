export const id = 3
export const name = 'default_light_theme'

// Light is now the default look. Flip the previously-seeded 'dark' default to
// 'light'. Users can still switch back to dark from Settings afterward.
export function up(db) {
  db.prepare("UPDATE app_settings SET value = 'light' WHERE key = 'theme' AND value = 'dark'").run()
}
