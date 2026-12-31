import { useCallback, useEffect, useMemo, useState } from 'react'
import {
  LineChart, Line, BarChart, Bar, PieChart, Pie, Cell,
  XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer, AreaChart, Area
} from 'recharts'
import { ChevronDown } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import StatCard from '../../components/ui/StatCard.jsx'
import PageHeader, { Panel, ErrorBanner } from '../../components/ui/primitives.jsx'
import ChartDateFilter from '../../components/ui/ChartDateFilter.jsx'
import { ActivityList } from '../../components/mobile/DataCards.jsx'
import { useAuthStore } from '../auth/auth-store.js'
import { formatCurrency, formatDate, signedAmount, formatCurrencyFull } from '../../lib/format.js'
import { chartCurrencyYAxis, chartCurrencyXAxisNumber } from '../../lib/chart-format.js'
import { getStoredCalendar, setStoredCalendar } from '../../lib/calendar-pref.js'
import { translateError } from '../../lib/translate-error.js'
import { translateMessage } from '../../lib/translate-message.js'
import { dateRangeForPreset } from '@shared/date-range.js'
import { getPersistedDashboardState, persistDashboardState } from '../../lib/screen-filter-persist.js'

const PIE_COLORS = ['#1A7F5A', '#B8473D', '#C9A227', '#5B6472']

const GRANULARITIES = [
  { key: 'daily', dataKey: 'dailyTrend', xKey: 'date' },
  { key: 'weekly', dataKey: 'weeklyTrend', xKey: 'week' },
  { key: 'monthly', dataKey: 'monthlyTrend', xKey: 'month' },
  { key: 'yearly', dataKey: 'yearlyTrend', xKey: 'year' }
]

function buildChartFilter(preset, from, to) {
  if (preset === 'all') return { datePreset: 'all' }
  if (preset === 'custom') return { datePreset: 'custom', dateFrom: from, dateTo: to }
  return { datePreset: preset, dateFrom: from, dateTo: to }
}

