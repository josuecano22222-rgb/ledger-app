import { addDays, addMonths, addWeeks, format, startOfWeek, endOfWeek } from 'date-fns'

export function dateRangeForPreset(preset) {
  const today = format(new Date(), 'yyyy-MM-dd')
  switch (preset) {
    case 'today':
      return { from: today, to: today }
    case 'yesterday': {
      const y = format(addDays(new Date(), -1), 'yyyy-MM-dd')
      return { from: y, to: y }
    }
    case 'this_week':
      return {
        from: format(startOfWeek(new Date(), { weekStartsOn: 1 }), 'yyyy-MM-dd'),
        to: format(endOfWeek(new Date(), { weekStartsOn: 1 }), 'yyyy-MM-dd')
      }
    case 'last_week': {
      const lw = addWeeks(new Date(), -1)
      return {
        from: format(startOfWeek(lw, { weekStartsOn: 1 }), 'yyyy-MM-dd'),
        to: format(endOfWeek(lw, { weekStartsOn: 1 }), 'yyyy-MM-dd')
      }
    }
    case 'this_month': {
      const d = new Date()
      return {
        from: format(new Date(d.getFullYear(), d.getMonth(), 1), 'yyyy-MM-dd'),
        to: format(new Date(d.getFullYear(), d.getMonth() + 1, 0), 'yyyy-MM-dd')
      }
    }
    case 'last_month': {
      const lm = addMonths(new Date(), -1)
      return {
        from: format(new Date(lm.getFullYear(), lm.getMonth(), 1), 'yyyy-MM-dd'),
        to: format(new Date(lm.getFullYear(), lm.getMonth() + 1, 0), 'yyyy-MM-dd')
      }
    }
    case 'this_quarter': {
      const d = new Date()
      const q = Math.floor(d.getMonth() / 3)
      return {
        from: format(new Date(d.getFullYear(), q * 3, 1), 'yyyy-MM-dd'),
        to: format(new Date(d.getFullYear(), q * 3 + 3, 0), 'yyyy-MM-dd')
      }
    }
    case 'last_quarter': {
      const d = addMonths(new Date(), -3)
      const q = Math.floor(d.getMonth() / 3)
      return {
        from: format(new Date(d.getFullYear(), q * 3, 1), 'yyyy-MM-dd'),
        to: format(new Date(d.getFullYear(), q * 3 + 3, 0), 'yyyy-MM-dd')
      }
    }
    case 'this_year': {
      const y = new Date().getFullYear()
      return { from: `${y}-01-01`, to: `${y}-12-31` }
    }
    case 'last_year': {
      const y = new Date().getFullYear() - 1
      return { from: `${y}-01-01`, to: `${y}-12-31` }
    }
    default:
      return null
  }
}

export const REPORT_TYPE_PRESETS = {
  daily: 'today',
  weekly: 'this_week',
  monthly: 'this_month',
  quarterly: 'this_quarter',
  yearly: 'this_year',
  custom: 'custom'
}
