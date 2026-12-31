import clsx from 'clsx'
import { ArrowDownLeft, ArrowUpRight } from 'lucide-react'
import AmountDisplay, { SignedAmountDisplay } from '../ui/AmountDisplay.jsx'

export function LedgerEmpty({ message }) {
  return (
    <div className="ledger-empty py-14 text-center">
      <div className="ledger-empty-icon mx-auto mb-3" />
      <p className="text-sm text-ledger-slate">{message}</p>
    </div>
  )
}

export function LedgerLoading({ message }) {
  return (
    <div className="py-14 text-center">
      <div className="ledger-spinner mx-auto mb-3" />
      <p className="text-sm text-ledger-slate">{message}</p>
    </div>
  )
}

export function TypeBadge({ type, label, size = 'sm' }) {
  const isIncome = type === 'income'
  return (
    <span
      className={clsx(
        'inline-flex items-center gap-1 font-medium uppercase tracking-wide2 rounded-full border',
        size === 'sm' ? 'text-[10px] px-2 py-0.5' : 'text-xs px-2.5 py-1',
        isIncome
          ? 'text-ledger-green border-ledger-green/35 bg-ledger-green/12'
          : 'text-ledger-red border-ledger-red/35 bg-ledger-red/12'
      )}
    >
      {isIncome ? <ArrowDownLeft size={size === 'sm' ? 10 : 12} /> : <ArrowUpRight size={size === 'sm' ? 10 : 12} />}
      {label}
    </span>
  )
}

export function AmountPill({ type, amount, signedAmount: signedText, fullAmount, size = 'md', amountValue }) {
  const isIncome = type === 'income'
  const numeric = amountValue ?? (typeof amount === 'number' ? amount : null)

  return (
    <div
      className={clsx(
        'ledger-amount-pill max-w-[48%] min-w-0 overflow-hidden',
        size === 'lg' ? 'text-lg px-3 py-1.5' : 'text-sm px-2.5 py-1',
        isIncome ? 'ledger-amount-pill-income' : 'ledger-amount-pill-expense'
      )}
      title={fullAmount}
    >
      {numeric != null ? (
        <SignedAmountDisplay
          type={type}
          amount={numeric}
          mode="compact"
          className="!inline truncate"
        />
      ) : (
        <span className="figure amount-fit block truncate">{signedText ?? amount}</span>
      )}
    </div>
  )
}

export function LedgerSurface({ children, className, accent, selected, onClick }) {
  const Tag = onClick ? 'button' : 'div'
  return (
    <Tag
      type={onClick ? 'button' : undefined}
      onClick={onClick}
      className={clsx(
        'ledger-card w-full text-start',
        accent === 'income' && 'ledger-card-accent-income',
        accent === 'expense' && 'ledger-card-accent-expense',
        accent === 'neutral' && 'ledger-card-accent-neutral',
        accent === 'brass' && 'ledger-card-accent-brass',
        selected && 'ledger-card-selected',
        onClick && 'cursor-pointer active:scale-[0.99] transition-transform',
        className
      )}
    >
      {children}
    </Tag>
  )
}

export function MetricTile({ label, value, amount, tone = 'default', featured = false, full, amountMode = 'auto' }) {
  const toneMap = {
    default: 'default',
    green: 'positive',
    red: 'negative',
    brass: 'accent'
  }
  const toneClass = {
    default: 'text-paper',
    green: 'text-ledger-green',
    red: 'text-ledger-red',
    brass: 'text-ledger-brass'
  }

  return (
    <div className={clsx('ledger-metric min-w-0 overflow-hidden', featured && 'ledger-metric-featured')}>
      <div className="ledger-metric-label truncate">{label}</div>
      {amount != null && typeof amount === 'number' ? (
        <AmountDisplay
          value={amount}
          mode={amountMode}
          tone={toneMap[tone]}
          className="ledger-metric-value font-semibold"
          title={full}
        />
      ) : (
        <div className={clsx('ledger-metric-value figure font-semibold amount-fit', toneClass[tone] ?? toneClass.default)} title={full}>
          {value}
        </div>
      )}
    </div>
  )
}

