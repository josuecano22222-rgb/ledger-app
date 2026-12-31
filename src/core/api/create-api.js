import { ALL_ROLES, ROLES, PERMISSIONS, roleHasPermission } from '../../shared/permissions.js'
import { buildDataQualityReport } from '../../shared/data-quality.js'
import { ValidationError, PermissionError, NotFoundError } from '../services/transactions-service.js'
import { PermissionError as ReportsPermissionError } from '../services/reports-service.js'
import {
  PermissionError as BackupPermissionError,
  NotFoundError as BackupNotFoundError
} from '../services/backup-service.js'
import { PermissionError as SettingsPermissionError } from '../services/settings-service.js'
import {
  ImportValidationError,
  ImportExportPermissionError
} from '../services/import-export-service.js'

/** Never expose password hashes to the renderer. */
function sanitizeUser(user) {
  if (!user) return user
  const { password_hash: _passwordHash, ...safe } = user
  return safe
}

function mapTxError(err) {
  if (err instanceof ValidationError) return err.message
  if (err instanceof PermissionError) return 'You do not have permission to do that.'
  if (err instanceof NotFoundError) return err.message
  console.error('[api] unexpected transaction error', err)
  return 'Something went wrong. Please try again.'
}

function safe(handler) {
  return async (payload = {}) => {
    try {
      return await handler(payload)
    } catch (err) {
      console.error('[api] handler failed', err)
      const detail = err?.message && typeof err.message === 'string' ? err.message : null
      return { ok: false, error: detail || 'Something went wrong. Please try again.' }
    }
  }
}

