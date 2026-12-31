import { useCallback, useEffect, useState } from 'react'
import { Download } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import { useAuthStore } from '../auth/auth-store.js'
import { formatCurrency, formatCurrencyFull } from '../../lib/format.js'
import { getStoredCalendar, setStoredCalendar } from '../../lib/calendar-pref.js'
import { translateError } from '../../lib/translate-error.js'
import { dateRangeForPreset } from '@shared/date-range.js'
import { PERMISSIONS, roleHasPermission } from '@shared/permissions.js'
import {
  bufferToBase64,
  buildLedgerWorkbook,
  defaultExcelFilename,
  excelMime
} from '@shared/excel-workbook.js'
import PageHeader, { ErrorBanner, Panel, SecondaryButton, Label, Select } from '../../components/ui/primitives.jsx'
import ChartDateFilter from '../../components/ui/ChartDateFilter.jsx'
import { DataCardList, PersonTotalCard } from '../../components/mobile/DataCards.jsx'
import { LedgerStatGrid, MetricTile } from '../../components/mobile/LedgerDataDisplay.jsx'
import ExportDestinationPicker, { EXPORT_DEST_DEVICE } from '../../components/mobile/ExportDestinationPicker.jsx'
import { isCapacitorNative, shareOrDownloadFile } from '../../lib/platform.js'
import { formatExportResult } from '../../lib/export-path.js'
import { getPersistedPersonTotalsState, persistPersonTotalsState } from '../../lib/screen-filter-persist.js'

const EXPORT_FIELDS = ['name', 'txCount', 'income', 'expense', 'netBalance']
const SORT_OPTIONS = ['balance', 'name', 'income', 'expense', 'count']

