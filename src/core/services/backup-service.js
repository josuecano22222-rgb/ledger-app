import { PERMISSIONS, roleHasPermission } from '../../shared/permissions.js'

export function createBackupService({ auditRepo, platform }) {
  function backupDir() {
    return platform.fs.join(platform.getUserDataPath(), 'backups')
  }

  function dbPath() {
    return platform.fs.join(platform.getUserDataPath(), 'ledger.db')
  }

  async function create(user) {
    if (!roleHasPermission(user.role, PERMISSIONS.SETTINGS_MANAGE)) {
      throw new PermissionError('Only administrators can create backups.')
    }

    const timestamp = new Date().toISOString().replace(/[:.]/g, '-')
    const filename = `ledger-backup-${timestamp}.db`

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

    const dest = platform.fs.join(backupDir(), filename)
    if (!platform.fs.existsSync(backupDir())) {
      platform.fs.mkdirSync(backupDir(), { recursive: true })
    }
    platform.fs.copyFileSync(dbPath(), dest)
    const stat = platform.fs.statSync(dest)
    auditRepo.record({
      userId: user.id,
      action: 'backup_created',
      entityType: 'system',
      entityId: null,
      newValue: { filename, size: stat.size }
    })
    return { filename, size: stat.size, createdAt: new Date().toISOString() }
  }

  async function list(user) {
    if (!roleHasPermission(user.role, PERMISSIONS.SETTINGS_MANAGE)) {
      throw new PermissionError('Only administrators can list backups.')
    }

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
    if (!roleHasPermission(user.role, PERMISSIONS.SETTINGS_MANAGE)) {
      throw new PermissionError('Only administrators can restore backups.')
    }

    if (platform.name === 'capacitor') {
      const { safetyBackup } = await platform.restoreBackupFile(filename)
      auditRepo.record({
        userId: user.id,
        action: 'backup_restored',
        entityType: 'system',
        entityId: null,
        newValue: { filename, safetyBackup }
      })
      return { ok: true, requiresRestart: true }
    }

    const src = platform.fs.join(backupDir(), platform.fs.basename(filename))
    if (!platform.fs.existsSync(src)) throw new NotFoundError('Backup file not found.')
    const safety = platform.fs.join(backupDir(), `pre-restore-${Date.now()}.db`)
    platform.fs.copyFileSync(dbPath(), safety)
    platform.fs.copyFileSync(src, dbPath())
    auditRepo.record({
      userId: user.id,
      action: 'backup_restored',
      entityType: 'system',
      entityId: null,
      newValue: { filename, safetyBackup: platform.fs.basename(safety) }
    })
    return { ok: true, requiresRestart: true }
  }

  return { create, list, restore }
}

export class PermissionError extends Error {}
export class NotFoundError extends Error {}