export function createLedgerApi(deps) {
  const {
    authService,
    usersRepo,
    auditRepo,
    txService,
    reportsService,
    backupService,
    settingsService,
    recurringService,
    notificationsService,
    presetsRepo,
    importExportService,
    platform,
    resetDatabase
  } = deps

  function withUser(handler) {
    return async (payload = {}) => {
      const user = authService.getUserForToken(payload.token)
      if (!user) return { ok: false, error: 'Not authenticated.' }
      try {
        const data = await handler(user, payload)
        return { ok: true, ...data }
      } catch (err) {
        if (err instanceof ValidationError || err instanceof PermissionError || err instanceof NotFoundError) {
          return { ok: false, error: mapTxError(err) }
        }
        if (
          err instanceof ReportsPermissionError ||
          err instanceof BackupPermissionError ||
          err instanceof BackupNotFoundError ||
          err instanceof SettingsPermissionError
        ) {
          return { ok: false, error: err.message }
        }
        if (err instanceof ImportValidationError || err instanceof ImportExportPermissionError) {
          return { ok: false, error: err.message }
        }
        console.error('[api] unexpected error', err)
        const detail = err?.message && typeof err.message === 'string' ? err.message : null
        return { ok: false, error: detail || 'Something went wrong. Please try again.' }
      }
    }
  }

  return {
    auth: {
      login: safe(async ({ username = '', password = '' } = {}) => authService.login(username, password)),
      logout: safe(async ({ token } = {}) => authService.logout(token)),
      currentUser: safe(async ({ token } = {}) => {
        const user = authService.getUserForToken(token)
        return { ok: !!user, user }
      }),
      changePassword: safe(async ({ token, currentPassword, newPassword } = {}) => {
        const user = authService.getUserForToken(token)
        if (!user) return { ok: false, error: 'Not authenticated.' }
        return authService.changePassword(user.id, currentPassword, newPassword, token)
      }),
      setupRequired: safe(async () => ({ ok: true, setupRequired: authService.setupRequired() })),
      setupOwner: safe(async ({ password, confirmPassword } = {}) =>
        authService.setupOwner({ password, confirmPassword })
      ),
      completePasswordChange: safe(
        async ({ username, currentPassword, newPassword, confirmPassword } = {}) =>
          authService.completePasswordChange({
            username,
            currentPassword,
            newPassword,
            confirmPassword
          })
      ),
      registerUser: safe(async ({ token, fullName, username, password, role } = {}) => {
        const actingUser = authService.getUserForToken(token)
        if (!actingUser) return { ok: false, error: 'Not authenticated.' }
        return authService.registerUser(actingUser, { fullName, username, password, role })
      })
    },
    users: {
      list: safe(async ({ token } = {}) => {
        const user = authService.getUserForToken(token)
        if (!user || user.role !== ROLES.ADMINISTRATOR) {
          return { ok: false, error: 'Not authorized.' }
        }
        return { ok: true, users: usersRepo.listAll() }
      }),
      updateRole: safe(async ({ token, userId, role } = {}) => {
        const actingUser = authService.getUserForToken(token)
        if (!actingUser || actingUser.role !== ROLES.ADMINISTRATOR) {
          return { ok: false, error: 'Not authorized.' }
        }
        if (!ALL_ROLES.includes(role)) return { ok: false, error: 'Invalid role.' }
        const before = usersRepo.findById(userId)
        if (!before) return { ok: false, error: 'User not found.' }
        const { changes, user: updated } = usersRepo.updateRole(userId, role)
        if (!changes) return { ok: false, error: 'At least one active administrator must remain.' }
        auditRepo.record({
          userId: actingUser.id,
          action: 'user_role_changed',
          entityType: 'user',
          entityId: userId,
          oldValue: { role: before.role },
          newValue: { role }
        })
        return { ok: true, user: sanitizeUser(updated) }
      }),
      setActive: safe(async ({ token, userId, isActive } = {}) => {
        const actingUser = authService.getUserForToken(token)
        if (!actingUser || actingUser.role !== ROLES.ADMINISTRATOR) {
          return { ok: false, error: 'Not authorized.' }
        }
        const before = usersRepo.findById(userId)
        if (!before) return { ok: false, error: 'User not found.' }
        const active = Boolean(isActive)
        const { changes, user: updated } = usersRepo.setActive(userId, active)
        if (!changes) return { ok: false, error: 'At least one active administrator must remain.' }
        auditRepo.record({
          userId: actingUser.id,
          action: active ? 'user_activated' : 'user_deactivated',
          entityType: 'user',
          entityId: userId
        })
        return { ok: true, user: sanitizeUser(updated) }
      })
    },
    transactions: {
      list: withUser((user, { limit, offset }) => ({ transactions: txService.list(user, { limit, offset }) })),
      search: withUser((user, { filters, limit, offset }) => {
        const result = txService.search(user, filters ?? {}, { limit, offset })
        return { transactions: result.rows, total: result.total, aggregates: result.aggregates }
      }),
      get: withUser((user, { id }) => ({ transaction: txService.get(user, id) })),
      create: withUser((user, { input }) => ({ transaction: txService.create(user, input) })),
      update: withUser((user, { id, input }) => ({ transaction: txService.update(user, id, input) })),
      delete: withUser((user, { id }) => txService.remove(user, id)),
      bulkDelete: withUser((user, { ids }) => txService.bulkRemove(user, ids)),
      personTotals: withUser((user, payload) => ({ totals: txService.personTotals(user, payload) })),
      importSelect: withUser(async () => {
        const result = await importExportService.selectImportFile()
        if (!result) return { cancelled: true }
        return { file: result }
      }),
      importPreview: withUser((_user, { filePath, mapping, options }) => ({
        preview: importExportService.previewImport(_user, { filePath, mapping, options })
      })),
      importCommit: withUser((_user, { filePath, mapping, options }) => ({
        result: importExportService.commitImport(_user, { filePath, mapping, options })
      })),
      exportPreview: withUser(async (_user, { filters, fields, format, locale }) => ({
        preview: await importExportService.previewExport(_user, { filters, fields, format, locale })
      })),
      printPrepare: withUser((_user, { filters, fields, locale }) => ({
        printData: importExportService.preparePrintData(_user, { filters, fields, locale })
      })),
      exportPdf: withUser(async (_user, { html, landscape, filename, useSaveDialog }) => {
        const result = await importExportService.exportPdf(_user, {
          html,
          landscape,
          filename,
          useSaveDialog
        })
        if (result === null) return { cancelled: true }
        return { pdf: result }
      }),
      export: withUser(async (_user, { filters, fields, format, useSaveDialog, locale }) => {
        const result = await importExportService.exportTransactions(_user, {
          filters,
          fields,
          format: format || 'xlsx',
          useSaveDialog,
          locale
        })
        if (result === null) return { cancelled: true }
        return { export: result }
      })
    },
    dashboard: {
      summary: withUser((user) => ({ summary: txService.dashboardSummary(user) })),
      charts: withUser((user, payload) => ({ charts: txService.dashboardCharts(user, payload) }))
    },
    dailyTotals: {
      get: withUser((user, payload) => ({ dailyTotals: txService.dailyTotals(user, payload) }))
    },
    audit: {
      list: safe(async ({ token, limit, entityType } = {}) => {
        const user = authService.getUserForToken(token)
        if (!user) return { ok: false, error: 'Not authenticated.' }
        if (!roleHasPermission(user.role, PERMISSIONS.AUDIT_VIEW)) {
          return { ok: false, error: 'Not authorized.' }
        }
        const entries = auditRepo.list({ limit: limit ?? 200, entityType })
        return { ok: true, entries }
      })
    },
    reports: {
      generate: withUser((user, payload) => ({ report: reportsService.generate(user, payload) })),
      statistics: withUser((user, payload) => ({ statistics: reportsService.statistics(user, payload) })),
      insights: withUser((user) => ({ insights: reportsService.insights(user) })),
      export: withUser(async (user, payload) => ({ export: await reportsService.exportData(user, payload) }))
    },
    settings: {
      get: withUser((user) => ({ settings: settingsService.get(user) })),
      update: withUser((user, { settings }) => ({ settings: settingsService.update(user, settings) }))
    },
    backup: {
      create: withUser(async (user) => ({ backup: await backupService.create(user) })),
      list: withUser(async (user) => ({ backups: await backupService.list(user) })),
      restore: withUser(async (user, { filename }) => {
        const result = await backupService.restore(user, filename)
        return { result, requiresRestart: !!result.requiresRestart }
      })
    },
    dataQuality: {
      report: withUser((user) => {
        if (user.role !== ROLES.ADMINISTRATOR) throw new PermissionError('Not authorized.')
        return { report: buildDataQualityReport(deps.db) }
      })
    },
    recurring: {
      list: withUser((user) => ({ recurring: recurringService.list(user) })),
      create: withUser((user, { input }) => ({ recurring: recurringService.create(user, input) })),
      update: withUser((user, { id, input }) => ({ recurring: recurringService.update(user, id, input) })),
      delete: withUser((user, { id }) => recurringService.remove(user, id)),
      process: withUser((user) => ({ result: recurringService.processDue(user) }))
    },
    notifications: {
      list: withUser((user) => ({ notifications: notificationsService.list(user) }))
    },
    presets: {
      list: withUser((user) => ({ presets: presetsRepo.listByUser(user.id) })),
      save: withUser((user, { name, filters, id }) => {
        const preset = presetsRepo.save({ userId: user.id, name, filters, id })
        if (!preset) throw new NotFoundError('Preset not found.')
        return { preset }
      }),
      delete: withUser((user, { id }) => {
        if (!presetsRepo.delete(user.id, id)) throw new NotFoundError('Preset not found.')
        return { deleted: true }
      })
    }
  }
}
