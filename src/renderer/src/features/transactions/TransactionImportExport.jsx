import { useState, useMemo } from 'react'
import { Upload, Download, Printer, X, FileSpreadsheet, Eye, CheckCircle2, AlertTriangle, XCircle } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import { useAuthStore } from '../auth/auth-store.js'
import { translateError } from '../../lib/translate-error.js'
import { isCapacitorNative, shareOrDownloadFile } from '../../lib/platform.js'
import { formatExportResult, formatExportPath } from '../../lib/export-path.js'
import { useIsMobile } from '../../lib/use-mobile.js'
import { formatCurrency, formatDate } from '../../lib/format.js'
import { exportTransactionsPdf } from '../../lib/print-center.js'
import { sortSummary } from '@shared/transaction-filter-summary.js'
import { PERMISSIONS, roleHasPermission } from '@shared/permissions.js'
import {
  DB_FIELDS,
  SIMULATED_FIELDS,
  IMPORTABLE_DB_FIELDS,
  IMPORTABLE_SIMULATED_FIELDS,
  DEFAULT_EXPORT_FIELDS
} from '@shared/import-export-fields.js'
import { PrimaryButton, SecondaryButton, ErrorBanner, Select, Label } from '../../components/ui/primitives.jsx'
import { ResponsiveModal } from '../../components/mobile/BottomSheet.jsx'
import ExportDestinationPicker, { EXPORT_DEST_DEVICE } from '../../components/mobile/ExportDestinationPicker.jsx'

const IMPORT_FIELDS = [
  ...IMPORTABLE_DB_FIELDS.map((f) => ({ ...f, group: 'db' })),
  ...IMPORTABLE_SIMULATED_FIELDS.map((f) => ({ ...f, group: 'simulated' }))
]

const STATUS_ICON = {
  valid: CheckCircle2,
  duplicate: AlertTriangle,
  error: XCircle
}

const STATUS_COLOR = {
  valid: 'text-ledger-green',
  duplicate: 'text-ledger-brass',
  error: 'text-ledger-red'
}

export function ImportExportButtons({ filters, onImportComplete }) {
  const { t } = useTranslation()
  const user = useAuthStore((s) => s.user)
  const canImport = roleHasPermission(user?.role, PERMISSIONS.TRANSACTIONS_CREATE)
  const canExport = roleHasPermission(user?.role, PERMISSIONS.REPORTS_EXPORT)
  const [importOpen, setImportOpen] = useState(false)
  const [exportOpen, setExportOpen] = useState(false)
  const [printOpen, setPrintOpen] = useState(false)

  if (!canImport && !canExport) return null

  return (
    <>
      <div className="flex gap-2">
        {canImport && (
          <SecondaryButton onClick={() => setImportOpen(true)}>
            <Upload size={14} />
            {t('importExport.import')}
          </SecondaryButton>
        )}
        {canExport && (
          <>
            {!isCapacitorNative() && (
              <SecondaryButton onClick={() => setPrintOpen(true)}>
                <Printer size={14} />
                {t('print.action')}
              </SecondaryButton>
            )}
            <SecondaryButton onClick={() => setExportOpen(true)}>
              <Download size={14} />
              {t('importExport.export')}
            </SecondaryButton>
          </>
        )}
      </div>

      {importOpen && (
        <ImportModal onClose={() => setImportOpen(false)} onComplete={onImportComplete} />
      )}
      {exportOpen && (
        <ExportModal filters={filters} onClose={() => setExportOpen(false)} />
      )}
      {printOpen && (
        <PrintModal filters={filters} onClose={() => setPrintOpen(false)} />
      )}
    </>
  )
}

