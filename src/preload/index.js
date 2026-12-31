import { contextBridge, ipcRenderer } from 'electron'
import { IPC } from '@shared/ipc-channels.js'

const invoke = (channel) => (payload) => ipcRenderer.invoke(channel, payload ?? {})

const api = {
  auth: {
    login: invoke(IPC.AUTH_LOGIN),
    logout: invoke(IPC.AUTH_LOGOUT),
    currentUser: invoke(IPC.AUTH_CURRENT_USER),
    changePassword: invoke(IPC.AUTH_CHANGE_PASSWORD),
    registerUser: invoke(IPC.AUTH_REGISTER_USER),
    setupRequired: invoke(IPC.AUTH_SETUP_REQUIRED),
    setupOwner: invoke(IPC.AUTH_SETUP_OWNER),
    completePasswordChange: invoke(IPC.AUTH_COMPLETE_PASSWORD_CHANGE)
  },
  users: {
    list: invoke(IPC.USERS_LIST),
    updateRole: invoke(IPC.USERS_UPDATE_ROLE),
    setActive: invoke(IPC.USERS_DEACTIVATE)
  },
  transactions: {
    list: invoke(IPC.TX_LIST),
    search: invoke(IPC.TX_SEARCH),
    get: invoke(IPC.TX_GET),
    create: invoke(IPC.TX_CREATE),
    update: invoke(IPC.TX_UPDATE),
    delete: invoke(IPC.TX_DELETE),
    bulkDelete: invoke(IPC.TX_BULK_DELETE),
    personTotals: invoke(IPC.TX_PERSON_TOTALS),
    importSelect: invoke(IPC.TX_IMPORT_SELECT),
    importPreview: invoke(IPC.TX_IMPORT_PREVIEW),
    importCommit: invoke(IPC.TX_IMPORT_COMMIT),
    exportPreview: invoke(IPC.TX_EXPORT_PREVIEW),
    export: invoke(IPC.TX_EXPORT),
    printPrepare: invoke(IPC.TX_PRINT_PREPARE),
    exportPdf: invoke(IPC.TX_EXPORT_PDF)
  },
  dashboard: {
    summary: invoke(IPC.DASHBOARD_SUMMARY),
    charts: invoke(IPC.DASHBOARD_CHARTS)
  },
  dailyTotals: {
    get: invoke(IPC.DAILY_TOTALS_GET)
  },
  audit: {
    list: invoke(IPC.AUDIT_LIST)
  },
  reports: {
    generate: invoke(IPC.REPORTS_GENERATE),
    statistics: invoke(IPC.REPORTS_STATISTICS),
    insights: invoke(IPC.REPORTS_INSIGHTS),
    export: invoke(IPC.REPORTS_EXPORT)
  },
  settings: {
    get: invoke(IPC.SETTINGS_GET),
    update: invoke(IPC.SETTINGS_UPDATE)
  },
  backup: {
    create: invoke(IPC.BACKUP_CREATE),
    list: invoke(IPC.BACKUP_LIST),
    restore: invoke(IPC.BACKUP_RESTORE)
  },
  dataQuality: {
    report: invoke(IPC.DATA_QUALITY_REPORT)
  },
  recurring: {
    list: invoke(IPC.RECURRING_LIST),
    create: invoke(IPC.RECURRING_CREATE),
    update: invoke(IPC.RECURRING_UPDATE),
    delete: invoke(IPC.RECURRING_DELETE),
    process: invoke(IPC.RECURRING_PROCESS)
  },
  notifications: {
    list: invoke(IPC.NOTIFICATIONS_LIST)
  },
  presets: {
    list: invoke(IPC.PRESETS_LIST),
    save: invoke(IPC.PRESETS_SAVE),
    delete: invoke(IPC.PRESETS_DELETE)
  }
}

try {
  contextBridge.exposeInMainWorld('api', api)
} catch (err) {
  if (!err?.message?.includes('existing property')) {
    console.error('[preload] failed to expose api:', err)
  }
}
