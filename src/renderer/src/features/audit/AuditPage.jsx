import { useEffect, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { useAuthStore } from '../auth/auth-store.js'
import { translateError } from '../../lib/translate-error.js'
import PageHeader, { Panel, ErrorBanner } from '../../components/ui/primitives.jsx'
import { DataCardList } from '../../components/mobile/DataCards.jsx'
import { LedgerDataRow } from '../../components/mobile/LedgerDataDisplay.jsx'

export default function AuditPage() {
  const { t, i18n } = useTranslation()
  const token = useAuthStore((s) => s.token)
  const [entries, setEntries] = useState([])
  const [error, setError] = useState(null)

  useEffect(() => {
    window.api.audit.list({ token, limit: 300 }).then((res) => {
      if (!res.ok) setError(translateError(t, res.error))
      else setEntries(res.entries)
    })
  }, [token, t, i18n.language])

  return (
    <div>
      <PageHeader title={t('audit.title')} subtitle={t('audit.subtitle')} />
      <ErrorBanner message={error} />

      <Panel>
        <DataCardList
          items={entries}
          emptyMessage={t('audit.empty')}
          renderCard={(e) => (
            <LedgerDataRow
              title={t(`audit.actions.${e.action}`, { defaultValue: e.action })}
              subtitle={e.full_name || e.username || '—'}
              value={e.created_at}
              meta={
                <>
                  <div>{e.entity_type}{e.entity_id ? ` #${e.entity_id}` : ''}</div>
                  {(e.old_value || e.new_value) && (
                    <div className="font-mono text-[11px] truncate mt-1 opacity-80">
                      {e.old_value || e.new_value
                        ? `${e.old_value ? 'old' : ''}${e.old_value && e.new_value ? ' → ' : ''}${e.new_value ? 'new' : ''}`
                        : '—'}
                    </div>
                  )}
                </>
              }
            />
          )}
        />

        <table className="hidden md:table w-full text-sm">
          <thead>
            <tr className="text-start text-xs uppercase tracking-wide2 text-ledger-slate border-b border-surface-border">
              <th className="pb-2 font-normal">{t('audit.when')}</th>
              <th className="pb-2 font-normal">{t('audit.who')}</th>
              <th className="pb-2 font-normal">{t('audit.action')}</th>
              <th className="pb-2 font-normal">{t('audit.entity')}</th>
              <th className="pb-2 font-normal">{t('audit.changes')}</th>
            </tr>
          </thead>
          <tbody>
            {entries.map((e) => (
              <tr key={e.id} className="border-b border-surface-border/50 align-top">
                <td className="py-2.5 text-ledger-slate whitespace-nowrap">{e.created_at}</td>
                <td className="py-2.5 text-paper">{e.full_name || e.username || '—'}</td>
                <td className="py-2.5 text-ledger-slate">{t(`audit.actions.${e.action}`, { defaultValue: e.action })}</td>
                <td className="py-2.5 text-ledger-slate">{e.entity_type}{e.entity_id ? ` #${e.entity_id}` : ''}</td>
                <td className="py-2.5 text-ledger-slate max-w-xs truncate text-xs font-mono">
                  {e.old_value || e.new_value ? `${e.old_value ? 'old' : ''}${e.old_value && e.new_value ? ' → ' : ''}${e.new_value ? 'new' : ''}` : '—'}
                </td>
              </tr>
            ))}
            {entries.length === 0 && (
              <tr>
                <td colSpan={5} className="py-8 text-center text-ledger-slate">{t('audit.empty')}</td>
              </tr>
            )}
          </tbody>
        </table>
      </Panel>
    </div>
  )
}
