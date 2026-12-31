import { Trash2, Download, X, CheckSquare, Square } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import { PrimaryButton, SecondaryButton } from '../ui/primitives.jsx'

export default function BulkActionBar({
  selectedCount,
  totalCount,
  allSelected,
  onToggleAll,
  onClear,
  onDelete,
  onExport,
  canDelete,
  canExport
}) {
  const { t } = useTranslation()

  if (selectedCount === 0) return null

  return (
    <div className="sticky top-0 z-20 -mx-4 px-4 py-3 mb-3 bg-ledger-brass/12 border border-ledger-brass/35 rounded-xl backdrop-blur-md md:static md:mx-0 md:mb-4 shadow-sm">
      <div className="flex flex-wrap items-center gap-2">
        <button
          type="button"
          onClick={onToggleAll}
          className="inline-flex items-center gap-2 min-h-10 px-3 rounded-lg text-sm text-paper hover:bg-surface-raised/60 transition"
        >
          {allSelected ? <CheckSquare size={18} className="text-ledger-brass" /> : <Square size={18} />}
          <span>{t('bulk.selected', { count: selectedCount, total: totalCount })}</span>
        </button>

        <div className="flex-1" />

        {canExport && (
          <SecondaryButton onClick={onExport} className="min-h-10">
            <Download size={16} />
            {t('bulk.export')}
          </SecondaryButton>
        )}
        {canDelete && (
          <PrimaryButton onClick={onDelete} className="min-h-10 bg-ledger-red hover:brightness-110">
            <Trash2 size={16} />
            {t('bulk.delete')}
          </PrimaryButton>
        )}
        <button
          type="button"
          onClick={onClear}
          aria-label={t('bulk.clear')}
          className="inline-flex items-center justify-center min-h-10 min-w-10 rounded-lg text-ledger-slate hover:text-paper hover:bg-surface-raised/60 transition"
        >
          <X size={18} />
        </button>
      </div>
    </div>
  )
}

export function SelectionCheckbox({ checked, onChange, label }) {
  return (
    <button
      type="button"
      role="checkbox"
      aria-checked={checked}
      aria-label={label}
      onClick={(e) => {
        e.stopPropagation()
        onChange(!checked)
      }}
      className="shrink-0 inline-flex items-center justify-center min-h-10 min-w-10 rounded-lg text-ledger-slate hover:text-ledger-brass transition"
    >
      {checked ? <CheckSquare size={20} className="text-ledger-brass" /> : <Square size={20} />}
    </button>
  )
}
