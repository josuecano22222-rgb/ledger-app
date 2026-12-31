import { useEffect, useState } from 'react'
import Sidebar from './Sidebar.jsx'
import MobileTopBar from '../mobile/MobileTopBar.jsx'
import BottomNav from '../mobile/BottomNav.jsx'

import ErrorBoundary from '../mobile/ErrorBoundary.jsx'

const STORAGE_KEY = 'ledger_sidebar_collapsed'

export default function AppLayout({ children }) {
  const [collapsed, setCollapsed] = useState(() => localStorage.getItem(STORAGE_KEY) === '1')
  const [mobileOpen, setMobileOpen] = useState(false)

  useEffect(() => {
    function onResize() {
      if (window.innerWidth < 1024) setCollapsed(true)
      else if (window.innerWidth >= 1440) setCollapsed(localStorage.getItem(STORAGE_KEY) === '1')
    }
    onResize()
    window.addEventListener('resize', onResize)
    return () => window.removeEventListener('resize', onResize)
  }, [])

  function toggleCollapsed() {
    setCollapsed((prev) => {
      const next = !prev
      localStorage.setItem(STORAGE_KEY, next ? '1' : '0')
      return next
    })
  }

  return (
    <div className="h-full w-full flex bg-ink">
      <div className="hidden md:flex shrink-0">
        <Sidebar collapsed={collapsed} onToggle={toggleCollapsed} />
      </div>

      {mobileOpen && (
        <div className="fixed inset-0 z-50 flex md:hidden">
          <button
            type="button"
            aria-label="Close menu"
            className="absolute inset-0 bg-ink/70 backdrop-blur-[1px]"
            onClick={() => setMobileOpen(false)}
          />
          <div className="relative safe-top safe-bottom">
            <Sidebar collapsed={false} onNavigate={() => setMobileOpen(false)} />
          </div>
        </div>
      )}

      <div className="flex-1 flex flex-col min-w-0 min-h-0">
        <MobileTopBar onMenuOpen={() => setMobileOpen(true)} />

        <main className="flex-1 overflow-y-auto overscroll-contain mobile-content-pad md:pb-0">
          <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-10 py-4 md:py-6 lg:py-8">
            <ErrorBoundary>{children}</ErrorBoundary>
          </div>
        </main>

        <BottomNav />
      </div>
    </div>
  )
}
