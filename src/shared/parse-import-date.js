import { resolveLocale } from './export-i18n.js'

export const DATE_ORDERS = ['auto', 'DMY', 'MDY', 'YMD']

export function defaultDateOrderForLocale(locale) {
  const loc = resolveLocale(locale)
  // European / Arabic CSV exports typically use day-first dates.
  return loc === 'en' ? 'MDY' : 'DMY'
}

export function toIsoDate(value) {
  const d = value instanceof Date ? value : new Date(value)
  if (Number.isNaN(d.getTime())) return ''
  const y = d.getFullYear()
  const m = String(d.getMonth() + 1).padStart(2, '0')
  const day = String(d.getDate()).padStart(2, '0')
  return `${y}-${m}-${day}`
}

function resolveDateOrder(a, b, c, dateOrder, locale) {
  if (dateOrder === 'DMY' || dateOrder === 'MDY' || dateOrder === 'YMD') return dateOrder

  if (a > 31) return 'YMD'
  if (a > 12 && b <= 12) return 'DMY'
  if (b > 12 && a <= 12) return 'MDY'
  return defaultDateOrderForLocale(locale)
}

function partsFromOrder(a, b, c, order) {
  switch (order) {
    case 'YMD':
      return { year: a, month: b, day: c }
    case 'MDY':
      return { year: c, month: a, day: b }
    case 'DMY':
    default:
      return { year: c, month: b, day: a }
  }
}

export function parseImportDate(value, { dateOrder = 'auto', locale = 'en' } = {}) {
  if (value === undefined || value === null || value === '') return ''
  if (value instanceof Date) return toIsoDate(value)

  const s = String(value).trim()
  if (!s) return ''

  if (/^\d{4}-\d{2}-\d{2}/.test(s)) return s.slice(0, 10)

  if (/^\d{4,5}(\.\d+)?$/.test(s)) {
    const serial = Math.floor(Number(s))
    if (serial >= 1 && serial <= 2_958_465) {
      const ms = Date.UTC(1899, 11, 30) + serial * 86_400_000
      const d = new Date(ms)
      if (!Number.isNaN(d.getTime())) return toIsoDate(d)
    }
  }

  const delimMatch = s.match(/^(\d{1,4})[/.-](\d{1,2})[/.-](\d{2,4})/)
  if (delimMatch) {
    const a = Number(delimMatch[1])
    const b = Number(delimMatch[2])
    let c = Number(delimMatch[3])
    if (c < 100) c += 2000

    const order = resolveDateOrder(a, b, c, dateOrder, locale)
    const { year, month, day } = partsFromOrder(a, b, c, order)
    if (month >= 1 && month <= 12 && day >= 1 && day <= 31 && year >= 1900 && year <= 2100) {
      const d = new Date(year, month - 1, day)
      if (d.getFullYear() === year && d.getMonth() === month - 1 && d.getDate() === day) {
        return toIsoDate(d)
      }
    }
  }

  const d = new Date(s)
  if (!Number.isNaN(d.getTime())) return toIsoDate(d)
  return s
}

export function combineDateParts(year, month, day) {
  const y = parseInt(String(year), 10)
  const m = parseInt(String(month), 10)
  const d = parseInt(String(day), 10)
  if (Number.isNaN(y) || Number.isNaN(m) || Number.isNaN(d)) return null
  if (m < 1 || m > 12 || d < 1 || d > 31) return null
  return toIsoDate(new Date(y, m - 1, d))
}
