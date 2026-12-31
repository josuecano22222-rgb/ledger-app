export const IPC = {
  AUTH_LOGIN: 'auth:login',
  AUTH_LOGOUT: 'auth:logout',
  AUTH_CURRENT_USER: 'auth:current-user',
  AUTH_CHANGE_PASSWORD: 'auth:change-password',
  AUTH_REGISTER_USER: 'auth:register-user',
  AUTH_SETUP_REQUIRED: 'auth:setup-required',
  AUTH_SETUP_OWNER: 'auth:setup-owner',
  AUTH_COMPLETE_PASSWORD_CHANGE: 'auth:complete-password-change',

  USERS_LIST: 'users:list',
  USERS_UPDATE_ROLE: 'users:update-role',
  USERS_DEACTIVATE: 'users:deactivate',

  TX_LIST: 'transactions:list',
  TX_CREATE: 'transactions:create',
  TX_UPDATE: 'transactions:update',
  TX_DELETE: 'transactions:delete',
  TX_BULK_DELETE: 'transactions:bulk-delete',
  TX_GET: 'transactions:get',
  TX_SEARCH: 'transactions:search',
  TX_PERSON_TOTALS: 'transactions:person-totals',
  TX_IMPORT_SELECT: 'transactions:import-select',
  TX_IMPORT_PREVIEW: 'transactions:import-preview',
  TX_IMPORT_COMMIT: 'transactions:import-commit',
  TX_EXPORT_PREVIEW: 'transactions:export-preview',
  TX_EXPORT: 'transactions:export',
  TX_PRINT_PREPARE: 'transactions:print-prepare',
  TX_EXPORT_PDF: 'transactions:export-pdf',

  DASHBOARD_SUMMARY: 'dashboard:summary',
  DASHBOARD_CHARTS: 'dashboard:charts',
  DAILY_TOTALS_GET: 'daily-totals:get',

  AUDIT_LIST: 'audit:list',

  REPORTS_GENERATE: 'reports:generate',
  REPORTS_STATISTICS: 'reports:statistics',
  REPORTS_INSIGHTS: 'reports:insights',
  REPORTS_EXPORT: 'reports:export',

  SETTINGS_GET: 'settings:get',
  SETTINGS_UPDATE: 'settings:update',

  BACKUP_CREATE: 'backup:create',
  BACKUP_LIST: 'backup:list',
  BACKUP_RESTORE: 'backup:restore',

  DATA_QUALITY_REPORT: 'data-quality:report',

  RECURRING_LIST: 'recurring:list',
  RECURRING_CREATE: 'recurring:create',
  RECURRING_UPDATE: 'recurring:update',
  RECURRING_DELETE: 'recurring:delete',
  RECURRING_PROCESS: 'recurring:process',

  NOTIFICATIONS_LIST: 'notifications:list',

  PRESETS_LIST: 'presets:list',
  PRESETS_SAVE: 'presets:save',
  PRESETS_DELETE: 'presets:delete'
}