export default function DashboardPage() {
  const { t, i18n } = useTranslation()
  const token = useAuthStore((s) => s.token)
  const userId = useAuthStore((s) => s.user?.id)
  const savedDash = getPersistedDashboardState(userId)
  const [summary, setSummary] = useState(null)
  const [charts, setCharts] = useState(null)
  const [insights, setInsights] = useState([])
  const [error, setError] = useState(null)
  const [chartsLoading, setChartsLoading] = useState(false)
  const [calendar, setCalendar] = useState(getStoredCalendar)

  const [datePreset, setDatePreset] = useState(savedDash.datePreset)
  const [dateFrom, setDateFrom] = useState(savedDash.dateFrom)
  const [dateTo, setDateTo] = useState(savedDash.dateTo)

  const [granularity, setGranularity] = useState(savedDash.granularity)
  const [showIncome, setShowIncome] = useState(savedDash.showIncome)
  const [showExpense, setShowExpense] = useState(savedDash.showExpense)
  const [showMoreStats, setShowMoreStats] = useState(false)

  const loadCharts = useCallback(async (preset, from, to) => {
    setChartsLoading(true)
    const chartsRes = await window.api.dashboard.charts({
      token,
      ...buildChartFilter(preset, from, to)
    })
    setChartsLoading(false)
    if (chartsRes.ok) setCharts(chartsRes.charts)
  }, [token])

  function persistDash(patch) {
    if (userId) persistDashboardState(userId, patch)
  }

  useEffect(() => {
    if (!userId) return
    const saved = getPersistedDashboardState(userId)
    setDatePreset(saved.datePreset)
    setGranularity(saved.granularity)
    setShowIncome(saved.showIncome)
    setShowExpense(saved.showExpense)
    let from = saved.dateFrom
    let to = saved.dateTo
    if (!from || !to) {
      const initial = dateRangeForPreset(saved.datePreset || 'this_year')
      from = initial.from
      to = initial.to
      setDateFrom(from)
      setDateTo(to)
    } else {
      setDateFrom(from)
      setDateTo(to)
    }
  }, [userId])

  useEffect(() => {
    if (!token) return
    const saved = getPersistedDashboardState(userId)
    let from = saved.dateFrom
    let to = saved.dateTo
    if (!from || !to) {
      const initial = dateRangeForPreset(saved.datePreset || 'this_year')
      from = initial.from
      to = initial.to
    }

    async function load() {
      const [summaryRes, insightsRes] = await Promise.all([
        window.api.dashboard.summary({ token }),
        window.api.reports.insights({ token })
      ])
      if (!summaryRes.ok) {
        setError(translateError(t, summaryRes.error))
        return
      }
      setSummary(summaryRes.summary)
      setInsights(insightsRes.ok ? insightsRes.insights : [])
      await loadCharts(saved.datePreset || 'this_year', from, to)
    }
    load()
  }, [token, t, i18n.language, loadCharts, userId])

  function handlePresetChange(preset) {
    setDatePreset(preset)
    persistDash({ datePreset: preset })
    if (preset === 'all') return
    if (preset !== 'custom') {
      const range = dateRangeForPreset(preset)
      if (range) {
        setDateFrom(range.from)
        setDateTo(range.to)
        persistDash({ dateFrom: range.from, dateTo: range.to })
      }
    }
  }

  function handleApplyCharts() {
    persistDash({ datePreset, dateFrom, dateTo, granularity, showIncome, showExpense })
    loadCharts(datePreset, dateFrom, dateTo)
  }

  const activeGran = GRANULARITIES.find((g) => g.key === granularity) ?? GRANULARITIES[2]
  const trendData = useMemo(() => charts?.[activeGran.dataKey] ?? [], [charts, activeGran.dataKey])
  const balanceData = useMemo(() => charts?.balanceOverTime ?? [], [charts])
  const pieData = useMemo(
    () => (charts?.distribution ?? []).map((d) => ({ name: d.type, value: d.total })),
    [charts]
  )

  if (!summary) {
    return (
      <div>
        <PageHeader title={t('dashboard.title')} subtitle={t('dashboard.subtitle')} />
        <ErrorBanner message={error} />
        {!error && <div className="text-ledger-slate text-sm">{t('dashboard.loading')}</div>}
      </div>
    )
  }

  return (
    <div>
      <PageHeader title={t('dashboard.title')} subtitle={t('dashboard.subtitle')} />

      <ErrorBanner message={error} />

      {insights.length > 0 && (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-3 mb-6">
          {insights.slice(0, 4).map((item, i) => (
            <div
              key={i}
              className={`text-sm px-4 py-3 rounded-md border ${
                item.type === 'danger'
                  ? 'border-ledger-red/30 bg-ledger-red/10 text-ledger-red'
                  : item.type === 'positive'
                    ? 'border-ledger-green/30 bg-ledger-green/10 text-ledger-green'
                    : item.type === 'warning'
                      ? 'border-ledger-brass/30 bg-ledger-brass/10 text-ledger-brass'
                      : 'border-surface-border bg-surface text-ledger-slate'
              }`}
            >
              {translateMessage(t, item.key, item.params, item.currency)}
            </div>
          ))}
        </div>
      )}

      <div className="grid grid-cols-2 sm:grid-cols-2 xl:grid-cols-4 gap-3 md:gap-4 mb-4">
        <StatCard label={t('dashboard.currentBalance')} amount={summary.balance} tone={summary.balance >= 0 ? 'positive' : 'negative'} signature amountMode="compact" />
        <StatCard label={t('dashboard.totalIncome')} amount={summary.totalIncome} tone="positive" amountMode="compact" />
        <StatCard label={t('dashboard.totalExpenses')} amount={summary.totalExpense} tone="negative" amountMode="compact" />
        <StatCard label={t('dashboard.transactions')} value={summary.transactionCount} tone="accent" />
      </div>

      <button
        type="button"
        onClick={() => setShowMoreStats((v) => !v)}
        className="md:hidden w-full flex items-center justify-center gap-1.5 py-2 mb-4 text-xs text-ledger-slate hover:text-paper transition"
      >
        {showMoreStats ? t('mobile.showLess') : t('mobile.showMore')}
        <ChevronDown size={14} className={`transition-transform ${showMoreStats ? 'rotate-180' : ''}`} />
      </button>

      <div className={`${showMoreStats ? 'grid' : 'hidden md:grid'} grid-cols-2 sm:grid-cols-4 xl:grid-cols-6 gap-3 md:gap-4 mb-4 md:mb-8`}>
        <StatCard label={t('dashboard.today')} value={summary.todayCount} />
        <StatCard label={t('dashboard.thisWeek')} value={summary.weekCount} />
        <StatCard label={t('dashboard.thisMonth')} value={summary.monthCount} />
        <StatCard label={t('dashboard.thisYear')} value={summary.yearCount} />
        <StatCard label={t('dashboard.avgDaily')} amount={summary.avgDailySpending} amountMode="compact" />
        <StatCard label={t('dashboard.avgMonthly')} amount={summary.avgMonthlySpending} amountMode="compact" />
      </div>

      <div className={`${showMoreStats ? 'grid' : 'hidden md:grid'} grid-cols-1 sm:grid-cols-2 gap-3 md:gap-4 mb-6 md:mb-8`}>
        <StatCard label={t('dashboard.highestExpense')} amount={summary.highestExpense?.amount} sublabel={summary.highestExpense?.name} tone="negative" amountMode="compact" />
        <StatCard label={t('dashboard.highestIncome')} amount={summary.highestIncome?.amount} sublabel={summary.highestIncome?.name} tone="positive" amountMode="compact" />
      </div>

      <ChartDateFilter
        preset={datePreset}
        from={dateFrom}
        to={dateTo}
        calendar={calendar}
        onPresetChange={handlePresetChange}
        onRangeChange={({ from, to }) => {
          setDatePreset('custom')
          setDateFrom(from)
          setDateTo(to)
          persistDash({ datePreset: 'custom', dateFrom: from, dateTo: to })
        }}
        onCalendarChange={(next) => {
          setCalendar(next)
          setStoredCalendar(next)
        }}
        onApply={handleApplyCharts}
        loading={chartsLoading}
        applyLabel={t('dashboard.applyCharts')}
      />

      <div className="grid grid-cols-1 xl:grid-cols-2 gap-6 mb-8">
        <Panel
          title={t('dashboard.chartTitle')}
          collapsible
          actions={
            <div className="flex flex-wrap items-center gap-1.5 overflow-x-auto max-w-full pb-1 md:pb-0">
              {GRANULARITIES.map((g) => (
                <button
                  key={g.key}
                  onClick={() => {
                    setGranularity(g.key)
                    persistDash({ granularity: g.key })
                  }}
                  className={`text-xs px-2 py-1 rounded border transition ${
                    granularity === g.key
                      ? 'border-ledger-brass text-ledger-brass bg-ledger-brass/10'
                      : 'border-surface-border text-ledger-slate hover:text-paper'
                  }`}
                >
                  {t(`dashboard.gran.${g.key}`)}
                </button>
              ))}
              <span className="w-px h-4 bg-surface-border mx-1" />
              <button
                onClick={() => {
                  setShowIncome((v) => {
                    const next = !v
                    persistDash({ showIncome: next })
                    return next
                  })
                }}
                className={`text-xs px-2 py-1 rounded border transition ${showIncome ? 'border-ledger-green text-ledger-green bg-ledger-green/10' : 'border-surface-border text-ledger-slate'}`}
              >
                {t('dashboard.chartIncome')}
              </button>
              <button
                onClick={() => {
                  setShowExpense((v) => {
                    const next = !v
                    persistDash({ showExpense: next })
                    return next
                  })
                }}
                className={`text-xs px-2 py-1 rounded border transition ${showExpense ? 'border-ledger-red text-ledger-red bg-ledger-red/10' : 'border-surface-border text-ledger-slate'}`}
              >
                {t('dashboard.chartExpense')}
              </button>
            </div>
          }
        >
          <div className="h-56 md:h-56 min-h-[220px]">
            <ResponsiveContainer width="100%" height="100%">
              <LineChart data={trendData}>
                <CartesianGrid strokeDasharray="3 3" stroke="rgb(var(--c-surface-border))" />
                <XAxis dataKey={activeGran.xKey} stroke="rgb(var(--c-slate))" fontSize={11} />
                <YAxis stroke="rgb(var(--c-slate))" {...chartCurrencyYAxis} />
                <Tooltip contentStyle={{ background: 'rgb(var(--c-surface-raised))', border: '1px solid rgb(var(--c-surface-border))', fontSize: 12 }} formatter={(v, n) => [formatCurrency(v), n === 'income' ? t('dashboard.chartIncome') : t('dashboard.chartExpense')]} />
                {showIncome && <Line type="monotone" dataKey="income" stroke="#1A7F5A" strokeWidth={2} dot={false} />}
                {showExpense && <Line type="monotone" dataKey="expense" stroke="#B8473D" strokeWidth={2} dot={false} />}
              </LineChart>
            </ResponsiveContainer>
          </div>
        </Panel>

        <Panel title={t('dashboard.balanceOverTime')} collapsible>
          <div className="h-56 md:h-56 min-h-[220px]">
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={balanceData}>
                <CartesianGrid strokeDasharray="3 3" stroke="rgb(var(--c-surface-border))" />
                <XAxis dataKey="date" stroke="rgb(var(--c-slate))" fontSize={11} />
                <YAxis stroke="rgb(var(--c-slate))" {...chartCurrencyYAxis} />
                <Tooltip contentStyle={{ background: 'rgb(var(--c-surface-raised))', border: '1px solid rgb(var(--c-surface-border))', fontSize: 12 }} formatter={(v) => formatCurrency(v)} />
                <Area type="monotone" dataKey="balance" stroke="#C9A227" fill="#C9A22733" strokeWidth={2} />
              </AreaChart>
            </ResponsiveContainer>
          </div>
        </Panel>

        <Panel title={t('dashboard.topCategories')} collapsible>
          <div className="h-56 md:h-56 min-h-[220px]">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={charts?.topCategories ?? []} layout="vertical">
                <CartesianGrid strokeDasharray="3 3" stroke="rgb(var(--c-surface-border))" />
                <XAxis type="number" stroke="rgb(var(--c-slate))" fontSize={11} {...chartCurrencyXAxisNumber} />
                <YAxis type="category" dataKey="name" stroke="rgb(var(--c-slate))" fontSize={10} width={80} />
                <Tooltip contentStyle={{ background: 'rgb(var(--c-surface-raised))', border: '1px solid rgb(var(--c-surface-border))', fontSize: 12 }} formatter={(v) => formatCurrency(v)} />
                <Bar dataKey="total" fill="#B8473D" radius={[0, 4, 4, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </Panel>

        <Panel title={t('dashboard.distribution')} collapsible>
          <div className="h-56 md:h-56 min-h-[220px]">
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
      </div>

      <div className="grid grid-cols-1 xl:grid-cols-2 gap-6 mb-8">
        <Panel title={t('dashboard.frequentNames')}>
          <ul className="space-y-2">
            {(summary.frequentNames ?? []).map((item) => (
              <li key={item.name} className="flex justify-between text-sm">
                <span className="text-paper">{item.name}</span>
                <span className="text-ledger-slate figure">{item.count}×</span>
              </li>
            ))}
            {(summary.frequentNames ?? []).length === 0 && (
              <li className="text-sm text-ledger-slate">{t('dashboard.noTransactions')}</li>
            )}
          </ul>
        </Panel>

        <Panel title={t('dashboard.recentActivity')}>
          <ActivityList
            items={summary.recent}
            formatDate={formatDate}
            signedAmount={signedAmount}
            formatCurrencyFull={formatCurrencyFull}
            t={t}
          />
          <table className="hidden md:table w-full text-sm">
            <thead>
              <tr className="text-start text-xs uppercase tracking-wide2 text-ledger-slate border-b border-surface-border">
                <th className="pb-2 font-normal">{t('dashboard.colName')}</th>
                <th className="pb-2 font-normal">{t('dashboard.colDate')}</th>
                <th className="pb-2 font-normal text-end">{t('dashboard.colAmount')}</th>
              </tr>
            </thead>
            <tbody>
              {summary.recent.map((tx) => (
                <tr key={tx.id} className="border-b border-surface-border/50 last:border-0">
                  <td className="py-2.5 text-paper">{tx.name}</td>
                  <td className="py-2.5 text-ledger-slate">{formatDate(tx.tx_date)}</td>
                  <td className={`py-2.5 text-end figure amount-cell ${tx.type === 'income' ? 'text-ledger-green' : 'text-ledger-red'}`} title={formatCurrencyFull(tx.amount)}>
                    {signedAmount(tx.type, tx.amount)}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </Panel>
      </div>
    </div>
  )
}
