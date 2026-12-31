import { useEffect, useState } from 'react'
import { Bookmark, BookmarkCheck, Eye, EyeOff, ShieldCheck } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import clsx from 'clsx'
import { useAuthStore } from './auth-store.js'
import LanguageSwitcher from '../../components/ui/LanguageSwitcher.jsx'
import { isApiAvailable } from '../../lib/platform.js'
import { translateError } from '../../lib/translate-error.js'
import {
  clearSavedCredentials,
  loadSavedCredentials,
  saveCredentials,
  syncSavedPassword
} from '../../lib/saved-credentials.js'

const MIN_PASSWORD_LENGTH = 8
const FORBIDDEN_PASSWORD = 'admin123'

export default function LoginPage() {
  const { t } = useTranslation()
  const login = useAuthStore((s) => s.login)
  const [username, setUsername] = useState('')
  const [password, setPassword] = useState('')
  const [remember, setRemember] = useState(false)
  const [hasSaved, setHasSaved] = useState(false)
  const [showPassword, setShowPassword] = useState(false)
  const [credentialError, setCredentialError] = useState(null)
  const [error, setError] = useState(null)
  const [submitting, setSubmitting] = useState(false)
  // 'login' | 'setup' (first run) | 'change' (default password still in use)
  const [mode, setMode] = useState('login')
  const [pendingUsername, setPendingUsername] = useState(null)
  const [newPassword, setNewPassword] = useState('')
  const [confirmPassword, setConfirmPassword] = useState('')

  useEffect(() => {
    let active = true
    loadSavedCredentials().then((saved) => {
      if (!active || !saved) return
      setUsername(saved.username)
      setPassword(saved.password)
      setRemember(true)
      setHasSaved(true)
    })
    return () => { active = false }
  }, [])

  useEffect(() => {
    let active = true
    if (!isApiAvailable() || typeof window.api?.auth?.setupRequired !== 'function') return
    window.api.auth
      .setupRequired()
      .then((res) => {
        if (active && res?.ok && res.setupRequired) setMode('setup')
      })
      .catch(() => {
        // Older hosts without the setup endpoint fall back to the login form.
      })
    return () => { active = false }
  }, [])

  function validatePassword(value) {
    if (!value || value.length < MIN_PASSWORD_LENGTH) return t('auth.passwordTooShort')
    if (value.trim().toLowerCase() === FORBIDDEN_PASSWORD) return t('auth.passwordNotAllowed')
    return null
  }

  async function handleRememberToggle() {
    setCredentialError(null)
    if (remember) {
      clearSavedCredentials()
      setRemember(false)
      setHasSaved(false)
      return
    }
    const u = username.trim()
    if (!u || !password) {
      // Arm the option; credentials are saved as soon as sign-in succeeds.
      setRemember(true)
      return
    }
    try {
      await saveCredentials(u, password)
      setRemember(true)
      setHasSaved(true)
    } catch {
      setCredentialError(t('auth.credentialsSaveUnavailable'))
    }
  }

  function handleForget() {
    clearSavedCredentials()
    setRemember(false)
    setHasSaved(false)
    setPassword('')
    setCredentialError(null)
  }

  async function handleSubmit(e) {
    e.preventDefault()
    setError(null)
    setCredentialError(null)
    setSubmitting(true)
    try {
      if (!isApiAvailable()) {
        setError(t('errors.appNotReady'))
        return
      }
      const res = await login(username, password)
      if (!res?.ok) {
        if (res?.requiresPasswordChange) {
          setPendingUsername(res.username ?? username.trim())
          setMode('change')
          setError(null)
          return
        }
        setError(translateError(t, res?.error))
        return
      }
      if (remember && username.trim() && password) {
        try {
          await saveCredentials(username.trim(), password)
          setHasSaved(true)
        } catch {
          // Sign-in succeeded; credential saving is best-effort at this point.
        }
      }
    } catch (err) {
      console.error('[login]', err)
      setError(translateError(t, err?.message) || t('errors.generic'))
    } finally {
      setSubmitting(false)
    }
  }

  async function handleSetup(e) {
    e.preventDefault()
    setError(null)
    const invalid = validatePassword(newPassword)
    if (invalid) {
      setError(invalid)
      return
    }
    if (newPassword !== confirmPassword) {
      setError(t('auth.passwordMismatch'))
      return
    }
    setSubmitting(true)
    try {
      const res = await window.api.auth.setupOwner({ password: newPassword, confirmPassword })
      if (!res?.ok) {
        setError(translateError(t, res?.error))
        return
      }
      const signedIn = await login('admin', newPassword)
      if (!signedIn?.ok) {
        setMode('login')
        setUsername('admin')
        setError(translateError(t, signedIn?.error))
        return
      }
      if (remember) {
        try {
          await saveCredentials('admin', newPassword)
          setHasSaved(true)
        } catch {
          // best-effort
        }
      }
    } catch (err) {
      console.error('[login:setup]', err)
      setError(translateError(t, err?.message) || t('errors.generic'))
    } finally {
      setSubmitting(false)
    }
  }

  async function handleForcedChange(e) {
    e.preventDefault()
    setError(null)
    const invalid = validatePassword(newPassword)
    if (invalid) {
      setError(invalid)
      return
    }
    if (newPassword !== confirmPassword) {
      setError(t('auth.passwordMismatch'))
      return
    }
    setSubmitting(true)
    try {
      const target = pendingUsername ?? username.trim()
      const res = await window.api.auth.completePasswordChange({
        username: target,
        currentPassword: password,
        newPassword,
        confirmPassword
      })
      if (!res?.ok) {
        setError(translateError(t, res?.error))
        return
      }
      // Keep remembered credentials in sync with the forced change (H-06 flow).
      try {
        await syncSavedPassword(target, newPassword)
      } catch {
        // best-effort
      }
      setPassword(newPassword)
      const signedIn = await login(target, newPassword)
      if (!signedIn?.ok) {
        setMode('login')
        setError(translateError(t, signedIn?.error))
        return
      }
      if (remember) {
        try {
          await saveCredentials(target, newPassword)
          setHasSaved(true)
        } catch {
          // best-effort
        }
      }
    } catch (err) {
      console.error('[login:change]', err)
      setError(translateError(t, err?.message) || t('errors.generic'))
    } finally {
      setSubmitting(false)
    }
  }

  const isSetup = mode === 'setup'
  const isChange = mode === 'change'

  return (
    <div className="h-full w-full flex items-center justify-center bg-ink relative overflow-hidden safe-top safe-bottom safe-x">
      <div className="absolute top-[calc(1.5rem+env(safe-area-inset-top,0px))] end-6 z-10">
        <LanguageSwitcher />
      </div>

      <div
        className="absolute inset-0 opacity-[0.04] pointer-events-none"
        style={{
          backgroundImage:
            'repeating-linear-gradient(to bottom, transparent 0, transparent 31px, rgb(var(--c-paper)) 31px, rgb(var(--c-paper)) 32px)'
        }}
      />

      <div className="relative w-full max-w-sm px-8">
        <div className="mb-10">
          <div className="flex items-baseline gap-3 mb-1">
            <span className="figure text-2xl text-ledger-brass tracking-wide2">№</span>
            <h1 className="text-2xl font-semibold text-paper tracking-tight">{t('app.name')}</h1>
          </div>
          <p className="text-sm text-ledger-slate">
            {isSetup ? t('auth.setupTitle') : isChange ? t('auth.changeRequiredTitle') : t('auth.signInTitle')}
          </p>
        </div>

        {isSetup && (
          <form onSubmit={handleSetup} className="space-y-5">
            <p className="text-xs leading-relaxed text-ledger-slate flex gap-2">
              <ShieldCheck size={16} className="shrink-0 text-ledger-brass" />
              <span>{t('auth.setupIntro')}</span>
            </p>
            <div>
              <label className="block text-xs uppercase tracking-wide2 text-ledger-slate mb-2">
                {t('auth.setupPassword')}
              </label>
              <input
                autoFocus
                type={showPassword ? 'text' : 'password'}
                value={newPassword}
                onChange={(e) => setNewPassword(e.target.value)}
                className="w-full bg-surface border border-surface-border rounded-md px-3 py-2.5 text-paper figure text-sm focus:border-ledger-brass transition-colors"
                placeholder="••••••••"
                dir="ltr"
                autoComplete="new-password"
              />
            </div>
            <div>
              <label className="block text-xs uppercase tracking-wide2 text-ledger-slate mb-2">
                {t('auth.confirmPassword')}
              </label>
              <input
                type={showPassword ? 'text' : 'password'}
                value={confirmPassword}
                onChange={(e) => setConfirmPassword(e.target.value)}
                className="w-full bg-surface border border-surface-border rounded-md px-3 py-2.5 text-paper figure text-sm focus:border-ledger-brass transition-colors"
                placeholder="••••••••"
                dir="ltr"
                autoComplete="new-password"
              />
            </div>
            <label className="flex items-center gap-2 text-xs text-ledger-slate">
              <input
                type="checkbox"
                checked={showPassword}
                onChange={(e) => setShowPassword(e.target.checked)}
                className="accent-ledger-brass"
              />
              {t('auth.showPassword')}
            </label>
            <p className="text-[11px] leading-snug text-ledger-slate/80">{t('auth.setupUsernameNote')}</p>
            {error && (
              <div className="text-sm text-ledger-red bg-ledger-red/10 border border-ledger-red/30 rounded-md px-3 py-2">
                {error}
              </div>
            )}
            <button
              type="submit"
              disabled={submitting}
              className="w-full bg-ledger-brass text-brasstext font-medium rounded-lg py-3 min-h-11 text-sm tracking-wide hover:brightness-110 active:brightness-95 transition disabled:opacity-50"
            >
              {submitting ? t('auth.settingUp') : t('auth.setupSubmit')}
            </button>
          </form>
        )}

        {isChange && (
          <form onSubmit={handleForcedChange} className="space-y-5">
            <p className="text-xs leading-relaxed text-ledger-slate">{t('auth.changeRequiredIntro')}</p>
            <div>
              <label className="block text-xs uppercase tracking-wide2 text-ledger-slate mb-2">
                {t('auth.currentPassword')}
              </label>
              <input
                autoFocus
                type={showPassword ? 'text' : 'password'}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                className="w-full bg-surface border border-surface-border rounded-md px-3 py-2.5 text-paper figure text-sm focus:border-ledger-brass transition-colors"
                dir="ltr"
                autoComplete="current-password"
              />
            </div>
            <div>
              <label className="block text-xs uppercase tracking-wide2 text-ledger-slate mb-2">
                {t('auth.newPassword')}
              </label>
              <input
                type={showPassword ? 'text' : 'password'}
                value={newPassword}
                onChange={(e) => setNewPassword(e.target.value)}
                className="w-full bg-surface border border-surface-border rounded-md px-3 py-2.5 text-paper figure text-sm focus:border-ledger-brass transition-colors"
                dir="ltr"
                autoComplete="new-password"
              />
            </div>
            <div>
              <label className="block text-xs uppercase tracking-wide2 text-ledger-slate mb-2">
                {t('auth.confirmPassword')}
              </label>
              <input
                type={showPassword ? 'text' : 'password'}
                value={confirmPassword}
                onChange={(e) => setConfirmPassword(e.target.value)}
                className="w-full bg-surface border border-surface-border rounded-md px-3 py-2.5 text-paper figure text-sm focus:border-ledger-brass transition-colors"
                dir="ltr"
                autoComplete="new-password"
              />
            </div>
            <p className="text-[11px] leading-snug text-ledger-slate/80">{t('auth.passwordRules')}</p>
            {error && (
              <div className="text-sm text-ledger-red bg-ledger-red/10 border border-ledger-red/30 rounded-md px-3 py-2">
                {error}
              </div>
            )}
            <button
              type="submit"
              disabled={submitting}
              className="w-full bg-ledger-brass text-brasstext font-medium rounded-lg py-3 min-h-11 text-sm tracking-wide hover:brightness-110 active:brightness-95 transition disabled:opacity-50"
            >
              {submitting ? t('auth.savingPassword') : t('auth.completeChange')}
            </button>
          </form>
        )}

        {!isSetup && !isChange && (
          <form onSubmit={handleSubmit} className="space-y-5">
            <div>
              <label className="block text-xs uppercase tracking-wide2 text-ledger-slate mb-2">
                {t('auth.username')}
              </label>
              <input
                autoFocus
                value={username}
                onChange={(e) => setUsername(e.target.value)}
                className="w-full bg-surface border border-surface-border rounded-md px-3 py-2.5 text-paper figure text-sm focus:border-ledger-brass transition-colors"
                placeholder={t('auth.usernamePlaceholder')}
                dir="ltr"
                autoComplete="username"
              />
            </div>

            <div>
              <label className="block text-xs uppercase tracking-wide2 text-ledger-slate mb-2">
                {t('auth.password')}
              </label>
              <div className="relative">
                <input
                  type={showPassword ? 'text' : 'password'}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  className="w-full bg-surface border border-surface-border rounded-md px-3 py-2.5 pe-11 text-paper figure text-sm focus:border-ledger-brass transition-colors"
                  placeholder="••••••••"
                  dir="ltr"
                  autoComplete="current-password"
                />
                <button
                  type="button"
                  onClick={() => setShowPassword((v) => !v)}
                  aria-label={showPassword ? t('auth.hidePassword') : t('auth.showPassword')}
                  title={showPassword ? t('auth.hidePassword') : t('auth.showPassword')}
                  className="absolute inset-y-0 end-0 px-3 flex items-center text-ledger-slate hover:text-paper transition-colors"
                >
                  {showPassword ? <EyeOff size={16} /> : <Eye size={16} />}
                </button>
              </div>
            </div>

            <div className="space-y-2">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <button
                  type="button"
                  onClick={handleRememberToggle}
                  aria-pressed={remember}
                  className={clsx(
                    'inline-flex items-center gap-2 rounded-md border px-2.5 py-1.5 text-xs font-medium transition-colors',
                    remember
                      ? 'border-ledger-brass/50 bg-ledger-brass/10 text-ledger-brass'
                      : 'border-surface-border bg-surface text-ledger-slate hover:text-paper'
                  )}
                >
                  {remember ? <BookmarkCheck size={15} /> : <Bookmark size={15} />}
                  {t('auth.rememberCredentials')}
                </button>
                {hasSaved && (
                  <button
                    type="button"
                    onClick={handleForget}
                    className="text-xs text-ledger-slate hover:text-ledger-red transition-colors"
                  >
                    {t('auth.forgetCredentials')}
                  </button>
                )}
              </div>
              <p className="text-[11px] leading-snug text-ledger-slate/80">
                {t('auth.savedCredentialsWarning')}
              </p>
              {hasSaved && (
                <p className="text-[11px] leading-snug text-ledger-slate/80">
                  {t('auth.credentialsSavedHint')}
                </p>
              )}
              {credentialError && (
                <div className="text-xs text-ledger-red bg-ledger-red/10 border border-ledger-red/30 rounded-md px-3 py-2">
                  {credentialError}
                </div>
              )}
            </div>

            {error && (
              <div className="text-sm text-ledger-red bg-ledger-red/10 border border-ledger-red/30 rounded-md px-3 py-2">
                {error}
              </div>
            )}

            <button
              type="submit"
              disabled={submitting}
              className="w-full bg-ledger-brass text-brasstext font-medium rounded-lg py-3 min-h-11 text-sm tracking-wide hover:brightness-110 active:brightness-95 transition disabled:opacity-50"
            >
              {submitting ? t('auth.signingIn') : t('auth.signIn')}
            </button>
          </form>
        )}
      </div>
    </div>
  )
}
