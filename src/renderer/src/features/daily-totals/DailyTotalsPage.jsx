import { useCallback, useEffect, useState } from 'react'
import { ChevronLeft, ChevronRight, Download } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import clsx from 'clsx'
import { useAuthStore } from '../auth/auth-store.js'
import { formatCurrency, formatCurrencyFull, formatDate, formatWeekday } from '../../lib/format.js'
import { getStoredCalendar, setStoredCalendar } from '../../lib/calendar-pref.js'
import { translateError } from '../../lib/translate-error.js'
import { dateRangeForPreset } from '@shared/date-range.js'
import { isoDate, shiftDate, weekRangeForDate } from '@shared/daily-totals.js'
import { PERMISSIONS, roleHasPermission } from '@shared/permissions.js'
import {
  bufferToBase64,
  buildLedgerWorkbook,
  defaultExcelFilename,
  excelMime
} from '@shared/excel-workbook.js'
import ExportDestinationPicker, { EXPORT_DEST_DEVICE } from '../../components/mobile/ExportDestinationPicker.jsx'
import { isCapacitorNative, shareOrDownloadFile } from '../../lib/platform.js'
import { formatExportResult } from '../../lib/export-path.js'
import PageHeader, {
  ErrorBanner,
  Label,
  Panel,
  PrimaryButton,
  SecondaryButton,
  Select
} from '../../components/ui/primitives.jsx'
import DateFilterPanel from '../../components/ui/DateFilterPanel.jsx'
import { GregorianPicker, HijriPicker, CalendarToggle } from '../../components/ui/CalendarPickers.jsx'
import AmountDisplay from '../../components/ui/AmountDisplay.jsx'
import { DataCard, DataCardList } from '../../components/mobile/DataCards.jsx'
import { LedgerStatGrid, MetricTile } from '../../components/mobile/LedgerDataDisplay.jsx'
import {
  getPersistedDailyTotalsState,
  persistDailyTotalsState
} from '../../lib/screen-filter-persist.js'

const EXPORT_FIELDS = ['dayOfWeek', 'txDate', 'income', 'expense', 'netBalance', 'txCount']

const RANGE_PRESETS = [
  'this_week',
  'last_week',
  'this_month',
  'last_month',
  'this_quarter',
  'this_year',
  'last_year',
  'custom'
]

const PRESET_LABELS = {
  this_week: 'filters.thisWeek',
  last_week: 'filters.lastWeek',
  this_month: 'filters.thisMonth',
  last_month: 'filters.lastMonth',
  this_quarter: 'filters.thisQuarter',
  this_year: 'filters.thisYear',
  last_year: 'filters.lastYear',
  custom: 'filters.custom'
}

function DailyTotalCard({ row, calendar, locale, today, t }) {
  return (
    <DataCard accent={row.income || row.expense ? 'neutral' : 'brass'}>
      <div className="flex items-center justify-between gap-2 mb-3 min-w-0">
        <div className="min-w-0">
          <h3 className="text-[15px] font-semibold text-paper truncate">
            {formatWeekday(row.date, locale)}
            {row.date === today && (
              <span className="ms-2 text-[10px] uppercase tracking-wide2 text-ledger-brass">
                {t('dailyTotals.today')}
              </span>
            )}
          </h3>
          <div className="text-[11px] text-ledger-slate truncate" title={row.date}>
            {formatDate(row.date, undefined, calendar)}
          </div>
        </div>
        <AmountDisplay
          value={row.balance}
          mode="compact"
          tone={row.balance >= 0 ? 'positive' : 'negative'}
          className="text-sm font-semibold shrink-0 max-w-[40%]"
          title={formatCurrencyFull(row.balance)}
        />
      </div>
      <div className="grid grid-cols-2 gap-2">
        <div className="ledger-metric !p-2 !rounded-lg min-w-0 overflow-hidden">
          <div className="ledger-metric-label truncate">{t('dailyTotals.colIncome')}</div>
          <AmountDisplay value={row.income} mode="compact" tone="positive" className="!text-sm" title={formatCurrencyFull(row.income)} />
        </div>
        <div className="ledger-metric !p-2 !rounded-lg min-w-0 overflow-hidden">
          <div className="ledger-metric-label truncate">{t('dailyTotals.colExpense')}</div>
          <AmountDisplay value={row.expense} mode="compact" tone="negative" className="!text-sm" title={formatCurrencyFull(row.expense)} />
        </div>
      </div>
    </DataCard>
  )
}

