import { useEffect, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Save, Database, RefreshCw, UserPlus } from 'lucide-react'
import { useAuthStore } from '../auth/auth-store.js'
import { useSettingsStore } from './settings-store.js'
import { translateError } from '../../lib/translate-error.js'
import { isCapacitorNative } from '../../lib/platform.js'
import { syncSavedPassword } from '../../lib/saved-credentials.js'
import { ROLES, PERMISSIONS, roleHasPermission } from '@shared/permissions.js'
import { CURRENCY_CODES } from '@shared/currencies.js'
import { APP_VERSION } from '@shared/app-version.js'
import PageHeader, { Panel, ErrorBanner, PrimaryButton, SecondaryButton, Input, Label, Select } from '../../components/ui/primitives.jsx'

export default function SettingsPage() {
  const { t, i18n } = useTranslation()
  const token = useAuthStore((s) => s.token)
  const user = useAuthStore((s) => s.user)
  const settings = useSettingsStore((s) => s.settings)
  const loadSettings = useSettingsStore((s) => s.load)
  const updateSettings = useSettingsStore((s) => s.update)

  const [form, setForm] = useState({})
  const [users, setUsers] = useState([])
  const [backups, setBackups] = useState([])
  const [recurring, setRecurring] = useState([])
  const [passwordForm, setPasswordForm] = useState({ current: '', next: '' })
  const [newUser, setNewUser] = useState({ fullName: '', username: '', password: '', role: ROLES.VIEWER })
  const [recForm, setRecForm] = useState({ name: '', amount: '', type: 'expense', frequency: 'monthly', nextDate: new Date().toISOString().slice(0, 10), notes: '' })
  const [error, setError] = useState(null)
  const [message, setMessage] = useState(null)
  const [dataCheck, setDataCheck] = useState(null)

  const isAdmin = user?.role === ROLES.ADMINISTRATOR
  const canManageSettings = roleHasPermission(user?.role, PERMISSIONS.SETTINGS_MANAGE)

  useEffect(() => {
    loadSettings(token)
    if (isAdmin) {
      window.api.users.list({ token }).then((r) => r.ok && setUsers(r.users))
      window.api.backup.list({ token }).then((r) => r.ok && setBackups(r.backups))
      window.api.dataQuality
        ?.report({ token })
        .then((r) => r.ok && setDataCheck(r.report))
        .catch(() => {})
    }
    window.api.recurring.list({ token }).then((r) => r.ok && setRecurring(r.recurring))
  }, [token, isAdmin, loadSettings, i18n.language])

  useEffect(() => {
    if (settings) setForm(settings)
  }, [settings])

  async function saveSettings() {
    setError(null)
    setMessage(null)
    try {
      const res = await updateSettings(token, form)
      if (!res.ok) setError(translateError(t, res.error))
      else setMessage(t('settings.saved'))
    } catch (err) {
      console.error('[settings] save failed', err)
      setError(translateError(t, err?.message) || t('errors.generic'))
    }
  }

  async function changePassword() {
    const res = await window.api.auth.changePassword({
      token,
      currentPassword: passwordForm.current,
      newPassword: passwordForm.next
    })
    if (!res.ok) setError(translateError(t, res.error))
    else {
      // Keep remembered credentials in sync with the new password.
      try {
        await syncSavedPassword(user?.username, passwordForm.next)
      } catch {
        // Password was changed; saved credentials remain best-effort.
      }
      setMessage(t('settings.passwordChanged'))
      setPasswordForm({ current: '', next: '' })
    }
  }

  async function registerUser() {
    const res = await window.api.auth.registerUser({ token, ...newUser })
    if (!res.ok) setError(translateError(t, res.error))
    else {
      setMessage(t('settings.userCreated'))
      const list = await window.api.users.list({ token })
      if (list.ok) setUsers(list.users)
      setNewUser({ fullName: '', username: '', password: '', role: ROLES.VIEWER })
    }
  }

  async function createBackup() {
    const res = await window.api.backup.create({ token })
    if (!res.ok) setError(translateError(t, res.error))
    else {
      setMessage(t('settings.backupCreated'))
      const list = await window.api.backup.list({ token })
      if (list.ok) setBackups(list.backups)
    }
  }

  async function restoreBackup(filename) {
    if (!confirm(t('settings.restoreConfirm'))) return
    const res = await window.api.backup.restore({ token, filename })
    if (!res.ok) setError(translateError(t, res.error))
    else {
      setMessage(t('settings.restoreDone'))
      if (res.requiresRestart || res.result?.requiresRestart) {
        // Mobile reloads the web view; desktop relaunches the app itself.
        if (isCapacitorNative()) window.location.reload()
      }
    }
  }

  async function addRecurring() {
    const res = await window.api.recurring.create({
      token,
      input: {
        name: recForm.name,
        amount: parseFloat(recForm.amount),
        type: recForm.type,
        frequency: recForm.frequency,
        nextDate: recForm.nextDate,
        notes: recForm.notes
      }
    })
    if (!res.ok) setError(translateError(t, res.error))
    else {
      const list = await window.api.recurring.list({ token })
      if (list.ok) setRecurring(list.recurring)
      setRecForm({ name: '', amount: '', type: 'expense', frequency: 'monthly', nextDate: new Date().toISOString().slice(0, 10), notes: '' })
    }
  }

  return (
    <div>
      <PageHeader title={t('settings.title')} subtitle={t('settings.subtitle')} />

      <ErrorBanner message={error} />
      {message && <div className="mb-4 text-sm text-ledger-green">{message}</div>}

      {canManageSettings && (
        <Panel title={t('settings.company')} className="mb-6">
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div>
              <Label>{t('settings.companyName')}</Label>
              <Input value={form.company_name ?? ''} onChange={(e) => setForm({ ...form, company_name: e.target.value })} />
            </div>
            <div>
              <Label>{t('settings.currency')}</Label>
              <Select value={form.currency ?? 'USD'} onChange={(e) => setForm({ ...form, currency: e.target.value })}>
                {CURRENCY_CODES.map((code) => (
                  <option key={code} value={code}>{code}</option>
                ))}
              </Select>
            </div>
            <div>
              <Label>{t('settings.theme')}</Label>
              <Select value={form.theme ?? 'dark'} onChange={(e) => setForm({ ...form, theme: e.target.value })}>
                <option value="dark">{t('settings.themeDark')}</option>
                <option value="light">{t('settings.themeLight')}</option>
              </Select>
            </div>
            <div>
              <Label>{t('settings.fiscalYear')}</Label>
              <Input value={form.fiscal_year_start ?? '01-01'} onChange={(e) => setForm({ ...form, fiscal_year_start: e.target.value })} dir="ltr" />
            </div>
            <div>
              <Label>{t('settings.backupSchedule')}</Label>
              <Select value={form.backup_schedule ?? 'weekly'} onChange={(e) => setForm({ ...form, backup_schedule: e.target.value })}>
                <option value="daily">{t('settings.daily')}</option>
                <option value="weekly">{t('settings.weekly')}</option>
                <option value="monthly">{t('settings.monthly')}</option>
              </Select>
            </div>
          </div>
          <PrimaryButton onClick={saveSettings} className="mt-4">
            <Save size={14} /> {t('settings.save')}
          </PrimaryButton>
        </Panel>
      )}

      <Panel title={t('settings.changePassword')} className="mb-6">
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4 max-w-xl">
          <div>
            <Label>{t('settings.currentPassword')}</Label>
            <Input type="password" value={passwordForm.current} onChange={(e) => setPasswordForm({ ...passwordForm, current: e.target.value })} />
          </div>
          <div>
            <Label>{t('settings.newPassword')}</Label>
            <Input type="password" value={passwordForm.next} onChange={(e) => setPasswordForm({ ...passwordForm, next: e.target.value })} />
          </div>
        </div>
        <PrimaryButton onClick={changePassword} className="mt-4">{t('settings.updatePassword')}</PrimaryButton>
      </Panel>

      {isAdmin && (
        <>
          <Panel title={t('settings.users')} className="mb-6">
            <table className="w-full text-sm mb-6">
              <thead>
                <tr className="text-xs uppercase tracking-wide2 text-ledger-slate border-b border-surface-border">
                  <th className="pb-2 text-start font-normal">{t('settings.userName')}</th>
                  <th className="pb-2 text-start font-normal">{t('auth.username')}</th>
                  <th className="pb-2 text-start font-normal">{t('settings.role')}</th>
                  <th className="pb-2 text-start font-normal">{t('settings.status')}</th>
                </tr>
              </thead>
              <tbody>
                {users.map((u) => (
                  <tr key={u.id} className="border-b border-surface-border/50">
                    <td className="py-2 text-paper">{u.full_name}</td>
                    <td className="py-2 text-ledger-slate">{u.username}</td>
                    <td className="py-2">
                      <Select
                        value={u.role}
                        onChange={async (e) => {
                          await window.api.users.updateRole({ token, userId: u.id, role: e.target.value })
                          const list = await window.api.users.list({ token })
                          if (list.ok) setUsers(list.users)
                        }}
                        className="w-36 py-1"
                      >
                        {Object.values(ROLES).map((r) => (
                          <option key={r} value={r}>{t(`roles.${r}`)}</option>
                        ))}
                      </Select>
                    </td>
                    <td className="py-2 text-ledger-slate">{u.is_active ? t('settings.active') : t('settings.inactive')}</td>
                  </tr>
                ))}
              </tbody>
            </table>
            <div className="border-t border-surface-border pt-4">
              <h3 className="text-sm text-paper mb-3">{t('settings.addUser')}</h3>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-3 max-w-2xl">
                <Input placeholder={t('settings.fullName')} value={newUser.fullName} onChange={(e) => setNewUser({ ...newUser, fullName: e.target.value })} />
                <Input placeholder={t('auth.username')} value={newUser.username} onChange={(e) => setNewUser({ ...newUser, username: e.target.value })} />
                <Input type="password" placeholder={t('auth.password')} value={newUser.password} onChange={(e) => setNewUser({ ...newUser, password: e.target.value })} />
                <Select value={newUser.role} onChange={(e) => setNewUser({ ...newUser, role: e.target.value })}>
                  {Object.values(ROLES).map((r) => (
                    <option key={r} value={r}>{t(`roles.${r}`)}</option>
                  ))}
                </Select>
              </div>
              <PrimaryButton onClick={registerUser} className="mt-3">
                <UserPlus size={14} /> {t('settings.addUser')}
              </PrimaryButton>
            </div>
          </Panel>

          <Panel title={t('settings.dataCheck')} className="mb-6">
            <p className="text-xs leading-relaxed text-ledger-slate mb-3">{t('settings.dataCheckIntro')}</p>
            {dataCheck ? (
              <div className="space-y-4 text-sm">
                <div>
                  <h3 className="text-xs uppercase tracking-wide2 text-ledger-slate mb-2">
                    {t('settings.invalidDatesLabel', { count: dataCheck.invalidDates.length })}
                  </h3>
                  {dataCheck.invalidDates.length === 0 ? (
                    <p className="text-ledger-slate">{t('settings.noInvalidDates')}</p>
                  ) : (
                    <ul className="space-y-1">
                      {dataCheck.invalidDates.slice(0, 50).map((row) => (
                        <li key={row.id} className="flex justify-between py-1 border-b border-surface-border/50">
                          <span className="text-paper">#{row.id} · {row.name}</span>
                          <span className="figure text-ledger-red">{row.txDate ?? '—'}</span>
                        </li>
                      ))}
                    </ul>
                  )}
                </div>
                <div>
                  <h3 className="text-xs uppercase tracking-wide2 text-ledger-slate mb-2">
                    {t('settings.suspiciousAmountsLabel', { count: dataCheck.suspiciousAmounts.length })}
                  </h3>
                  {dataCheck.suspiciousAmounts.length === 0 ? (
                    <p className="text-ledger-slate">{t('settings.noSuspiciousAmounts')}</p>
                  ) : (
                    <ul className="space-y-1">
                      {dataCheck.suspiciousAmounts.slice(0, 50).map((row) => (
                        <li key={row.id} className="flex justify-between py-1 border-b border-surface-border/50">
                          <span className="text-paper">#{row.id} · {row.name}</span>
                          <span className="figure text-ledger-red">{row.amount} · {t(`settings.amountReason_${row.reason}`)}</span>
                        </li>
                      ))}
                    </ul>
                  )}
                </div>
                <p className="text-[11px] leading-snug text-ledger-slate/80">{t('settings.dataCheckFooter')}</p>
              </div>
            ) : (
              <p className="text-ledger-slate text-sm">{t('settings.dataCheckLoading')}</p>
            )}
          </Panel>

          <Panel title={t('settings.backup')} className="mb-6">
            <div className="flex gap-3 mb-4">
              <PrimaryButton onClick={createBackup}>
                <Database size={14} /> {t('settings.createBackup')}
              </PrimaryButton>
            </div>
            <ul className="space-y-2 text-sm">
              {backups.map((b) => (
                <li key={b.filename} className="flex justify-between items-center py-2 border-b border-surface-border/50">
                  <span className="text-paper">{b.filename}</span>
                  <SecondaryButton onClick={() => restoreBackup(b.filename)}>
                    <RefreshCw size={14} /> {t('settings.restore')}
                  </SecondaryButton>
                </li>
              ))}
              {backups.length === 0 && <li className="text-ledger-slate">{t('settings.noBackups')}</li>}
            </ul>
          </Panel>
        </>
      )}

      <Panel title={t('settings.recurring')}>
        <ul className="space-y-2 text-sm mb-4">
          {recurring.map((r) => (
            <li key={r.id} className="flex justify-between py-2 border-b border-surface-border/50">
              <span className="text-paper">{r.name} — {r.frequency}</span>
              <span className="figure text-ledger-slate">{r.amount}</span>
            </li>
          ))}
        </ul>
        <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
          <Input placeholder={t('transactions.fieldName')} value={recForm.name} onChange={(e) => setRecForm({ ...recForm, name: e.target.value })} />
          <Input type="number" placeholder={t('transactions.fieldAmount')} value={recForm.amount} onChange={(e) => setRecForm({ ...recForm, amount: e.target.value })} dir="ltr" />
          <Select value={recForm.frequency} onChange={(e) => setRecForm({ ...recForm, frequency: e.target.value })}>
            <option value="daily">{t('settings.daily')}</option>
            <option value="weekly">{t('settings.weekly')}</option>
            <option value="monthly">{t('settings.monthly')}</option>
            <option value="quarterly">{t('settings.quarterly')}</option>
            <option value="yearly">{t('settings.yearly')}</option>
          </Select>
        </div>
        <PrimaryButton onClick={addRecurring} className="mt-3">{t('settings.addRecurring')}</PrimaryButton>
      </Panel>

      <p className="mt-8 text-center text-xs text-ledger-slate/70">
        {t('settings.appVersion', { version: APP_VERSION })}
      </p>
    </div>
  )
}
