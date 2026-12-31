import { createCapacitorPlatform } from '../../platform/capacitor/index.js'
import { initDb } from '../db/connection.js'
import { wireLedger, processRecurringOnStartup } from '../wire.js'
import { createLedgerApi } from './create-api.js'

let mobileReady = null

export function initMobileApi() {
  if (mobileReady) return mobileReady
  mobileReady = (async () => {
    const platform = createCapacitorPlatform()
    await initDb(platform)
    const deps = wireLedger(platform)
    processRecurringOnStartup(deps)
    const api = createLedgerApi(deps)
    window.__LEDGER_PLATFORM__ = 'capacitor'
    window.__LEDGER_SHARE_FILE__ = platform.shareExportedFile.bind(platform)
    window.__LEDGER_SAVE_FILE__ = platform.saveExportedFile.bind(platform)
    window.__LEDGER_PICK_SAVE_FILE__ = platform.pickSaveFile.bind(platform)
    window.api = api
    return api
  })()
  return mobileReady
}

export function isCapacitorNative() {
  return typeof window !== 'undefined' && window.__LEDGER_PLATFORM__ === 'capacitor'
}
