import { format, subDays, subMonths } from 'date-fns'
import { PERMISSIONS, roleHasPermission } from '../../shared/permissions.js'
import { dateRangeForPreset } from '../../shared/date-range.js'
import {
  DEFAULT_LOCALE,
  REPORT_CSV_FIELDS,
  getTypeLabel,
  resolveLocale
} from '../../shared/export-i18n.js'
import {
  bufferToBase64,
  buildLedgerWorkbook,
  defaultExcelFilename,
  excelMime
} from '../../shared/excel-workbook.js'

export function createReportsService({ txRepo }) {
  function assertPermission(user) {
    if (!roleHasPermission(user.role, PERMISSIONS.REPORTS_VIEW)) {
      throw new PermissionError('You do not have permission to view reports.')
    }
  }

  function resolveRange(type, { from, to } = {}) {
    const today = format(new Date(), 'yyyy-MM-dd')
    switch (type) {
      case 'daily':
        return { from: today, to: today }
      case 'weekly':
        return dateRangeForPreset('this_week')
      case 'monthly':
        return dateRangeForPreset('this_month')
      case 'quarterly':
        return dateRangeForPreset('this_quarter')
      case 'yearly':
        return dateRangeForPreset('this_year')
      case 'custom':
        return { from: from || today, to: to || today }
      default:
        return { from: today, to: today }
    }
  }

  function generate(user, { type = 'monthly', from, to } = {}) {
    assertPermission(user)
    const range = from && to ? { from, to } : resolveRange(type, { from, to })
    const report = txRepo.reportForRange(range.from, range.to)
    const chartOpts = { from: range.from, to: range.to }

    let comparison = null
    if (type === 'weekly') {
      const prevFrom = format(subDays(new Date(range.from), 7), 'yyyy-MM-dd')
      const prevTo = format(subDays(new Date(range.to), 7), 'yyyy-MM-dd')
      comparison = txRepo.reportForRange(prevFrom, prevTo)
    } else if (type === 'monthly') {
      const prev = subMonths(new Date(range.from), 1)
      const prevFrom = format(new Date(prev.getFullYear(), prev.getMonth(), 1), 'yyyy-MM-dd')
      const prevTo = format(new Date(prev.getFullYear(), prev.getMonth() + 1, 0), 'yyyy-MM-dd')
      comparison = txRepo.reportForRange(prevFrom, prevTo)
    } else if (type === 'yearly') {
      const y = new Date(range.from).getFullYear() - 1
      comparison = txRepo.reportForRange(`${y}-01-01`, `${y}-12-31`)
    }

    const growthPct =
      comparison && comparison.totals.expense > 0
        ? ((report.totals.expense - comparison.totals.expense) / comparison.totals.expense) * 100
        : 0

    return {
      type,
      range,
      ...report,
      charts: {
        topCategories: txRepo.topCategories(8, chartOpts),
        topIncomeSources: txRepo.topIncomeSources(8, chartOpts),
        distribution: txRepo.distributionByType(chartOpts),
        balanceOverTime: txRepo.balanceOverTime(chartOpts),
        monthlyTrend: txRepo.monthlyTrend(chartOpts)
      },
      comparison: comparison
        ? {
            totals: comparison.totals,
            growthPct: Math.round(growthPct * 10) / 10
          }
        : null
    }
  }

  function statistics(user, { from, to } = {}) {
    assertPermission(user)
    const rangeOpts = from && to ? { from, to } : {}
    const stats = txRepo.statistics(rangeOpts)
    let summary
    if (from && to) {
      const report = txRepo.reportForRange(from, to)
      summary = {
        total_income: report.totals.income,
        total_expense: report.totals.expense,
        tx_count: report.totals.count
      }
    } else {
      summary = txRepo.summary()
    }
    return {
      ...stats,
      totalIncome: summary.total_income,
      totalExpense: summary.total_expense,
      balance: summary.total_income - summary.total_expense,
      avgExpense: summary.total_expense / Math.max(summary.tx_count, 1),
      savingsPct:
        summary.total_income > 0
          ? ((summary.total_income - summary.total_expense) / summary.total_income) * 100
          : 0,
      expenseRatio:
        summary.total_income > 0 ? (summary.total_expense / summary.total_income) * 100 : 0
    }
  }

  function insights(user) {
    assertPermission(user)
    const items = []
    const thisMonth = dateRangeForPreset('this_month')
    const lastMonth = dateRangeForPreset('last_month')
    const current = txRepo.reportForRange(thisMonth.from, thisMonth.to)
    const previous = txRepo.reportForRange(lastMonth.from, lastMonth.to)

    if (previous.totals.expense > 0) {
      const pct = ((current.totals.expense - previous.totals.expense) / previous.totals.expense) * 100
      const rounded = Math.round(Math.abs(pct))
      if (pct > 5) {
        items.push({ type: 'warning', key: 'insights.spentMore', params: { pct: rounded } })
      } else if (pct < -5) {
        items.push({ type: 'positive', key: 'insights.spendingDown', params: { pct: rounded } })
      }
    }

    const stats = txRepo.statistics()
    if (stats.highestExpenseMonth) {
      items.push({
        type: 'info',
        key: 'insights.highestMonth',
        params: { month: stats.highestExpenseMonth.month, amount: stats.highestExpenseMonth.total },
        currency: ['amount']
      })
    }

    const summary = txRepo.summary()
    if (summary.total_income - summary.total_expense < 0) {
      items.push({ type: 'danger', key: 'insights.negBalance', params: {} })
    }

    const food = txRepo.search({ name: 'food', nameOp: 'contains' }, { limit: 100 })
    const foodPrev = txRepo.search(
      { name: 'food', nameOp: 'contains', datePreset: 'last_month' },
      { limit: 100 }
    )
    const foodTotal = food.rows.reduce((s, t) => s + (t.type === 'expense' ? t.amount : 0), 0)
    const foodPrevTotal = foodPrev.rows.reduce((s, t) => s + (t.type === 'expense' ? t.amount : 0), 0)
    if (foodPrevTotal > 0 && foodTotal > foodPrevTotal * 1.1) {
      const inc = Math.round(((foodTotal - foodPrevTotal) / foodPrevTotal) * 100)
      items.push({ type: 'warning', key: 'insights.foodUp', params: { pct: inc } })
    }

    const duplicates = txRepo.findDuplicates()
    if (duplicates.length > 0) {
      items.push({ type: 'warning', key: 'insights.duplicates', params: { count: duplicates.length } })
    }

    return items
  }

  async function exportData(user, { format: _fmt = 'xlsx', type = 'monthly', from, to, locale = DEFAULT_LOCALE } = {}) {
    if (!roleHasPermission(user.role, PERMISSIONS.REPORTS_EXPORT)) {
      throw new PermissionError('You do not have permission to export reports.')
    }
    const loc = resolveLocale(locale)
    const report = generate(user, { type, from, to })
    const exportRows = (report.txs ?? []).map((tx) => ({
      id: tx.id,
      name: tx.name,
      amount: tx.amount,
      type: getTypeLabel(loc, tx.type),
      txDate: tx.tx_date,
      notes: tx.notes ?? ''
    }))

    const content = await buildLedgerWorkbook({
      title: 'Ledger Report Export',
      sheetTitle: 'Transactions',
      rows: exportRows,
      fields: REPORT_CSV_FIELDS,
      locale: loc,
      aggregates: {
        count: report.totals?.count ?? exportRows.length,
        income: report.totals?.income ?? 0,
        expense: report.totals?.expense ?? 0,
        balance: (report.totals?.income ?? 0) - (report.totals?.expense ?? 0)
      },
      filters: [`${report.from} — ${report.to}`, `type=${type}`],
      sort: null,
      extraMeta: [
        ['Report type', type],
        ['From', report.from],
        ['To', report.to]
      ]
    })

    return {
      content: bufferToBase64(content),
      mime: excelMime(),
      ext: 'xlsx',
      encoding: 'base64',
      filename: defaultExcelFilename('ledger-report'),
      format: 'xlsx'
    }
  }

  return { generate, statistics, insights, exportData }
}

export class PermissionError extends Error {}
