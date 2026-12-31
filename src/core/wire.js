import { closeDb, getDb, resetDb } from './db/connection.js'
import { createUsersRepository } from './db/repositories/users-repository.js'
import { createAuditRepository } from './db/repositories/audit-repository.js'
import { createTransactionsRepository } from './db/repositories/transactions-repository.js'
import {
  createFilterPresetsRepository,
  createRecurringRepository,
  createSettingsRepository
} from './db/repositories/settings-repository.js'
import { createAuthService } from './services/auth-service.js'
import { createTransactionsService } from './services/transactions-service.js'
import { createReportsService } from './services/reports-service.js'
import { createBackupService } from './services/backup-service.js'
import {
  createSettingsService,
  createRecurringService,
  createNotificationsService
} from './services/settings-service.js'
import { createImportExportService } from './services/import-export-service.js'

export function wireLedger(platform) {
  const db = getDb(platform)

  const usersRepo = createUsersRepository(db)
  const auditRepo = createAuditRepository(db)
  const txRepo = createTransactionsRepository(db)
  const settingsRepo = createSettingsRepository(db)
  const presetsRepo = createFilterPresetsRepository(db)
  const recurringRepo = createRecurringRepository(db)

  const authService = createAuthService({ usersRepo, auditRepo, db })
  const txService = createTransactionsService({ txRepo, auditRepo })
  const reportsService = createReportsService({ txRepo })
  const backupService = createBackupService({
    auditRepo,
    platform,
    resetDatabase: () => resetDb(platform),
    closeDatabase: () => closeDb()
  })
  const settingsService = createSettingsService({ settingsRepo, auditRepo })
  const recurringService = createRecurringService({ recurringRepo, txRepo, auditRepo })
  const notificationsService = createNotificationsService({ txRepo })
  const importExportService = createImportExportService({ txRepo, auditRepo, usersRepo, platform })

  return {
    platform,
    db,
    usersRepo,
    auditRepo,
    txRepo,
    settingsRepo,
    presetsRepo,
    recurringRepo,
    authService,
    txService,
    reportsService,
    backupService,
    settingsService,
    recurringService,
    notificationsService,
    importExportService,
    resetDatabase() {
      return resetDb(platform)
    }
  }
}

export function processRecurringOnStartup(deps) {
  const admin = deps.usersRepo.findByUsername('admin')
  if (admin) {
    deps.recurringService.processDue({ id: admin.id, role: admin.role })
  }
}
