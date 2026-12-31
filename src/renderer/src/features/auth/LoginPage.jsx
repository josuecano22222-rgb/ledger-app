import { useState } from 'react'
import { Trans, useTranslation } from 'react-i18next'
import { useAuthStore } from './auth-store.js'
import LanguageSwitcher from '../../components/ui/LanguageSwitcher.jsx'
import { isApiAvailable } from '../../lib/platform.js'
import { translateError } from '../../lib/translate-error.js'

export default function LoginPage() {
  const { t } = useTranslation()
  const login = useAuthStore((s) => s.login)
  const [username, setUsername] = useState('')
  const [password, setPassword] = useState('')
  const [error, setError] = useState(null)
  const [submitting, setSubmitting] = useState(false)

  async function handleSubmit(e) {
    e.preventDefault()
    setError(null)
    setSubmitting(true)
    try {
      if (!isApiAvailable()) {
        setError(t('errors.appNotReady'))
        return
      }
      const res = await login(username, password)
      if (!res?.ok) setError(translateError(t, res?.error))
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
            />
          </div>

          <div>
            <label className="block text-xs uppercase tracking-wide2 text-ledger-slate mb-2">
              {t('auth.password')}
            </label>
            <input
              type="password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              className="w-full bg-surface border border-surface-border rounded-md px-3 py-2.5 text-paper figure text-sm focus:border-ledger-brass transition-colors"
              placeholder="••••••••"
              dir="ltr"
            />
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
