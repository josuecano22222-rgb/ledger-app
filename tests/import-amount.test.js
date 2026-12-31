import test from 'node:test'
import assert from 'node:assert/strict'
import { createImportExportService } from '../src/core/services/import-export-service.js'

function makeService(csvText) {
  return createImportExportService({
    txRepo: { findMatching: () => null },
    auditRepo: { record() {} },
    usersRepo: { listAll: () => [] },
    platform: {
      name: 'electron',
      fs: {
        extname: () => '.csv',
        basename: () => 'import.csv',
        readFileSync: () => csvText
      }
    }
  })
}

const MAPPING = { name: 0, amount: 1, type: 2, txDate: 3 }
const user = { id: 1, role: 'administrator' }

function previewFor(amount) {
  const csv = `name,amount,type,txDate\n"Test","${amount}",expense,2026-12-01\n`
  return makeService(csv).previewImport(user, { filePath: 'import.csv', mapping: MAPPING }).previewRows[0]
}

test('H-02: strict amount parsing handles decimal commas, thousands, parentheses, Arabic digits', () => {
  const inputs = [
    ['12,50', 12.5],
    ['1.234,56', 1234.56],
    ['1,234.56', 1234.56],
    ['1,234', 1234],
    ['$ 1 234,56', 1234.56],
    ['١٢٫٥٠', 12.5],
    ['(100)', -100]
  ]
  for (const [input, expected] of inputs) {
    const row = previewFor(input)
    assert.equal(
      row.data.amount,
      expected,
      `parsing "${input}" should give ${expected}, got ${row.data.amount} (status ${row.status}, errors ${row.errors.join('; ')})`
    )
    if (expected < 0) assert.equal(row.status, 'error', 'negative amount in amount column must be rejected')
  }

  for (const bad of ['12abc', '', '1,2,3', '1.2.3', 'abc']) {
    const row = previewFor(bad)
    assert.equal(row.status, 'error', `"${bad}" must be rejected`)
  }
})
