import { emptyFilters } from '@shared/transaction-filter-summary.js'

const STORAGE_VERSION = 1
const STORAGE_PREFIX = `ledger_screen_state_v${STORAGE_VERSION}`

const DEFAULT_STATE = {
  transactions: {
    filters: null,
    ui: { expanded: false, statementOpen: null }
  },
  dashboard: {
    datePreset: 'this_year',
    dateFrom: '',
    dateTo: '',
    granularity: 'monthly',
    showIncome: true,
    showExpense: true
  },
  personTotals: {
    datePreset: 'this_year',
    dateFrom: '',
    dateTo: '',
    sortBy: 'balance'
  },
  reports: {
    type: 'monthly',
    from: '',
    to: ''
  },
  dailyTotals: {
    mode: 'week',
    selectedDate: '',
    datePreset: 'this_week',
    dateFrom: '',
    dateTo: ''
  }
}

function storageKey(userId) {
  return `${STORAGE_PREFIX}:${userId ?? 'guest'}`
}

function mergeScreenState(base, patch) {
  const next = { ...base }
  for (const key of Object.keys(patch)) {
    const value = patch[key]
    if (value && typeof value === 'object' && !Array.isArray(value)) {
      next[key] = { ...(base[key] ?? {}), ...value }
    } else {
      next[key] = value
    }
  }
  return next
}

export function loadScreenState(userId) {
  try {
    const raw = localStorage.getItem(storageKey(userId))
    if (!raw) return structuredClone(DEFAULT_STATE)
    const parsed = JSON.parse(raw)
    return mergeScreenState(structuredClone(DEFAULT_STATE), parsed)
  } catch {
    return structuredClone(DEFAULT_STATE)
  }
}

export function saveScreenState(userId, patch) {
  if (!userId) return loadScreenState(userId)
  const current = loadScreenState(userId)
  const next = mergeScreenState(current, patch)
  try {
    localStorage.setItem(storageKey(userId), JSON.stringify(next))
  } catch {
    // ignore quota / private mode
  }
  return next
}

export function getPersistedTransactionFilters(userId) {
  const state = loadScreenState(userId)
  const saved = state.transactions?.filters
  if (!saved || typeof saved !== 'object') return emptyFilters()
  return { ...emptyFilters(), ...saved }
}

export function persistTransactionFilters(userId, filters) {
  saveScreenState(userId, { transactions: { filters } })
}

export function getPersistedTransactionUi(userId) {
  const state = loadScreenState(userId)
  return state.transactions?.ui ?? DEFAULT_STATE.transactions.ui
}

export function persistTransactionUi(userId, ui) {
  saveScreenState(userId, { transactions: { ui: { ...getPersistedTransactionUi(userId), ...ui } } })
}

export function getPersistedDashboardState(userId) {
  const state = loadScreenState(userId)
  return { ...DEFAULT_STATE.dashboard, ...(state.dashboard ?? {}) }
}

export function persistDashboardState(userId, patch) {
  saveScreenState(userId, { dashboard: patch })
}

export function getPersistedPersonTotalsState(userId) {
  const state = loadScreenState(userId)
  return { ...DEFAULT_STATE.personTotals, ...(state.personTotals ?? {}) }
}

export function persistPersonTotalsState(userId, patch) {
  saveScreenState(userId, { personTotals: patch })
}

export function getPersistedReportsState(userId) {
  const state = loadScreenState(userId)
  return { ...DEFAULT_STATE.reports, ...(state.reports ?? {}) }
}

export function persistReportsState(userId, patch) {
  saveScreenState(userId, { reports: patch })
}

export function getPersistedDailyTotalsState(userId) {
  const state = loadScreenState(userId)
  return { ...DEFAULT_STATE.dailyTotals, ...(state.dailyTotals ?? {}) }
}

export function persistDailyTotalsState(userId, patch) {
  saveScreenState(userId, { dailyTotals: patch })
}

/** Called when the app backgrounds so in-memory navigation state is flushed. */
export function flushScreenStatePersistence(userId, patch) {
  if (userId && patch) saveScreenState(userId, patch)
}
