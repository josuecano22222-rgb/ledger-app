import { useCallback, useState } from 'react'
import { ChevronDown, Plus } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import clsx from 'clsx'
import { formatCurrency, formatDate, signedAmount, formatCurrencyFull } from '../../lib/format.js'
import { useIsMobile } from '../../lib/use-mobile.js'
import { SelectionCheckbox } from './BulkActionBar.jsx'
import { LedgerTransactionCard, LedgerStatGrid, MetricTile } from './LedgerDataDisplay.jsx'
import VirtualList from './VirtualList.jsx'
import { isCapacitorNative } from '../../lib/platform.js'

export function SummaryStrip({ aggregates }) {
  const { t } = useTranslation()
  const [open, setOpen] = useState(false)

  if (!aggregates) return null

  const safeNum = (v) => Number(v) || 0

  const primary = [
    {
      label: t('transactions.resultTotal'),
      amount: safeNum(aggregates.totalAmount),
      tone: 'brass',
      featured: true
    },
    {
      label: t('transactions.resultBalance'),
      amount: safeNum(aggregates.balance),
      tone: safeNum(aggregates.balance) >= 0 ? 'green' : 'red',
      featured: true
    }
  ]

  const secondary = [
    { label: t('transactions.resultCount'), value: aggregates.count ?? 0, tone: 'default' },
    { label: t('dashboard.totalIncome'), amount: safeNum(aggregates.totalIncome), tone: 'green' },
    { label: t('dashboard.totalExpenses'), amount: safeNum(aggregates.totalExpense), tone: 'red' },
    { label: t('transactions.resultAvg'), amount: safeNum(aggregates.avgAmount), tone: 'default' },
    {
      label: t('transactions.resultRange'),
      value: `${formatCurrency(safeNum(aggregates.minAmount))}–${formatCurrency(safeNum(aggregates.maxAmount))}`,
      tone: 'default'
    }
  ]

  return (
    <div className="md:hidden mb-4">
      <LedgerStatGrid>
        {primary.map((item) => (
          <MetricTile
            key={item.label}
            label={item.label}
            amount={item.amount}
            value={item.value}
            tone={item.tone}
            featured={item.featured}
            amountMode="compact"
          />
        ))}
      </LedgerStatGrid>
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        className="mt-2.5 w-full flex items-center justify-center gap-1.5 py-2.5 text-xs text-ledger-slate hover:text-paper transition rounded-lg border border-surface-border/60 bg-surface/50"
      >
        {open ? t('mobile.showLess') : t('mobile.showMore')}
        <ChevronDown size={14} className={clsx('transition-transform', open && 'rotate-180')} />
      </button>
      {open && (
        <LedgerStatGrid className="mt-2">
          {secondary.map((item) => (
            <MetricTile key={item.label} label={item.label} amount={item.amount} value={item.value} tone={item.tone} amountMode="compact" />
          ))}
        </LedgerStatGrid>
      )}
    </div>
  )
}

export default function TransactionCardList({
  transactions,
  loading,
  emptyMessage,
  canEdit,
  canDelete,
  onEdit,
  onDelete,
  selectionEnabled = false,
  selectedIds,
  onToggleSelect,
  onLoadMore,
  hasMore = false,
  loadingMore = false
}) {
  const { t } = useTranslation()
  const isMobile = useIsMobile()
  const useVirtual = isMobile && (isCapacitorNative() || transactions.length > 40)

  const handleNearEnd = useCallback(() => {
    if (hasMore && !loadingMore) onLoadMore?.()
  }, [hasMore, loadingMore, onLoadMore])

  const renderRow = useCallback(
    (tx) => (
      <LedgerTransactionCard
        tx={tx}
        t={t}
        formatDate={formatDate}
        signedAmount={signedAmount}
        formatCurrencyFull={formatCurrencyFull}
        selected={selectedIds?.has(tx.id)}
        selectionEnabled={selectionEnabled}
        onToggleSelect={onToggleSelect}
        onEdit={onEdit}
        onDelete={onDelete}
        canEdit={canEdit}
        canDelete={canDelete}
        SelectionCheckbox={SelectionCheckbox}
      />
    ),
    [
      t,
      selectedIds,
      selectionEnabled,
      onToggleSelect,
      onEdit,
      onDelete,
      canEdit,
      canDelete
    ]
  )

  if (!isMobile) return null

  if (loading) {
    return (
      <div className="md:hidden py-14 text-center">
        <div className="ledger-spinner mx-auto mb-3" />
        <p className="text-sm text-ledger-slate">{t('transactions.loading')}</p>
      </div>
    )
  }

  if (transactions.length === 0) {
    return <div className="md:hidden py-14 text-center text-ledger-slate text-sm">{emptyMessage}</div>
  }

  if (useVirtual) {
    return (
      <div className="md:hidden">
        <VirtualList
          items={transactions}
          renderRow={renderRow}
          onNearEnd={hasMore ? handleNearEnd : undefined}
        />
        {loadingMore && (
          <div className="py-4 text-center text-xs text-ledger-slate">{t('transactions.loading')}</div>
        )}
      </div>
    )
  }

  return (
    <ul className="md:hidden space-y-2.5">
      {transactions.map((tx) => (
        <li key={tx.id}>{renderRow(tx)}</li>
      ))}
    </ul>
  )
}

export function Fab({ onClick, label, children }) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-label={label}
      className="md:hidden fixed z-40 end-4 bottom-[calc(4.5rem+env(safe-area-inset-bottom,0px))] flex items-center justify-center w-14 h-14 rounded-2xl bg-ledger-brass text-brasstext shadow-xl shadow-ledger-brass/30 hover:brightness-110 active:scale-95 transition"
    >
      {children ?? <Plus size={24} strokeWidth={2.5} />}
    </button>
  )
}
