export function isElectronApiAvailable() {
  return typeof window !== 'undefined' && typeof window.api?.auth?.login === 'function'
}
