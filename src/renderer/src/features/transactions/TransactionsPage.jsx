import { useCallback, useEffect, useRef, useState } from 'react'
import { Plus } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import { useAuthStore } from '../auth/auth-store.js'
import { formatCurrency, formatCurrencyFull } from '../../lib/format.js'
import { DateField } from '../../components/ui/CalendarPickers.jsx'
import { MAX_AMOUNT, MIN_AMOUNT } from '@shared/amount-limits.js'
import { translateError } from '../../lib/translate-error.js'
import { PERMISSIONS, roleHasPermission } from '@shared/permissions.js'
import PageHeader, { ErrorBanner, PrimaryButton, SuccessToast } from '../../components/ui/primitives.jsx'
import TransactionFilters, { emptyFilters } from './TransactionFilters.jsx'
import TransactionTable from './TransactionTable.jsx'
import { ImportExportButtons } from './TransactionImportExport.jsx'
import { CLEAR_FIELD_KEYS, getClearAfterSavePrefs, setClearAfterSavePrefs } from '../../lib/transaction-form-pref.js'
import { ResponsiveModal } from '../../components/mobile/BottomSheet.jsx'
import { useConfirmDialog, usePromptDialog } from '../../components/mobile/ConfirmDialog.jsx'
import TransactionCardList, { SummaryStrip, Fab } from '../../components/mobile/TransactionCards.jsx'
import BulkActionBar from '../../components/mobile/BulkActionBar.jsx'
import ExportDestinationPicker, { EXPORT_DEST_DEVICE } from '../../components/mobile/ExportDestinationPicker.jsx'
import ErrorBoundary from '../../components/mobile/ErrorBoundary.jsx'
import { useIsMobile } from '../../lib/use-mobile.js'
import { isCapacitorNative, shareOrDownloadFile } from '../../lib/platform.js'
import {
  getPersistedTransactionFilters,
  getPersistedTransactionUi,
  persistTransactionFilters,
  persistTransactionUi
} from '../../lib/screen-filter-persist.js'
import { registerAndroidStateFlush } from '../../lib/android-performance.js'
import { formatExportResult } from '../../lib/export-path.js'
import { DEFAULT_EXPORT_FIELDS } from '@shared/import-export-fields.js'

const emptyForm = () => ({
  name: '',
  amount: '',
  type: 'expense',
  txDate: new Date().toISOString().slice(0, 10),
  notes: '',
  colorLabel: ''
})

const COLOR_LABELS = ['', '#1A7F5A', '#B8473D', '#C9A227', '#4A90D9', '#9B59B6']
const TX_PAGE_SIZE = 80
const TX_PAGE_SIZE_NATIVE = 50

const CLEAR_FIELD_LABEL_KEYS = {
  name: 'transactions.fieldName',
  amount: 'transactions.fieldAmount',
  txDate: 'transactions.fieldDate',
  type: 'transactions.fieldType',
  notes: 'transactions.fieldNotes',
  colorLabel: 'transactions.fieldColor'
}

function applyClearAfterSave(form, prefs) {
  const next = { ...form }
  if (prefs.name) next.name = ''
  if (prefs.amount) next.amount = ''
  if (prefs.txDate) next.txDate = new Date().toISOString().slice(0, 10)
  if (prefs.type) next.type = 'expense'
  if (prefs.notes) next.notes = ''
  if (prefs.colorLabel) next.colorLabel = ''
  return next
}

