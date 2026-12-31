import { PERMISSIONS, roleHasPermission } from '../../shared/permissions.js'
import { createAuditRepository } from '../db/repositories/audit-repository.js'

const REQUIRED_TABLES = ['users', 'transactions', 'migrations']

export function createBackupService({ auditRepo, platform, resetDatabase, closeDatabase }) {
  function backupDir() {
    return platform.fs.join(platform.getUserDataPath(), 'backups')
  }

  function dbPath() {
    return platform.fs.join(platform.getUserDataPath(), 'ledger.db')
  }

  function timestamp() {
    return new Date().toISOString().replace(/[:.]/g, '-')
  }

  function requireAdmin(user) {
    if (!roleHasPermission(user.role, PERMISSIONS.SETTINGS_MANAGE)) {
      throw new PermissionError('Only administrators can manage backups.')
    }
  }

  async function create(user) {
    requireAdmin(user)
    const filename = `ledger-backup-${timestamp()}.db`

    if (platform.name === 'capacitor') {
      const size = await platform.createBackupCopy(filename)
      auditRepo.record({
        userId: user.id,
        action: 'backup_created',
        entityType: 'system',
        entityId: null,
        newValue: { filename, size }
      })
      return { filename, size, createdAt: new Date().toISOString() }
    }

    const { size } = await platform.backupDatabase(filename)
    const dest = platform.fs.join(backupDir(), filename)
    const check = platform.validateDatabaseFile(dest, REQUIRED_TABLES)
    if (!check.ok) {
      try {
        platform.fs.unlinkSync(dest)
      } catch {
        // ignore cleanup failure
      }
      throw new BackupValidationError(check.error)
    }

    auditRepo.record({
      userId: user.id,
      action: 'backup_created',
      entityType: 'system',
      entityId: null,
      newValue: { filename, size }
    })
    return { filename, size, createdAt: new Date().toISOString() }
  }

  async function list(user) {
    requireAdmin(user)

    if (platform.name === 'capacitor') {
      return platform.listBackupFiles()
    }

    const dir = backupDir()
    if (!platform.fs.existsSync(dir)) return []
    return platform.fs
      .readdirSync(dir)
      .filter((f) => f.endsWith('.db'))
      .map((filename) => {
        const stat = platform.fs.statSync(platform.fs.join(dir, filename))
        return {
          filename,
          size: stat.size,
          createdAt: stat.mtime.toISOString()
        }
      })
      .sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt))
  }

  async function restore(user, filename) {
    requireAdmin(user)
    if (!filename || platform.fs.basename(filename) !== filename) {
      throw new BackupValidationError('Invalid backup file name.')
    }

    let safetyName = null
    if (platform.name === 'capacitor') {
      const { safetyBackup } = await platform.restoreBackupFile(filename)
      safetyName = safetyBackup
    } else {
      const src = platform.fs.join(backupDir(), filename)
      const check = platform.validateDatabaseFile(src, REQUIRED_TABLES)
      if (!check.ok) throw new BackupValidationError(check.error)

      // Consistent safety copy of live data (includes WAL pages), then close the
      // connection so the file can be replaced without corrupting either side.
      const { filename: safety } = await platform.backupDatabase(`pre-restore-${Date.now()}.db`)
      safetyName = safety

      closeDatabase?.()
      platform.closeDatabase?.()

      try {
        platform.replaceDatabaseFromFile(src)
      } catch (err) {
        console.error('[backup] restore failed while replacing the database', err)
        throw new BackupValidationError(
          'The backup could not be restored. Your data was not changed.'
        )
      }
    }

    // The restored file replaces the database, so the audit entry must be
    // written through a fresh connection into the restored data set.
    const restoredDb = await reinitialize()
    const recordRestore =
      restoredDb?.prepare
        ? (entry) => createAuditRepository(restoredDb).record(entry)
        : (entry) => auditRepo.record(entry)
    recordRestore({
      userId: user.id,
      action: 'backup_restored',
      entityType: 'system',
      entityId: null,
      newValue: { filename, safetyBackup: safetyName }
    })

    platform.relaunch?.()
    return { ok: true, requiresRestart: true }
  }

  async function reinitialize() {
    if (typeof resetDatabase !== 'function') return null
    try {
      return await resetDatabase()
    } catch (err) {
      console.error('[backup] failed to reopen the database after restore', err)
      return null
    }
  }

  return { create, list, restore }
}

export class PermissionError extends Error {}
export class NotFoundError extends Error {}
export class BackupValidationError extends Error {}
