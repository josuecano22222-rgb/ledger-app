import { addDays, differenceInCalendarDays, format, parseISO, startOfWeek } from 'date-fns'

// Weeks run Saturday → Friday, matching the day order shown in the Daily Totals tab.
// date-fns / JS getDay(): Sunday = 0, Monday = 1, ... Saturday = 6.
export const WEEK_START_DAY = 6
export const WEEK_DAYS = 7
export const MAX_DAILY_TOTALS_DAYS = 366

export function isoDate(date = new Date()) {
  return format(date, 'yyyy-MM-dd')
}

export function shiftDate(dateStr, days) {
  return format(addDays(parseISO(dateStr), days), 'yyyy-MM-dd')
}

export function saturdayStartOfWeek(dateStr) {
  return format(startOfWeek(parseISO(dateStr), { weekStartsOn: WEEK_START_DAY }), 'yyyy-MM-dd')
}

export function weekRangeForDate(dateStr) {
  const from = saturdayStartOfWeek(dateStr)
  return { from, to: shiftDate(from, WEEK_DAYS - 1) }
}

export function enumerateDates(from, to) {
  const days = differenceInCalendarDays(parseISO(to), parseISO(from))
  if (days < 0) return []
  const out = []
  for (let i = 0; i <= days; i += 1) out.push(shiftDate(from, i))
  return out
}

/**
 * Zero-fill every calendar day in [from, to] using aggregated rows produced by
 * txRepo.dailyTrend(), so days without transactions still appear with 0 totals.
 */
export function buildDailyTotals({ from, to, dailyRows = [] }) {
  const byDate = new Map(dailyRows.map((row) => [row.date, row]))
  const rows = enumerateDates(from, to).map((date) => {
    const row = byDate.get(date)
    const income = Number(row?.income) || 0
    const expense = Number(row?.expense) || 0
    return {
      date,
      dayOfWeek: parseISO(date).getDay(),
      income,
      expense,
      balance: income - expense,
      count: Number(row?.count) || 0
    }
  })

  const summary = rows.reduce(
    (acc, row) => ({
      income: acc.income + row.income,
      expense: acc.expense + row.expense,
      balance: acc.balance + row.balance,
      count: acc.count + row.count,
      days: acc.days + 1
    }),
    { income: 0, expense: 0, balance: 0, count: 0, days: 0 }
  )

  return { from, to, rows, summary }
}
