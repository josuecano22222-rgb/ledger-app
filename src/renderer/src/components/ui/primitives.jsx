import { useEffect, useState } from 'react'
import { ChevronDown, CheckCircle2, X } from 'lucide-react'
import clsx from 'clsx'

export default function PageHeader({ title, subtitle, actions }) {
  return (
    <header className="flex flex-col sm:flex-row sm:items-start sm:justify-between gap-3 md:gap-4 mb-5 md:mb-8">
      <div className="min-w-0">
        <h1 className="text-lg md:text-xl font-semibold text-paper md:block hidden">{title}</h1>
        {subtitle && <p className="text-sm text-ledger-slate mt-0.5 md:mt-1">{subtitle}</p>}
      </div>
      {actions && <div className="flex flex-wrap items-center gap-2 shrink-0">{actions}</div>}
    </header>
  )
}

export function Panel({ title, children, className, collapsible = false, defaultOpen = true, actions }) {
  const [open, setOpen] = useState(defaultOpen)
  const hasHeader = title || actions || collapsible

  return (
    <section className={clsx('bg-surface border border-surface-border rounded-lg p-5', className)}>
      {hasHeader && (
        <div className="flex items-center justify-between gap-3 mb-4">
          <button
            type="button"
            onClick={() => collapsible && setOpen((o) => !o)}
            className={clsx('flex items-center gap-2 min-w-0', collapsible && 'hover:text-paper')}
            disabled={!collapsible}
          >
            {collapsible && (
              <ChevronDown
                size={15}
                className={clsx('text-ledger-slate transition-transform', !open && '-rotate-90')}
              />
            )}
            {title && <h2 className="text-sm font-medium text-paper truncate">{title}</h2>}
          </button>
          {actions && <div className="flex items-center gap-2 shrink-0">{actions}</div>}
        </div>
      )}
      {open && children}
    </section>
  )
}

export function Badge({ children, tone = 'default' }) {
  const tones = {
    default: 'bg-surface-raised text-ledger-slate border-surface-border',
    positive: 'bg-ledger-green/10 text-ledger-green border-ledger-green/30',
    negative: 'bg-ledger-red/10 text-ledger-red border-ledger-red/30',
    warning: 'bg-ledger-brass/10 text-ledger-brass border-ledger-brass/30',
    accent: 'bg-ledger-brass/10 text-ledger-brass border-ledger-brass/30'
  }
  return (
    <span className={clsx('inline-flex text-xs uppercase tracking-wide2 px-2 py-0.5 rounded border', tones[tone])}>
      {children}
    </span>
  )
}

export function EmptyState({ message }) {
  return <div className="py-8 text-center text-ledger-slate text-sm">{message}</div>
}

export function ErrorBanner({ message }) {
  if (!message) return null
  return (
    <div className="mb-4 text-sm text-ledger-red bg-ledger-red/10 border border-ledger-red/30 rounded-md px-3 py-2">
      {message}
    </div>
  )
}

export function SuccessBanner({ message }) {
  if (!message) return null
  return (
    <div className="text-sm text-ledger-green bg-ledger-green/10 border border-ledger-green/30 rounded-md px-3 py-2">
      {message}
    </div>
  )
}

export function SuccessToast({ message, durationMs = 3500, onDismiss }) {
  const [visible, setVisible] = useState(!!message)
  const [fading, setFading] = useState(false)

  useEffect(() => {
    if (!message) {
      setVisible(false)
      setFading(false)
      return undefined
    }

    setVisible(true)
    setFading(false)

    const fadeTimer = setTimeout(() => setFading(true), Math.max(0, durationMs - 300))
    const dismissTimer = setTimeout(() => {
      setVisible(false)
      onDismiss?.()
    }, durationMs)

    return () => {
      clearTimeout(fadeTimer)
      clearTimeout(dismissTimer)
    }
  }, [message, durationMs, onDismiss])

  if (!visible || !message) return null

  function dismiss() {
    setVisible(false)
    onDismiss?.()
  }

  return (
    <div
      role="status"
      aria-live="polite"
      className={`overflow-hidden rounded-md border border-ledger-green/40 bg-ledger-green/10 transition-opacity duration-300 ${fading ? 'opacity-0' : 'opacity-100'}`}
    >
      <div className="flex items-start gap-3 px-3 py-2.5 text-sm text-ledger-green">
        <CheckCircle2 size={18} className="shrink-0 mt-0.5" />
        <p className="flex-1 leading-snug font-medium">{message}</p>
        <button
          type="button"
          onClick={dismiss}
          className="shrink-0 text-ledger-green/70 hover:text-ledger-green transition"
          aria-label="Dismiss"
        >
          <X size={16} />
        </button>
      </div>
      <div className="h-0.5 bg-ledger-green/20">
        <div
          className="h-full bg-ledger-green/70 origin-left"
          style={{ animation: `ledger-toast-shrink ${durationMs}ms linear forwards` }}
        />
      </div>
    </div>
  )
}

export function PrimaryButton({ children, className, ...props }) {
  return (
    <button
      className={clsx(
        'inline-flex items-center justify-center gap-2 bg-ledger-brass text-brasstext font-medium rounded-lg px-4 py-2.5 min-h-11 text-sm hover:brightness-110 active:brightness-95 transition disabled:opacity-50',
        className
      )}
      {...props}
    >
      {children}
    </button>
  )
}

export function SecondaryButton({ children, className, ...props }) {
  return (
    <button
      className={clsx(
        'inline-flex items-center justify-center gap-2 text-ledger-slate border border-surface-border rounded-lg px-4 py-2.5 min-h-11 text-sm hover:text-paper active:bg-surface-raised/40 transition disabled:opacity-50',
        className
      )}
      {...props}
    >
      {children}
    </button>
  )
}

export function Input({ className, ...props }) {
  return (
    <input
      className={clsx(
        'w-full bg-ink border border-surface-border rounded-lg px-3 py-2.5 min-h-11 text-paper text-sm focus:border-ledger-brass transition-colors',
        className
      )}
      {...props}
    />
  )
}

export function Select({ className, children, ...props }) {
  return (
    <select
      className={clsx(
        'w-full bg-ink border border-surface-border rounded-lg px-3 py-2.5 min-h-11 text-paper text-sm focus:border-ledger-brass transition-colors',
        className
      )}
      {...props}
    >
      {children}
    </select>
  )
}

export function Label({ children }) {
  return <label className="block text-xs uppercase tracking-wide2 text-ledger-slate mb-2">{children}</label>
}
