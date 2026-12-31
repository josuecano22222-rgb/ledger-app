import { FolderOpen, FolderDown } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import { isCapacitorNative } from '../../lib/platform.js'
import { Label } from '../ui/primitives.jsx'

export const EXPORT_DEST_DEVICE = 'device'
export const EXPORT_DEST_APP = 'app'

export default function ExportDestinationPicker({ value, onChange }) {
  const { t } = useTranslation()

  if (!isCapacitorNative()) return null

  return (
    <div>
      <Label>{t('export.destination')}</Label>
      <div className="mt-2 space-y-2">
        <label className="export-dest-option">
          <input
            type="radio"
            name="export-dest"
            value={EXPORT_DEST_DEVICE}
            checked={value === EXPORT_DEST_DEVICE}
            onChange={() => onChange(EXPORT_DEST_DEVICE)}
          />
          <div className="min-w-0">
            <div className="flex items-center gap-2 text-sm font-medium text-paper">
              <FolderOpen size={16} className="text-ledger-brass shrink-0" />
              {t('export.chooseLocation')}
            </div>
            <p className="text-xs text-ledger-slate mt-1 leading-relaxed">{t('export.chooseLocationHint')}</p>
          </div>
        </label>
        <label className="export-dest-option">
          <input
            type="radio"
            name="export-dest"
            value={EXPORT_DEST_APP}
            checked={value === EXPORT_DEST_APP}
            onChange={() => onChange(EXPORT_DEST_APP)}
          />
          <div className="min-w-0">
            <div className="flex items-center gap-2 text-sm font-medium text-paper">
              <FolderDown size={16} className="text-ledger-brass shrink-0" />
              {t('export.saveToApp')}
            </div>
            <p className="text-xs text-ledger-slate mt-1 leading-relaxed">{t('export.saveToAppHint')}</p>
          </div>
        </label>
      </div>
    </div>
  )
}
