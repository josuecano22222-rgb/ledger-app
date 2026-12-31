import { initMobileApi } from '@core/api/init-mobile-api.js'
import { initAndroidPerformance } from '../lib/android-performance.js'

function showBootError(err) {
  const message = err?.message ?? String(err)
  const root = document.getElementById('root')
  if (root) {
    root.innerHTML = `
      <div style="min-height:100vh;display:flex;align-items:center;justify-content:center;padding:24px;background:#0B0E14;color:#F7F5F0;font-family:system-ui,sans-serif;">
        <div style="max-width:420px;text-align:center;">
          <div style="font-size:18px;font-weight:600;margin-bottom:8px;">Ledger could not start</div>
          <div style="font-size:14px;color:#9AA3B2;line-height:1.5;">${message}</div>
          <div style="font-size:12px;color:#6C7484;line-height:1.5;margin-top:12px;">Your database file was left untouched. If it is damaged, restore a backup copy of ledger.db into the app data folder, then reopen the app.</div>
        </div>
      </div>`
  }
}

async function boot() {
  try {
    await initMobileApi()
    await initAndroidPerformance()
    await import('./main.jsx')
  } catch (err) {
    console.error('[mobile] bootstrap failed', err)
    showBootError(err)
  }
}

boot()
