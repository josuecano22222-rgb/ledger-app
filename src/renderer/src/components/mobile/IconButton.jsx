import clsx from 'clsx'

export default function IconButton({ children, className, label, ...props }) {
  return (
    <button
      type="button"
      aria-label={label}
      className={clsx(
        'inline-flex items-center justify-center min-h-11 min-w-11 rounded-lg text-ledger-slate hover:text-paper hover:bg-surface-raised/60 active:bg-surface-raised transition-colors',
        className
      )}
      {...props}
    >
      {children}
    </button>
  )
}