export function LedgerCardList({ items, emptyMessage, loading, loadingMessage, renderCard, className }) {
  if (loading) return <LedgerLoading message={loadingMessage} />
  if (items.length === 0) return <LedgerEmpty message={emptyMessage} />

  return (
    <ul className={clsx('md:hidden space-y-2.5', className)}>
      {items.map((item, i) => (
        <li key={item.id ?? item.name ?? i}>{renderCard(item)}</li>
      ))}
    </ul>
  )
}

export function LedgerTransactionCard({
  tx,
  t,
  formatDate,
  signedAmount,
  formatCurrencyFull,
  selected,
  selectionEnabled,
  onToggleSelect,
  onEdit,
  onDelete,
  canEdit,
  canDelete,
  SelectionCheckbox
}) {
  return (
    <LedgerSurface accent={tx.type} selected={selected}>
      <div className="flex items-start gap-3 p-3.5">
        {selectionEnabled && SelectionCheckbox && (
          <div className="pt-0.5">
            <SelectionCheckbox
              checked={selected}
              onChange={() => onToggleSelect?.(tx.id)}
              label={t('bulk.selectRow', { name: tx.name })}
            />
          </div>
        )}

        <div className="flex-1 min-w-0 space-y-2.5">
          <div className="flex items-start justify-between gap-3">
            <div className="min-w-0 flex-1">
              <div className="flex items-center gap-2 min-w-0">
                {tx.color_label ? (
                  <span
                    className="w-2 h-2 rounded-full shrink-0 ring-2 ring-surface-border"
                    style={{ background: tx.color_label }}
                  />
                ) : null}
                <h3 className="text-[15px] font-semibold text-paper truncate leading-tight">{tx.name}</h3>
              </div>
              <time className="block text-[11px] text-ledger-slate mt-1 tracking-wide">{formatDate(tx.tx_date)}</time>
            </div>
            <AmountPill
              type={tx.type}
              amountValue={tx.amount}
              fullAmount={formatCurrencyFull(tx.amount)}
            />
          </div>

          <div className="flex items-center justify-between gap-2">
            <TypeBadge
              type={tx.type}
              label={tx.type === 'income' ? t('transactions.typeIncome') : t('transactions.typeExpense')}
            />
            {(canEdit || canDelete) && (
              <div className="flex items-center gap-0.5">
                {canEdit && (
                  <button
                    type="button"
                    onClick={() => onEdit?.(tx)}
                    aria-label={t('transactions.edit')}
                    className="ledger-icon-btn"
                  >
                    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><path d="M17 3a2.85 2.83 0 1 1 4 4L7.5 20.5 2 22l1.5-5.5Z"/></svg>
                  </button>
                )}
                {canDelete && (
                  <button
                    type="button"
                    onClick={() => onDelete?.(tx.id)}
                    aria-label={t('transactions.delete')}
                    className="ledger-icon-btn ledger-icon-btn-danger"
                  >
                    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><path d="M3 6h18M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6M8 6V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2"/></svg>
                  </button>
                )}
              </div>
            )}
          </div>

          {tx.notes ? (
            <p className="text-xs text-ledger-slate leading-relaxed line-clamp-2 border-t border-surface-border/50 pt-2">
              {tx.notes}
            </p>
          ) : null}
        </div>
      </div>
    </LedgerSurface>
  )
}

export function LedgerDataRow({ title, subtitle, value, valueTone, meta, featured }) {
  const toneClass = {
    green: 'text-ledger-green',
    red: 'text-ledger-red',
    brass: 'text-ledger-brass',
    default: 'text-paper'
  }

  return (
    <LedgerSurface accent={featured ? 'brass' : 'neutral'}>
      <div className="p-3.5">
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0">
            <div className="text-[15px] font-semibold text-paper truncate">{title}</div>
            {subtitle ? <div className="text-[11px] text-ledger-slate mt-1">{subtitle}</div> : null}
          </div>
          {value != null ? (
            <div className={clsx('figure text-sm font-semibold shrink-0', toneClass[valueTone] ?? toneClass.default)}>
              {value}
            </div>
          ) : null}
        </div>
        {meta ? <div className="mt-2.5 text-xs text-ledger-slate">{meta}</div> : null}
      </div>
    </LedgerSurface>
  )
}

export function LedgerStatGrid({ children, cols = 2, className }) {
  return (
    <div className={clsx('grid gap-2', cols === 2 && 'grid-cols-2', cols === 3 && 'grid-cols-3', className)}>
      {children}
    </div>
  )
}
