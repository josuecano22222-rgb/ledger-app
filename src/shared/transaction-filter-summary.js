export function emptyFilters() {
  return {
    query: '',
    txId: '',
    type: '',
    colorLabel: '',
    createdBy: '',
    person: '',
    datePreset: '',
    dateFrom: '',
    dateTo: '',
    amountOp: '',
    amount: '',
    amountMin: '',
    amountMax: '',
    nameOp: 'contains',
    name: '',
    notesKeyword: '',
    notesMode: 'all',
    sortBy: 'date',
    sortDir: 'desc'
  }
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

export function activeFilterChips(filters, t) {
  const chips = []
  const push = (label) => chips.push(label)

  if (filters.query?.trim()) push(`${t('filters.search')}: "${filters.query.trim()}"`)
  if (String(filters.txId).trim()) push(`${t('filters.txId')}: #${String(filters.txId).trim()}`)
  if (filters.type) {
    push(`${t('filters.type')}: ${t(`transactions.type${filters.type === 'income' ? 'Income' : 'Expense'}`)}`)
  }
  if (filters.colorLabel) push(t('filters.colorLabel'))
  if (String(filters.person).trim()) push(`${t('filters.person')}: ${filters.person.trim()}`)

  if (filters.datePreset === 'custom') {
    if (filters.dateFrom || filters.dateTo) {
      push(`${t('filters.datePreset')}: ${filters.dateFrom || '…'} → ${filters.dateTo || '…'}`)
    }
  } else if (filters.datePreset) {
    push(`${t('filters.datePreset')}: ${t(`filters.${presetKey(filters.datePreset)}`)}`)
  }

  if (filters.name?.trim()) {
    push(`${t('filters.name')} ${t(`filters.${nameOpKey(filters.nameOp)}`)} "${filters.name.trim()}"`)
  }
  if (filters.notesKeyword?.trim()) {
    push(`${t('filters.notesKeyword')} (${t(`filters.match${filters.notesMode === 'any' ? 'Any' : 'All'}`)}): ${filters.notesKeyword.trim()}`)
  }

  if (filters.amountOp === 'between') {
    if (filters.amountMin !== '' || filters.amountMax !== '') {
      push(`${t('filters.amount')}: ${filters.amountMin || '…'}–${filters.amountMax || '…'}`)
    }
  } else if (filters.amountOp && filters.amount !== '') {
    push(`${t('filters.amount')} ${t(`filters.${filters.amountOp}`)} ${filters.amount}`)
  }

  return chips
}

const SORT_LABEL_KEYS = {
  date: 'filters.sortDate',
  amount: 'filters.sortAmount',
  name: 'filters.sortName',
  id: 'filters.sortId',
  created: 'filters.sortCreated'
}

export function sortSummary(filters, t) {
  const field = t(SORT_LABEL_KEYS[filters.sortBy] ?? 'filters.sortDate')
  const dir = filters.sortDir === 'asc' ? t('filters.ascending') : t('filters.descending')
  return `${field} (${dir})`
}
