import { useState } from 'react'
import { Search, SlidersHorizontal, X, BookmarkPlus, ArrowUpDown, CalendarDays, User, ChevronDown } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import { Input, Select, Label, SecondaryButton, PrimaryButton } from '../../components/ui/primitives.jsx'
import DateRangeField from '../../components/ui/DateRangeField.jsx'
import { CalendarToggle } from '../../components/ui/CalendarPickers.jsx'
import { getStoredCalendar } from '../../lib/calendar-pref.js'
import { emptyFilters } from '@shared/transaction-filter-summary.js'
import { useIsMobile } from '../../lib/use-mobile.js'

export { emptyFilters }

const DEFAULTS = emptyFilters()

const DATE_PRESETS = [
  'today',
  'yesterday',
  'this_week',
  'last_week',
  'this_month',
  'last_month',
  'this_quarter',
  'last_quarter',
  'this_year',
  'last_year',
  'custom'
]

const QUICK_DATES = ['today', 'this_week', 'this_month', 'this_year']

const COLOR_OPTIONS = [
  { value: '', key: 'any' },
  { value: '#1A7F5A', key: 'green' },
  { value: '#B8473D', key: 'red' },
  { value: '#C9A227', key: 'brass' },
  { value: '#4A90D9', key: 'blue' },
  { value: '#9B59B6', key: 'purple' }
]

// Build human-readable chips for every active filter so the user always
// knows exactly what's applied and can remove any one of them.
function activeChips(filters, t) {
  const chips = []
  const push = (keys, label) => chips.push({ keys, label })

  if (filters.query?.trim()) push(['query'], `${t('filters.search')}: "${filters.query.trim()}"`)
  if (String(filters.txId).trim()) push(['txId'], `${t('filters.txId')}: #${String(filters.txId).trim()}`)
  if (filters.type) push(['type'], `${t('filters.type')}: ${t(`transactions.type${filters.type === 'income' ? 'Income' : 'Expense'}`)}`)
  if (filters.colorLabel) push(['colorLabel'], t('filters.colorLabel'))
  if (String(filters.person).trim()) {
    push(['person'], `${t('filters.person')}: ${filters.person.trim()}`)
  }

  if (filters.datePreset === 'custom') {
    if (filters.dateFrom || filters.dateTo) {
      push(['datePreset', 'dateFrom', 'dateTo'], `${t('filters.datePreset')}: ${filters.dateFrom || '…'} → ${filters.dateTo || '…'}`)
    }
  } else if (filters.datePreset) {
    push(['datePreset'], `${t('filters.datePreset')}: ${t(`filters.${presetKey(filters.datePreset)}`)}`)
  }

  if (filters.name?.trim()) {
    push(['name', 'nameOp'], `${t('filters.name')} ${t(`filters.${nameOpKey(filters.nameOp)}`)} "${filters.name.trim()}"`)
  }
  if (filters.notesKeyword?.trim()) {
    push(['notesKeyword', 'notesMode'], `${t('filters.notesKeyword')} (${t(`filters.match${filters.notesMode === 'any' ? 'Any' : 'All'}`)}): ${filters.notesKeyword.trim()}`)
  }

  if (filters.amountOp === 'between') {
    if (filters.amountMin !== '' || filters.amountMax !== '') {
      push(['amountOp', 'amount', 'amountMin', 'amountMax'], `${t('filters.amount')}: ${filters.amountMin || '…'}–${filters.amountMax || '…'}`)
    }
  } else if (filters.amountOp && filters.amount !== '') {
    push(['amountOp', 'amount', 'amountMin', 'amountMax'], `${t('filters.amount')} ${t(`filters.${filters.amountOp}`)} ${filters.amount}`)
  }

  return chips
}

function presetKey(p) {
  return {
    today: 'today',
    yesterday: 'yesterday',
    this_week: 'thisWeek',
    last_week: 'lastWeek',
    this_month: 'thisMonth',
    last_month: 'lastMonth',
    this_quarter: 'thisQuarter',
    last_quarter: 'lastQuarter',
    this_year: 'thisYear',
    last_year: 'lastYear',
    custom: 'custom'
  }[p]
}

function nameOpKey(op) {
  return { starts: 'startsWith', ends: 'endsWith', exact: 'exact', contains: 'contains' }[op] || 'contains'
}

