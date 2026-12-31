import { PERMISSIONS, roleHasPermission } from '../../shared/permissions.js'
import { isValidIsoDate } from '../../shared/date-validation.js'
import { ValidationError } from './transactions-service.js'
import { advanceRecurringDate } from '../db/repositories/transactions-repository.js'

export function createSettingsService({ settingsRepo, auditRepo }) {
  function get(user) {
    return settingsRepo.getAll()
  }

  function update(user, entries) {
    if (!roleHasPermission(user.role, PERMISSIONS.SETTINGS_MANAGE)) {
      throw new PermissionError('Only administrators can change settings.')
    }
    const allowed = [
      'company_name',
      'company_logo',
      'currency',
      'fiscal_year_start',
      'theme',
      'backup_schedule',
      'session_timeout_hours',
      'locale'
    ]
    const filtered = {}
    for (const key of allowed) {
      if (entries[key] !== undefined) filtered[key] = entries[key]
    }
    settingsRepo.setMany(filtered)
    auditRepo.record({
      userId: user.id,
      action: 'settings_updated',
      entityType: 'settings',
      entityId: null,
      newValue: filtered
    })
    return settingsRepo.getAll()
  }

  return { get, update }
}

export function createRecurringService({ recurringRepo, txRepo, auditRepo }) {
  function list(user) {
    if (!roleHasPermission(user.role, PERMISSIONS.TRANSACTIONS_VIEW)) {
      throw new PermissionError('Not authorized.')
    }
    return recurringRepo.list()
  }

  function assertRecurringInput(input) {
    if (!isValidIsoDate(input?.nextDate)) {
      throw new ValidationError('A valid start date (YYYY-MM-DD) is required.')
    }
    const amount = Number(input?.amount)
    if (!Number.isFinite(amount) || amount < 0) {
      throw new ValidationError('A valid amount is required.')
    }
  }

  function create(user, input) {
    if (!roleHasPermission(user.role, PERMISSIONS.TRANSACTIONS_CREATE)) {
      throw new PermissionError('Not authorized.')
    }
    assertRecurringInput(input)
    const item = recurringRepo.insert({ ...input, createdBy: user.id })
    auditRepo.record({
      userId: user.id,
      action: 'recurring_created',
      entityType: 'recurring',
      entityId: item.id,
      newValue: item
    })
    return item
  }

  function update(user, id, input) {
    if (!roleHasPermission(user.role, PERMISSIONS.TRANSACTIONS_EDIT)) {
      throw new PermissionError('Not authorized.')
    }
    if (input?.nextDate !== undefined) assertRecurringInput({ ...input, amount: input.amount ?? 0 })
    const before = recurringRepo.findById(id)
    const after = recurringRepo.update(id, input)
    auditRepo.record({
      userId: user.id,
      action: 'recurring_updated',
      entityType: 'recurring',
      entityId: id,
      oldValue: before,
      newValue: after
    })
    return after
  }

  function remove(user, id) {
    if (!roleHasPermission(user.role, PERMISSIONS.TRANSACTIONS_DELETE)) {
      throw new PermissionError('Not authorized.')
    }
    recurringRepo.softDelete(id)
    auditRepo.record({
      userId: user.id,
      action: 'recurring_deleted',
      entityType: 'recurring',
      entityId: id
    })
    return { ok: true }
  }

  function processDue(user) {
    if (!roleHasPermission(user.role, PERMISSIONS.TRANSACTIONS_CREATE)) {
      return { created: 0 }
    }
    const due = recurringRepo.dueToday()
    let created = 0
    for (const item of due) {
      txRepo.insert({
        name: item.name,
        amount: item.amount,
        type: item.type,
        txDate: item.next_date,
        notes: `[Recurring] ${item.notes || ''}`.trim(),
        colorLabel: item.color_label,
        createdBy: user.id
      })
      const nextDate = advanceRecurringDate(item.next_date, item.frequency)
      recurringRepo.update(item.id, { nextDate })
      created++
    }
    return { created }
  }

  return { list, create, update, remove, processDue }
}

export function createNotificationsService({ txRepo }) {
  function list(user) {
    const items = []
    const summary = txRepo.summary()
    const balance = summary.total_income - summary.total_expense

    if (balance < 0) {
      items.push({
        id: 'neg-balance',
        type: 'danger',
        titleKey: 'notifications.negBalance.title',
        messageKey: 'notifications.negBalance.message',
        params: { amount: balance },
        currency: ['amount'],
        createdAt: new Date().toISOString()
      })
    }

    const large = txRepo.findLargeTransactions(500)
    for (const tx of large.slice(0, 3)) {
      items.push({
        id: `large-${tx.id}`,
        type: 'warning',
        titleKey: 'notifications.large.title',
        messageKey: 'notifications.large.message',
        params: { name: tx.name, amount: tx.amount, date: tx.tx_date },
        currency: ['amount'],
        createdAt: tx.created_at
      })
    }

    const duplicates = txRepo.findDuplicates()
    if (duplicates.length > 0) {
      items.push({
        id: 'duplicates',
        type: 'info',
        titleKey: 'notifications.duplicates.title',
        messageKey: 'notifications.duplicates.message',
        params: { count: duplicates.length },
        createdAt: new Date().toISOString()
      })
    }

    const monthCount = summary.periodCounts?.this_month ?? 0
    if (monthCount > 0) {
      items.push({
        id: 'monthly-summary',
        type: 'info',
        titleKey: 'notifications.monthly.title',
        messageKey: 'notifications.monthly.message',
        params: { count: monthCount, expense: summary.total_expense },
        currency: ['expense'],
        createdAt: new Date().toISOString()
      })
    }

    return items
  }

  return { list }
}

export class PermissionError extends Error {}
