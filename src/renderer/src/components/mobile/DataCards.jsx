import clsx from 'clsx'
import AmountDisplay from '../ui/AmountDisplay.jsx'
import {
  LedgerCardList,
  LedgerDataRow,
  LedgerSurface,
  LedgerTransactionCard,
  MetricTile,
  TypeBadge,
  AmountPill
} from './LedgerDataDisplay.jsx'

export { LedgerCardList, LedgerDataRow, LedgerSurface, LedgerTransactionCard, MetricTile, TypeBadge, AmountPill }

export function DataCard({ children, className, accent = 'neutral' }) {
  return (
    <LedgerSurface accent={accent} className={className}>
      <div className="p-3.5">{children}</div>
    </LedgerSurface>
  )
}

export function DataCardList({ items, emptyMessage, renderCard, loading, loadingMessage }) {
  return (
    <LedgerCardList
      items={items}
      emptyMessage={emptyMessage}
      loading={loading}
      loadingMessage={loadingMessage}
      renderCard={renderCard}
    />
  )
}

export function ActivityList({ items, formatDate, signedAmount, formatCurrencyFull, t }) {
  if (items.length === 0) {
    return <div className="md:hidden py-8 text-sm text-ledger-slate text-center">{t('dashboard.noTransactions')}</div>
  }

  return (
    <ul className="md:hidden space-y-2">
      {items.map((tx) => (
        <li key={tx.id}>
          <LedgerSurface accent={tx.type}>
            <div className="flex items-center justify-between gap-3 p-3.5">
              <div className="min-w-0 flex-1">
                <div className="text-[15px] font-semibold text-paper truncate">{tx.name}</div>
                <div className="flex items-center gap-2 mt-1">
                  <time className="text-[11px] text-ledger-slate">{formatDate(tx.tx_date)}</time>
                  <TypeBadge
                    type={tx.type}
                    label={tx.type === 'income' ? t('transactions.typeIncome') : t('transactions.typeExpense')}
                  />
                </div>
              </div>
              <AmountPill
                type={tx.type}
                amountValue={tx.amount}
                fullAmount={formatCurrencyFull(tx.amount)}
              />
            </div>
          </LedgerSurface>
        </li>
      ))}
    </ul>
  )
}

export function ReportTransactionList({ transactions, formatDate, formatCurrency, formatCurrencyFull, t }) {
  if (transactions.length === 0) {
    return <div className="md:hidden py-8 text-sm text-ledger-slate text-center">{t('transactions.empty')}</div>
  }

  const total = transactions.reduce((s, tx) => s + tx.amount, 0)

  return (
    <div className="md:hidden space-y-2">
      <ul className="space-y-2">
        {transactions.map((tx) => (
          <li key={tx.id}>
            <LedgerSurface accent={tx.type}>
              <div className="flex items-center justify-between gap-3 p-3.5">
                <div className="min-w-0 flex-1">
                  <div className="text-[15px] font-semibold text-paper truncate">{tx.name}</div>
                  <time className="block text-[11px] text-ledger-slate mt-1">{formatDate(tx.tx_date)}</time>
                </div>
                <div className="text-end shrink-0">
                  <AmountPill
                    type={tx.type}
                    amount={formatCurrency(tx.amount)}
                    fullAmount={formatCurrencyFull(tx.amount)}
                  />
                </div>
              </div>
            </LedgerSurface>
          </li>
        ))}
      </ul>
      <LedgerSurface accent="brass">
        <div className="flex items-center justify-between p-3.5">
          <span className="text-[10px] uppercase tracking-wide2 text-ledger-brass font-medium">
            {t('transactions.resultTotal')}
          </span>
          <span className="figure text-base font-semibold text-ledger-brass amount-fit block max-w-full" title={formatCurrencyFull(total)}>
            <AmountDisplay value={total} mode="auto" tone="accent" className="!text-base !font-semibold" />
          </span>
        </div>
      </LedgerSurface>
    </div>
  )
}

export function PersonTotalCard({ row, t, formatCurrencyFull }) {
  return (
    <DataCard accent={row.balance >= 0 ? 'income' : 'expense'}>
      <div className="flex items-start justify-between gap-2 mb-3 min-w-0">
        <h3 className="text-[15px] font-semibold text-paper truncate min-w-0 flex-1">{row.name}</h3>
        <AmountDisplay
          value={row.balance}
          mode="compact"
          tone={row.balance >= 0 ? 'positive' : 'negative'}
          className="text-sm font-semibold shrink-0 max-w-[45%]"
          title={formatCurrencyFull(row.balance)}
        />
      </div>
      <div className="grid grid-cols-3 gap-2">
        <div className="ledger-metric !p-2 !rounded-lg min-w-0 overflow-hidden">
          <div className="ledger-metric-label truncate">{t('personTotals.colCount')}</div>
          <div className="ledger-metric-value !text-sm text-paper">{row.count}</div>
        </div>
        <div className="ledger-metric !p-2 !rounded-lg min-w-0 overflow-hidden">
          <div className="ledger-metric-label truncate">{t('dashboard.totalIncome')}</div>
          <AmountDisplay value={row.income} mode="compact" tone="positive" className="!text-sm" title={formatCurrencyFull(row.income)} />
        </div>
        <div className="ledger-metric !p-2 !rounded-lg min-w-0 overflow-hidden">
          <div className="ledger-metric-label truncate">{t('dashboard.totalExpenses')}</div>
          <AmountDisplay value={row.expense} mode="compact" tone="negative" className="!text-sm" title={formatCurrencyFull(row.expense)} />
        </div>
      </div>
    </DataCard>
  )
}
