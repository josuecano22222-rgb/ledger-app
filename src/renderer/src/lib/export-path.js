import { isCapacitorNative } from './platform.js'

/**
 * Format a saved export path for display on the current platform.
 */
export function formatExportPath(path, { savedInApp = false, savedToDevice = false, filename } = {}) {
  if (!path && !filename) return ''

  if (isCapacitorNative()) {
    if (savedToDevice) {
      return path || filename || ''
    }
    if (savedInApp) {
      const file = filename ?? path?.split('/').pop() ?? path
      return `Android › Ledger App › exports › ${file}`
    }
    if (path?.startsWith('content://') || path?.startsWith('file://')) {
      return filename ?? path
    }
    return path ? `Android › ${path.replace(/\//g, ' › ')}` : ''
  }

  // Windows / macOS / Linux (Electron)
  if (path) {
    return path.replace(/\//g, '\\')
  }
  return filename ?? ''
}

export function formatExportResult(result, { filename } = {}) {
  if (!result) return null
  if (result.cancelled) return null
  if (result.savedToDevice) {
    return formatExportPath(result.displayPath ?? result.path ?? result.filename, {
      savedToDevice: true,
      filename: filename ?? result.filename
    })
  }
  if (result.savedInApp) {
    return formatExportPath(result.displayPath ?? result.path, {
      savedInApp: true,
      filename: filename ?? result.path?.split('/').pop()
    })
  }
  if (result.savedPath) {
    return formatExportPath(result.savedPath)
  }
  if (result.path) {
    return formatExportPath(result.path, { savedInApp: true, filename })
  }
  return null
}
