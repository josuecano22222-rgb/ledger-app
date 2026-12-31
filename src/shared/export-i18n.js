// Shared export/import localization for main and renderer processes.

export const DEFAULT_LOCALE = 'en'
export const SUPPORTED_LOCALES = ['en', 'ar', 'fr']

export const FIELD_LABELS = {
  en: {
    name: 'Name / Person',
    amount: 'Amount',
    type: 'Type',
    txDate: 'Date',
    notes: 'Notes',
    colorLabel: 'Color',
    id: 'ID',
    createdBy: 'Recorded by',
    createdAt: 'Created at',
    updatedAt: 'Updated at',
    signedAmount: 'Signed Amount',
    debit: 'Debit',
    credit: 'Credit',
    typeLabel: 'Type Label',
    year: 'Year',
    month: 'Month',
    day: 'Day',
    rowNumber: 'Row #',
    balance: 'Running Balance',
    txCount: 'Transactions',
    income: 'Income',
    expense: 'Expense',
    netBalance: 'Net Balance',
    dayOfWeek: 'Day of Week'
  },
  ar: {
    name: 'الاسم / الشخص',
    amount: 'المبلغ',
    type: 'النوع',
    txDate: 'التاريخ',
    notes: 'ملاحظات',
    colorLabel: 'اللون',
    id: 'المعرّف',
    createdBy: 'سجّله',
    createdAt: 'تاريخ الإنشاء',
    updatedAt: 'تاريخ التحديث',
    signedAmount: 'المبلغ الموقّع',
    debit: 'مدين',
    credit: 'دائن',
    typeLabel: 'تسمية النوع',
    year: 'السنة',
    month: 'الشهر',
    day: 'اليوم',
    rowNumber: 'رقم الصف',
    balance: 'الرصيد الجاري',
    txCount: 'المعاملات',
    income: 'الدخل',
    expense: 'المصروفات',
    netBalance: 'صافي الرصيد',
    dayOfWeek: 'يوم الأسبوع'
  },
  fr: {
    name: 'Nom / Personne',
    amount: 'Montant',
    type: 'Type',
    txDate: 'Date',
    notes: 'Notes',
    colorLabel: 'Couleur',
    id: 'ID',
    createdBy: 'Enregistré par',
    createdAt: 'Créé le',
    updatedAt: 'Modifié le',
    signedAmount: 'Montant signé',
    debit: 'Débit',
    credit: 'Crédit',
    typeLabel: 'Libellé type',
    year: 'Année',
    month: 'Mois',
    day: 'Jour',
    rowNumber: 'N° ligne',
    balance: 'Solde cumulé',
    txCount: 'Transactions',
    income: 'Revenus',
    expense: 'Dépenses',
    netBalance: 'Solde net',
    dayOfWeek: 'Jour de la semaine'
  }
}

export const TYPE_LABELS = {
  en: { income: 'Income', expense: 'Expense' },
  ar: { income: 'دخل', expense: 'مصروف' },
  fr: { income: 'Revenu', expense: 'Dépense' }
}

/** Extra header aliases per locale for import column matching (beyond exact field labels). */
export const IMPORT_EXTRA_ALIASES = {
  ar: {
    name: ['اسم', 'شخص', 'الطرف', 'الوصف'],
    amount: ['مبلغ', 'قيمة', 'المجموع'],
    type: ['نوع', 'نوع المعاملة'],
    txDate: ['تاريخ المعاملة', 'تاريخ القيد'],
    notes: ['ملاحظة', 'تعليق'],
    colorLabel: ['لون', 'تسمية اللون'],
    id: ['معرف', 'رقم'],
    debit: ['مصروفات', 'سحب'],
    credit: ['إيراد', 'إيداع'],
    typeLabel: ['تسمية النوع'],
    signedAmount: ['صافي المبلغ'],
    year: ['سنة'],
    month: ['شهر'],
    day: ['يوم'],
    rowNumber: ['صف', 'رقم'],
    balance: ['رصيد', 'الرصيد التراكمي']
  },
  fr: {
    name: ['nom', 'personne', 'libellé'],
    amount: ['montant', 'valeur'],
    type: ['type de transaction'],
    txDate: ['date de transaction'],
    notes: ['note', 'commentaire'],
    debit: ['dépense'],
    credit: ['revenu']
  }
}

/** Values recognized when parsing transaction type during import. */
export const TYPE_PARSE_ALIASES = {
  income: [
    'income',
    'in',
    'credit',
    'cr',
    'deposit',
    'receipt',
    '+',
    'revenu',
    'recette',
    'دخل',
    'إيراد',
    'دائن',
    'إيداع'
  ],
  expense: [
    'expense',
    'out',
    'debit',
    'dr',
    'payment',
    'withdrawal',
    '-',
    'dépense',
    'depense',
    'مصروف',
    'مدين',
    'سحب',
    'دفع'
  ]
}

export const REPORT_CSV_FIELDS = ['id', 'name', 'amount', 'type', 'txDate', 'notes']

