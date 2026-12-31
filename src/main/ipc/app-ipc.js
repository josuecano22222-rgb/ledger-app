import { ipcMain } from 'electron'
import { IPC } from '../../shared/ipc-channels.js'

function safeHandle(channel, handler) {
  ipcMain.removeHandler(channel)
  ipcMain.handle(channel, async (_event, payload) => handler(payload ?? {}))
}

export function registerTransactionsIpc(api) {
  safeHandle(IPC.TX_LIST, api.transactions.list)
  safeHandle(IPC.TX_SEARCH, api.transactions.search)
  safeHandle(IPC.TX_GET, api.transactions.get)
  safeHandle(IPC.TX_CREATE, api.transactions.create)
  safeHandle(IPC.TX_UPDATE, api.transactions.update)
  safeHandle(IPC.TX_DELETE, api.transactions.delete)
  safeHandle(IPC.TX_BULK_DELETE, api.transactions.bulkDelete)
  safeHandle(IPC.TX_PERSON_TOTALS, api.transactions.personTotals)
  safeHandle(IPC.DASHBOARD_SUMMARY, api.dashboard.summary)
  safeHandle(IPC.DASHBOARD_CHARTS, api.dashboard.charts)
  safeHandle(IPC.DAILY_TOTALS_GET, api.dailyTotals.get)
}

export function registerImportExportIpc(api) {
  safeHandle(IPC.TX_IMPORT_SELECT, api.transactions.importSelect)
  safeHandle(IPC.TX_IMPORT_PREVIEW, api.transactions.importPreview)
  safeHandle(IPC.TX_IMPORT_COMMIT, api.transactions.importCommit)
  safeHandle(IPC.TX_EXPORT_PREVIEW, api.transactions.exportPreview)
  safeHandle(IPC.TX_PRINT_PREPARE, api.transactions.printPrepare)
  safeHandle(IPC.TX_EXPORT_PDF, api.transactions.exportPdf)
  safeHandle(IPC.TX_EXPORT, api.transactions.export)
}

export function registerAuditIpc(api) {
  safeHandle(IPC.AUDIT_LIST, api.audit.list)
}

export function registerReportsIpc(api) {
  safeHandle(IPC.REPORTS_GENERATE, api.reports.generate)
  safeHandle(IPC.REPORTS_STATISTICS, api.reports.statistics)
  safeHandle(IPC.REPORTS_INSIGHTS, api.reports.insights)
  safeHandle(IPC.REPORTS_EXPORT, api.reports.export)
}

export function registerSettingsIpc(api) {
  safeHandle(IPC.SETTINGS_GET, api.settings.get)
  safeHandle(IPC.SETTINGS_UPDATE, api.settings.update)
  safeHandle(IPC.BACKUP_CREATE, api.backup.create)
  safeHandle(IPC.BACKUP_LIST, api.backup.list)
  safeHandle(IPC.BACKUP_RESTORE, api.backup.restore)
  safeHandle(IPC.DATA_QUALITY_REPORT, api.dataQuality.report)
  safeHandle(IPC.RECURRING_LIST, api.recurring.list)
  safeHandle(IPC.RECURRING_CREATE, api.recurring.create)
  safeHandle(IPC.RECURRING_UPDATE, api.recurring.update)
  safeHandle(IPC.RECURRING_DELETE, api.recurring.delete)
  safeHandle(IPC.RECURRING_PROCESS, api.recurring.process)
  safeHandle(IPC.NOTIFICATIONS_LIST, api.notifications.list)
  safeHandle(IPC.PRESETS_LIST, api.presets.list)
  safeHandle(IPC.PRESETS_SAVE, api.presets.save)
  safeHandle(IPC.PRESETS_DELETE, api.presets.delete)
}
