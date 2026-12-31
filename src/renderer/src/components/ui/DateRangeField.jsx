import { useTranslation } from 'react-i18next'
import { HijriPicker, GregorianPicker } from './CalendarPickers.jsx'

// Dual-calendar from/to range. Always emits Gregorian ISO strings; the DB and
// query layer stay Gregorian regardless of the calendar the user types in.
export default function DateRangeField({ from, to, onChange, calendar = 'gregorian' }) {
  const { t } = useTranslation()
  const Picker = calendar === 'hijri' ? HijriPicker : GregorianPicker

  return (
    <div className="flex flex-col sm:flex-row gap-3">
      <div className="flex-1">
        <label className="block text-xs uppercase tracking-wide2 text-ledger-slate mb-2">{t('filters.dateFrom')}</label>
        <Picker value={from || ''} onChange={(v) => onChange({ from: v, to })} />
      </div>
      <div className="flex-1">
        <label className="block text-xs uppercase tracking-wide2 text-ledger-slate mb-2">{t('filters.dateTo')}</label>
        <Picker value={to || ''} onChange={(v) => onChange({ from, to: v })} />
      </div>
    </div>
  )
}
