import { Calendar } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import { HijriPicker, GregorianPicker, CalendarToggle } from './CalendarPickers.jsx'
import { Label, PrimaryButton } from './primitives.jsx'

export default function DateFilterPanel({
  title,
  leading,
  from,
  to,
  calendar,
  onRangeChange,
  onCalendarChange,
  onApply,
  applyLabel,
  loading = false,
  applyDisabled = false,
  showSummary = true
}) {
  const { t } = useTranslation()
  const Picker = calendar === 'hijri' ? HijriPicker : GregorianPicker

  return (
    <section className="mb-6 overflow-hidden rounded-lg border border-surface-border bg-surface">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-surface-border bg-surface-raised/40 px-4 py-3">
        <div className="flex min-w-0 items-center gap-2.5">
          <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-md border border-ledger-brass/30 bg-ledger-brass/10">
            <Calendar size={15} className="text-ledger-brass" />
          </span>
          {title && <h3 className="truncate text-sm font-medium text-paper">{title}</h3>}
        </div>
        <CalendarToggle calendar={calendar} onChange={onCalendarChange} />
      </div>

      <div className="grid grid-cols-1 items-end gap-4 p-4 sm:grid-cols-2 xl:grid-cols-[minmax(11rem,13rem)_minmax(0,1fr)_minmax(0,1fr)_auto]">
        <div className="sm:col-span-2 xl:col-span-1">{leading}</div>

        <div>
          <Label>{t('filters.dateFrom')}</Label>
          <Picker value={from || ''} onChange={(v) => onRangeChange({ from: v, to })} />
        </div>

        <div>
          <Label>{t('filters.dateTo')}</Label>
          <Picker value={to || ''} onChange={(v) => onRangeChange({ from, to: v })} />
        </div>

        <div className="sm:col-span-2 xl:col-span-1 xl:justify-self-end">
          <PrimaryButton
            onClick={onApply}
            disabled={loading || applyDisabled}
            className="w-full whitespace-nowrap xl:w-auto xl:min-w-[9.5rem]"
          >
            {loading ? t('dashboard.loading') : applyLabel}
          </PrimaryButton>
        </div>
      </div>

      {showSummary && from && to && (
        <div className="border-t border-surface-border bg-surface-raised/25 px-4 py-2.5">
          <p className="flex items-center gap-2 text-xs text-ledger-slate">
            <span className="h-1.5 w-1.5 shrink-0 rounded-full bg-ledger-brass" aria-hidden />
            {t('dashboard.dateRangeActive', { from, to })}
          </p>
        </div>
      )}
    </section>
  )
}
