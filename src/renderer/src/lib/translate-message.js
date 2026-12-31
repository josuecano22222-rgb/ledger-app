import { formatCurrency } from './format.js'

// Translates a backend-emitted message ({ key, params, currency }) on the
// client so currency/number formatting follows the active locale.
export function translateMessage(t, key, params = {}, currency = []) {
  const out = { ...params }
  for (const field of currency) {
    if (out[field] != null) out[field] = formatCurrency(out[field])
  }
  return t(key, out)
}
