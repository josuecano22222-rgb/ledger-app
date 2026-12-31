import clsx from 'clsx'
import AmountDisplay from './AmountDisplay.jsx'

const TONE_STYLES = {
  neutral: 'text-paper',
  positive: 'text-ledger-green',
  negative: 'text-ledger-red',
  accent: 'text-ledger-brass'
}

const TONE_MAP = {
  neutral: 'default',
  positive: 'positive',
  negative: 'negative',
  accent: 'accent'
}

export default function StatCard({
  label,
  value,
  amount,
  tone = 'neutral',
  sublabel,
  signature = false,
  title,
  amountMode = 'auto'
}) {
  const isAmount = amount != null && typeof amount === 'number'
  const displayTitle = title ?? (isAmount ? undefined : typeof value === 'string' ? value : undefined)

  return (
    <div className="bg-surface border border-surface-border rounded-lg px-5 py-4 min-w-0 overflow-hidden">
      <div className="text-xs uppercase tracking-wide2 text-ledger-slate mb-2 truncate">{label}</div>
      {isAmount ? (
        <AmountDisplay
          value={amount}
          mode={amountMode}
          tone={TONE_MAP[tone]}
          className={clsx('font-medium', signature ? 'ledger-line inline-block max-w-full' : '', 'text-2xl')}
          title={title}
        />
      ) : (
        <div
          className={clsx(
            'figure text-2xl font-medium amount-fit',
            TONE_STYLES[tone],
            signature && 'ledger-line inline-block max-w-full'
          )}
          title={displayTitle}
        >
          {value ?? '—'}
        </div>
      )}
      {sublabel && <div className="text-xs text-ledger-slate mt-2 truncate">{sublabel}</div>}
    </div>
  )
}