export default function TransactionFilters({
  filters,
  onChange,
  onSearch,
  onSavePreset,
  presets = [],
  onLoadPreset,
  onDeletePreset,
  aggregates,
  names = [],
  filterUi,
  onFilterUiChange
}) {
  const { t } = useTranslation()
  const isMobile = useIsMobile()
  const [expanded, setExpanded] = useState(() => filterUi?.expanded ?? false)
  const [statementOpen, setStatementOpen] = useState(() => {
    if (filterUi?.statementOpen != null) return filterUi.statementOpen
    return !isMobile
  })

  function setExpandedPersist(value) {
    const next = typeof value === 'function' ? value(expanded) : value
    setExpanded(next)
    onFilterUiChange?.({ expanded: next })
  }

  function setStatementOpenPersist(value) {
    const next = typeof value === 'function' ? value(statementOpen) : value
    setStatementOpen(next)
    onFilterUiChange?.({ statementOpen: next })
  }
  const [calendar, setCalendar] = useState(getStoredCalendar())

  function update(key, value) {
    onChange({ ...filters, [key]: value })
  }

  function applyAndSearch(next) {
    onChange(next)
    onSearch(next)
  }

  function clear() {
    applyAndSearch(emptyFilters())
  }

  function removeChip(keys) {
    const next = { ...filters }
    for (const k of keys) next[k] = DEFAULTS[k]
    applyAndSearch(next)
  }

  function switchCalendar(next) {
    setCalendar(next)
    onSearch(filters)
  }

  // The statement range always feeds the custom date filter (Gregorian ISO).
  function setRange({ from, to }) {
    onChange({ ...filters, datePreset: 'custom', dateFrom: from, dateTo: to })
  }

  const chips = activeChips(filters, t)

  return (
    <div className="bg-surface border border-surface-border rounded-xl md:rounded-lg p-4 mb-5 md:mb-6 space-y-4">
      <div className="rounded-xl border border-ledger-brass/30 bg-ledger-brass/5 overflow-hidden">
        <button
          type="button"
          onClick={() => setStatementOpenPersist((v) => !v)}
          className="w-full flex items-center justify-between gap-2 px-4 py-3 text-start md:cursor-default"
        >
          <span className="inline-flex items-center gap-2 text-sm font-medium text-paper">
            <CalendarDays size={15} className="text-ledger-brass" />
            {t('filters.statement')}
          </span>
          <span className="md:hidden text-ledger-slate">
            <ChevronDown size={16} className={`transition-transform ${statementOpen ? 'rotate-180' : ''}`} />
          </span>
        </button>

        {(statementOpen || !isMobile) && (
          <div className="px-4 pb-4 space-y-3 border-t border-ledger-brass/20 md:border-0">
            <div className="flex items-center justify-end pt-3 md:pt-0">
              <CalendarToggle calendar={calendar} onChange={switchCalendar} />
            </div>

            <DateRangeField
              from={filters.dateFrom}
              to={filters.dateTo}
              calendar={calendar}
              onChange={setRange}
            />

            <div className="grid grid-cols-1 sm:grid-cols-[minmax(0,1fr)_auto] gap-3 items-end">
              {names.length > 0 ? (
                <div>
                  <label className="block text-xs uppercase tracking-wide2 text-ledger-slate mb-2">
                    <span className="inline-flex items-center gap-1"><User size={12} /> {t('filters.person')}</span>
                  </label>
                  <Select value={filters.person} onChange={(e) => update('person', e.target.value)}>
                    <option value="">{t('filters.anyPerson')}</option>
                    {names.map((name) => (
                      <option key={name} value={name}>{name}</option>
                    ))}
                  </Select>
                </div>
              ) : (
                <div />
              )}
              <PrimaryButton onClick={() => onSearch(filters)} className="whitespace-nowrap w-full sm:w-auto">
                <Search size={14} />
                {t('filters.runStatement')}
              </PrimaryButton>
            </div>
          </div>
        )}
      </div>

      <div className="flex flex-col sm:flex-row flex-wrap items-stretch sm:items-center gap-2">
        <div className="flex-1 min-w-0 relative">
          <Search size={16} className="absolute start-3 top-1/2 -translate-y-1/2 text-ledger-slate pointer-events-none" />
          <Input
            value={filters.query}
            onChange={(e) => update('query', e.target.value)}
            onKeyDown={(e) => e.key === 'Enter' && onSearch(filters)}
            placeholder={t('filters.searchPlaceholder')}
            className="ps-9"
          />
        </div>
        <div className="grid grid-cols-2 sm:flex gap-2">
          <SecondaryButton onClick={() => onSearch(filters)} className="col-span-2 sm:col-span-1">
            <Search size={14} />
            {t('filters.search')}
          </SecondaryButton>
          <SecondaryButton onClick={() => setExpandedPersist(!expanded)}>
            <SlidersHorizontal size={14} />
            {t('filters.advanced')}
          </SecondaryButton>
          <SecondaryButton onClick={clear}>
            <X size={14} />
            {t('filters.clear')}
          </SecondaryButton>
          {onSavePreset && (
            <SecondaryButton onClick={() => onSavePreset(filters)} className="col-span-2 sm:col-span-1">
              <BookmarkPlus size={14} />
              {t('filters.savePreset')}
            </SecondaryButton>
          )}
        </div>
      </div>

      {/* Quick date chips */}
      <div className="flex flex-wrap gap-2">
        {QUICK_DATES.map((p) => (
          <button
            key={p}
            onClick={() => applyAndSearch({ ...filters, datePreset: filters.datePreset === p ? '' : p })}
            className={`text-xs px-3 py-2 min-h-9 rounded-full border transition ${
              filters.datePreset === p
                ? 'border-ledger-brass text-ledger-brass bg-ledger-brass/10'
                : 'border-surface-border text-ledger-slate hover:text-paper'
            }`}
          >
            {t(`filters.${presetKey(p)}`)}
          </button>
        ))}
      </div>

      {/* Saved presets */}
      {presets.length > 0 && (
        <div className="flex flex-wrap gap-2">
          {presets.map((p) => (
            <span
              key={p.id}
              className="group inline-flex items-center gap-1 text-xs px-2 py-1 rounded border border-surface-border text-ledger-slate"
            >
              <button onClick={() => onLoadPreset(p.filters)} className="hover:text-paper transition">
                {p.name}
              </button>
              {onDeletePreset && (
                <button onClick={() => onDeletePreset(p.id)} className="opacity-0 group-hover:opacity-100 hover:text-ledger-red transition">
                  <X size={11} />
                </button>
              )}
            </span>
          ))}
        </div>
      )}

      {/* Advanced filters */}
      {expanded && (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4 pt-2 border-t border-surface-border">
          {/* Type */}
          <div>
            <Label>{t('filters.type')}</Label>
            <Select value={filters.type} onChange={(e) => update('type', e.target.value)}>
              <option value="">{t('filters.any')}</option>
              <option value="income">{t('transactions.typeIncome')}</option>
              <option value="expense">{t('transactions.typeExpense')}</option>
            </Select>
          </div>

          {/* Transaction ID */}
          <div>
            <Label>{t('filters.txId')}</Label>
            <Input
              type="number"
              value={filters.txId}
              onChange={(e) => update('txId', e.target.value)}
              placeholder={t('filters.txIdPlaceholder')}
              dir="ltr"
            />
          </div>

          {/* Color label */}
          <div>
            <Label>{t('filters.colorLabel')}</Label>
            <div className="flex items-center gap-2 h-[38px]">
              {COLOR_OPTIONS.map((c) => (
                <button
                  key={c.value || 'any'}
                  type="button"
                  title={t(`filters.color.${c.key}`)}
                  onClick={() => update('colorLabel', c.value)}
                  className={`w-6 h-6 rounded-full border-2 flex items-center justify-center ${
                    filters.colorLabel === c.value ? 'border-paper' : 'border-transparent'
                  }`}
                  style={{ background: c.value || '#232A36' }}
                >
                  {!c.value && <X size={12} className="text-ledger-slate" />}
                </button>
              ))}
            </div>
          </div>

          {/* Date period */}
          <div>
            <Label>{t('filters.datePreset')}</Label>
            <Select value={filters.datePreset} onChange={(e) => update('datePreset', e.target.value)}>
              <option value="">{t('filters.any')}</option>
              {DATE_PRESETS.map((p) => (
                <option key={p} value={p}>{t(`filters.${presetKey(p)}`)}</option>
              ))}
            </Select>
          </div>
          {filters.datePreset === 'custom' && (
            <>
              <div>
                <Label>{t('filters.dateFrom')}</Label>
                <Input type="date" value={filters.dateFrom} onChange={(e) => update('dateFrom', e.target.value)} dir="ltr" />
              </div>
              <div>
                <Label>{t('filters.dateTo')}</Label>
                <Input type="date" value={filters.dateTo} onChange={(e) => update('dateTo', e.target.value)} dir="ltr" />
              </div>
            </>
          )}

          {/* Name */}
          <div>
            <Label>{t('filters.name')}</Label>
            <div className="flex gap-2">
              <Select value={filters.nameOp} onChange={(e) => update('nameOp', e.target.value)} className="w-28 shrink-0">
                <option value="contains">{t('filters.contains')}</option>
                <option value="starts">{t('filters.startsWith')}</option>
                <option value="ends">{t('filters.endsWith')}</option>
                <option value="exact">{t('filters.exact')}</option>
              </Select>
              <Input value={filters.name} onChange={(e) => update('name', e.target.value)} />
            </div>
          </div>

          {/* Notes keywords */}
          <div>
            <Label>{t('filters.notesKeyword')}</Label>
            <div className="flex gap-2">
              <Select value={filters.notesMode} onChange={(e) => update('notesMode', e.target.value)} className="w-28 shrink-0">
                <option value="all">{t('filters.matchAll')}</option>
                <option value="any">{t('filters.matchAny')}</option>
              </Select>
              <Input
                value={filters.notesKeyword}
                onChange={(e) => update('notesKeyword', e.target.value)}
                placeholder={t('filters.notesPlaceholder')}
              />
            </div>
          </div>

          {/* Amount */}
          <div>
            <Label>{t('filters.amount')}</Label>
            <div className="flex gap-2">
              <Select value={filters.amountOp} onChange={(e) => update('amountOp', e.target.value)} className="w-28 shrink-0">
                <option value="">{t('filters.any')}</option>
                <option value="eq">{t('filters.eq')}</option>
                <option value="gt">{t('filters.gt')}</option>
                <option value="lt">{t('filters.lt')}</option>
                <option value="between">{t('filters.between')}</option>
              </Select>
              {filters.amountOp === 'between' ? (
                <div className="flex gap-1 flex-1">
                  <Input type="number" value={filters.amountMin} onChange={(e) => update('amountMin', e.target.value)} placeholder={t('filters.min')} dir="ltr" />
                  <Input type="number" value={filters.amountMax} onChange={(e) => update('amountMax', e.target.value)} placeholder={t('filters.max')} dir="ltr" />
                </div>
              ) : filters.amountOp ? (
                <Input type="number" value={filters.amount} onChange={(e) => update('amount', e.target.value)} dir="ltr" />
              ) : null}
            </div>
          </div>

          {/* Sort */}
          <div>
            <Label>{t('filters.sortBy')}</Label>
            <div className="flex gap-2">
              <Select value={filters.sortBy} onChange={(e) => update('sortBy', e.target.value)}>
                <option value="date">{t('filters.sortDate')}</option>
                <option value="amount">{t('filters.sortAmount')}</option>
                <option value="name">{t('filters.sortName')}</option>
                <option value="id">{t('filters.sortId')}</option>
                <option value="created">{t('filters.sortCreated')}</option>
              </Select>
              <button
                type="button"
                onClick={() => update('sortDir', filters.sortDir === 'asc' ? 'desc' : 'asc')}
                className="shrink-0 px-3 rounded-md border border-surface-border text-ledger-slate hover:text-paper transition flex items-center gap-1 text-sm"
                title={filters.sortDir === 'asc' ? t('filters.ascending') : t('filters.descending')}
              >
                <ArrowUpDown size={14} />
                {filters.sortDir === 'asc' ? t('filters.asc') : t('filters.desc')}
              </button>
            </div>
          </div>

          {/* Apply */}
          <div className="flex items-end">
            <PrimaryButton onClick={() => onSearch(filters)} className="w-full">
              {t('filters.apply')}
            </PrimaryButton>
          </div>
        </div>
      )}

      {/* Active filter chips */}
      {chips.length > 0 && (
        <div className="flex flex-wrap gap-2 pt-2 border-t border-surface-border">
          <span className="text-xs text-ledger-slate uppercase tracking-wide2 self-center">{t('filters.active')}:</span>
          {chips.map((chip, i) => (
            <button
              key={i}
              onClick={() => removeChip(chip.keys)}
              className="inline-flex items-center gap-1.5 text-xs px-2 py-1 rounded border border-ledger-brass/40 bg-ledger-brass/10 text-ledger-brass hover:bg-ledger-brass/20 transition"
            >
              {chip.label}
              <X size={11} />
            </button>
          ))}
        </div>
      )}
    </div>
  )
}
