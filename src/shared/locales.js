// Locale registry — shared between renderer formatting and UI.
// Add new languages here and provide a matching JSON file in renderer i18n/locales/.

export const DEFAULT_LOCALE = 'en'

export const LOCALES = {
  en: {
    label: 'English',
    nativeLabel: 'English',
    dir: 'ltr',
    currency: 'USD',
    dateLocale: 'en-US',
    numberLocale: 'en-US'
  },
  ar: {
    label: 'Arabic',
    nativeLabel: 'العربية',
    dir: 'rtl',
    currency: 'SAR',
    dateLocale: 'ar-SA',
    numberLocale: 'ar-SA'
  },
  fr: {
    label: 'French',
    nativeLabel: 'Français',
    dir: 'ltr',
    currency: 'EUR',
    dateLocale: 'fr-FR',
    numberLocale: 'fr-FR'
  }
}

export const LOCALE_CODES = Object.keys(LOCALES)

export function getLocaleMeta(code) {
  return LOCALES[code] ?? LOCALES[DEFAULT_LOCALE]
}

export function isRtl(code) {
  return getLocaleMeta(code).dir === 'rtl'
}
