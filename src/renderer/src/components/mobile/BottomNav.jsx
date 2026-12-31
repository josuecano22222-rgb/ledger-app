import { NavLink } from 'react-router-dom'
import { LayoutDashboard, Receipt, CalendarDays, FileBarChart, Settings } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import clsx from 'clsx'

const TABS = [
  { to: '/', labelKey: 'nav.dashboard', icon: LayoutDashboard, end: true },
  { to: '/transactions', labelKey: 'nav.transactions', icon: Receipt },
  { to: '/daily-totals', labelKey: 'mobile.dailyTotals', icon: CalendarDays },
  { to: '/reports', labelKey: 'nav.reports', icon: FileBarChart },
  { to: '/settings', labelKey: 'nav.settings', icon: Settings }
]

export default function BottomNav() {
  const { t } = useTranslation()

  return (
    <nav
      className="md:hidden fixed inset-x-0 bottom-0 z-40 bg-surface/95 backdrop-blur-md border-t border-surface-border safe-bottom"
      aria-label={t('mobile.mainNav')}
    >
      <div className="flex items-stretch justify-around px-1 pt-1">
        {TABS.map(({ to, labelKey, icon: Icon, end }) => (
          <NavLink
            key={to}
            to={to}
            end={end}
            className={({ isActive }) =>
              clsx(
                'relative flex flex-1 flex-col items-center justify-center gap-0.5 py-2 min-h-[52px] rounded-lg transition-colors',
                isActive ? 'text-ledger-brass' : 'text-ledger-slate hover:text-paper'
              )
            }
          >
            {({ isActive }) => (
              <>
                <Icon size={22} strokeWidth={isActive ? 2.25 : 1.75} />
                <span className="text-[10px] font-medium tracking-wide leading-none">{t(labelKey)}</span>
                {isActive && <span className="absolute bottom-1 w-1 h-1 rounded-full bg-ledger-brass" />}
              </>
            )}
          </NavLink>
        ))}
      </div>
    </nav>
  )
}
