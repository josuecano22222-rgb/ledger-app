import { useLocation } from 'react-router-dom'
import { Menu } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import LanguageSwitcher from '../ui/LanguageSwitcher.jsx'
import NotificationsBell from '../ui/NotificationsBell.jsx'
import IconButton from './IconButton.jsx'

const ROUTE_KEYS = {
  '/': 'nav.dashboard',
  '/transactions': 'nav.transactions',
  '/person-totals': 'nav.personTotals',
  '/reports': 'nav.reports',
  '/audit': 'nav.audit',
  '/settings': 'nav.settings'
}

export default function MobileTopBar({ onMenuOpen }) {
  const { t } = useTranslation()
  const { pathname } = useLocation()
  const titleKey = ROUTE_KEYS[pathname] ?? 'app.name'

  return (
    <header className="md:hidden sticky top-0 z-30 bg-surface/95 backdrop-blur-md border-b border-surface-border safe-top">
      <div className="flex items-center gap-2 px-3 py-2 min-h-[52px]">
        <IconButton label={t('mobile.openMenu')} onClick={onMenuOpen}>
          <Menu size={22} />
        </IconButton>

        <div className="flex-1 min-w-0">
          <div className="flex items-baseline gap-2">
            <span className="figure text-ledger-brass text-sm">№</span>
            <h1 className="text-base font-semibold text-paper truncate">{t(titleKey)}</h1>
          </div>
        </div>

        <div className="flex items-center shrink-0">
          <NotificationsBell />
          <LanguageSwitcher compact />
        </div>
      </div>
    </header>
  )
}