function ImportModal({ onClose, onComplete }) {
  const { t, i18n } = useTranslation()
  const token = useAuthStore((s) => s.token)
  const [step, setStep] = useState('select')
  const [error, setError] = useState(null)
  const [loading, setLoading] = useState(false)
  const [fileInfo, setFileInfo] = useState(null)
  const [mapping, setMapping] = useState({})
  const [importDuplicates, setImportDuplicates] = useState(false)
  const [dateOrder, setDateOrder] = useState('auto')
  const [preview, setPreview] = useState(null)
  const [result, setResult] = useState(null)

  const importOptions = { importDuplicates, dateOrder, locale: i18n.language }

  async function handleSelectFile() {
    setLoading(true)
    setError(null)
    const res = await window.api.transactions.importSelect({ token })
    setLoading(false)
    if (!res.ok) {
      setError(translateError(t, res.error))
      return
    }
    if (res.cancelled) return
    setFileInfo(res.file)
    setMapping(res.file.suggestedMapping ?? {})
    setStep('map')
  }

  async function handlePreview() {
    setLoading(true)
    setError(null)
    const res = await window.api.transactions.importPreview({
      token,
      filePath: fileInfo.filePath,
      mapping,
      options: importOptions
    })
    setLoading(false)
    if (!res.ok) {
      setError(translateError(t, res.error))
      return
    }
    setPreview(res.preview)
    setStep('preview')
  }

  async function handleCommit() {
    setLoading(true)
    setError(null)
    try {
      const res = await window.api.transactions.importCommit({
        token,
        filePath: fileInfo.filePath,
        mapping,
        options: importOptions
      })
      if (!res.ok) {
        setError(translateError(t, res.error))
        return
      }
      setResult(res.result)
      setStep('done')
      onComplete?.()
    } catch (err) {
      console.error('[import] commit failed', err)
      setError(translateError(t, err?.message) || t('errors.generic'))
    } finally {
      setLoading(false)
    }
  }

  function updateMapping(fieldKey, colIdx) {
    setMapping((prev) => {
      const next = { ...prev }
      if (colIdx === '' || colIdx === null) {
        delete next[fieldKey]
      } else {
        next[fieldKey] = Number(colIdx)
      }
      return next
    })
  }

  const requiredMapped = IMPORTABLE_DB_FIELDS.filter((f) => f.required).every((f) => mapping[f.key] !== undefined)

  return (
    <ModalShell title={t('importExport.importTitle')} onClose={onClose}>
      <ErrorBanner message={error} />

      {step === 'select' && (
        <div className="space-y-4">
          <p className="text-sm text-ledger-slate">{t('importExport.importHint')}</p>
          <div className="border border-dashed border-surface-border rounded-lg p-8 text-center">
            <FileSpreadsheet size={32} className="mx-auto text-ledger-brass mb-3" />
            <p className="text-sm text-paper mb-4">{t('importExport.selectFile')}</p>
            <PrimaryButton onClick={handleSelectFile} disabled={loading}>
              {loading ? t('importExport.loading') : t('importExport.browse')}
            </PrimaryButton>
          </div>
        </div>
      )}

      {step === 'map' && fileInfo && (
        <div className="space-y-4">
          <div className="flex items-center justify-between text-sm">
            <span className="text-paper">{fileInfo.fileName}</span>
            <span className="text-ledger-slate">{t('importExport.rowCount', { count: fileInfo.totalRows })}</span>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
            <FieldMappingGroup
              title={t('importExport.dbFields')}
              fields={IMPORT_FIELDS.filter((f) => f.group === 'db')}
              columns={fileInfo.columns}
              mapping={mapping}
              onChange={updateMapping}
              t={t}
            />
            <FieldMappingGroup
              title={t('importExport.simulatedFields')}
              fields={IMPORT_FIELDS.filter((f) => f.group === 'simulated')}
              columns={fileInfo.columns}
              mapping={mapping}
              onChange={updateMapping}
              t={t}
            />
          </div>

          {fileInfo.sampleRows?.length > 0 && (
            <SampleTable columns={fileInfo.columns} rows={fileInfo.sampleRows} t={t} />
          )}

          <label className="flex items-center gap-2 text-sm text-ledger-slate">
            <input
              type="checkbox"
              checked={importDuplicates}
              onChange={(e) => setImportDuplicates(e.target.checked)}
              className="rounded border-surface-border"
            />
            {t('importExport.importDuplicates')}
          </label>

          <div>
            <Label>{t('importExport.dateOrder')}</Label>
            <Select value={dateOrder} onChange={(e) => setDateOrder(e.target.value)}>
              <option value="auto">{t('importExport.dateOrderAuto')}</option>
              <option value="DMY">{t('importExport.dateOrderDMY')}</option>
              <option value="MDY">{t('importExport.dateOrderMDY')}</option>
              <option value="YMD">{t('importExport.dateOrderYMD')}</option>
            </Select>
            <p className="mt-1.5 text-xs text-ledger-slate">{t('importExport.dateOrderHint')}</p>
          </div>

          <div className="flex gap-3 pt-2">
            <SecondaryButton onClick={() => setStep('select')} className="flex-1">{t('importExport.back')}</SecondaryButton>
            <PrimaryButton onClick={handlePreview} disabled={loading || !requiredMapped} className="flex-1">
              <Eye size={14} />
              {loading ? t('importExport.simulating') : t('importExport.simulate')}
            </PrimaryButton>
          </div>
        </div>
      )}

      {step === 'preview' && preview && (
        <div className="space-y-4">
          <ImportSummary summary={preview.summary} t={t} />
          <ImportPreviewRows preview={preview} t={t} importDuplicates={importDuplicates} />

          <div className="flex gap-3 pt-2">
            <SecondaryButton onClick={() => setStep('map')} className="flex-1">{t('importExport.back')}</SecondaryButton>
            <PrimaryButton onClick={handleCommit} disabled={loading || (preview.validCount === 0 && !(importDuplicates && preview.duplicateCount > 0))} className="flex-1">
              {loading ? t('importExport.importing') : t('importExport.confirmImport', { count: preview.validCount + (importDuplicates ? preview.duplicateCount : 0) })}
            </PrimaryButton>
          </div>
        </div>
      )}

      {step === 'done' && result && (
        <div className="space-y-4 text-center py-4">
          <CheckCircle2 size={40} className="mx-auto text-ledger-green" />
          <p className="text-paper">{t('importExport.importDone', { imported: result.imported, skipped: result.skipped })}</p>
          <PrimaryButton onClick={onClose} className="w-full">{t('importExport.close')}</PrimaryButton>
        </div>
      )}
    </ModalShell>
  )
}

