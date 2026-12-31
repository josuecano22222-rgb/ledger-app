import i18n from 'i18next'
import { initReactI18next } from 'react-i18next'
import { DEFAULT_LOCALE, getLocaleMeta } from '@shared/locales.js'
import en from './locales/en.json'
import ar from './locales/ar.json'
import fr from './locales/fr.json'

const STORAGE_KEY = 'ledger-locale'

function readStoredLocale() {
  try {
    const stored = localStorage.getItem(STORAGE_KEY)
    if (stored && getLocaleMeta(stored)) return stored
  } catch {
    // localStorage unavailable in some test contexts
  }
  return DEFAULT_LOCALE
}

function applyDocumentLocale(code) {
  const meta = getLocaleMeta(code)
  document.documentElement.lang = code
  document.documentElement.dir = meta.dir
  document.body.classList.toggle('font-arabic', code === 'ar')
}

export function getStoredLocale() {
  return readStoredLocale()
}

export async function initI18n() {
  const locale = readStoredLocale()

  await i18n.use(initReactI18next).init({
    resources: {
      en: { translation: en },
      ar: { translation: ar },
      fr: { translation: fr }
    },
    lng: locale,
    fallbackLng: DEFAULT_LOCALE,
    interpolation: { escapeValue: false }
  })

  applyDocumentLocale(locale)
  return i18n
}

export function setAppLocale(code) {
  const meta = getLocaleMeta(code)
  localStorage.setItem(STORAGE_KEY, code)
  applyDocumentLocale(code)
  return i18n.changeLanguage(code)
}

export default i18n
