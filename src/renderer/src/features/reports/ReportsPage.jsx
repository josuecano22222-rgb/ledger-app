import { useEffect, useMemo, useState } from 'react'
import { Download, Printer } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import {
  BarChart, Bar, LineChart, Line, PieChart, Pie, Cell,
  XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer, AreaChart, Area
} from 'recharts'
import { useAuthStore } from '../auth/auth-store.js'
import { formatCurrency, formatDate, formatCurrencyFull } from '../../lib/format.js'
import { chartCurrencyYAxis, chartCurrencyXAxisNumber } from '../../lib/chart-format.js'
import { getStoredCalendar, setStoredCalendar } from '../../lib/calendar-pref.js'
import { translateError } from '../../lib/translate-error.js'
import { PERMISSIONS, roleHasPermission } from '@shared/permissions.js'
import { dateRangeForPreset, REPORT_TYPE_PRESETS } from '@shared/date-range.js'
import PageHeader, { Panel, ErrorBanner, SecondaryButton, Label, Select } from '../../components/ui/primitives.jsx'
import DateFilterPanel from '../../components/ui/DateFilterPanel.jsx'
import { openPrintCenter } from '../../lib/print-center.js'
import { isCapacitorNative, shareOrDownloadFile } from '../../lib/platform.js'
import { formatExportResult } from '../../lib/export-path.js'
import { ReportTransactionList } from '../../components/mobile/DataCards.jsx'
import { LedgerStatGrid, MetricTile } from '../../components/mobile/LedgerDataDisplay.jsx'
import ExportDestinationPicker, { EXPORT_DEST_DEVICE } from '../../components/mobile/ExportDestinationPicker.jsx'
import { getPersistedReportsState, persistReportsState } from '../../lib/screen-filter-persist.js'

const REPORT_TYPES = ['daily', 'weekly', 'monthly', 'quarterly', 'yearly', 'custom']
const PIE_COLORS = ['#1A7F5A', '#B8473D', '#C9A227', '#5B6472']

function rangeForReportType(type) {
  if (type === 'custom') return null
  const preset = REPORT_TYPE_PRESETS[type]
  return preset ? dateRangeForPreset(preset) : null
}

