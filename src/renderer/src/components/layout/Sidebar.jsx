import { NavLink } from 'react-router-dom'
import {
  LayoutDashboard, Receipt, CalendarDays, FileBarChart, Settings, Shield, LogOut,
  PanelLeftClose, PanelLeftOpen, Users
} from 'lucide-react'
import { useTranslation } from 'react-i18next'
import { useAuthStore } from '../../features/auth/auth-store.js'
import { PERMISSIONS, roleHasPermission } from '@shared/permissions.js'
import LanguageSwitcher from '../ui/LanguageSwitcher.jsx'
import NotificationsBell from '../ui/NotificationsBell.jsx'

export default function Sidebar({ collapsed = false, onToggle, onNavigate }) {
  const { t } = useTranslation()
  const user = useAuthStore((s) => s.user)
  const logout = useAuthStore((s) => s.logout)

  const navItems = [
    { to: '/', label: t('nav.dashboard'), icon: LayoutDashboard },
    { to: '/transactions', label: t('nav.transactions'), icon: Receipt },
    { to: '/daily-totals', label: t('nav.dailyTotals'), icon: CalendarDays },
    { to: '/person-totals', label: t('nav.personTotals'), icon: Users },
    { to: '/reports', label: t('nav.reports'), icon: FileBarChart, perm: PERMISSIONS.REPORTS_VIEW },
    { to: '/audit', label: t('nav.audit'), icon: Shield, perm: PERMISSIONS.AUDIT_VIEW },
    { to: '/settings', label: t('nav.settings'), icon: Settings }
  ].filter((item) => !item.perm || roleHasPermission(user?.role, item.perm))

  return (
    <aside
      className={`${collapsed ? 'w-16' : 'w-72 md:w-60'} h-full bg-surface border-e border-surface-border flex flex-col shrink-0 transition-[width] duration-200 safe-top safe-bottom`}
    >
      <div className={`px-3 py-5 flex items-center ${collapsed ? 'justify-center' : 'justify-between'}`}>
        {!collapsed && (
          <div className="flex items-baseline gap-2 ps-2">
            <span className="figure text-ledger-brass">№</span>
            <span className="text-lg font-semibold text-paper tracking-tight">{t('app.name')}</span>
          </div>
        )}
        <div className="flex items-center gap-1">
          {!collapsed && <NotificationsBell />}
          {onToggle && (
            <button
              onClick={onToggle}
              className="p-2 rounded-md text-ledger-slate hover:text-paper hover:bg-surface-raised/50 transition"
              title={collapsed ? t('nav.expand') : t('nav.collapse')}
            >
              {collapsed ? <PanelLeftOpen size={18} /> : <PanelLeftClose size={18} />}
            </button>
          )}
        </div>
      </div>

      <nav className="flex-1 px-3 space-y-1">
        {navItems.map(({ to, label, icon: Icon }) => (
          <NavLink
            key={to}
            to={to}
            end={to === '/'}
            onClick={onNavigate}
            title={collapsed ? label : undefined}
            className={({ isActive }) =>
              `flex items-center gap-3 ${collapsed ? 'justify-center px-0' : 'px-3'} py-3 md:py-2.5 rounded-lg md:rounded-md text-sm transition-colors border-s-2 ${
                isActive
                  ? 'bg-surface-raised text-paper border-ledger-brass'
                  : 'text-ledger-slate border-transparent hover:text-paper hover:bg-surface-raised/50'
              }`
            }
          >
            <Icon size={17} strokeWidth={1.75} className="shrink-0" />
            {!collapsed && label}
          </NavLink>
        ))}
      </nav>

      <div className="px-3 py-4 border-t border-surface-border space-y-3">
        {!collapsed && (
          <>
            <div className="px-3">
              <LanguageSwitcher compact />
            </div>
            <div className="px-3 py-2">
              <div className="text-sm text-paper truncate">{user?.fullName}</div>
              <div className="text-xs text-ledger-slate uppercase tracking-wide2">
                {t(`roles.${user?.role}`, { defaultValue: user?.role })}
              </div>
            </div>
          </>
        )}
        <button
          onClick={logout}
          title={collapsed ? t('nav.signOut') : undefined}
          className={`w-full flex items-center gap-3 ${collapsed ? 'justify-center' : ''} px-3 py-2 rounded-md text-sm text-ledger-slate hover:text-ledger-red hover:bg-ledger-red/10 transition-colors`}
        >
          <LogOut size={16} strokeWidth={1.75} className="shrink-0" />
          {!collapsed && t('nav.signOut')}
        </button>
      </div>
    </aside>
  )
}
