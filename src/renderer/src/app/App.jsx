import { useEffect } from 'react'
import { Routes, Route, Navigate } from 'react-router-dom'
import { useTranslation } from 'react-i18next'
import { useAuthStore } from '../features/auth/auth-store.js'
import { useSettingsStore } from '../features/settings/settings-store.js'
import LoginPage from '../features/auth/LoginPage.jsx'
import AppLayout from '../components/layout/AppLayout.jsx'
import DashboardPage from '../features/dashboard/DashboardPage.jsx'
import TransactionsPage from '../features/transactions/TransactionsPage.jsx'
import DailyTotalsPage from '../features/daily-totals/DailyTotalsPage.jsx'
import ReportsPage from '../features/reports/ReportsPage.jsx'
import PersonTotalsPage from '../features/person-totals/PersonTotalsPage.jsx'
import SettingsPage from '../features/settings/SettingsPage.jsx'
import AuditPage from '../features/audit/AuditPage.jsx'
import { CachedRoute, CachedRoutesFallback } from '../components/navigation/CachedRoutes.jsx'

function ProtectedRoute({ children }) {
  const { t } = useTranslation()
  const status = useAuthStore((s) => s.status)

  if (status === 'checking') {
    return (
      <div className="h-full flex items-center justify-center bg-ink text-ledger-slate text-sm">
        {t('app.loading')}
      </div>
    )
  }

  if (status === 'guest') {
    return <Navigate to="/login" replace />
  }

  return children
}

function AuthenticatedApp() {
  return (
    <div className="h-full min-h-0 flex flex-col">
      <CachedRoutesFallback />
      <CachedRoute path="/">
        <AppLayout>
          <DashboardPage />
        </AppLayout>
      </CachedRoute>
      <CachedRoute path="/transactions">
        <AppLayout>
          <TransactionsPage />
        </AppLayout>
      </CachedRoute>
      <CachedRoute path="/daily-totals">
        <AppLayout>
          <DailyTotalsPage />
        </AppLayout>
      </CachedRoute>
      <CachedRoute path="/person-totals">
        <AppLayout>
          <PersonTotalsPage />
        </AppLayout>
      </CachedRoute>
      <CachedRoute path="/reports">
        <AppLayout>
          <ReportsPage />
        </AppLayout>
      </CachedRoute>
      <CachedRoute path="/settings">
        <AppLayout>
          <SettingsPage />
        </AppLayout>
      </CachedRoute>
      <CachedRoute path="/audit">
        <AppLayout>
          <AuditPage />
        </AppLayout>
      </CachedRoute>
    </div>
  )
}

export default function App() {
  const { t } = useTranslation()
  const status = useAuthStore((s) => s.status)
  const token = useAuthStore((s) => s.token)
  const restoreSession = useAuthStore((s) => s.restoreSession)
  const loadSettings = useSettingsStore((s) => s.load)

  useEffect(() => {
    restoreSession()
  }, [restoreSession])

  useEffect(() => {
    if (token) loadSettings(token)
  }, [token, loadSettings])

  if (status === 'checking') {
    return (
      <div className="h-full flex items-center justify-center bg-ink text-ledger-slate text-sm">
        {t('app.loading')}
      </div>
    )
  }

  return (
    <Routes>
      <Route
        path="/login"
        element={status === 'authenticated' ? <Navigate to="/" replace /> : <LoginPage />}
      />
      <Route
        path="/*"
        element={
          <ProtectedRoute>
            <AuthenticatedApp />
          </ProtectedRoute>
        }
      />
    </Routes>
  )
}
