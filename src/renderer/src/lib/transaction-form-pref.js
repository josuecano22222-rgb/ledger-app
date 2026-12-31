const STORAGE_KEY = 'ledger_tx_clear_after_save'

export const CLEAR_FIELD_KEYS = ['name', 'amount', 'txDate', 'type', 'notes', 'colorLabel']

const DEFAULT_CLEAR_AFTER_SAVE = {
  name: false,
  amount: false,
  txDate: true,
  type: false,
  notes: false,
  colorLabel: false
}

export function getClearAfterSavePrefs() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY)
    if (!raw) return { ...DEFAULT_CLEAR_AFTER_SAVE }
    const parsed = JSON.parse(raw)
    return { ...DEFAULT_CLEAR_AFTER_SAVE, ...parsed }
  } catch {
    return { ...DEFAULT_CLEAR_AFTER_SAVE }
  }
}

export function setClearAfterSavePrefs(prefs) {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify({ ...DEFAULT_CLEAR_AFTER_SAVE, ...prefs }))
  } catch {
    // ignore
  }
}