export default function ReportsPage() {
  const { t, i18n } = useTranslation()
  const token = useAuthStore((s) => s.token)
  const user = useAuthStore((s) => s.user)
  const userId = user?.id
  const canExport = roleHasPermission(user?.role, PERMISSIONS.REPORTS_EXPORT)
  const savedReports = getPersistedReportsState(userId)

  const [type, setType] = useState(savedReports.type)
  const [from, setFrom] = useState(savedReports.from)
  const [to, setTo] = useState(savedReports.to)
  const [report, setReport] = useState(null)
  const [statistics, setStatistics] = useState(null)
  const [error, setError] = useState(null)
  const [loading, setLoading] = useState(false)
  const [calendar, setCalendar] = useState(getStoredCalendar)
  const [exportDestination, setExportDestination] = useState(EXPORT_DEST_DEVICE)
  const [exportMessage, setExportMessage] = useState(null)

  const pieData = useMemo(
    () => (report?.charts?.distribution ?? []).map((d) => ({ name: d.type, value: d.total })),
    [report]
  )

  async function generate(activeFrom = from, activeTo = to) {
    if (!activeFrom || !activeTo) return
    setLoading(true)
    setError(null)
    const [reportRes, statsRes] = await Promise.all([
      window.api.reports.generate({ token, type, from: activeFrom, to: activeTo }),
      window.api.reports.statistics({ token, from: activeFrom, to: activeTo })
    ])
    setLoading(false)
    if (!reportRes.ok) {
      setError(translateError(t, reportRes.error))
      return
    }
    setReport(reportRes.report)
    if (statsRes.ok) setStatistics(statsRes.statistics)
  }

  function persistReports(patch) {
    if (userId) persistReportsState(userId, patch)
  }

  useEffect(() => {
    if (!token) return
    const saved = getPersistedReportsState(userId)
    const reportType = saved.type || 'monthly'
    let activeFrom = saved.from
    let activeTo = saved.to
    if (!activeFrom || !activeTo) {
      const initial = rangeForReportType(reportType)
      if (initial) {
        activeFrom = initial.from
        activeTo = initial.to
      }
    }
    setType(reportType)
    if (activeFrom && activeTo) {
      setFrom(activeFrom)
      setTo(activeTo)
      generate(activeFrom, activeTo)
    }
  }, [token, i18n.language, userId])

  function handleTypeChange(nextType) {
    setType(nextType)
    persistReports({ type: nextType })
    if (nextType !== 'custom') {
      const range = rangeForReportType(nextType)
      if (range) {
        setFrom(range.from)
        setTo(range.to)
        persistReports({ from: range.from, to: range.to })
      }
    }
  }

  async function handleExport() {
    setExportMessage(null)
    const res = await window.api.reports.export({ token, format: 'xlsx', type, from, to, locale: i18n.language })
    if (!res.ok) {
      setError(translateError(t, res.error))
      return
    }
    try {
      const filename = res.export.filename ?? `ledger-report.xlsx`
      const result = await shareOrDownloadFile({
        content: res.export.content,
        filename,
        mime: res.export.mime,
        encoding: res.export.encoding,
        title: t('reports.title'),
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
        setExportMessage(t('importExport.exportDoneMobile', { count: report?.totals?.count ?? 0 }))
      }
    } catch (err) {
      setError(translateError(t, err?.message) || t('errors.generic'))
    }
  }

  async function handlePrint() {
    if (!report) return
    setExportMessage(null)
    try {
      const result = await openPrintCenter({
        title: t('reports.title'),
        report,
        t,
        formatCurrency,
        formatDate,
        locale: i18n.language,
        token,
        destination: isCapacitorNative() ? exportDestination : 'share'
      })
      if (result?.cancelled) return
      if (result?.savedPath) {
        setExportMessage(t('print.pdfSaved', { path: result.savedPath }))
      } else if (result?.downloaded || result?.saved) {
        setExportMessage(t('print.pdfReady'))
      }
    } catch (err) {
      setError(translateError(t, err?.message) || t('errors.generic'))
    }
  }

  return (
    <div>
      <PageHeader
        title={t('reports.title')}
        subtitle={t('reports.subtitle')}
        actions={
          canExport && (
            <div className="flex gap-2">
              <SecondaryButton onClick={handleExport}>
                <Download size={14} /> {t('importExport.formatExcel')}
              </SecondaryButton>
              {!isCapacitorNative() && (
                <SecondaryButton onClick={handlePrint}>
                  <Printer size={14} /> {t('print.savePdf')}
                </SecondaryButton>
              )}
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

      {isCapacitorNative() && canExport && (
        <div className="mb-4">
          <ExportDestinationPicker value={exportDestination} onChange={setExportDestination} />
        </div>
      )}

      <DateFilterPanel
        title={t('reports.dateFilterTitle')}
        leading={(
          <div>
            <Label>{t('reports.reportType')}</Label>
            <Select value={type} onChange={(e) => handleTypeChange(e.target.value)}>
              {REPORT_TYPES.map((rt) => (
                <option key={rt} value={rt}>{t(`reports.types.${rt}`)}</option>
              ))}
            </Select>
          </div>
        )}
        from={from}
        to={to}
        calendar={calendar}
        onRangeChange={({ from: nextFrom, to: nextTo }) => {
          setType('custom')
          setFrom(nextFrom)
          setTo(nextTo)
          persistReports({ type: 'custom', from: nextFrom, to: nextTo })
        }}
        onCalendarChange={(next) => {
          setCalendar(next)
          setStoredCalendar(next)
        }}
        onApply={() => {
          persistReports({ type, from, to })
          generate()
        }}
        applyLabel={t('reports.generate')}
        loading={loading}
        applyDisabled={!from || !to}
      />

      {report && (
        <>
          <div className="mb-6">
            <LedgerStatGrid className="md:hidden">
              <MetricTile label={t('dashboard.totalIncome')} amount={report.totals.income} tone="green" amountMode="compact" />
              <MetricTile label={t('dashboard.totalExpenses')} amount={report.totals.expense} tone="red" amountMode="compact" />
              <MetricTile label={t('transactions.resultTotal')} amount={report.totals.income + report.totals.expense} tone="brass" featured amountMode="compact" />
              <MetricTile label={t('reports.avgAmount')} amount={report.totals.avg_amount} amountMode="compact" />
              <MetricTile label={t('reports.txCount')} value={report.totals.count} />
            </LedgerStatGrid>
            <div className="hidden md:grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-4">
            <Panel>
              <div className="text-xs text-ledger-slate uppercase tracking-wide2">{t('dashboard.totalIncome')}</div>
              <div className="text-lg text-ledger-green figure mt-1">{formatCurrency(report.totals.income)}</div>
            </Panel>
            <Panel>
              <div className="text-xs text-ledger-slate uppercase tracking-wide2">{t('dashboard.totalExpenses')}</div>
              <div className="text-lg text-ledger-red figure mt-1">{formatCurrency(report.totals.expense)}</div>
            </Panel>
            <Panel className="bg-ledger-brass/10 border-ledger-brass/30">
              <div className="text-xs text-ledger-brass uppercase tracking-wide2">{t('transactions.resultTotal')}</div>
              <div className="text-lg text-ledger-brass figure mt-1">{formatCurrency(report.totals.income + report.totals.expense)}</div>
            </Panel>
            <Panel>
              <div className="text-xs text-ledger-slate uppercase tracking-wide2">{t('reports.avgAmount')}</div>
              <div className="text-lg text-paper figure mt-1">{formatCurrency(report.totals.avg_amount)}</div>
            </Panel>
            <Panel>
              <div className="text-xs text-ledger-slate uppercase tracking-wide2">{t('reports.txCount')}</div>
              <div className="text-lg text-paper figure mt-1">{report.totals.count}</div>
            </Panel>
            </div>
          </div>

          {report.comparison && (
            <Panel title={t('reports.comparison')} className="mb-6">
              <p className="text-sm text-ledger-slate">
                {t('reports.growth', { pct: report.comparison.growthPct })}
              </p>
            </Panel>
          )}

          <div className="grid grid-cols-1 xl:grid-cols-2 gap-6 mb-6">
            <Panel title={t('reports.dailyBreakdown')}>
              <div className="h-56">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={report.dailyBreakdown}>
                    <CartesianGrid strokeDasharray="3 3" stroke="rgb(var(--c-surface-border))" />
                    <XAxis dataKey="date" stroke="rgb(var(--c-slate))" fontSize={10} />
                    <YAxis stroke="rgb(var(--c-slate))" {...chartCurrencyYAxis} />
                    <Tooltip contentStyle={{ background: 'rgb(var(--c-surface-raised))', border: '1px solid rgb(var(--c-surface-border))', fontSize: 12 }} />
                    <Bar dataKey="expense" fill="#B8473D" name={t('dashboard.chartExpense')} />
                    <Bar dataKey="income" fill="#1A7F5A" name={t('dashboard.chartIncome')} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </Panel>

            <Panel title={t('dashboard.balanceOverTime')}>
              <div className="h-56">
                <ResponsiveContainer width="100%" height="100%">
                  <AreaChart data={report.charts?.balanceOverTime ?? []}>
                    <CartesianGrid strokeDasharray="3 3" stroke="rgb(var(--c-surface-border))" />
                    <XAxis dataKey="date" stroke="rgb(var(--c-slate))" fontSize={10} />
                    <YAxis stroke="rgb(var(--c-slate))" {...chartCurrencyYAxis} />
                    <Tooltip contentStyle={{ background: 'rgb(var(--c-surface-raised))', border: '1px solid rgb(var(--c-surface-border))', fontSize: 12 }} formatter={(v) => formatCurrency(v)} />
                    <Area type="monotone" dataKey="balance" stroke="#C9A227" fill="#C9A22733" strokeWidth={2} />
                  </AreaChart>
                </ResponsiveContainer>
              </div>
            </Panel>

            <Panel title={t('dashboard.topCategories')}>
              <div className="h-56">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={report.charts?.topCategories ?? []} layout="vertical">
                    <CartesianGrid strokeDasharray="3 3" stroke="rgb(var(--c-surface-border))" />
                    <XAxis type="number" stroke="rgb(var(--c-slate))" fontSize={10} {...chartCurrencyXAxisNumber} />
                    <YAxis type="category" dataKey="name" stroke="rgb(var(--c-slate))" fontSize={10} width={80} />
                    <Tooltip contentStyle={{ background: 'rgb(var(--c-surface-raised))', border: '1px solid rgb(var(--c-surface-border))', fontSize: 12 }} formatter={(v) => formatCurrency(v)} />
                    <Bar dataKey="total" fill="#B8473D" radius={[0, 4, 4, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </Panel>

            <Panel title={t('dashboard.distribution')}>
              <div className="h-56">
                <ResponsiveContainer width="100%" height="100%">
                  <PieChart>
                    <Pie data={pieData} dataKey="value" nameKey="name" cx="50%" cy="50%" innerRadius={50} outerRadius={80} paddingAngle={2}>
                      {pieData.map((_, i) => (
                        <Cell key={i} fill={PIE_COLORS[i % PIE_COLORS.length]} />
                      ))}
                    </Pie>
                    <Tooltip contentStyle={{ background: 'rgb(var(--c-surface-raised))', border: '1px solid rgb(var(--c-surface-border))', fontSize: 12 }} formatter={(v) => formatCurrency(v)} />
                  </PieChart>
                </ResponsiveContainer>
              </div>
            </Panel>

            <Panel title={t('dashboard.chartTitle')} className="xl:col-span-2">
              <div className="h-56">
                <ResponsiveContainer width="100%" height="100%">
                  <LineChart data={report.charts?.monthlyTrend ?? []}>
                    <CartesianGrid strokeDasharray="3 3" stroke="rgb(var(--c-surface-border))" />
                    <XAxis dataKey="month" stroke="rgb(var(--c-slate))" fontSize={10} />
                    <YAxis stroke="rgb(var(--c-slate))" {...chartCurrencyYAxis} />
                    <Tooltip contentStyle={{ background: 'rgb(var(--c-surface-raised))', border: '1px solid rgb(var(--c-surface-border))', fontSize: 12 }} formatter={(v, n) => [formatCurrency(v), n === 'income' ? t('dashboard.chartIncome') : t('dashboard.chartExpense')]} />
                    <Line type="monotone" dataKey="income" stroke="#1A7F5A" strokeWidth={2} dot={false} />
                    <Line type="monotone" dataKey="expense" stroke="#B8473D" strokeWidth={2} dot={false} />
                  </LineChart>
                </ResponsiveContainer>
              </div>
            </Panel>
          </div>

          <Panel title={t('reports.transactions')}>
            <ReportTransactionList
              transactions={report.txs}
              formatDate={formatDate}
              formatCurrency={formatCurrency}
              formatCurrencyFull={formatCurrencyFull}
              t={t}
            />
            <table className="hidden md:table w-full text-sm">
              <thead>
                <tr className="text-start text-xs uppercase tracking-wide2 text-ledger-slate border-b border-surface-border">
                  <th className="pb-2 font-normal">{t('dashboard.colName')}</th>
                  <th className="pb-2 font-normal">{t('dashboard.colDate')}</th>
                  <th className="pb-2 font-normal">{t('transactions.colType')}</th>
                  <th className="pb-2 font-normal text-end">{t('dashboard.colAmount')}</th>
                </tr>
              </thead>
              <tbody>
                {report.txs.map((tx) => (
                  <tr key={tx.id} className="border-b border-surface-border/50">
                    <td className="py-2 text-paper">{tx.name}</td>
                    <td className="py-2 text-ledger-slate">{formatDate(tx.tx_date)}</td>
                    <td className="py-2 text-ledger-slate">{tx.type === 'income' ? t('transactions.typeIncome') : t('transactions.typeExpense')}</td>
                    <td className="py-2 text-end figure amount-cell" title={formatCurrencyFull(tx.amount)}>{formatCurrency(tx.amount)}</td>
                  </tr>
                ))}
              </tbody>
              {report.txs.length > 0 && (
                <tfoot>
                  <tr className="border-t-2 border-surface-border">
                    <td className="py-2.5 text-xs uppercase tracking-wide2 text-ledger-slate" colSpan={3}>
                      {t('transactions.resultTotal')}
                    </td>
                    <td className="py-2.5 text-end figure text-ledger-brass font-medium amount-cell" title={formatCurrencyFull(report.txs.reduce((s, tx) => s + tx.amount, 0))}>
                      {formatCurrency(report.txs.reduce((s, tx) => s + tx.amount, 0))}
                    </td>
                  </tr>
                </tfoot>
              )}
            </table>
          </Panel>
        </>
      )}

      {statistics && (
        <Panel title={t('reports.statistics')} className="mt-8">
          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-4 text-sm">
            <div><span className="text-ledger-slate">{t('reports.median')}:</span> <span className="figure text-paper">{formatCurrency(statistics.median)}</span></div>
            <div><span className="text-ledger-slate">{t('reports.savingsPct')}:</span> <span className="figure text-paper">{statistics.savingsPct?.toFixed(1)}%</span></div>
            <div><span className="text-ledger-slate">{t('reports.expenseRatio')}:</span> <span className="figure text-paper">{statistics.expenseRatio?.toFixed(1)}%</span></div>
            <div><span className="text-ledger-slate">{t('reports.txCount')}:</span> <span className="figure text-paper">{statistics.transactionCount}</span></div>
          </div>
        </Panel>
      )}
    </div>
  )
}
