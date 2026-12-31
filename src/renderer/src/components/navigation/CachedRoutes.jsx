import { useEffect, useState } from 'react'
import { Navigate, useLocation } from 'react-router-dom'

const MAIN_PATHS = new Set(['/', '/transactions', '/daily-totals', '/person-totals', '/reports', '/settings', '/audit'])

/**
 * Keeps route content mounted after first visit so large lists and filters
 * stay in memory during tab navigation (avoids reload jank on mobile).
 */
export function CachedRoute({ path, children }) {
  const { pathname } = useLocation()
  const active = pathname === path
  const [visited, setVisited] = useState(active)

  useEffect(() => {
    if (active) setVisited(true)
  }, [active])

  if (!visited) return null

  return (
    <div
      className={active ? 'h-full min-h-0 flex flex-col' : 'hidden'}
      aria-hidden={!active}
      data-route={path}
    >
      {children}
    </div>
  )
}

export function CachedRoutesFallback() {
  const { pathname } = useLocation()
  if (MAIN_PATHS.has(pathname)) return null
  return <Navigate to="/" replace />
}
