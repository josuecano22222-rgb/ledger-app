import { isCapacitorNative } from './platform.js'
import { flushScreenStatePersistence } from './screen-filter-persist.js'

let flushHandler = null

/** Register a callback invoked before the WebView is paused (e.g. flush filter state). */
export function registerAndroidStateFlush(handler) {
  flushHandler = typeof handler === 'function' ? handler : null
}

export async function initAndroidPerformance() {
  if (!isCapacitorNative()) return

  document.documentElement.classList.add('ledger-native', 'ledger-android')

  try {
    const { App } = await import('@capacitor/app')
    App.addListener('appStateChange', ({ isActive }) => {
      if (!isActive && typeof flushHandler === 'function') {
        flushHandler()
      }
    })
    App.addListener('pause', () => {
      if (typeof flushHandler === 'function') flushHandler()
    })
  } catch (err) {
    console.warn('[android] App lifecycle hooks unavailable', err)
  }

  document.addEventListener(
    'visibilitychange',
    () => {
      if (document.visibilityState === 'hidden' && typeof flushHandler === 'function') {
        flushHandler()
      }
    },
    { passive: true }
  )

  // Reduce accidental pinch-zoom jank in the WebView.
  document.addEventListener(
    'touchmove',
    (e) => {
      if (e.touches.length > 1) e.preventDefault()
    },
    { passive: false }
  )
}

export function flushOnBackground(userId, patch) {
  flushScreenStatePersistence(userId, patch)
}