function ExportModal({ filters, onClose }) {
  const { t, i18n } = useTranslation()
  const token = useAuthStore((s) => s.token)
  const format = 'xlsx'
  const [fields, setFields] = useState([...DEFAULT_EXPORT_FIELDS])
  const [preview, setPreview] = useState(null)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState(null)
  const [exported, setExported] = useState(null)
  const [exportDestination, setExportDestination] = useState(EXPORT_DEST_DEVICE)

  const exportFieldOptions = useMemo(
    () => [
      ...DB_FIELDS.filter((f) => f.exportable).map((f) => ({ ...f, group: 'db' })),
      ...SIMULATED_FIELDS.filter((f) => f.exportable).map((f) => ({ ...f, group: 'simulated' }))
    ],
    []
  )

  function toggleField(key) {
    setFields((prev) => (prev.includes(key) ? prev.filter((f) => f !== key) : [...prev, key]))
  }

  async function handlePreview() {
    setLoading(true)
    setError(null)
    const res = await window.api.transactions.exportPreview({ token, filters, fields, format, locale: i18n.language })
    setLoading(false)
    if (!res.ok) {
      setError(translateError(t, res.error))
      return
    }
    setPreview(res.preview)
  }

  async function handleExport() {
    setLoading(true)
    setError(null)
    try {
      const useSaveDialog = !isCapacitorNative()
      const res = await window.api.transactions.export({ token, filters, fields, format, useSaveDialog, locale: i18n.language })
      if (!res.ok) {
        setError(translateError(t, res.error))
        return
      }
      if (res.cancelled) return
      if (res.export?.content) {
        const result = await shareOrDownloadFile({
          content: res.export.content,
          filename: res.export.filename ?? `ledger-export.xlsx`,
          mime: res.export.mime,
          encoding: res.export.encoding,
          title: t('importExport.exportTitle'),
          destination: isCapacitorNative() ? exportDestination : 'share'
        })
        if (result?.cancelled) return
        if (result?.savedToDevice) {
          const pathLabel = formatExportResult(result, { filename: res.export.filename })
          setExported({ ...res.export, savedPath: pathLabel, savedToDevice: true })
          return
        }
        if (result?.savedInApp) {
          const pathLabel = formatExportResult(result, { filename: res.export.filename })
          setExported({ ...res.export, savedPath: pathLabel, savedInApp: true })
          return
        }
      }
      setExported(res.export)
    } catch (err) {
      console.error('[export] failed', err)
      setError(translateError(t, err?.message) || t('errors.generic'))
    } finally {
      setLoading(false)
    }
  }

  return (
    <ModalShell title={t('importExport.exportTitle')} onClose={onClose} wide>
      <ErrorBanner message={error} />

      <div className="space-y-5">
        <p className="text-sm text-ledger-slate">{t('importExport.exportHint')}</p>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <div className="rounded-lg border border-surface-border bg-surface-raised/20 px-3 py-2 text-sm text-paper">
            <div className="text-[10px] uppercase tracking-wide2 text-ledger-brass mb-1">{t('importExport.format')}</div>
            {t('importExport.formatExcel')}
          </div>
          <div className="flex items-end">
            <SecondaryButton onClick={handlePreview} disabled={loading || fields.length === 0} className="w-full">
              <Eye size={14} />
              {loading ? t('importExport.simulating') : t('importExport.previewExport')}
            </SecondaryButton>
          </div>
        </div>

        <div>
          <Label>{t('importExport.selectFields')}</Label>
          <div className="grid grid-cols-2 md:grid-cols-3 gap-2 mt-2">
            <FieldGroup title={t('importExport.dbFields')} fields={exportFieldOptions.filter((f) => f.group === 'db')} selected={fields} onToggle={toggleField} t={t} />
            <FieldGroup title={t('importExport.simulatedFields')} fields={exportFieldOptions.filter((f) => f.group === 'simulated')} selected={fields} onToggle={toggleField} t={t} />
          </div>
        </div>

        <ExportDestinationPicker value={exportDestination} onChange={setExportDestination} />

        {preview && (
          <div className="border border-surface-border rounded-lg p-4 space-y-3 bg-surface-raised/30">
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-sm">
              <Stat label={t('importExport.totalRows')} value={preview.total} />
              <Stat label={t('importExport.previewRows')} value={preview.previewCount} />
              <Stat label={t('transactions.resultTotal')} value={formatCurrency(preview.aggregates?.totalAmount ?? 0)} />
              <Stat label={t('importExport.estimatedSize')} value={`${Math.round((preview.estimatedSize ?? 0) / 1024)} KB`} />
            </div>

            <div className="overflow-x-auto max-h-48">
              <table className="w-full text-xs min-w-[480px]">
                <thead>
                  <tr className="text-start text-ledger-slate uppercase tracking-wide2 border-b border-surface-border">
                    {fields.map((f) => (
                      <th key={f} className="px-2 py-1.5">{t(`importExport.fields.${f}`)}</th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {preview.preview.map((row, i) => (
                    <tr key={i} className="border-b border-surface-border/50">
                      {fields.map((f) => (
                        <td key={f} className="px-2 py-1.5">{String(row[f] ?? '')}</td>
                      ))}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}

        {exported ? (
          <div className="text-center py-3 space-y-3">
            <CheckCircle2 size={32} className="mx-auto text-ledger-green" />
            <p className="text-sm text-paper">
              {exported.savedPath
                ? exported.savedToDevice
                  ? t('export.savedToDevice', { path: exported.savedPath })
                  : exported.savedInApp
                    ? t('export.savedInApp', { path: exported.savedPath })
                    : t('importExport.exportDone', { count: exported.total, path: formatExportPath(exported.savedPath) })
                : t('importExport.exportDoneMobile', { count: exported.total, defaultValue: `Exported ${exported.total} transactions.` })}
            </p>
            <PrimaryButton onClick={onClose} className="w-full">{t('importExport.close')}</PrimaryButton>
          </div>
        ) : (
          <div className="flex gap-3 pt-2">
            <SecondaryButton onClick={onClose} className="flex-1">{t('transactions.cancel')}</SecondaryButton>
            <PrimaryButton onClick={handleExport} disabled={loading || fields.length === 0} className="flex-1">
              <Download size={14} />
              {loading ? t('importExport.exporting') : t('importExport.exportNow')}
            </PrimaryButton>
          </div>
        )}
      </div>
    </ModalShell>
  )
}

const PRINT_LAYOUTS = ['table', 'compact', 'statement']
const STATEMENT_FIELDS = ['txDate', 'name', 'type', 'amount', 'balance']

function PrintModal({ filters, onClose }) {
  const { t, i18n } = useTranslation()
  const token = useAuthStore((s) => s.token)
  const [fields, setFields] = useState([...DEFAULT_EXPORT_FIELDS, 'balance'])
  const [layout, setLayout] = useState('table')
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState(null)
  const [summary, setSummary] = useState(null)

  const exportFieldOptions = useMemo(
    () => [
      ...DB_FIELDS.filter((f) => f.exportable).map((f) => ({ ...f, group: 'db' })),
      ...SIMULATED_FIELDS.filter((f) => f.exportable).map((f) => ({ ...f, group: 'simulated' }))
    ],
    []
  )

  function toggleField(key) {
    setFields((prev) => (prev.includes(key) ? prev.filter((f) => f !== key) : [...prev, key]))
    setSummary(null)
  }

  function handleLayoutChange(nextLayout) {
    setLayout(nextLayout)
    if (nextLayout === 'statement') {
      setFields([...STATEMENT_FIELDS])
    }
    setSummary(null)
  }

  async function handlePrepare() {
    setLoading(true)
    setError(null)
    const res = await window.api.transactions.printPrepare({
      token,
      filters,
      fields,
      locale: i18n.language
    })
    setLoading(false)
    if (!res.ok) {
      setError(translateError(t, res.error))
      return
    }
    setSummary(res.printData)
  }

  async function handlePrint() {
    setLoading(true)
    setError(null)
    try {
      const res = await window.api.transactions.printPrepare({
        token,
        filters,
        fields,
        locale: i18n.language
      })
      if (!res.ok) {
        setError(translateError(t, res.error))
        return
      }

      const data = res.printData
      const result = await exportTransactionsPdf({
        title: t('print.transactionsTitle'),
        subtitle: t('print.transactionsSubtitle'),
        rows: data.rows,
        fields: data.fields,
        aggregates: data.aggregates,
        total: data.total,
        filterChips: data.filterChips,
        sortLabel: data.sort || sortSummary(filters, t),
        locale: data.locale,
        layout,
        t,
        formatCurrency,
        formatDate,
        token,
        filename: `ledger-transactions-${new Date().toISOString().slice(0, 10)}.pdf`
      })
      if (result?.cancelled) return
      if (result?.savedPath || result?.downloaded || result?.saved) {
        setSummary((prev) => prev ?? data)
      }
    } catch (err) {
      console.error('[print] pdf export failed', err)
      setError(translateError(t, err?.message) || t('errors.generic'))
    } finally {
      setLoading(false)
    }
  }

  return (
    <ModalShell title={t('print.title')} onClose={onClose} wide>
      <ErrorBanner message={error} />

      <div className="space-y-5">
        <p className="text-sm text-ledger-slate">{t('print.hint')}</p>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <div>
            <Label>{t('print.layout')}</Label>
            <Select value={layout} onChange={(e) => handleLayoutChange(e.target.value)}>
              {PRINT_LAYOUTS.map((key) => (
                <option key={key} value={key}>{t(`print.layouts.${key}`)}</option>
              ))}
            </Select>
          </div>
          <div className="flex items-end">
            <SecondaryButton onClick={handlePrepare} disabled={loading || fields.length === 0} className="w-full">
              <Eye size={14} />
              {loading ? t('print.preparing') : t('print.preview')}
            </SecondaryButton>
          </div>
        </div>

        <div className="rounded-lg border border-surface-border bg-surface-raised/20 p-3 space-y-2 text-xs text-ledger-slate">
          <div><span className="text-ledger-brass uppercase tracking-wide2">{t('print.sortBy')}</span> {sortSummary(filters, t)}</div>
          <div><span className="text-ledger-brass uppercase tracking-wide2">{t('print.language')}</span> {t(`languages.${i18n.language.split('-')[0]}`, { defaultValue: i18n.language })}</div>
        </div>

        <div>
          <Label>{t('print.selectFields')}</Label>
          <div className="grid grid-cols-2 md:grid-cols-3 gap-2 mt-2">
            <FieldGroup title={t('importExport.dbFields')} fields={exportFieldOptions.filter((f) => f.group === 'db')} selected={fields} onToggle={toggleField} t={t} />
            <FieldGroup title={t('importExport.simulatedFields')} fields={exportFieldOptions.filter((f) => f.group === 'simulated')} selected={fields} onToggle={toggleField} t={t} />
          </div>
        </div>

        {summary && (
          <div className="border border-surface-border rounded-lg p-4 space-y-3 bg-surface-raised/30">
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-sm">
              <Stat label={t('importExport.totalRows')} value={summary.total} />
              <Stat label={t('transactions.resultTotal')} value={formatCurrency(summary.aggregates?.totalAmount ?? 0)} />
              <Stat label={t('dashboard.totalIncome')} value={formatCurrency(summary.aggregates?.totalIncome ?? 0)} className="text-ledger-green" />
              <Stat label={t('dashboard.totalExpenses')} value={formatCurrency(summary.aggregates?.totalExpense ?? 0)} className="text-ledger-red" />
            </div>

            {summary.filterChips?.length > 0 && (
              <div>
                <div className="text-[10px] uppercase tracking-wide2 text-ledger-slate mb-2">{t('print.activeFilters')}</div>
                <div className="flex flex-wrap gap-2">
                  {summary.filterChips.map((chip) => (
                    <span key={chip} className="px-2 py-1 rounded-full bg-surface border border-surface-border text-xs text-paper">{chip}</span>
                  ))}
                </div>
              </div>
            )}

            <div className="overflow-x-auto max-h-48">
              <table className="w-full text-xs min-w-[480px]">
                <thead>
                  <tr className="text-start text-ledger-slate uppercase tracking-wide2 border-b border-surface-border">
                    {fields.map((f) => (
                      <th key={f} className="px-2 py-1.5">{t(`importExport.fields.${f}`)}</th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {summary.rows.slice(0, 12).map((row, i) => (
                    <tr key={i} className="border-b border-surface-border/50">
                      {fields.map((f) => (
                        <td key={f} className="px-2 py-1.5">{String(row[f] ?? '')}</td>
                      ))}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}

        <div className="flex gap-3 pt-2">
          <SecondaryButton onClick={onClose} className="flex-1">{t('transactions.cancel')}</SecondaryButton>
          <PrimaryButton onClick={handlePrint} disabled={loading || fields.length === 0} className="flex-1">
            <Printer size={14} />
            {loading ? t('print.printing') : t('print.savePdf')}
          </PrimaryButton>
        </div>
      </div>
    </ModalShell>
  )
}

function ModalShell({ title, onClose, wide, children }) {
  return (
    <ResponsiveModal title={title} onClose={onClose} wide={wide}>
      {children}
    </ResponsiveModal>
  )
}

function FieldMappingGroup({ title, fields, columns, mapping, onChange, t }) {
  return (
    <div className="border border-surface-border rounded-lg p-3 space-y-2">
      <h3 className="text-xs uppercase tracking-wide2 text-ledger-brass">{title}</h3>
      {fields.map((field) => (
        <div key={field.key}>
          <label className="block text-xs text-ledger-slate mb-1">
            {t(field.labelKey)}
            {field.required && <span className="text-ledger-red ms-1">*</span>}
          </label>
          <Select
            value={mapping[field.key] ?? ''}
            onChange={(e) => onChange(field.key, e.target.value)}
          >
            <option value="">{t('importExport.unmapped')}</option>
            {columns.map((col, idx) => (
              <option key={idx} value={idx}>{col || `#${idx + 1}`}</option>
            ))}
          </Select>
        </div>
      ))}
    </div>
  )
}

function FieldGroup({ title, fields, selected, onToggle, t }) {
  return (
    <div className="space-y-1">
      <div className="text-[10px] uppercase tracking-wide2 text-ledger-brass mb-1">{title}</div>
      {fields.map((field) => (
        <label key={field.key} className="flex items-center gap-2 text-xs text-ledger-slate hover:text-paper cursor-pointer">
          <input
            type="checkbox"
            checked={selected.includes(field.key)}
            onChange={() => onToggle(field.key)}
            className="rounded border-surface-border"
          />
          {t(field.labelKey)}
        </label>
      ))}
    </div>
  )
}

function SampleTable({ columns, rows, t }) {
  return (
    <div>
      <div className="text-xs uppercase tracking-wide2 text-ledger-slate mb-2">{t('importExport.filePreview')}</div>
      <div className="overflow-x-auto border border-surface-border rounded-md">
        <table className="w-full text-xs min-w-[480px]">
          <thead>
            <tr className="text-start text-ledger-slate border-b border-surface-border bg-surface-raised/50">
              {columns.map((col, i) => (
                <th key={i} className="px-2 py-1.5">{col || `#${i + 1}`}</th>
              ))}
            </tr>
          </thead>
          <tbody>
            {rows.map((row, ri) => (
              <tr key={ri} className="border-b border-surface-border/50">
                {columns.map((_, ci) => (
                  <td key={ci} className="px-2 py-1.5">{String(row[ci] ?? '')}</td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  )
}

function ImportSummary({ summary, t }) {
  return (
    <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
      <Stat label={t('importExport.totalRows')} value={summary.total} />
      <Stat label={t('importExport.validRows')} value={summary.valid} className="text-ledger-green" />
      <Stat label={t('importExport.errorRows')} value={summary.errors} className="text-ledger-red" />
      <Stat label={t('importExport.duplicateRows')} value={summary.duplicates} className="text-ledger-brass" />
    </div>
  )
}

function ImportPreviewRows({ preview, t, importDuplicates }) {
  const isMobile = useIsMobile()
  const rows = preview.previewRows ?? []

  if (isMobile) {
    return (
      <div className="max-h-72 overflow-y-auto space-y-2">
        {rows.map((row) => {
          const Icon = STATUS_ICON[row.status] ?? AlertTriangle
          const issues = [...(row.errors ?? []), ...(row.warnings ?? [])].join('; ')
          return (
            <div key={row.rowNumber} className="ledger-card ledger-card-accent-neutral">
              <div className="p-3.5">
                <div className="flex items-start justify-between gap-2">
                  <div className="flex items-center gap-2 min-w-0">
                    <span className={`shrink-0 ${STATUS_COLOR[row.status]}`}>
                      <Icon size={16} />
                    </span>
                    <span className="text-xs text-ledger-slate figure">#{row.rowNumber}</span>
                    <span className="text-[15px] font-semibold text-paper truncate">{row.data?.name ?? '—'}</span>
                  </div>
                  <span className={`ledger-amount-pill figure text-sm font-semibold shrink-0 ${row.data?.type === 'income' ? 'ledger-amount-pill-income' : 'ledger-amount-pill-expense'}`}>
                    {row.data?.amount ?? '—'}
                  </span>
                </div>
                <div className="flex items-center justify-between gap-2 mt-2 text-xs text-ledger-slate">
                  <span className="uppercase tracking-wide2">{row.data?.type ?? '—'}</span>
                  <span className="figure">{row.data?.txDate ?? '—'}</span>
                </div>
                {issues ? (
                  <p className="text-xs text-ledger-brass mt-2 leading-relaxed border-t border-surface-border/50 pt-2">{issues}</p>
                ) : null}
              </div>
            </div>
          )
        })}
      </div>
    )
  }

  return (
    <div className="overflow-x-auto max-h-64 border border-surface-border rounded-md">
      <table className="w-full text-xs min-w-[640px]">
        <thead className="sticky top-0 bg-surface-raised">
          <tr className="text-start text-ledger-slate uppercase tracking-wide2 border-b border-surface-border">
            <th className="px-3 py-2">{t('importExport.row')}</th>
            <th className="px-3 py-2">{t('importExport.status')}</th>
            <th className="px-3 py-2">{t('transactions.colName')}</th>
            <th className="px-3 py-2">{t('transactions.colAmount')}</th>
            <th className="px-3 py-2">{t('transactions.colType')}</th>
            <th className="px-3 py-2">{t('transactions.colDate')}</th>
            <th className="px-3 py-2">{t('importExport.issues')}</th>
          </tr>
        </thead>
        <tbody>
          {rows.map((row) => {
            const Icon = STATUS_ICON[row.status] ?? AlertTriangle
            return (
              <tr key={row.rowNumber} className="border-b border-surface-border/50">
                <td className="px-3 py-2 figure">{row.rowNumber}</td>
                <td className={`px-3 py-2 ${STATUS_COLOR[row.status]}`}>
                  <Icon size={14} />
                </td>
                <td className="px-3 py-2">{row.data?.name ?? '—'}</td>
                <td className="px-3 py-2 figure">{row.data?.amount ?? '—'}</td>
                <td className="px-3 py-2">{row.data?.type ?? '—'}</td>
                <td className="px-3 py-2 figure">{row.data?.txDate ?? '—'}</td>
                <td className="px-3 py-2 text-ledger-slate">
                  {[...(row.errors ?? []), ...(row.warnings ?? [])].join('; ') || '—'}
                </td>
              </tr>
            )
          })}
        </tbody>
      </table>
    </div>
  )
}

function Stat({ label, value, className = '' }) {
  return (
    <div className="bg-surface border border-surface-border rounded-md px-3 py-2">
      <div className="text-[10px] uppercase tracking-wide2 text-ledger-slate">{label}</div>
      <div className={`text-sm figure ${className || 'text-paper'}`}>{value}</div>
    </div>
  )
}
