import { getStoredLocale } from '../i18n/index.js'

const STORAGE_KEY = 'ledger_calendar'

// 'gregorian' | 'hijri' — controls how dates are displayed and entered.
export function getStoredCalendar() {
  try {
    const v = localStorage.getItem(STORAGE_KEY)
    if (v === 'hijri' || v === 'gregorian') return v
  } catch {
    // ignore
  }
  return getStoredLocale() === 'ar' ? 'hijri' : 'gregorian'
}

export function setStoredCalendar(value) {
  try {
    localStorage.setItem(STORAGE_KEY, value === 'hijri' ? 'hijri' : 'gregorian')
  } catch {
    // ignore
  }
}
