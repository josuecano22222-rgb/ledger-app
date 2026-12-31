import { useEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { Bell } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import { useAuthStore } from '../../features/auth/auth-store.js'
import { translateMessage } from '../../lib/translate-message.js'

const TONE_DOT = {
  danger: 'bg-ledger-red',
  warning: 'bg-ledger-brass',
  info: 'bg-ledger-slate',
  positive: 'bg-ledger-green'
}

export default function NotificationsBell() {
  const { t, i18n } = useTranslation()
  const token = useAuthStore((s) => s.token)
  const [open, setOpen] = useState(false)
  const [items, setItems] = useState([])
  const [coords, setCoords] = useState(null)
  const btnRef = useRef(null)

  useEffect(() => {
    if (!token) return
    window.api.notifications.list({ token }).then((res) => {
      if (res.ok) setItems(res.notifications)
    })
  }, [token, i18n.language])

  function toggle() {
    if (!open && btnRef.current) {
      const r = btnRef.current.getBoundingClientRect()
      const isRtl = document.documentElement.dir === 'rtl'
      const width = 320
      // Anchor below the bell; clamp within the viewport so it never clips.
      let left = isRtl ? r.left : r.right - width
      left = Math.max(8, Math.min(left, window.innerWidth - width - 8))
      setCoords({ top: r.bottom + 8, left, width })
    }
    setOpen((o) => !o)
  }

  return (
    <>
      <button
        ref={btnRef}
        onClick={toggle}
        className="relative p-2 rounded-md text-ledger-slate hover:text-paper hover:bg-surface-raised/50 transition"
        title={t('notifications.title')}
      >
        <Bell size={18} />
        {items.length > 0 && (
          <span className="absolute top-1 end-1 w-2 h-2 bg-ledger-red rounded-full" />
        )}
      </button>

      {open && coords &&
        createPortal(
          <>
            <div className="fixed inset-0 z-[60]" onClick={() => setOpen(false)} />
            <div
              className="fixed z-[61] bg-surface border border-surface-border rounded-lg shadow-xl overflow-hidden"
              style={{ top: coords.top, left: coords.left, width: coords.width }}
            >
              <div className="px-4 py-3 border-b border-surface-border text-sm font-medium text-paper flex items-center justify-between">
                <span>{t('notifications.title')}</span>
                {items.length > 0 && (
                  <span className="text-xs text-ledger-slate">{items.length}</span>
                )}
              </div>
              <div className="max-h-80 overflow-y-auto">
                {items.length === 0 && (
                  <div className="px-4 py-8 text-sm text-ledger-slate text-center">
                    {t('notifications.empty')}
                  </div>
                )}
                {items.map((n) => (
                  <div key={n.id} className="px-4 py-3 border-b border-surface-border/50 last:border-0 flex gap-3">
                    <span className={`mt-1.5 w-2 h-2 rounded-full shrink-0 ${TONE_DOT[n.type] || TONE_DOT.info}`} />
                    <div className="min-w-0">
                      <div className="text-sm text-paper">{t(n.titleKey)}</div>
                      <div className="text-xs text-ledger-slate mt-0.5">
                        {translateMessage(t, n.messageKey, n.params, n.currency)}
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </>,
          document.body
        )}
    </>
  )
}
