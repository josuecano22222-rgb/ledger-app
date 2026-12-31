import { useEffect, useState } from 'react'
import { Bookmark, BookmarkCheck, Eye, EyeOff } from 'lucide-react'
import { Trans, useTranslation } from 'react-i18next'
import clsx from 'clsx'
import { useAuthStore } from './auth-store.js'
import LanguageSwitcher from '../../components/ui/LanguageSwitcher.jsx'
import { isApiAvailable } from '../../lib/platform.js'
import { translateError } from '../../lib/translate-error.js'
import {
  clearSavedCredentials,
  loadSavedCredentials,
  saveCredentials
} from '../../lib/saved-credentials.js'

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
          <p className="text-sm text-ledger-slate">{t('auth.signInTitle')}</p>
        </div>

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
              placeholder="admin"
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

        <p className="mt-8 text-xs text-ledger-slate leading-relaxed">
          <Trans i18nKey="auth.firstRunHint" components={[<span className="figure text-paper" />, <span className="figure text-paper" />]} />
        </p>
      </div>
    </div>
  )
}
