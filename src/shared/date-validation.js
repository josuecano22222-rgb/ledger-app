/** Strict ISO calendar-date validation: YYYY-MM-DD and a real calendar day. */
export function isValidIsoDate(value) {
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return false
  const [year, month, day] = value.split('-').map(Number)
  if (month < 1 || month > 12 || day < 1 || day > 31) return false
  const d = new Date(Date.UTC(year, month - 1, day))
  return (
    d.getUTCFullYear() === year &&
    d.getUTCMonth() === month - 1 &&
    d.getUTCDate() === day
  )
}

/** Rows with stored dates that are not valid YYYY-MM-DD calendar dates (read-only audit). */
export function findInvalidStoredDates(db) {
  const rows = db.prepare('SELECT id, tx_date, name, amount FROM transactions ORDER BY id ASC').all()
  return rows.filter((r) => !isValidIsoDate(r.tx_date))
}
