import clsx from 'clsx'
import { getAmountDisplayMeta } from '../../lib/format.js'

/**
 * Smart amount display — compact when large, fluid font when showing full precision.
 */
export default function AmountDisplay({
  value,
  locale,
  mode = 'auto',
  className,
  tone,
  title,
  as = 'span',
  style
}) {
  const meta = getAmountDisplayMeta(value, locale, mode)
  const Tag = as
  const toneClass = {
    positive: 'text-ledger-green',
    negative: 'text-ledger-red',
    accent: 'text-ledger-brass',
    default: 'text-paper'
  }

  return (
    <Tag
      className={clsx(
        'figure amount-fit block max-w-full',
        mode === 'full' && 'amount-fit-full',
        toneClass[tone] ?? toneClass.default,
        className
      )}
      style={{
        fontSize: `${meta.fontSize}px`,
        ...style
      }}
      title={title ?? meta.full}
      aria-label={meta.full}
    >
      {meta.display}
    </Tag>
  )
}

export function SignedAmountDisplay({ type, amount, locale, mode = 'auto', className }) {
  const meta = getAmountDisplayMeta(amount, locale, mode)
  const fullMeta = getAmountDisplayMeta(amount, locale, 'full')
  const sign = type === 'income' ? '+' : '−'

  return (
    <span
      className={clsx('figure amount-fit block max-w-full', mode === 'full' && 'amount-fit-full', className)}
      style={{ fontSize: `${meta.fontSize}px` }}
      title={`${sign}${fullMeta.full}`}
      aria-label={`${sign}${fullMeta.full}`}
    >
      {`${sign}${meta.display}`}
    </span>
  )
}
