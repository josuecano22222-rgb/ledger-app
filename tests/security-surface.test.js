import test from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import { buildDataQualityReport } from '../src/shared/data-quality.js'
import { inMemoryDb, insertTransaction } from './helpers.js'

const read = (p) => fs.readFileSync(new URL(`../${p}`, import.meta.url), 'utf8')
const readJson = (p) => JSON.parse(read(p))

test('H-05: no default password is advertised anywhere, and the saved-password warning exists in all locales', () => {
  for (const loc of ['en', 'fr', 'ar']) {
    const locale = readJson(`src/renderer/src/i18n/locales/${loc}.json`)
    assert.equal(locale.auth.firstRunHint, undefined, `${loc}: login hint must be removed`)
    assert.ok(locale.auth.savedCredentialsWarning, `${loc}: saved-password warning is required`)
    assert.ok(locale.auth.setupTitle, `${loc}: first-run setup screen text is required`)
    assert.ok(locale.auth.changeRequiredTitle, `${loc}: forced password change text is required`)
    const serialized = JSON.stringify(locale)
    assert.equal(serialized.includes('admin123'), false, `${loc}: must not mention the old default password`)
  }

  const loginPage = read('src/renderer/src/features/auth/LoginPage.jsx')
  assert.equal(loginPage.includes('firstRunHint'), false)
  assert.ok(loginPage.includes('setupOwner'), 'login page must call the owner setup endpoint')
  assert.ok(loginPage.includes('completePasswordChange'), 'login page must support the forced change')

  const connection = read('src/core/db/connection.js')
  assert.equal(/console\.log\([^)]*admin123/.test(connection), false, 'no default password in console output')
  assert.equal(/const defaultPassword = 'admin123'/.test(connection), false)

  for (const doc of ['README.md', 'docs/user-guide.md', 'docs/database.md']) {
    const content = read(doc)
    assert.equal(content.includes('admin123'), false, `${doc} must not advertise the old default password`)
  }
})

test('H-10: data-quality report lists invalid stored dates without changing them', () => {
  const db = inMemoryDb()
  try {
    insertTransaction(db, { name: 'Ok', amount: 10, txDate: '2026-12-01' })
    db.prepare('INSERT INTO transactions (name, amount, type, tx_date) VALUES (?, ?, ?, ?)').run(
      'Legacy import',
      10,
      'expense',
      '01/12/2026'
    )
    db.prepare('INSERT INTO transactions (name, amount, type, tx_date) VALUES (?, ?, ?, ?)').run(
      'Broken amount',
      12.345,
      'expense',
      '2026-12-02'
    )

    const report = buildDataQualityReport(db)
    assert.equal(report.checked, 3)
    assert.equal(report.invalidDates.length, 1)
    assert.equal(report.invalidDates[0].txDate, '01/12/2026')
    assert.equal(report.suspiciousAmounts.length, 1)
    assert.equal(report.suspiciousAmounts[0].reason, 'sub_cent')

    // Read-only: nothing was rewritten.
    const stored = db.prepare("SELECT tx_date FROM transactions WHERE name = 'Legacy import'").get()
    assert.equal(stored.tx_date, '01/12/2026')
  } finally {
    db.close()
  }
})