export default function PersonTotalsPage() {
  const { t, i18n } = useTranslation()
  const token = useAuthStore((s) => s.token)
  const user = useAuthStore((s) => s.user)
  const userId = user?.id
  const canExport = roleHasPermission(user?.role, PERMISSIONS.REPORTS_EXPORT)
  const savedTotals = getPersistedPersonTotalsState(userId)

  const [datePreset, setDatePreset] = useState(savedTotals.datePreset)
  const [dateFrom, setDateFrom] = useState(savedTotals.dateFrom)
  const [dateTo, setDateTo] = useState(savedTotals.dateTo)
  const [sortBy, setSortBy] = useState(savedTotals.sortBy)
  const [calendar, setCalendar] = useState(getStoredCalendar)
  const [rows, setRows] = useState([])
  const [summary, setSummary] = useState(null)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState(null)
  const [exportDestination, setExportDestination] = useState(EXPORT_DEST_DEVICE)
  const [exportMessage, setExportMessage] = useState(null)

  const loadTotals = useCallback(async (preset, from, to, sort) => {
    setLoading(true)
    setError(null)
    const res = await window.api.transactions.personTotals({
      token,
      datePreset: preset,
      dateFrom: from,
      dateTo: to,
      sortBy: sort
    })
    setLoading(false)
    if (!res.ok) {
      setError(translateError(t, res.error))
      return
    }
    setRows(res.totals.rows)
    setSummary(res.totals.summary)
  }, [token, t])

  function persistTotals(patch) {
    if (userId) persistPersonTotalsState(userId, patch)
  }

  useEffect(() => {
    if (!token) return
    const saved = getPersistedPersonTotalsState(userId)
    let from = saved.dateFrom
    let to = saved.dateTo
    const preset = saved.datePreset || 'this_year'
    const sort = saved.sortBy || 'balance'
    if (!from || !to) {
      const initial = dateRangeForPreset(preset)
      from = initial.from
      to = initial.to
    }
    setDatePreset(preset)
    setDateFrom(from)
    setDateTo(to)
    setSortBy(sort)
    loadTotals(preset, from, to, sort)
  }, [loadTotals, i18n.language, token, userId])

  function handlePresetChange(preset) {
    setDatePreset(preset)
    persistTotals({ datePreset: preset })
    if (preset === 'all') return
    if (preset !== 'custom') {
      const range = dateRangeForPreset(preset)
      if (range) {
        setDateFrom(range.from)
        setDateTo(range.to)
        persistTotals({ dateFrom: range.from, dateTo: range.to })
      }
    }
  }

  function handleApply() {
    persistTotals({ datePreset, dateFrom, dateTo, sortBy })
    loadTotals(datePreset, dateFrom, dateTo, sortBy)
  }

  function handleSortChange(nextSort) {
    setSortBy(nextSort)
    persistTotals({ sortBy: nextSort })
    loadTotals(datePreset, dateFrom, dateTo, nextSort)
  }

  function buildExportRows() {
    return rows.map((row) => ({
      name: row.name,
      txCount: row.count,
      income: row.income,
      expense: row.expense,
      netBalance: row.balance
    }))
  }

  async function handleExport() {
    setExportMessage(null)
    const exportRows = buildExportRows()
    const filename = defaultExcelFilename('person-totals')
    try {
      const workbook = await buildLedgerWorkbook({
        title: 'Ledger Person Totals',
        sheetTitle: 'Person Totals',
        rows: exportRows,
        fields: EXPORT_FIELDS,
        locale: i18n.language,
        aggregates: summary,
        filters: dateFrom && dateTo ? [`${dateFrom} — ${dateTo}`] : [datePreset]
      })
      const result = await shareOrDownloadFile({
        content: bufferToBase64(workbook),
        filename,
        mime: excelMime(),
        encoding: 'base64',
        title: t('personTotals.title'),
        destination: isCapacitorNative() ? exportDestination : 'share'
      })
      if (result?.cancelled) return
      if (result?.savedToDevice) {
        const pathLabel = formatExportResult(result, { filename })
        setExportMessage(t('export.savedToDevice', { path: pathLabel }))
      } else if (result?.savedInApp) {
        const pathLabel = formatExportResult(result, { filename })
        setExportMessage(t('export.savedInApp', { path: pathLabel }))
      } else if (result?.downloaded) {
        setExportMessage(t('importExport.exportDoneMobile', { count: exportRows.length }))
      }
    } catch (err) {
      setError(translateError(t, err?.message) || t('errors.generic'))
    }
  }

  return (
    <div>
      <PageHeader
        title={t('personTotals.title')}
        subtitle={t('personTotals.subtitle')}
        actions={
          canExport && rows.length > 0 && (
            <div className="flex gap-2">
              <SecondaryButton onClick={handleExport}>
                <Download size={14} />
                {t('importExport.formatExcel')}
              </SecondaryButton>
            </div>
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

      <ChartDateFilter
        title={t('personTotals.dateFilterTitle')}
        preset={datePreset}
        from={dateFrom}
        to={dateTo}
        calendar={calendar}
        onPresetChange={handlePresetChange}
        onRangeChange={({ from, to }) => {
          setDatePreset('custom')
          setDateFrom(from)
          setDateTo(to)
        }}
        onCalendarChange={(next) => {
          setCalendar(next)
          setStoredCalendar(next)
        }}
        onApply={handleApply}
        loading={loading}
        applyLabel={t('personTotals.apply')}
      />

      <div className="mb-4 flex flex-wrap items-end gap-4">
        <div className="min-w-[180px]">
          <Label>{t('personTotals.sortBy')}</Label>
          <Select value={sortBy} onChange={(e) => handleSortChange(e.target.value)}>
            {SORT_OPTIONS.map((key) => (
              <option key={key} value={key}>{t(`personTotals.sort.${key}`)}</option>
            ))}
          </Select>
        </div>
        {summary && (
          <div className="text-xs text-ledger-slate">
            {t('personTotals.peopleCount', { count: summary.people })}
          </div>
        )}
      </div>

      {summary && (
        <div className="mb-6">
          <LedgerStatGrid className="md:hidden mb-4">
            <MetricTile label={t('dashboard.totalIncome')} amount={summary.income} tone="green" amountMode="compact" />
            <MetricTile label={t('dashboard.totalExpenses')} amount={summary.expense} tone="red" amountMode="compact" />
            <MetricTile label={t('personTotals.netBalance')} amount={summary.balance} tone={summary.balance >= 0 ? 'green' : 'red'} featured amountMode="compact" />
            <MetricTile label={t('reports.txCount')} value={summary.count} />
          </LedgerStatGrid>
          <div className="hidden md:grid grid-cols-2 sm:grid-cols-4 gap-4">
          <Panel>
            <div className="text-xs text-ledger-slate uppercase tracking-wide2">{t('dashboard.totalIncome')}</div>
            <div className="text-lg text-ledger-green figure mt-1 amount-fit" title={formatCurrencyFull(summary.income)}>
              {formatCurrency(summary.income)}
            </div>
          </Panel>
          <Panel>
            <div className="text-xs text-ledger-slate uppercase tracking-wide2">{t('dashboard.totalExpenses')}</div>
            <div className="text-lg text-ledger-red figure mt-1 amount-fit" title={formatCurrencyFull(summary.expense)}>
              {formatCurrency(summary.expense)}
            </div>
          </Panel>
          <Panel className="bg-ledger-brass/10 border-ledger-brass/30">
            <div className="text-xs text-ledger-brass uppercase tracking-wide2">{t('personTotals.netBalance')}</div>
            <div className={`text-lg figure mt-1 amount-fit ${summary.balance >= 0 ? 'text-ledger-green' : 'text-ledger-red'}`} title={formatCurrencyFull(summary.balance)}>
              {formatCurrency(summary.balance)}
            </div>
          </Panel>
          <Panel>
            <div className="text-xs text-ledger-slate uppercase tracking-wide2">{t('reports.txCount')}</div>
            <div className="text-lg text-paper figure mt-1">{summary.count}</div>
          </Panel>
          </div>
        </div>
      )}

      <section className="bg-surface border border-surface-border rounded-xl md:rounded-lg overflow-hidden">
        <DataCardList
          items={rows}
          emptyMessage={loading ? t('personTotals.loading') : t('personTotals.empty')}
          loading={loading}
          loadingMessage={t('personTotals.loading')}
          renderCard={(row) => (
            <PersonTotalCard row={row} t={t} formatCurrencyFull={formatCurrencyFull} />
          )}
        />

        <div className="hidden md:block overflow-x-auto">
          <table className="w-full text-sm min-w-[720px]">
            <thead>
              <tr className="text-start text-xs uppercase tracking-wide2 text-ledger-slate border-b border-surface-border bg-surface-raised/50">
                <th className="px-5 py-3 font-normal">{t('transactions.colName')}</th>
                <th className="px-5 py-3 font-normal text-end">{t('personTotals.colCount')}</th>
                <th className="px-5 py-3 font-normal text-end">{t('dashboard.totalIncome')}</th>
                <th className="px-5 py-3 font-normal text-end">{t('dashboard.totalExpenses')}</th>
                <th className="px-5 py-3 font-normal text-end">{t('personTotals.netBalance')}</th>
              </tr>
            </thead>
            <tbody>
              {loading && (
                <tr>
                  <td colSpan={5} className="px-5 py-8 text-center text-ledger-slate">
                    {t('personTotals.loading')}
                  </td>
                </tr>
              )}
              {!loading && rows.length === 0 && (
                <tr>
                  <td colSpan={5} className="px-5 py-8 text-center text-ledger-slate">
                    {t('personTotals.empty')}
                  </td>
                </tr>
              )}
              {!loading && rows.map((row) => (
                <tr key={row.name} className="border-b border-surface-border/50 last:border-0 hover:bg-surface-raised/30">
                  <td className="px-5 py-3 text-paper">{row.name}</td>
                  <td className="px-5 py-3 text-end figure text-ledger-slate">{row.count}</td>
                  <td className="px-5 py-3 text-end figure text-ledger-green amount-cell" title={formatCurrencyFull(row.income)}>
                    {formatCurrency(row.income)}
                  </td>
                  <td className="px-5 py-3 text-end figure text-ledger-red amount-cell" title={formatCurrencyFull(row.expense)}>
                    {formatCurrency(row.expense)}
                  </td>
                  <td className={`px-5 py-3 text-end figure font-medium amount-cell ${row.balance >= 0 ? 'text-ledger-green' : 'text-ledger-red'}`} title={formatCurrencyFull(row.balance)}>
                    {formatCurrency(row.balance)}
                  </td>
                </tr>
              ))}
            </tbody>
            {!loading && rows.length > 0 && summary && (
              <tfoot>
                <tr className="border-t-2 border-surface-border bg-surface-raised/40">
                  <td className="px-5 py-3 text-xs uppercase tracking-wide2 text-ledger-slate">
                    {t('transactions.resultTotal')}
                  </td>
                  <td className="px-5 py-3 text-end figure text-paper">{summary.count}</td>
                  <td className="px-5 py-3 text-end figure text-ledger-green amount-cell" title={formatCurrencyFull(summary.income)}>
                    {formatCurrency(summary.income)}
                  </td>
                  <td className="px-5 py-3 text-end figure text-ledger-red amount-cell" title={formatCurrencyFull(summary.expense)}>
                    {formatCurrency(summary.expense)}
                  </td>
                  <td className={`px-5 py-3 text-end figure font-medium amount-cell ${summary.balance >= 0 ? 'text-ledger-green' : 'text-ledger-red'}`} title={formatCurrencyFull(summary.balance)}>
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