export default function TransactionsPage() {
  const { t, i18n } = useTranslation()
  const isMobile = useIsMobile()
  const token = useAuthStore((s) => s.token)
  const user = useAuthStore((s) => s.user)
  const userId = user?.id
  const pageSize = isCapacitorNative() ? TX_PAGE_SIZE_NATIVE : TX_PAGE_SIZE
  const filtersRef = useRef(emptyFilters())
  const [transactions, setTransactions] = useState([])
  const [total, setTotal] = useState(0)
  const [aggregates, setAggregates] = useState(null)
  const [loading, setLoading] = useState(true)
  const [loadingMore, setLoadingMore] = useState(false)
  const [error, setError] = useState(null)
  const [pageSuccess, setPageSuccess] = useState(null)
  const [filters, setFilters] = useState(() => getPersistedTransactionFilters(userId))
  const [filterUi, setFilterUi] = useState(() => getPersistedTransactionUi(userId))
  const [presets, setPresets] = useState([])
  const [nameSuggestions, setNameSuggestions] = useState([])
  const [formOpen, setFormOpen] = useState(false)
  const [editingId, setEditingId] = useState(null)
  const [form, setForm] = useState(emptyForm())
  const [submitting, setSubmitting] = useState(false)
  const [formSuccess, setFormSuccess] = useState(null)
  const [clearAfterSave, setClearAfterSave] = useState(getClearAfterSavePrefs)
  const [selectedIds, setSelectedIds] = useState(() => new Set())
  const [exportDestination, setExportDestination] = useState(EXPORT_DEST_DEVICE)

  const canCreate = roleHasPermission(user?.role, PERMISSIONS.TRANSACTIONS_CREATE)
  const canEdit = roleHasPermission(user?.role, PERMISSIONS.TRANSACTIONS_EDIT)
  const canDelete = roleHasPermission(user?.role, PERMISSIONS.TRANSACTIONS_DELETE)
  const canExport = roleHasPermission(user?.role, PERMISSIONS.REPORTS_EXPORT)
  const selectionEnabled = canDelete || canExport
  const { confirm, dialog: confirmDialog } = useConfirmDialog()
  const { prompt, dialog: promptDialog } = usePromptDialog()

  filtersRef.current = filters

  const applySearchResult = useCallback((res, { append = false } = {}) => {
    const rows = Array.isArray(res.transactions) ? res.transactions : []
    setTransactions((prev) => {
      const merged = append ? [...prev, ...rows] : rows
      setSelectedIds((sel) => {
        const visible = new Set(merged.map((tx) => tx.id))
        const next = new Set()
        for (const id of sel) {
          if (visible.has(id)) next.add(id)
        }
        return next
      })
      return merged
    })
    setTotal(res.total ?? rows.length)
    setAggregates(res.aggregates ?? null)
  }, [])

  const loadTransactions = useCallback(
    async (activeFilters = filtersRef.current, { append = false, offset = 0 } = {}) => {
      if (append) setLoadingMore(true)
      else setLoading(true)
      setError(null)
      try {
        const res = await window.api.transactions.search({
          token,
          filters: activeFilters,
          limit: pageSize,
          offset
        })
        if (!res.ok) {
          setError(translateError(t, res.error))
          return
        }
        applySearchResult(res, { append })
      } catch (err) {
        console.error('[transactions] load failed', err)
        setError(translateError(t, err?.message) || t('errors.generic'))
      } finally {
        setLoading(false)
        setLoadingMore(false)
      }
    },
    [token, t, pageSize, applySearchResult]
  )

  const loadMoreTransactions = useCallback(() => {
    if (loading || loadingMore) return
    if (transactions.length >= total) return
    loadTransactions(filtersRef.current, { append: true, offset: transactions.length })
  }, [loading, loadingMore, transactions.length, total, loadTransactions])

  function updateFilters(next) {
    filtersRef.current = next
    setFilters(next)
    if (userId) persistTransactionFilters(userId, next)
  }

  function updateFilterUi(patch) {
    setFilterUi((prev) => {
      const next = { ...prev, ...patch }
      if (userId) persistTransactionUi(userId, next)
      return next
    })
  }

  const loadNameSuggestions = useCallback(async () => {
    try {
      const res = await window.api.transactions.search({ token, filters: emptyFilters(), limit: 1000 })
      if (!res.ok) return
      const counts = new Map()
      for (const tx of res.transactions ?? []) {
        counts.set(tx.name, (counts.get(tx.name) || 0) + 1)
      }
      const sorted = [...counts.entries()].sort((a, b) => b[1] - a[1]).map(([name]) => name)
      setNameSuggestions(sorted)
    } catch (err) {
      console.error('[transactions] name suggestions failed', err)
    }
  }, [token])

  useEffect(() => {
    registerAndroidStateFlush(() => {
      if (userId) persistTransactionFilters(userId, filtersRef.current)
    })
    return () => registerAndroidStateFlush(null)
  }, [userId])

  useEffect(() => {
    if (!token) return
    const savedFilters = userId ? getPersistedTransactionFilters(userId) : filtersRef.current
    const savedUi = userId ? getPersistedTransactionUi(userId) : filterUi
    filtersRef.current = savedFilters
    setFilters(savedFilters)
    setFilterUi(savedUi)
    loadTransactions(savedFilters)
    loadNameSuggestions()
    window.api.presets.list({ token }).then((res) => {
      if (res.ok) setPresets(res.presets)
    })
  }, [loadTransactions, loadNameSuggestions, i18n.language, token, userId])

  function openCreate() {
    setEditingId(null)
    setForm(emptyForm())
    setFormSuccess(null)
    setFormOpen(true)
  }

  function openEdit(tx) {
    setEditingId(tx.id)
    setForm({
      name: tx.name,
      amount: String(tx.amount),
      type: tx.type,
      txDate: tx.tx_date,
      notes: tx.notes ?? '',
      colorLabel: tx.color_label ?? ''
    })
    setFormSuccess(null)
    setFormOpen(true)
  }

  function closeForm() {
    setFormOpen(false)
    setEditingId(null)
    setForm(emptyForm())
    setFormSuccess(null)
  }

  function updateClearAfterSave(field, checked) {
    const next = { ...clearAfterSave, [field]: checked }
    setClearAfterSave(next)
    setClearAfterSavePrefs(next)
  }

  async function handleSubmit(e) {
    e.preventDefault()
    setSubmitting(true)
    setError(null)
    setFormSuccess(null)
    try {
      const input = {
        name: form.name.trim(),
        amount: parseFloat(form.amount),
        type: form.type,
        txDate: form.txDate,
        notes: form.notes.trim(),
        colorLabel: form.colorLabel || null
      }
      const res = editingId
        ? await window.api.transactions.update({ token, id: editingId, input })
        : await window.api.transactions.create({ token, input })

      if (!res.ok) {
        setError(translateError(t, res.error))
        return
      }

      await loadTransactions()
      await loadNameSuggestions()

      if (editingId) {
        setPageSuccess(t('transactions.save'))
        closeForm()
        return
      }

      const message = t('transactions.createdSuccess')
      if (isMobile) {
        closeForm()
        setPageSuccess(message)
      } else {
        setFormSuccess(message)
        setForm(applyClearAfterSave(form, clearAfterSave))
      }
    } catch (err) {
      console.error('[transactions] submit failed', err)
      setError(translateError(t, err?.message) || t('errors.generic'))
    } finally {
      setSubmitting(false)
    }
  }

  async function handleDelete(id) {
    const ok = await confirm({
      title: t('transactions.delete'),
      message: t('transactions.deleteConfirm'),
      confirmLabel: t('transactions.delete'),
      cancelLabel: t('transactions.cancel'),
      destructive: true
    })
    if (!ok) return
    try {
      const res = await window.api.transactions.delete({ token, id })
      if (!res.ok) {
        setError(translateError(t, res.error))
        return
      }
      await loadTransactions()
      setPageSuccess(t('transactions.deletedSuccess'))
    } catch (err) {
      console.error('[transactions] delete failed', err)
      setError(translateError(t, err?.message) || t('errors.generic'))
    }
  }

  async function handleSavePreset(activeFilters) {
    const name = await prompt({
      title: t('filters.savePreset'),
      placeholder: t('filters.presetName'),
      confirmLabel: t('filters.savePreset'),
      cancelLabel: t('transactions.cancel')
    })
    if (!name) return
    await window.api.presets.save({ token, name, filters: activeFilters })
    const res = await window.api.presets.list({ token })
    if (res.ok) setPresets(res.presets)
  }

  async function handleDeletePreset(id) {
    await window.api.presets.delete({ token, id })
    const res = await window.api.presets.list({ token })
    if (res.ok) setPresets(res.presets)
  }

  function toggleSelect(id) {
    setSelectedIds((prev) => {
      const next = new Set(prev)
      if (next.has(id)) next.delete(id)
      else next.add(id)
      return next
    })
  }

  function toggleSelectAll() {
    if (selectedIds.size === transactions.length) {
      setSelectedIds(new Set())
    } else {
      setSelectedIds(new Set(transactions.map((tx) => tx.id)))
    }
  }

  function clearSelection() {
    setSelectedIds(new Set())
  }

  async function handleBulkDelete() {
    const ids = [...selectedIds]
    const ok = await confirm({
      title: t('bulk.delete'),
      message: t('bulk.deleteConfirm', { count: ids.length }),
      confirmLabel: t('bulk.delete'),
      cancelLabel: t('transactions.cancel'),
      destructive: true
    })
    if (!ok) return
    try {
      const res = await window.api.transactions.bulkDelete({ token, ids })
      if (!res.ok) {
        setError(translateError(t, res.error))
        return
      }
      clearSelection()
      await loadTransactions()
      setPageSuccess(t('bulk.deletedSuccess', { count: res.deleted ?? ids.length }))
    } catch (err) {
      console.error('[transactions] bulk delete failed', err)
      setError(translateError(t, err?.message) || t('errors.generic'))
    }
  }

  async function handleBulkExport() {
    const ids = [...selectedIds]
    if (ids.length === 0) return
    try {
      const res = await window.api.transactions.export({
        token,
        filters: { ids },
        fields: DEFAULT_EXPORT_FIELDS,
        format: 'xlsx',
        useSaveDialog: !isCapacitorNative(),
        locale: i18n.language
      })
      if (!res.ok) {
        setError(translateError(t, res.error))
        return
      }
      if (res.cancelled) return
      if (res.export?.content) {
        const result = await shareOrDownloadFile({
          content: res.export.content,
          filename: res.export.filename ?? `ledger-selected-${ids.length}.xlsx`,
          mime: res.export.mime,
          encoding: res.export.encoding,
          title: t('bulk.export'),
          destination: exportDestination
        })
        if (result?.cancelled) return
        if (result?.savedToDevice) {
          const pathLabel = formatExportResult(result, { filename: res.export.filename })
          setPageSuccess(t('export.savedToDevice', { path: pathLabel }))
        } else if (result?.savedInApp) {
          const pathLabel = formatExportResult(result, { filename: res.export.filename })
          setPageSuccess(t('export.savedInApp', { path: pathLabel }))
        } else {
          setPageSuccess(t('bulk.exportedSuccess', { count: ids.length }))
        }
      } else if (res.export?.savedPath) {
        setPageSuccess(t('bulk.exportedSuccess', { count: ids.length }))
      }
    } catch (err) {
      console.error('[transactions] bulk export failed', err)
      setError(translateError(t, err?.message) || t('errors.generic'))
    }
  }

  return (
    <ErrorBoundary title={t('transactions.title')} fallbackRoute="#/transactions" retryLabel={t('mobile.reload')}>
      <div>
        <PageHeader
          title={t('transactions.title')}
          subtitle={t('transactions.subtitle')}
          actions={
            <div className="flex flex-wrap items-center gap-2">
              <ImportExportButtons filters={filters} onImportComplete={() => { loadTransactions(); loadNameSuggestions() }} />
              {canCreate && (
                <PrimaryButton onClick={openCreate} className="hidden md:inline-flex">
                  <Plus size={16} />
                  {t('transactions.new')}
                </PrimaryButton>
              )}
            </div>
          }
        />

        {pageSuccess && (
          <div className="mb-4">
            <SuccessToast message={pageSuccess} onDismiss={() => setPageSuccess(null)} />
          </div>
        )}

        <ErrorBanner message={error} />

        <TransactionFilters
          filters={filters}
          onChange={updateFilters}
          onSearch={(f) => {
            updateFilters(f)
            loadTransactions(f)
          }}
          onSavePreset={handleSavePreset}
          presets={presets}
          onLoadPreset={(f) => {
            updateFilters(f)
            loadTransactions(f)
          }}
          onDeletePreset={handleDeletePreset}
          names={nameSuggestions}
          filterUi={filterUi}
          onFilterUiChange={updateFilterUi}
        />

        {aggregates && (
          <>
            <SummaryStrip aggregates={aggregates} />
            <div className="hidden md:grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-7 gap-3 mb-4">
              <div className="bg-surface border border-surface-border rounded-md px-3 py-2 min-w-0">
                <div className="text-[10px] uppercase tracking-wide2 text-ledger-slate">{t('transactions.resultCount')}</div>
                <div className="text-sm text-paper figure amount-display">{aggregates.count}</div>
              </div>
              <div className="bg-ledger-brass/10 border border-ledger-brass/30 rounded-md px-3 py-2 min-w-0">
                <div className="text-[10px] uppercase tracking-wide2 text-ledger-brass">{t('transactions.resultTotal')}</div>
                <div className="text-sm text-ledger-brass figure amount-display" title={formatCurrencyFull(aggregates.totalAmount)}>{formatCurrency(aggregates.totalAmount)}</div>
              </div>
              <div className="bg-surface border border-surface-border rounded-md px-3 py-2 min-w-0">
                <div className="text-[10px] uppercase tracking-wide2 text-ledger-slate">{t('dashboard.totalIncome')}</div>
                <div className="text-sm text-ledger-green figure amount-display" title={formatCurrencyFull(aggregates.totalIncome)}>{formatCurrency(aggregates.totalIncome)}</div>
              </div>
              <div className="bg-surface border border-surface-border rounded-md px-3 py-2 min-w-0">
                <div className="text-[10px] uppercase tracking-wide2 text-ledger-slate">{t('dashboard.totalExpenses')}</div>
                <div className="text-sm text-ledger-red figure amount-display" title={formatCurrencyFull(aggregates.totalExpense)}>{formatCurrency(aggregates.totalExpense)}</div>
              </div>
              <div className="bg-surface border border-surface-border rounded-md px-3 py-2 min-w-0">
                <div className="text-[10px] uppercase tracking-wide2 text-ledger-slate">{t('transactions.resultBalance')}</div>
                <div className={`text-sm figure amount-display ${aggregates.balance >= 0 ? 'text-ledger-green' : 'text-ledger-red'}`} title={formatCurrencyFull(aggregates.balance)}>{formatCurrency(aggregates.balance)}</div>
              </div>
              <div className="bg-surface border border-surface-border rounded-md px-3 py-2 min-w-0">
                <div className="text-[10px] uppercase tracking-wide2 text-ledger-slate">{t('transactions.resultAvg')}</div>
                <div className="text-sm text-paper figure amount-display" title={formatCurrencyFull(aggregates.avgAmount)}>{formatCurrency(aggregates.avgAmount)}</div>
              </div>
              <div className="bg-surface border border-surface-border rounded-md px-3 py-2 min-w-0">
                <div className="text-[10px] uppercase tracking-wide2 text-ledger-slate">{t('transactions.resultRange')}</div>
                <div className="text-sm text-paper figure amount-display" title={`${formatCurrencyFull(aggregates.minAmount)} – ${formatCurrencyFull(aggregates.maxAmount)}`}>{formatCurrency(aggregates.minAmount)}–{formatCurrency(aggregates.maxAmount)}</div>
              </div>
            </div>
          </>
        )}

      <div className="text-xs text-ledger-slate mb-3 flex flex-wrap items-center gap-x-3 gap-y-1">
        <span>{t('transactions.showing', { count: transactions.length, total })}</span>
        {transactions.length < total && (
          <button
            type="button"
            disabled={loadingMore}
            onClick={loadMoreTransactions}
            className="text-ledger-brass hover:underline disabled:opacity-50"
          >
            {loadingMore ? t('transactions.loading') : t('mobile.loadMore')}
          </button>
        )}
      </div>

      {selectionEnabled && selectedIds.size > 0 && isMobile && (
        <div className="mb-3">
          <ExportDestinationPicker value={exportDestination} onChange={setExportDestination} />
        </div>
      )}

      {selectionEnabled && (
        <BulkActionBar
          selectedCount={selectedIds.size}
          totalCount={transactions.length}
          allSelected={transactions.length > 0 && selectedIds.size === transactions.length}
          onToggleAll={toggleSelectAll}
          onClear={clearSelection}
          onDelete={handleBulkDelete}
          onExport={handleBulkExport}
          canDelete={canDelete}
          canExport={canExport}
        />
      )}

      <section className="md:bg-surface md:border md:border-surface-border md:rounded-lg md:overflow-hidden">
        <TransactionCardList
          transactions={transactions}
          loading={loading}
          emptyMessage={t('transactions.empty')}
          canEdit={canEdit}
          canDelete={canDelete}
          onEdit={openEdit}
          onDelete={handleDelete}
          selectionEnabled={selectionEnabled}
          selectedIds={selectedIds}
          onToggleSelect={toggleSelect}
          onLoadMore={loadMoreTransactions}
          hasMore={transactions.length < total}
          loadingMore={loadingMore}
        />
        {!isMobile && (
          <TransactionTable
            transactions={transactions}
            loading={loading}
            aggregates={aggregates}
            canEdit={canEdit}
            canDelete={canDelete}
            onEdit={openEdit}
            onDelete={handleDelete}
            selectionEnabled={selectionEnabled}
            selectedIds={selectedIds}
            onToggleSelect={toggleSelect}
          />
        )}
      </section>

        {canCreate && (
          <Fab onClick={openCreate} label={t('transactions.new')}>
            <Plus size={24} strokeWidth={2.25} />
          </Fab>
        )}

        {confirmDialog}
        {promptDialog}

        {formOpen && (
          <ResponsiveModal
            title={editingId ? t('transactions.formEdit') : t('transactions.formNew')}
            onClose={closeForm}
          >
            {formSuccess && (
              <SuccessToast
                message={formSuccess}
                durationMs={3500}
                onDismiss={() => setFormSuccess(null)}
              />
            )}
            <form onSubmit={handleSubmit} className="space-y-4">
              <div>
                <label className="block text-xs uppercase tracking-wide2 text-ledger-slate mb-2">{t('transactions.fieldName')}</label>
                <input
                  required
                  list="tx-name-suggestions"
                  autoComplete="off"
                  value={form.name}
                  onChange={(e) => setForm({ ...form, name: e.target.value })}
                  className="w-full bg-ink border border-surface-border rounded-lg px-3 py-2.5 min-h-11 text-paper text-sm focus:border-ledger-brass transition-colors"
                />
                <datalist id="tx-name-suggestions">
                  {nameSuggestions.map((name) => (
                    <option key={name} value={name} />
                  ))}
                </datalist>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs uppercase tracking-wide2 text-ledger-slate mb-2">{t('transactions.fieldAmount')}</label>
                  <input required type="number" min={MIN_AMOUNT} max={MAX_AMOUNT} step="0.01" value={form.amount} onChange={(e) => setForm({ ...form, amount: e.target.value })} className="w-full bg-ink border border-surface-border rounded-lg px-3 py-2.5 min-h-11 text-paper figure text-sm focus:border-ledger-brass transition-colors" dir="ltr" inputMode="decimal" />
                </div>
                <div>
                  <label className="block text-xs uppercase tracking-wide2 text-ledger-slate mb-2">{t('transactions.fieldDate')}</label>
                  <DateField value={form.txDate} onChange={(v) => setForm({ ...form, txDate: v })} />
                </div>
              </div>
              <div>
                <label className="block text-xs uppercase tracking-wide2 text-ledger-slate mb-2">{t('transactions.fieldType')}</label>
                <div className="flex gap-2">
                  {['expense', 'income'].map((type) => (
                    <button key={type} type="button" onClick={() => setForm({ ...form, type })} className={`flex-1 min-h-11 rounded-lg text-sm border transition ${form.type === type ? (type === 'income' ? 'border-ledger-green text-ledger-green bg-ledger-green/10' : 'border-ledger-red text-ledger-red bg-ledger-red/10') : 'border-surface-border text-ledger-slate hover:text-paper'}`}>
                      {type === 'income' ? t('transactions.typeIncome') : t('transactions.typeExpense')}
                    </button>
                  ))}
                </div>
              </div>
              <div>
                <label className="block text-xs uppercase tracking-wide2 text-ledger-slate mb-2">{t('transactions.fieldColor')}</label>
                <div className="flex gap-2 flex-wrap">
                  {COLOR_LABELS.map((c) => (
                    <button key={c || 'none'} type="button" onClick={() => setForm({ ...form, colorLabel: c })} className={`w-9 h-9 rounded-full border-2 ${form.colorLabel === c ? 'border-paper' : 'border-transparent'}`} style={{ background: c || '#232A36' }} />
                  ))}
                </div>
              </div>
              <div>
                <label className="block text-xs uppercase tracking-wide2 text-ledger-slate mb-2">{t('transactions.fieldNotes')}</label>
                <textarea rows={3} value={form.notes} onChange={(e) => setForm({ ...form, notes: e.target.value })} className="w-full bg-ink border border-surface-border rounded-lg px-3 py-2.5 text-paper text-sm focus:border-ledger-brass transition-colors resize-none" />
              </div>
              {!editingId && !isMobile && (
                <details className="text-xs text-ledger-slate">
                  <summary className="cursor-pointer hover:text-paper transition select-none">
                    {t('transactions.clearAfterSave')}
                  </summary>
                  <div className="mt-2 grid grid-cols-2 gap-2">
                    {CLEAR_FIELD_KEYS.map((field) => (
                      <label key={field} className="flex items-center gap-2 cursor-pointer">
                        <input
                          type="checkbox"
                          checked={!!clearAfterSave[field]}
                          onChange={(e) => updateClearAfterSave(field, e.target.checked)}
                          className="rounded border-surface-border"
                        />
                        <span>{t(CLEAR_FIELD_LABEL_KEYS[field])}</span>
                      </label>
                    ))}
                  </div>
                </details>
              )}
              <div className="flex gap-3 pt-2 pb-2">
                <button type="button" onClick={closeForm} className="flex-1 min-h-11 rounded-lg text-sm text-ledger-slate border border-surface-border hover:text-paper transition">{t('transactions.cancel')}</button>
                <button type="submit" disabled={submitting} className="flex-1 min-h-11 rounded-lg text-sm font-medium bg-ledger-brass text-brasstext hover:brightness-110 transition disabled:opacity-50">
                  {submitting ? t('transactions.saving') : editingId ? t('transactions.save') : t('transactions.create')}
                </button>
              </div>
            </form>
          </ResponsiveModal>
        )}
      </div>
    </ErrorBoundary>
  )
}
