import { useEffect } from 'react'
import { createPortal } from 'react-dom'
import { X } from 'lucide-react'
import clsx from 'clsx'
import { useIsMobile } from '../../lib/use-mobile.js'
import IconButton from './IconButton.jsx'

export default function BottomSheet({ title, onClose, children, wide = false, className }) {
  return (
    <div className="fixed inset-0 z-[60] flex flex-col justify-end md:items-center md:justify-center md:p-6">
      <button
        type="button"
        aria-label="Close"
        className="absolute inset-0 bg-ink/75 backdrop-blur-[2px]"
        onClick={onClose}
      />
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby={title ? 'sheet-title' : undefined}
        className={clsx(
          'relative w-full bg-surface border border-surface-border shadow-2xl',
          'rounded-t-2xl md:rounded-xl max-h-[92vh] md:max-h-[calc(100vh-3rem)] flex flex-col',
          wide ? 'md:max-w-3xl' : 'md:max-w-lg',
          'safe-bottom',
          className
        )}
      >
        <div className="flex justify-center pt-2 pb-1 md:hidden">
          <span className="w-10 h-1 rounded-full bg-surface-border" />
        </div>
        {title && (
          <div className="flex items-center justify-between gap-3 px-5 py-3 border-b border-surface-border shrink-0">
            <h2 id="sheet-title" className="text-base font-medium text-paper truncate">
              {title}
            </h2>
            <IconButton label="Close" onClick={onClose} className="min-h-10 min-w-10 -me-2">
              <X size={20} />
            </IconButton>
          </div>
        )}
        <div className="overflow-y-auto overscroll-contain px-5 py-4 flex-1">{children}</div>
      </div>
    </div>
  )
}

export function ResponsiveModal({ title, onClose, children, wide = false }) {
  const isMobile = useIsMobile()

  useEffect(() => {
    const prev = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    return () => {
      document.body.style.overflow = prev
    }
  }, [])

  const content = isMobile ? (
    <BottomSheet title={title} onClose={onClose} wide={wide}>
      {children}
    </BottomSheet>
  ) : (
    <div className="fixed inset-0 z-[60] flex items-center justify-center bg-ink/80 px-4 py-6 overflow-y-auto">
      <div
        className={clsx(
          'w-full bg-surface border border-surface-border rounded-xl shadow-xl my-auto flex flex-col max-h-[calc(100vh-3rem)]',
          wide ? 'max-w-3xl' : 'max-w-lg'
        )}
      >
        <div className="flex items-center justify-between px-5 py-4 border-b border-surface-border shrink-0">
          <h2 className="text-sm font-medium text-paper">{title}</h2>
          <button onClick={onClose} className="p-2 rounded-lg text-ledger-slate hover:text-paper transition">
            <X size={18} />
          </button>
        </div>
        <div className="p-5 space-y-4 overflow-y-auto">{children}</div>
      </div>
    </div>
  )

  return createPortal(content, document.body)
}