export default function DailyTotalsPage() {
  const { t, i18n } = useTranslation()
  const token = useAuthStore((s) => s.token)
  const user = useAuthStore((s) => s.user)
  const userId = user?.id
  const canExport = roleHasPermission(user?.role, PERMISSIONS.REPORTS_EXPORT)
  const saved = getPersistedDailyTotalsState(userId)
  const today = isoDate()

  const [mode, setMode] = useState(saved.mode === 'range' ? 'range' : 'week')
  const [selectedDate, setSelectedDate] = useState(saved.selectedDate || today)
  const [jumpDate, setJumpDate] = useState(saved.selectedDate || today)
  const [datePreset, setDatePreset] = useState(saved.datePreset || 'this_week')
  const [dateFrom, setDateFrom] = useState(saved.dateFrom || dateRangeForPreset('this_week').from)
  const [dateTo, setDateTo] = useState(saved.dateTo || dateRangeForPreset('this_week').to)
  const [calendar, setCalendar] = useState(getStoredCalendar)

  const [rows, setRows] = useState([])
  const [summary, setSummary] = useState(null)
  const [range, setRange] = useState(() => weekRangeForDate(saved.selectedDate || today))
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState(null)
  const [exportDestination, setExportDestination] = useState(EXPORT_DEST_DEVICE)
  const [exportMessage, setExportMessage] = useState(null)

  const load = useCallback(async (from, to) => {
    if (!token) return
    setLoading(true)
    setError(null)
    const res = await window.api.dailyTotals.get({ token, from, to })
    setLoading(false)
    if (!res.ok) {
      setError(translateError(t, res.error))
      return
    }
    const data = res.dailyTotals
    setRows(data.rows)
    setSummary(data.summary)
    setRange({ from: data.from, to: data.to })
  }, [token, t])

  useEffect(() => {
    if (!token) return
    const state = getPersistedDailyTotalsState(userId)
    if (state.mode === 'range') {
      const preset = state.datePreset || 'this_week'
      const fallback = dateRangeForPreset(preset) || dateRangeForPreset('this_week')
      const from = state.dateFrom || fallback.from
      const to = state.dateTo || fallback.to
      load(from, to)
    } else {
      const initialRange = weekRangeForDate(state.selectedDate || isoDate())
      load(initialRange.from, initialRange.to)
    }
    // Load once per session/user; subsequent changes are triggered by handlers.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [token, userId])

  function handleCalendarChange(next) {
    setCalendar(next)
    setStoredCalendar(next)
  }

  function handleModeChange(next) {
    if (next === mode) return
    setMode(next)
    persistDailyTotalsState(userId, { mode: next })
    if (next === 'week') {
      const nextRange = weekRangeForDate(selectedDate)
      load(nextRange.from, nextRange.to)
    } else {
      load(dateFrom, dateTo)
    }
  }

  function goWeek(days) {
    const nextRange = weekRangeForDate(shiftDate(range.from, days))
    setSelectedDate(nextRange.from)
    persistDailyTotalsState(userId, { selectedDate: nextRange.from })
    load(nextRange.from, nextRange.to)
  }

  function goToday() {
    const nextRange = weekRangeForDate(today)
    setSelectedDate(today)
    setJumpDate(today)
    persistDailyTotalsState(userId, { selectedDate: today })
    load(nextRange.from, nextRange.to)
  }

  function handleJump() {
    if (!jumpDate) return
    const nextRange = weekRangeForDate(jumpDate)
    setSelectedDate(jumpDate)
    persistDailyTotalsState(userId, { selectedDate: jumpDate })
    load(nextRange.from, nextRange.to)
  }

  function handlePresetChange(preset) {
    setDatePreset(preset)
    if (preset === 'custom') return
    const next = dateRangeForPreset(preset)
    if (next) {
      setDateFrom(next.from)
      setDateTo(next.to)
    }
  }

  function handleApplyRange() {
    persistDailyTotalsState(userId, { datePreset, dateFrom, dateTo })
    load(dateFrom, dateTo)
  }

  async function handleExport() {
    setExportMessage(null)
    const exportRows = rows.map((row) => ({
      dayOfWeek: formatWeekday(row.date, i18n.language),
      txDate: row.date,
      income: row.income,
      expense: row.expense,
      netBalance: row.balance,
      txCount: row.count
    }))
    const filename = defaultExcelFilename('daily-totals')
    try {
      const workbook = await buildLedgerWorkbook({
        title: 'Ledger Daily Totals',
        sheetTitle: 'Daily Totals',
        rows: exportRows,
        fields: EXPORT_FIELDS,
        locale: i18n.language,
        aggregates: summary,
        filters: [`${range.from} — ${range.to}`, mode === 'week' ? 'week' : 'range']
      })
      const result = await shareOrDownloadFile({
        content: bufferToBase64(workbook),
        filename,
        mime: excelMime(),
        encoding: 'base64',
        title: t('dailyTotals.title'),
        destination: isCapacitorNative() ? exportDestination : 'share'
      })
      if (result?.cancelled) return
      if (result?.savedToDevice) {
        setExportMessage(t('export.savedToDevice', { path: formatExportResult(result, { filename }) }))
      } else if (result?.savedInApp) {
        setExportMessage(t('export.savedInApp', { path: formatExportResult(result, { filename }) }))
      } else if (result?.downloaded) {
        setExportMessage(t('importExport.exportDoneMobile', { count: exportRows.length }))
      }
    } catch (err) {
      setError(translateError(t, err?.message) || t('errors.generic'))
    }
  }

  const Picker = calendar === 'hijri' ? HijriPicker : GregorianPicker
  const weekLabel = `${formatDate(range.from, undefined, calendar)} – ${formatDate(range.to, undefined, calendar)}`

  const modeSwitch = (
    <div className="inline-flex rounded-lg border border-surface-border bg-ink p-1 gap-1">
      {[
        { key: 'week', label: t('dailyTotals.modeWeek') },
        { key: 'range', label: t('dailyTotals.modeRange') }
      ].map(({ key, label }) => (
        <button
          key={key}
          type="button"
          onClick={() => handleModeChange(key)}
          className={clsx(
            'px-3 py-2 rounded-md text-xs font-medium transition-colors',
            mode === key
              ? 'bg-ledger-brass text-brasstext'
              : 'text-ledger-slate hover:text-paper'
          )}
        >
          {label}
        </button>
      ))}
    </div>
  )

  return (
    <div>
      <PageHeader
        title={t('dailyTotals.title')}
        subtitle={t('dailyTotals.subtitle')}
        actions={
          canExport && rows.length > 0 && (
            <SecondaryButton onClick={handleExport}>
              <Download size={14} />
              {t('importExport.formatExcel')}
            </SecondaryButton>
          )
        }
      />

      <ErrorBanner message={error} />
      {exportMessage && (
        <div className="mb-4 px-4 py-3 rounded-xl border border-ledger-green/30 bg-ledger-green/10 text-sm text-ledger-green">
          {exportMessage}
        </div>
      )}
      {isCapacitorNative() && canExport && rows.length > 0 && (
        <div className="mb-4">
          <ExportDestinationPicker value={exportDestination} onChange={setExportDestination} />
        </div>
      )}

      {mode === 'week' ? (
        <section className="mb-6 rounded-lg border border-surface-border bg-surface">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-surface-border bg-surface-raised/40 px-4 py-3">
            {modeSwitch}
            <CalendarToggle calendar={calendar} onChange={handleCalendarChange} />
          </div>

          <div className="flex flex-wrap items-end justify-between gap-4 p-4">
            <div className="flex flex-wrap items-center gap-2">
              <SecondaryButton
                onClick={() => goWeek(-7)}
                aria-label={t('dailyTotals.prevWeek')}
                title={t('dailyTotals.prevWeek')}
                className="!px-2.5"
              >
                <ChevronLeft size={16} />
              </SecondaryButton>
              <span className="text-sm font-medium text-paper min-w-[14rem] text-center">
                {weekLabel}
              </span>
              <SecondaryButton
                onClick={() => goWeek(7)}
                aria-label={t('dailyTotals.nextWeek')}
                title={t('dailyTotals.nextWeek')}
                className="!px-2.5"
              >
                <ChevronRight size={16} />
              </SecondaryButton>
              <SecondaryButton onClick={goToday}>
                {t('dailyTotals.thisWeek')}
              </SecondaryButton>
            </div>

            <div className="flex items-end gap-2">
              <div className="w-44">
                <Label>{t('dailyTotals.goToDate')}</Label>
                <Picker value={jumpDate} onChange={setJumpDate} />
              </div>
              <PrimaryButton onClick={handleJump} disabled={!jumpDate}>
                {t('dailyTotals.go')}
              </PrimaryButton>
            </div>
          </div>
        </section>
      ) : (
        <>
          <div className="mb-4">{modeSwitch}</div>
          <DateFilterPanel
            title={t('dailyTotals.dateFilterTitle')}
            leading={
              <div>
                <Label>{t('filters.datePreset')}</Label>
                <Select value={datePreset} onChange={(e) => handlePresetChange(e.target.value)}>
                  {RANGE_PRESETS.map((p) => (
                    <option key={p} value={p}>{t(PRESET_LABELS[p])}</option>
                  ))}
                </Select>
              </div>
            }
            from={dateFrom}
            to={dateTo}
            calendar={calendar}
            onRangeChange={({ from, to }) => {
              setDateFrom(from)
              setDateTo(to)
              setDatePreset('custom')
            }}
            onCalendarChange={handleCalendarChange}
            onApply={handleApplyRange}
            applyLabel={t('personTotals.apply')}
            loading={loading}
            applyDisabled={!dateFrom || !dateTo}
          />
        </>
      )}

      {summary && (
        <div className="mb-6">
          <LedgerStatGrid className="md:hidden mb-4">
            <MetricTile label={t('dailyTotals.periodIncome')} amount={summary.income} tone="green" amountMode="compact" />
            <MetricTile label={t('dailyTotals.periodExpense')} amount={summary.expense} tone="red" amountMode="compact" />
            <MetricTile label={t('dailyTotals.periodNet')} amount={summary.balance} tone={summary.balance >= 0 ? 'green' : 'red'} featured amountMode="compact" />
            <MetricTile label={t('dailyTotals.periodCount')} value={summary.count} />
          </LedgerStatGrid>
          <div className="hidden md:grid grid-cols-2 sm:grid-cols-4 gap-4">
            <Panel>
              <div className="text-xs text-ledger-slate uppercase tracking-wide2">{t('dailyTotals.periodIncome')}</div>
              <div className="text-lg text-ledger-green figure mt-1 amount-fit" title={formatCurrencyFull(summary.income)}>
                {formatCurrency(summary.income)}
              </div>
            </Panel>
            <Panel>
              <div className="text-xs text-ledger-slate uppercase tracking-wide2">{t('dailyTotals.periodExpense')}</div>
              <div className="text-lg text-ledger-red figure mt-1 amount-fit" title={formatCurrencyFull(summary.expense)}>
                {formatCurrency(summary.expense)}
              </div>
            </Panel>
            <Panel className="bg-ledger-brass/10 border-ledger-brass/30">
              <div className="text-xs text-ledger-brass uppercase tracking-wide2">{t('dailyTotals.periodNet')}</div>
              <div className={clsx('text-lg figure mt-1 amount-fit', summary.balance >= 0 ? 'text-ledger-green' : 'text-ledger-red')} title={formatCurrencyFull(summary.balance)}>
                {formatCurrency(summary.balance)}
              </div>
            </Panel>
            <Panel>
              <div className="text-xs text-ledger-slate uppercase tracking-wide2">{t('dailyTotals.periodCount')}</div>
              <div className="text-lg text-paper figure mt-1">{summary.count}</div>
              <div className="text-[11px] text-ledger-slate mt-0.5">
                {t('dailyTotals.daysCount', { count: summary.days })}
              </div>
            </Panel>
          </div>
        </div>
      )}

      <section className="bg-surface border border-surface-border rounded-xl md:rounded-lg overflow-hidden">
        <DataCardList
          items={rows}
          emptyMessage={loading ? t('dailyTotals.loading') : t('dailyTotals.empty')}
          loading={loading}
          loadingMessage={t('dailyTotals.loading')}
          renderCard={(row) => (
            <DailyTotalCard row={row} calendar={calendar} locale={i18n.language} today={today} t={t} />
          )}
        />

        <div className="hidden md:block overflow-x-auto">
          <table className="w-full text-sm min-w-[680px]">
            <thead>
              <tr className="text-start text-xs uppercase tracking-wide2 text-ledger-slate border-b border-surface-border bg-surface-raised/50">
                <th className="px-5 py-3 font-normal">{t('dailyTotals.colDay')}</th>
                <th className="px-5 py-3 font-normal">{t('dailyTotals.colDate')}</th>
                <th className="px-5 py-3 font-normal text-end">{t('dailyTotals.colIncome')}</th>
                <th className="px-5 py-3 font-normal text-end">{t('dailyTotals.colExpense')}</th>
                <th className="px-5 py-3 font-normal text-end">{t('dailyTotals.colNet')}</th>
              </tr>
            </thead>
            <tbody>
              {loading && (
                <tr>
                  <td colSpan={5} className="px-5 py-8 text-center text-ledger-slate">
                    {t('dailyTotals.loading')}
                  </td>
                </tr>
              )}
              {!loading && rows.length === 0 && (
                <tr>
                  <td colSpan={5} className="px-5 py-8 text-center text-ledger-slate">
                    {t('dailyTotals.empty')}
                  </td>
                </tr>
              )}
              {!loading && rows.map((row) => (
                <tr
                  key={row.date}
                  className={clsx(
                    'border-b border-surface-border/50 last:border-0 hover:bg-surface-raised/30',
                    row.date === today && 'bg-ledger-brass/5'
                  )}
                >
                  <td className="px-5 py-3 text-paper font-medium">
                    {formatWeekday(row.date, i18n.language)}
                    {row.date === today && (
                      <span className="ms-2 text-[10px] uppercase tracking-wide2 text-ledger-brass">
                        {t('dailyTotals.today')}
                      </span>
                    )}
                  </td>
                  <td className="px-5 py-3 text-ledger-slate" title={row.date}>
                    {formatDate(row.date, undefined, calendar)}
                  </td>
                  <td className="px-5 py-3 text-end figure text-ledger-green amount-cell" title={formatCurrencyFull(row.income)}>
                    {formatCurrency(row.income)}
                  </td>
                  <td className="px-5 py-3 text-end figure text-ledger-red amount-cell" title={formatCurrencyFull(row.expense)}>
                    {formatCurrency(row.expense)}
                  </td>
                  <td className={clsx('px-5 py-3 text-end figure font-medium amount-cell', row.balance >= 0 ? 'text-ledger-green' : 'text-ledger-red')} title={formatCurrencyFull(row.balance)}>
                    {formatCurrency(row.balance)}
                  </td>
                </tr>
              ))}
            </tbody>
            {!loading && rows.length > 0 && summary && (
              <tfoot>
                <tr className="border-t-2 border-surface-border bg-surface-raised/40">
                  <td className="px-5 py-3 text-xs uppercase tracking-wide2 text-ledger-slate" colSpan={2}>
                    {t('transactions.resultTotal')} · {t('dailyTotals.daysCount', { count: summary.days })}
                  </td>
                  <td className="px-5 py-3 text-end figure text-ledger-green amount-cell" title={formatCurrencyFull(summary.income)}>
                    {formatCurrency(summary.income)}
                  </td>
                  <td className="px-5 py-3 text-end figure text-ledger-red amount-cell" title={formatCurrencyFull(summary.expense)}>
                    {formatCurrency(summary.expense)}
                  </td>
                  <td className={clsx('px-5 py-3 text-end figure font-medium amount-cell', summary.balance >= 0 ? 'text-ledger-green' : 'text-ledger-red')} title={formatCurrencyFull(summary.balance)}>
                    {formatCurrency(summary.balance)}
                  </td>
                </tr>
              </tfoot>
            )}
          </table>
        </div>
      </section>
    </div>
  )
}
