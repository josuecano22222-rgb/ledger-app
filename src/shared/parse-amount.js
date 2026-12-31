// Strict, locale-aware amount parsing for imports.
// Never strips arbitrary characters: a malformed amount yields NaN so the row is
// rejected instead of being silently imported with a corrupted value.

const ARABIC_DIGITS = /[٠-٩]/g
const PERSIAN_DIGITS = /[۰-۹]/g
const ASCII_DIGITS = '0123456789'
const CURRENCY_WORDS = 'SAR|USD|EUR|GBP|AED|EGP|MAD|QAR|KWD|BHD|OMR|JOD|LBP|SYE|TRY'

function normalizeDigits(value) {
  return String(value ?? '')
    .replace(ARABIC_DIGITS, (d) => ASCII_DIGITS[d.charCodeAt(0) - 0x0660])
    .replace(PERSIAN_DIGITS, (d) => ASCII_DIGITS[d.charCodeAt(0) - 0x06F0])
    .replace(/٫/g, '.')
    .replace(/٬/g, ',')
    .replace(/[\u00A0\u202F\u2009\u200A]/g, ' ')
}

function parseGroupedInteger(text, separator) {
  const groups = text.split(separator)
  if (groups.length < 2) return null
  if (!/^\d{1,3}$/.test(groups[0])) return null
  if (groups.slice(1).some((g) => !/^\d{3}$/.test(g))) return null
  return groups.join('')
}

/**
 * Parse a localized money string into a finite number, or NaN when invalid.
 * Supports '.' and ',' decimal separators, thousands separators (',' '.' or
 * spaces), accounting parentheses for negatives, and Arabic/Persian digits.
 * Pass `options.decimalSeparator` ('.' or ',') to disambiguate 1.234 / 1,234.
 */
export function parseAmount(value, options = {}) {
  if (typeof value === 'number') return Number.isFinite(value) ? value : NaN
  if (value === null || value === undefined) return NaN

  let s = normalizeDigits(value).trim()
  if (!s) return NaN

  s = s.replace(/^[\s$€£¥₹₽]+|[\s$€£¥₹₽]+$/g, '')
  s = s.replace(new RegExp(`^(?:${CURRENCY_WORDS})\\s*`, 'i'), '')
  s = s.replace(new RegExp(`\\s*(?:${CURRENCY_WORDS})$`, 'i'), '')
  s = s.trim()

  let negative = false
  if (s.startsWith('(') && s.endsWith(')')) {
    negative = true
    s = s.slice(1, -1).trim()
  }
  if (s.startsWith('-')) {
    negative = !negative
    s = s.slice(1).trim()
  } else if (s.startsWith('+')) {
    s = s.slice(1).trim()
  }
  if (!s || /[()+\-]/.test(s)) return NaN

  const lastDot = s.lastIndexOf('.')
  const lastComma = s.lastIndexOf(',')
  const dotCount = (s.match(/\./g) ?? []).length
  const commaCount = (s.match(/,/g) ?? []).length

  let decimalSep = options.decimalSeparator
  if (decimalSep !== '.' && decimalSep !== ',') {
    if (lastDot >= 0 && lastComma >= 0) {
      decimalSep = Math.max(lastDot, lastComma) === lastDot ? '.' : ','
    } else if (lastComma >= 0) {
      // Comma followed by 1-2 digits is a decimal comma ("12,50");
      // comma followed by 3 digits is a thousands separator ("1,234").
      decimalSep = /^\d{1,2}$/.test(s.slice(lastComma + 1)) ? ',' : null
    } else if (lastDot >= 0 && dotCount === 1) {
      decimalSep = '.'
    }
  }

  let groupSep = null
  if (decimalSep === '.') groupSep = ','
  else if (decimalSep === ',') groupSep = '.'
  else if (commaCount > 0) groupSep = ','
  else if (dotCount > 0) groupSep = '.'

  let intPart = s
  let fracPart = ''
  if (decimalSep) {
    const parts = s.split(decimalSep)
    if (parts.length !== 2) return NaN
    ;[intPart, fracPart] = parts
    if (!/^\d+$/.test(fracPart)) return NaN
  }

  let normalizedInt = null
  if (/^\d+$/.test(intPart)) {
    normalizedInt = intPart
  } else if (groupSep) {
    normalizedInt = parseGroupedInteger(intPart, groupSep)
  }
  if (normalizedInt === null) normalizedInt = parseGroupedInteger(intPart, ' ')
  if (normalizedInt === null) return NaN

  const num = Number(fracPart ? `${normalizedInt}.${fracPart}` : normalizedInt)
  if (!Number.isFinite(num)) return NaN
  return negative ? -num : num
}
