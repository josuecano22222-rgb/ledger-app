// Shared between main process and renderer — single source of truth for roles & permissions.

export const ROLES = {
  ADMINISTRATOR: 'administrator',
  MANAGER: 'manager',
  ACCOUNTANT: 'accountant',
  VIEWER: 'viewer'
}

export const ALL_ROLES = [ROLES.ADMINISTRATOR, ROLES.MANAGER, ROLES.ACCOUNTANT, ROLES.VIEWER]

// Permission keys used throughout the app. Kept flat and explicit rather than
// inferred from role name, so future roles can mix-and-match permissions.
export const PERMISSIONS = {
  TRANSACTIONS_VIEW: 'transactions:view',
  TRANSACTIONS_CREATE: 'transactions:create',
  TRANSACTIONS_EDIT: 'transactions:edit',
  TRANSACTIONS_DELETE: 'transactions:delete',
  REPORTS_VIEW: 'reports:view',
  REPORTS_EXPORT: 'reports:export',
  USERS_MANAGE: 'users:manage',
  SETTINGS_MANAGE: 'settings:manage',
  AUDIT_VIEW: 'audit:view'
}

// Role -> permission grants. Administrator implicitly gets everything (checked in code),
// the rest are explicit so the matrix stays readable and auditable.
export const ROLE_PERMISSIONS = {
  [ROLES.ADMINISTRATOR]: Object.values(PERMISSIONS),
  [ROLES.MANAGER]: [
    PERMISSIONS.TRANSACTIONS_VIEW,
    PERMISSIONS.TRANSACTIONS_CREATE,
    PERMISSIONS.TRANSACTIONS_EDIT,
    PERMISSIONS.TRANSACTIONS_DELETE,
    PERMISSIONS.REPORTS_VIEW,
    PERMISSIONS.REPORTS_EXPORT,
    PERMISSIONS.AUDIT_VIEW
  ],
  [ROLES.ACCOUNTANT]: [
    PERMISSIONS.TRANSACTIONS_VIEW,
    PERMISSIONS.TRANSACTIONS_CREATE,
    PERMISSIONS.TRANSACTIONS_EDIT,
    PERMISSIONS.REPORTS_VIEW,
    PERMISSIONS.REPORTS_EXPORT
  ],
  [ROLES.VIEWER]: [PERMISSIONS.TRANSACTIONS_VIEW, PERMISSIONS.REPORTS_VIEW]
}

export function roleHasPermission(role, permission) {
  if (role === ROLES.ADMINISTRATOR) return true
  return (ROLE_PERMISSIONS[role] || []).includes(permission)
}
