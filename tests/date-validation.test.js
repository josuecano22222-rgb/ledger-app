import test from 'node:test'
import assert from 'node:assert/strict'
import { createTransactionsService, ValidationError } from '../src/core/services/transactions-service.js'
import { inMemoryDb } from './helpers.js'

test('H-10: transactions service accepts only real YYYY-MM-DD dates', () => {
  const db = inMemoryDb()
  const svc = createTransactionsService({
    txRepo: {
      insert: (row) => ({ id: 1, ...row }),
      findById: () => null
    },
    auditRepo: { record() {} }
  })
  const user = { id: 1, role: 'administrator' }

  for (const bad of ['2026-02-30', '12/31/2026', '2026-13-01', '2026-1-1', 'not-a-date', '2026-04-31']) {
    assert.throws(
      () => svc.create(user, { name: 'X', amount: 10, type: 'expense', txDate: bad }),
      ValidationError,
      `date "${bad}" must be rejected`
    )
  }
  for (const good of ['2024-02-29', '2026-12-31', '2026-01-01']) {
    assert.doesNotThrow(() => svc.create(user, { name: 'X', amount: 10, type: 'expense', txDate: good }))
  }
  db.close()
})

test('H-10: recurring transactions accept only real YYYY-MM-DD start dates', async () => {
  const { createRecurringService } = await import('../src/core/services/settings-service.js')
  const inserted = []
  const svc = createRecurringService({
    recurringRepo: {
      insert: (row) => {
        inserted.push(row)
        return { id: 1, ...row }
      },
      list: () => [],
      update: () => ({})
    },
    txRepo: {},
    auditRepo: { record() {} }
  })
  const user = { id: 1, role: 'administrator' }

  assert.throws(
    () => svc.create(user, { name: 'Rent', amount: 100, type: 'expense', frequency: 'monthly', nextDate: '2026-02-31' }),
    ValidationError
  )
  assert.doesNotThrow(() =>
    svc.create(user, { name: 'Rent', amount: 100, type: 'expense', frequency: 'monthly', nextDate: '2026-03-01' })
  )
  assert.equal(inserted.length, 1)
})
