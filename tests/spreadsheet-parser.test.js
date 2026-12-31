import test from 'node:test'
import assert from 'node:assert/strict'
import fs from 'fs'
import { buildLedgerWorkbook, parseExcelBuffer } from '../src/shared/excel-workbook.js'

test('H-13: patched spreadsheet parser is used (no xlsx@0.18.5) and round-trips a workbook', async () => {
  const pkg = JSON.parse(fs.readFileSync(new URL('../package.json', import.meta.url), 'utf8'))
  assert.equal(pkg.dependencies.xlsx, undefined, 'vulnerable xlsx@0.18.5 must be removed')
  assert.ok(pkg.dependencies['@e965/xlsx'], 'patched SheetJS 0.20.3 package must be declared')

  const fields = ['name', 'amount', 'type', 'txDate']
  const rows = [{ name: 'Alice', amount: 12.5, type: 'income', txDate: '2026-12-01' }]
  const buffer = await buildLedgerWorkbook({
    title: 'Ledger Test',
    sheetTitle: 'Transactions',
    rows,
    fields,
    locale: 'en'
  })
  const parsed = parseExcelBuffer(buffer)
  assert.ok(parsed.columns.includes('Name / Person'))
  assert.ok(parsed.rows.some((r) => r[0] === 'Alice' && r[1] === '12.5'))
})
