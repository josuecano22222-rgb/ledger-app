import { dateRangeForPreset } from './date-range.js'

export const CHART_DATE_PRESETS = [
  'all',
  'today',
  'this_week',
  'this_month',
  'this_quarter',
  'this_year',
  'last_month',
  'last_year',
  'custom'
]

export function resolveChartDateRange({ datePreset = 'all', dateFrom, dateTo } = {}) {
  if (datePreset === 'all') return null
  if (datePreset === 'custom') {
    if (dateFrom && dateTo) return { from: dateFrom, to: dateTo, preset: 'custom' }
    return null
  }
  const range = dateRangeForPreset(datePreset)
  if (!range) return null
  return { ...range, preset: datePreset }
}
