import { differenceInCalendarDays, parseISO } from 'date-fns'
import { PERMISSIONS, roleHasPermission } from '../../shared/permissions.js'
import { MAX_AMOUNT } from '../../shared/amount-limits.js'
import { resolveChartDateRange } from '../../shared/chart-date-range.js'
import { buildDailyTotals, isoDate, MAX_DAILY_TOTALS_DAYS, weekRangeForDate } from '../../shared/daily-totals.js'
import { isValidIsoDate } from '../../shared/date-validation.js'

export function createTransactionsService({ txRepo, auditRepo }) {
  function assertPermission(user, permission) {
    if (!roleHasPermission(user.role, permission)) {
      throw new PermissionError(`Role '${user.role}' lacks permission '${permission}'.`)
    }
  }

  function list(user, options) {
    assertPermission(user, PERMISSIONS.TRANSACTIONS_VIEW)
    return txRepo.list(options)
  }

  function search(user, filters, options) {
    assertPermission(user, PERMISSIONS.TRANSACTIONS_VIEW)
    return txRepo.search(filters, options)
  }

  function get(user, id) {
    assertPermission(user, PERMISSIONS.TRANSACTIONS_VIEW)
    return txRepo.findById(id)
  }

  function create(user, input) {
    assertPermission(user, PERMISSIONS.TRANSACTIONS_CREATE)
    validateInput(input)

    const tx = txRepo.insert({ ...input, createdBy: user.id })
    auditRepo.record({
      userId: user.id,
      action: 'transaction_created',
      entityType: 'transaction',
      entityId: tx.id,
      newValue: tx
    })
    return tx
  }

  function update(user, id, input) {
    assertPermission(user, PERMISSIONS.TRANSACTIONS_EDIT)
    const before = txRepo.findById(id)
    if (!before) throw new NotFoundError('Transaction not found.')
    validateInput({ ...before, ...input }, { partial: true })

    const after = txRepo.update(id, input)
    auditRepo.record({
      userId: user.id,
      action: 'transaction_updated',
      entityType: 'transaction',
      entityId: id,
      oldValue: before,
      newValue: after
    })
    return after
  }

  function remove(user, id) {
    assertPermission(user, PERMISSIONS.TRANSACTIONS_DELETE)
    const before = txRepo.findById(id)
    if (!before) throw new NotFoundError('Transaction not found.')

    txRepo.softDelete(id)
    auditRepo.record({
      userId: user.id,
      action: 'transaction_deleted',
      entityType: 'transaction',
      entityId: id,
      oldValue: before
    })
    return { ok: true }
  }

  function bulkRemove(user, ids = []) {
    assertPermission(user, PERMISSIONS.TRANSACTIONS_DELETE)
    const uniqueIds = [...new Set(ids.map((id) => parseInt(id, 10)).filter((id) => !Number.isNaN(id)))]
    if (uniqueIds.length === 0) return { deleted: 0 }

    const deleted = []
    for (const id of uniqueIds) {
      const before = txRepo.findById(id)
      if (!before) continue
      deleted.push(before)
    }

    const count = txRepo.softDeleteMany(uniqueIds)
    auditRepo.record({
      userId: user.id,
      action: 'transactions_bulk_deleted',
      entityType: 'transaction',
      entityId: null,
      oldValue: { ids: uniqueIds, count }
    })
    return { deleted: count, ids: uniqueIds }
  }

  function dashboardSummary(user) {
    assertPermission(user, PERMISSIONS.TRANSACTIONS_VIEW)
    const summary = txRepo.summary()
    return {
      totalIncome: summary.total_income,
      totalExpense: summary.total_expense,
      balance: summary.total_income - summary.total_expense,
      transactionCount: summary.tx_count,
      highestExpense: summary.highestExpense ?? null,
      highestIncome: summary.highestIncome ?? null,
      todayCount: summary.periodCounts?.today ?? 0,
      weekCount: summary.periodCounts?.this_week ?? 0,
      monthCount: summary.periodCounts?.this_month ?? 0,
      yearCount: summary.periodCounts?.this_year ?? 0,
      avgDailySpending: summary.avgDaily,
      avgMonthlySpending: summary.avgMonthly,
      frequentNames: summary.frequentNames,
      recent: txRepo.recent(8)
    }
  }

  function dashboardCharts(user, { datePreset, dateFrom, dateTo } = {}) {
    assertPermission(user, PERMISSIONS.TRANSACTIONS_VIEW)
    const range = resolveChartDateRange({ datePreset, dateFrom, dateTo })
    const opts = range ? { from: range.from, to: range.to } : {}
    return {
      range,
      monthlyTrend: txRepo.monthlyTrend(opts),
      dailyTrend: txRepo.dailyTrend(opts),
      weeklyTrend: txRepo.weeklyTrend(opts),
      yearlyTrend: txRepo.yearlyTrend(opts),
      balanceOverTime: txRepo.balanceOverTime(opts),
      topCategories: txRepo.topCategories(8, opts),
      topIncomeSources: txRepo.topIncomeSources(8, opts),
      largestTransactions: txRepo.largestTransactions(10, opts),
      distribution: txRepo.distributionByType(opts)
    }
  }

  function personTotals(user, { datePreset, dateFrom, dateTo, sortBy = 'balance' } = {}) {
    assertPermission(user, PERMISSIONS.TRANSACTIONS_VIEW)
    const range = resolveChartDateRange({ datePreset, dateFrom, dateTo })
    const opts = {
      from: range?.from,
      to: range?.to,
      sortBy
    }
    const rows = txRepo.totalsByPerson(opts)
    const summary = rows.reduce(
      (acc, row) => ({
        people: acc.people + 1,
        count: acc.count + row.count,
        income: acc.income + row.income,
        expense: acc.expense + row.expense,
        balance: acc.balance + row.balance
      }),
      { people: 0, count: 0, income: 0, expense: 0, balance: 0 }
    )
    return { rows, summary, range }
  }

  function dailyTotals(user, { from, to } = {}) {
    assertPermission(user, PERMISSIONS.TRANSACTIONS_VIEW)
    const range = from && to
      ? { from, to }
      : from
        ? weekRangeForDate(from)
        : to
          ? weekRangeForDate(to)
          : weekRangeForDate(isoDate())

    const span = differenceInCalendarDays(parseISO(range.to), parseISO(range.from))
    if (span < 0) throw new ValidationError('Start date must be on or before end date.')
    if (span + 1 > MAX_DAILY_TOTALS_DAYS) {
      throw new ValidationError('Date range cannot exceed 366 days.')
    }

    const dailyRows = txRepo.dailyTrend(range)
    return buildDailyTotals({ from: range.from, to: range.to, dailyRows })
  }

  return {
    list, search, get, create, update, remove, bulkRemove,
    dashboardSummary, dashboardCharts, personTotals, dailyTotals
  }
}

function validateInput(input, { partial = false } = {}) {
  if (!partial || input.name !== undefined) {
    if (!input.name || !String(input.name).trim()) {
      throw new ValidationError('Name is required.')
    }
  }
  if (!partial || input.amount !== undefined) {
    if (typeof input.amount !== 'number' || Number.isNaN(input.amount) || input.amount < 0) {
      throw new ValidationError('Amount cannot be negative.')
    }
    if (input.amount > MAX_AMOUNT) {
      throw new ValidationError('Amount exceeds the maximum allowed value.')
    }
  }
  if (!partial || input.type !== undefined) {
    if (!['income', 'expense'].includes(input.type)) {
      throw new ValidationError("Type must be 'income' or 'expense'.")
    }
  }
  if (!partial || input.txDate !== undefined || input.tx_date !== undefined) {
    const d = input.txDate ?? input.tx_date
    if (!isValidIsoDate(d)) {
      throw new ValidationError('A valid date is required.')
    }
  }
}

export class ValidationError extends Error {}
export class PermissionError extends Error {}
export class NotFoundError extends Error {}
