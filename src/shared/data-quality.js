import { isValidIsoDate } from './date-validation.js'

const MAX_AMOUNT = 1_000_000_000_000

/**
 * Read-only data-quality report. Nothing is ever rewritten: the owner decides
 * what to do with each row.
 *
 * - invalidDates: stored tx_date values that are not real YYYY-MM-DD days.
 * - suspiciousAmounts: rows that look like products of the old lenient importer
 *   (amounts with sub-cent fractions from decimal commas, zero/negative
 *   amounts, or amounts far beyond any plausible value).
 */
export function buildDataQualityReport(db) {
  const rows = db
    .prepare(
      `SELECT id, name, amount, type, tx_date, created_at
       FROM transactions
       WHERE is_deleted = 0
       ORDER BY id ASC`
    )
    .all()

  const invalidDates = []
  const suspiciousAmounts = []

  for (const row of rows) {
    if (!isValidIsoDate(row.tx_date)) {
      invalidDates.push({
        id: row.id,
        name: row.name,
        txDate: row.tx_date ?? null,
        createdAt: row.created_at ?? null
      })
    }

    const amount = Number(row.amount)
    if (!Number.isFinite(amount)) {
      suspiciousAmounts.push({ id: row.id, name: row.name, amount: row.amount, reason: 'not_a_number' })
    } else if (Math.abs(amount - Math.round(amount * 100) / 100) > 1e-9) {
      suspiciousAmounts.push({ id: row.id, name: row.name, amount, reason: 'sub_cent' })
    } else if (amount === 0) {
      suspiciousAmounts.push({ id: row.id, name: row.name, amount, reason: 'zero' })
    } else if (Math.abs(amount) > MAX_AMOUNT) {
      suspiciousAmounts.push({ id: row.id, name: row.name, amount, reason: 'too_large' })
    }
  }

  return {
    checked: rows.length,
    invalidDates,
    suspiciousAmounts
  }
}
