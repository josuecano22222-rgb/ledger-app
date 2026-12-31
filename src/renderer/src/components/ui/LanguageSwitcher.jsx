import { LOCALE_CODES, LOCALES } from '@shared/locales.js'
import { setAppLocale } from '../../i18n/index.js'
import { Languages } from 'lucide-react'
import { useTranslation } from 'react-i18next'

export default function LanguageSwitcher({ compact = false }) {
  const { i18n, t } = useTranslation()
  const current = i18n.language?.split('-')[0] ?? 'en'

  function handleChange(e) {
    setAppLocale(e.target.value)
  }

  return (
    <label
      className={`flex items-center gap-2 text-ledger-slate ${compact ? 'text-xs' : 'text-sm'}`}
    >
      {!compact && <Languages size={15} strokeWidth={1.75} aria-hidden />}
      <span className="sr-only">{t('locale.choose')}</span>
      <select
        value={current}
        onChange={handleChange}
        aria-label={t('locale.choose')}
        className="bg-ink border border-surface-border rounded-md px-2 py-1.5 text-paper text-xs focus:border-ledger-brass transition-colors cursor-pointer min-w-0"
      >
        {LOCALE_CODES.map((code) => (
          <option key={code} value={code}>
            {LOCALES[code].nativeLabel}
          </option>
        ))}
      </select>
    </label>
  )
}