export function resolveLocale(locale) {
  const base = String(locale ?? DEFAULT_LOCALE).split('-')[0].toLowerCase()
  return SUPPORTED_LOCALES.includes(base) ? base : DEFAULT_LOCALE
}

export function getFieldLabel(locale, fieldKey) {
  const loc = resolveLocale(locale)
  return FIELD_LABELS[loc]?.[fieldKey] ?? FIELD_LABELS.en[fieldKey] ?? fieldKey
}

export function getFieldLabels(locale, fieldKeys) {
  return fieldKeys.map((key) => getFieldLabel(locale, key))
}

export function getTypeLabel(locale, type) {
  return TYPE_LABELS[resolveLocale(locale)]?.[type] ?? type
}

export function normalizeHeader(value) {
  return String(value ?? '')
    .trim()
    .toLowerCase()
    .replace(/[_-]+/g, ' ')
    .replace(/\s+/g, ' ')
}

export function collectFieldAliases(fieldKey, englishAliases = []) {
  const seen = new Set()
  const out = []

  function add(value) {
    const norm = normalizeHeader(value)
    if (!norm || seen.has(norm)) return
    seen.add(norm)
    out.push(value)
  }

  for (const alias of englishAliases) add(alias)

  for (const loc of SUPPORTED_LOCALES) {
    const label = FIELD_LABELS[loc]?.[fieldKey]
    if (label) add(label)
  }

  for (const loc of SUPPORTED_LOCALES) {
    for (const alias of IMPORT_EXTRA_ALIASES[loc]?.[fieldKey] ?? []) {
      add(alias)
    }
  }

  return out
}

export function csvEscape(value) {
  const s = String(value ?? '')
  if (s.includes(',') || s.includes('"') || s.includes('\n')) {
    return `"${s.replace(/"/g, '""')}"`
  }
  return s
}

export function formatCsv(rows, fields, locale) {
  const header = getFieldLabels(locale, fields).map(csvEscape).join(',')
  const lines = rows.map((row) => fields.map((field) => csvEscape(row[field] ?? '')).join(','))
  return `\uFEFF${[header, ...lines].join('\n')}`
}

export function rowsToLocalizedJson(rows, fields, locale, meta = {}) {
  const loc = resolveLocale(locale)
  const labeledRows = rows.map((row) => {
    const out = {}
    for (const field of fields) {
      out[getFieldLabel(loc, field)] = row[field] ?? ''
    }
    return out
  })

  return JSON.stringify(
    {
      exportedAt: new Date().toISOString(),
      locale: loc,
      total: rows.length,
      aggregates: meta.aggregates ?? null,
      filters: meta.filters ?? null,
      sort: meta.sort ?? null,
      rows: labeledRows
    },
    null,
    2
  )
}

function escapeXml(str) {
  return String(str)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
}

function xmlTag(locale, fieldKey) {
  return getFieldLabel(locale, fieldKey)
    .replace(/[^\p{L}\p{N}]+/gu, '_')
    .replace(/^_+|_+$/g, '')
    || fieldKey
}

export function formatTransactionsXml(rows, fields, locale, meta = {}) {
  const loc = resolveLocale(locale)
  const lines = [
    '<?xml version="1.0" encoding="UTF-8"?>',
    '<transactions>',
    `  <exportedAt>${new Date().toISOString()}</exportedAt>`,
    `  <locale>${loc}</locale>`,
    `  <total>${rows.length}</total>`
  ]

  if (meta.aggregates) {
    lines.push('  <aggregates>')
    for (const [key, value] of Object.entries(meta.aggregates)) {
      lines.push(`    <${key}>${escapeXml(value)}</${key}>`)
    }
    lines.push('  </aggregates>')
  }

  if (meta.filters) {
    lines.push('  <filters>')
    for (const chip of meta.filters) {
      lines.push(`    <filter>${escapeXml(chip)}</filter>`)
    }
    lines.push('  </filters>')
  }

  if (meta.sort) {
    lines.push(`  <sort>${escapeXml(meta.sort)}</sort>`)
  }

  lines.push('  <rows>')
  for (const row of rows) {
    lines.push('    <transaction>')
    for (const field of fields) {
      const tag = xmlTag(loc, field)
      lines.push(`      <${tag}>${escapeXml(row[field] ?? '')}</${tag}>`)
    }
    lines.push('    </transaction>')
  }
  lines.push('  </rows>', '</transactions>')
  return lines.join('\n')
}

export function parseTransactionType(value) {
  const v = String(value ?? '').trim().toLowerCase()
  if (!v) return v

  const normalized = normalizeHeader(v)
  if (TYPE_PARSE_ALIASES.income.some((alias) => normalized === normalizeHeader(alias) || normalized.includes(normalizeHeader(alias)))) {
    return 'income'
  }
  if (TYPE_PARSE_ALIASES.expense.some((alias) => normalized === normalizeHeader(alias) || normalized.includes(normalizeHeader(alias)))) {
    return 'expense'
  }
  if (v.includes('income') || v.includes('credit') || v.includes('revenu')) return 'income'
  if (v.includes('expense') || v.includes('debit') || v.includes('dépense') || v.includes('depense')) return 'expense'
  return v
}
