// Field definitions shared between main process and renderer for import/export mapping.

import { collectFieldAliases, normalizeHeader } from './export-i18n.js'

export const DB_FIELDS = [
  {
    key: 'name',
    required: true,
    importable: true,
    exportable: true,
    labelKey: 'importExport.fields.name',
    aliases: ['name', 'person', 'counterparty', 'category', 'description', 'payee', 'vendor', 'party', 'label']
  },
  {
    key: 'amount',
    required: true,
    importable: true,
    exportable: true,
    labelKey: 'importExport.fields.amount',
    aliases: ['amount', 'value', 'sum', 'total', 'price', 'cost']
  },
  {
    key: 'type',
    required: true,
    importable: true,
    exportable: true,
    labelKey: 'importExport.fields.type',
    aliases: ['type', 'transaction type', 'tx type', 'income/expense', 'category type']
  },
  {
    key: 'txDate',
    required: true,
    importable: true,
    exportable: true,
    labelKey: 'importExport.fields.txDate',
    aliases: ['date', 'tx date', 'transaction date', 'tx_date', 'posted', 'posting date']
  },
  {
    key: 'notes',
    required: false,
    importable: true,
    exportable: true,
    labelKey: 'importExport.fields.notes',
    aliases: ['notes', 'note', 'memo', 'description', 'comment', 'remarks']
  },
  {
    key: 'colorLabel',
    required: false,
    importable: true,
    exportable: true,
    labelKey: 'importExport.fields.colorLabel',
    aliases: ['color', 'color label', 'color_label', 'tag color', 'label color']
  },
  {
    key: 'id',
    required: false,
    importable: false,
    exportable: true,
    labelKey: 'importExport.fields.id',
    aliases: ['id', 'transaction id', 'tx id', 'tx_id']
  },
  {
    key: 'createdBy',
    required: false,
    importable: false,
    exportable: true,
    labelKey: 'importExport.fields.createdBy',
    aliases: ['created by', 'recorded by', 'user', 'author']
  },
  {
    key: 'createdAt',
    required: false,
    importable: false,
    exportable: true,
    labelKey: 'importExport.fields.createdAt',
    aliases: ['created at', 'created', 'created_at', 'timestamp']
  },
  {
    key: 'updatedAt',
    required: false,
    importable: false,
    exportable: true,
    labelKey: 'importExport.fields.updatedAt',
    aliases: ['updated at', 'updated', 'updated_at', 'modified']
  }
]

// Simulated Excel-style fields — useful as import sources or export columns.
export const SIMULATED_FIELDS = [
  {
    key: 'signedAmount',
    importable: true,
    exportable: true,
    labelKey: 'importExport.fields.signedAmount',
    aliases: ['signed amount', 'signed', 'net amount', 'balance change']
  },
  {
    key: 'debit',
    importable: true,
    exportable: true,
    labelKey: 'importExport.fields.debit',
    aliases: ['debit', 'expense', 'out', 'withdrawal', 'payment']
  },
  {
    key: 'credit',
    importable: true,
    exportable: true,
    labelKey: 'importExport.fields.credit',
    aliases: ['credit', 'income', 'in', 'deposit', 'receipt']
  },
  {
    key: 'typeLabel',
    importable: true,
    exportable: true,
    labelKey: 'importExport.fields.typeLabel',
    aliases: ['type label', 'type text', 'income expense']
  },
  {
    key: 'year',
    importable: true,
    exportable: true,
    labelKey: 'importExport.fields.year',
    aliases: ['year', 'yr']
  },
  {
    key: 'month',
    importable: true,
    exportable: true,
    labelKey: 'importExport.fields.month',
    aliases: ['month', 'mo', 'mm']
  },
  {
    key: 'day',
    importable: true,
    exportable: true,
    labelKey: 'importExport.fields.day',
    aliases: ['day', 'dd']
  },
  {
    key: 'rowNumber',
    importable: false,
    exportable: true,
    labelKey: 'importExport.fields.rowNumber',
    aliases: ['row', 'row number', '#', 'line']
  },
  {
    key: 'balance',
    importable: false,
    exportable: true,
    labelKey: 'importExport.fields.balance',
    aliases: ['balance', 'running balance', 'cumulative']
  }
]

export const IMPORTABLE_DB_FIELDS = DB_FIELDS.filter((f) => f.importable)
export const IMPORTABLE_SIMULATED_FIELDS = SIMULATED_FIELDS.filter((f) => f.importable)
export const ALL_IMPORT_TARGETS = [...IMPORTABLE_DB_FIELDS.map((f) => f.key)]
export const DEFAULT_EXPORT_FIELDS = ['id', 'name', 'amount', 'type', 'txDate', 'notes']
export const ALL_EXPORT_FIELDS = [
  ...DB_FIELDS.filter((f) => f.exportable).map((f) => f.key),
  ...SIMULATED_FIELDS.filter((f) => f.exportable).map((f) => f.key)
]

export function suggestColumnMapping(columns = []) {
  const mapping = {}
  const normalized = columns.map((c) => normalizeHeader(c))

  for (const field of [...DB_FIELDS.filter((f) => f.importable), ...IMPORTABLE_SIMULATED_FIELDS]) {
    const aliases = collectFieldAliases(field.key, field.aliases)
    const idx = normalized.findIndex((h) =>
      aliases.some((a) => {
        const alias = normalizeHeader(a)
        return h === alias || h.includes(alias) || alias.includes(h)
      })
    )
    if (idx >= 0 && !Object.values(mapping).includes(idx)) {
      mapping[field.key] = idx
    }
  }

  return mapping
}
