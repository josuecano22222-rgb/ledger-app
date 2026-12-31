import { getLocaleMeta } from '@shared/locales.js'
import { getStoredLocale } from '../i18n/index.js'
import { getStoredCalendar } from './calendar-pref.js'
import { MAX_AMOUNT } from '@shared/amount-limits.js'
import { useSettingsStore } from '../features/settings/settings-store.js'

/** Use compact notation (K/M/B) at or above this value for default display. */
export const COMPACT_AMOUNT_THRESHOLD = 1_000_000

/** Use compact notation in tight tiles (mobile metrics, pills). */
export const COMPACT_TILE_THRESHOLD = 100_000

/** Full formatted string longer than this switches to compact in auto mode. */
export const FULL_DISPLAY_MAX_CHARS = 14

/** Chart axis values compact at or above this. */
export const CHART_COMPACT_THRESHOLD = 1_000

export function getActiveLocale() {
  return getStoredLocale()
}

function getDisplayCurrency(locale = getActiveLocale()) {
  const settingsCurrency = useSettingsStore.getState().settings?.currency
  if (settingsCurrency) return settingsCurrency
  return getLocaleMeta(locale).currency
}

function formatWithCurrency(num, locale, options = {}) {
  const { numberLocale } = getLocaleMeta(locale)
  const currency = getDisplayCurrency(locale)
  return num.toLocaleString(numberLocale, {
    style: 'currency',
    currency,
    maximumFractionDigits: 2,
    ...options
  })
}

export function formatCurrencyFull(value, locale = getActiveLocale()) {
  const num = Number(value) || 0
  return formatWithCurrency(num, locale)
}

export function formatCurrencyCompact(value, locale = getActiveLocale(), maxFractionDigits = 2) {
  const num = Number(value) || 0
  const abs = Math.abs(num)
  if (abs < 10_000) {
    return formatWithCurrency(num, locale, { maximumFractionDigits: maxFractionDigits })
  }
  return formatWithCurrency(num, locale, {
    notation: 'compact',
    maximumFractionDigits: maxFractionDigits
  })
}

export function formatCurrencyChart(value, locale = getActiveLocale()) {
  const num = Number(value) || 0
  const abs = Math.abs(num)
  if (abs < CHART_COMPACT_THRESHOLD) {
    return formatWithCurrency(num, locale, { maximumFractionDigits: 0 })
  }
  return formatWithCurrency(num, locale, {
    notation: 'compact',
    maximumFractionDigits: abs >= 1_000_000 ? 1 : 0
  })
}

/**
 * Default currency display — compact for very large values.
 */
export function formatCurrency(value, locale = getActiveLocale()) {
  const num = Number(value) || 0
  if (Math.abs(num) >= COMPACT_AMOUNT_THRESHOLD) {
    return formatCurrencyCompact(num, locale)
  }
  return formatCurrencyFull(num, locale)
}

/**
 * Adaptive display: full precision when it fits, compact when it would overflow.
 */
export function formatCurrencyAdaptive(value, locale = getActiveLocale(), maxChars = FULL_DISPLAY_MAX_CHARS) {
  const num = Number(value) || 0
  const full = formatCurrencyFull(num, locale)
  if (full.length <= maxChars) return full
  if (Math.abs(num) >= COMPACT_TILE_THRESHOLD) {
    return formatCurrencyCompact(num, locale, full.length > 18 ? 1 : 2)
  }
  return full
}

export function formatAmount(value, locale = getActiveLocale()) {
  const num = Number(value) || 0
  const { numberLocale } = getLocaleMeta(locale)
  return num.toLocaleString(numberLocale, { minimumFractionDigits: 2, maximumFractionDigits: 2 })
}

export function formatDate(dateStr, locale = getActiveLocale(), calendar = getStoredCalendar()) {
  if (!dateStr) return '—'
  const d = new Date(`${dateStr}T12:00:00`)
  const { dateLocale } = getLocaleMeta(locale)
  const opts = {
    year: 'numeric',
    month: 'short',
    day: 'numeric',
    calendar: calendar === 'hijri' ? 'islamic-umalqura' : 'gregory'
  }
  return d.toLocaleDateString(dateLocale, opts)
}

/** Localized weekday name (Saturday, Sunday, …) for an ISO YYYY-MM-DD date. */
export function formatWeekday(dateStr, locale = getActiveLocale()) {
  if (!dateStr) return '—'
  const { dateLocale } = getLocaleMeta(locale)
  return new Date(`${dateStr}T12:00:00`).toLocaleDateString(dateLocale, { weekday: 'long' })
}

export function signedAmount(type, amount, locale = getActiveLocale()) {
  const sign = type === 'income' ? '+' : '−'
  const num = Math.min(Math.abs(Number(amount) || 0), MAX_AMOUNT)
  return `${sign}${formatCurrencyAdaptive(num, locale, 12)}`
}

/** Full-precision signed amount for detail / tooltip contexts. */
export function signedAmountFull(type, amount, locale = getActiveLocale()) {
  const sign = type === 'income' ? '+' : '−'
  const num = Math.min(Math.abs(Number(amount) || 0), MAX_AMOUNT)
  return `${sign}${formatCurrencyFull(num, locale)}`
}

/**
 * Fluid font size (px) so full amounts fit their container without clipping.
 */
export function getFluidAmountFontSize(text, { base = 16, min = 9, max = 24 } = {}) {
  const len = String(text ?? '').length
  if (len <= 10) return base
  if (len <= 14) return Math.max(min, base - 2)
  if (len <= 18) return Math.max(min, base - 4)
  if (len <= 22) return Math.max(min, base - 6)
  return Math.max(min, Math.min(max, base - (len - 10) * 0.65))
}

export function getAmountDisplayMeta(value, locale = getActiveLocale(), mode = 'auto') {
  const num = Number(value) || 0
  const full = formatCurrencyFull(num, locale)
  const compact = formatCurrencyCompact(num, locale)
  let display = full
  let useCompact = false

  if (mode === 'compact') {
    display = compact
    useCompact = true
  } else if (mode === 'full') {
    display = full
  } else {
    display = formatCurrencyAdaptive(num, locale)
    useCompact = display === compact || display !== full
  }

  return {
    full,
    compact,
    display,
    useCompact,
    fontSize: getFluidAmountFontSize(mode === 'full' ? full : display)
  }
}
