import { PERMISSIONS, roleHasPermission } from '../../shared/permissions.js'
import { MAX_AMOUNT } from '../../shared/amount-limits.js'
import { parseAmount } from '../../shared/parse-amount.js'
import { isValidIsoDate } from '../../shared/date-validation.js'
import { suggestColumnMapping } from '../../shared/import-export-fields.js'
import {
  combineDateParts,
  parseImportDate,
  toIsoDate
} from '../../shared/parse-import-date.js'
import {
  DEFAULT_LOCALE,
  getTypeLabel,
  parseTransactionType,
  resolveLocale
} from '../../shared/export-i18n.js'
import { activeFilterChips, sortSummary } from '../../shared/transaction-filter-summary.js'
import {
  bufferToBase64,
  buildLedgerWorkbook,
  defaultExcelFilename,
  excelMime,
  parseExcelBuffer
} from '../../shared/excel-workbook.js'

export class ImportValidationError extends Error {}
export class ImportExportPermissionError extends Error {}

const OPEN_FILE = 'openFile'

const PREVIEW_LIMIT = 50
const MAX_IMPORT_FILE_BYTES = 25 * 1024 * 1024
const DEFAULT_EXPORT_FIELDS = ['id', 'name', 'amount', 'type', 'txDate', 'notes']

const IMPORT_FILE_TYPES = [
  { name: 'Excel', extensions: ['xlsx', 'xls'] },
  { name: 'CSV', extensions: ['csv'] },
  { name: 'JSON', extensions: ['json'] }
]
const EXPORT_FILE_TYPES = [{ name: 'Excel', extensions: ['xlsx'] }]
const PDF_FILE_TYPES = [{ name: 'PDF', extensions: ['pdf'] }]

export function createImportExportService({ txRepo, auditRepo, usersRepo, platform }) {
  function assertExport(user) {
    if (!roleHasPermission(user.role, PERMISSIONS.REPORTS_EXPORT)) {
      throw new ImportExportPermissionError('You do not have permission to export transactions.')
    }
  }

  function assertImport(user) {
    if (!roleHasPermission(user.role, PERMISSIONS.TRANSACTIONS_CREATE)) {
      throw new ImportExportPermissionError('You do not have permission to import transactions.')
    }
  }

  async function selectImportFile() {
    if (platform.name === 'capacitor') {
      const result = await platform.dialogs.pickImportFile({ filters: IMPORT_FILE_TYPES })
      if (!result?.length) return null
      return parseFile(result[0])
    }

    const result = platform.dialogs.showOpenDialog({
      title: 'Select file to import',
      filters: IMPORT_FILE_TYPES,
      properties: [OPEN_FILE]
    })
    if (!result?.length) return null
    return parseFile(result[0])
  }

  function parseFile(filePath, { includeRows = false } = {}) {
    const ext = platform.fs.extname(filePath).slice(1).toLowerCase()
    const buffer = platform.fs.readFileSync(filePath)
    const size = typeof buffer === 'string' ? buffer.length : buffer?.length ?? 0
    if (size > MAX_IMPORT_FILE_BYTES) {
      throw new ImportValidationError('Import file is too large (maximum 25 MB).')
    }

    let columns = []
    let rows = []

    if (ext === 'json') {
      let data
      try {
        const text = typeof buffer === 'string' ? buffer : buffer.toString('utf8')
        data = JSON.parse(text)
      } catch {
        throw new ImportValidationError('Invalid JSON file. Check the file format and try again.')
      }
      const list = Array.isArray(data) ? data : data.transactions ?? data.rows ?? data.txs ?? []
      if (!Array.isArray(list) || list.length === 0) {
        throw new ImportValidationError('JSON file must contain a non-empty array of transactions.')
      }
      columns = Object.keys(list[0])
      rows = list.map((item) => columns.map((col) => item[col] ?? ''))
    } else if (ext === 'csv') {
      const text = typeof buffer === 'string' ? buffer : buffer.toString('utf8')
      const parsed = parseCsv(text)
      columns = parsed.columns
      rows = parsed.rows
    } else if (ext === 'xlsx' || ext === 'xls') {
      try {
        const parsed = parseExcelBuffer(buffer)
        columns = parsed.columns
        rows = parsed.rows
      } catch (err) {
        throw new ImportValidationError(err?.message || 'Could not read Excel file.')
      }
    } else {
      throw new ImportValidationError('Unsupported file format. Use Excel (.xlsx/.xls), CSV, or JSON.')
    }

    if (columns.length === 0) throw new ImportValidationError('No columns found in file.')

    const meta = {
      filePath,
      fileName: platform.fs.basename(filePath),
      format: ext,
      columns,
      totalRows: rows.length,
      sampleRows: rows.slice(0, 5),
      suggestedMapping: suggestColumnMapping(columns)
    }
    if (includeRows) meta.rows = rows
    return meta
  }

  function mapAndValidateRows(rawRows, mapping = {}, options = {}) {
    if (!Array.isArray(rawRows)) {
      throw new ImportValidationError('Could not read rows from file.')
    }
    const rows = []
    let validCount = 0
    let errorCount = 0
    let warningCount = 0
    let duplicateCount = 0

    for (let i = 0; i < rawRows.length; i++) {
      const raw = rawRows[i]
      const rowNum = i + 2
      const errors = []
      const warnings = []
      let data = {}

      try {
        data = resolveMappedRow(raw, mapping, options, options.decimalSeparator)
      } catch (err) {
        errors.push(err.message)
      }

      if (errors.length === 0) {
        errors.push(...validateTransactionData(data))
      }

      let status = 'valid'
      if (errors.length > 0) {
        status = 'error'
        errorCount++
      } else if (txRepo.findMatching(data)) {
        status = 'duplicate'
        duplicateCount++
        warnings.push('Duplicate of existing transaction.')
        if (!options.importDuplicates) warningCount++
      } else {
        validCount++
      }

      rows.push({
        rowNumber: rowNum,
        status,
        data,
        errors,
        warnings,
        source: Object.fromEntries(
          Object.entries(mapping).map(([field, colIdx]) => [field, raw[colIdx] ?? ''])
        )
      })
    }

    return {
      rows,
      validCount,
      errorCount,
      warningCount,
      duplicateCount,
      summary: {
        total: rawRows.length,
        valid: validCount,
        errors: errorCount,
        duplicates: duplicateCount,
        warnings: warningCount
      }
    }
  }

  function previewImport(user, { filePath, mapping, options = {} }) {
    assertImport(user)
    const parsed = parseFile(filePath, { includeRows: true })
    const result = mapAndValidateRows(parsed.rows, mapping, options)
    return {
      fileName: parsed.fileName,
      totalRows: parsed.totalRows,
      previewRows: result.rows.slice(0, PREVIEW_LIMIT),
      validCount: result.validCount,
      errorCount: result.errorCount,
      warningCount: result.warningCount,
      duplicateCount: result.duplicateCount,
      summary: result.summary
    }
  }

  function commitImport(user, { filePath, mapping, options = {} }) {
    assertImport(user)
    const parsed = parseFile(filePath, { includeRows: true })
    const result = mapAndValidateRows(parsed.rows, mapping, options)

    const toInsert = result.rows.filter(
      (r) => r.status === 'valid' || (r.status === 'duplicate' && options.importDuplicates)
    )
    const inserted = txRepo.insertMany(toInsert.map((r) => ({ ...r.data, createdBy: user.id })))

    auditRepo.record({
      userId: user.id,
      action: 'transactions_imported',
      entityType: 'transaction',
      entityId: null,
      newValue: {
        fileName: parsed.fileName,
        imported: inserted.length,
        skipped: result.rows.length - inserted.length,
        options
      }
    })

    return {
      imported: inserted.length,
      skipped: result.rows.length - inserted.length,
      errors: result.errorCount,
      duplicates: result.duplicateCount
    }
  }

  async function previewExport(user, { filters = {}, fields = DEFAULT_EXPORT_FIELDS, format: _fmt = 'xlsx', limit = PREVIEW_LIMIT, locale = DEFAULT_LOCALE }) {
    assertExport(user)
    const { rows, aggregates, total } = txRepo.searchAll(filters)
    const userMap = buildUserMap(usersRepo)
    const exportRows = buildExportRows(rows, fields, userMap, locale)
    const meta = buildExportMeta(filters, aggregates, locale)
    const content = await generateExcelBuffer(exportRows, fields, { ...meta, total }, locale)
    return {
      total,
      previewCount: Math.min(limit, exportRows.length),
      preview: exportRows.slice(0, limit),
      fields,
      format: 'xlsx',
      aggregates,
      estimatedSize: content.length,
      contentSample: `Excel workbook · ${total} rows · ${fields.length} columns`
    }
  }

  async function exportTransactions(user, { filters = {}, fields = DEFAULT_EXPORT_FIELDS, format: _fmt = 'xlsx', useSaveDialog = false, locale = DEFAULT_LOCALE }) {
    assertExport(user)
    const { rows, aggregates, total } = txRepo.searchAll(filters)
    const userMap = buildUserMap(usersRepo)
    const exportRows = buildExportRows(rows, fields, userMap, locale)
    const meta = buildExportMeta(filters, aggregates, locale)
    const content = await generateExcelBuffer(exportRows, fields, { ...meta, total }, locale)
    const filename = defaultExcelFilename('transactions')

    if (useSaveDialog && platform.name === 'electron') {
      const savePath = platform.dialogs.showSaveDialog({
        title: 'Export transactions',
        defaultPath: filename,
        filters: EXPORT_FILE_TYPES
      })
      if (!savePath) return null
      platform.fs.writeFileSync(savePath, content)
      return { savedPath: savePath, total, format: 'xlsx', filename }
    }

    return {
      content: bufferToBase64(content),
      mime: excelMime(),
      ext: 'xlsx',
      total,
      encoding: 'base64',
      filename,
      format: 'xlsx'
    }
  }

  function preparePrintData(user, { filters = {}, fields = DEFAULT_EXPORT_FIELDS, locale = DEFAULT_LOCALE }) {
    assertExport(user)
    const { rows, aggregates, total } = txRepo.searchAll(filters)
    const userMap = buildUserMap(usersRepo)
    const loc = resolveLocale(locale)
    const exportRows = buildExportRows(rows, fields, userMap, loc)
    return {
      rows: exportRows,
      aggregates,
      total,
      fields,
      locale: loc,
      filterChips: activeFilterChips(filters, createFilterTranslator(loc)),
      sort: sortSummary(filters, createFilterTranslator(loc))
    }
  }

  async function exportPdf(user, { html, landscape = false, filename, useSaveDialog = true }) {
    assertExport(user)
    if (!html) throw new ImportValidationError('PDF content is missing.')

    const pdfName = filename || `ledger-report-${toIsoDate(new Date())}.pdf`

    if (!platform.pdf?.printToPdf) {
      return {
        unsupported: true,
        filename: pdfName,
        landscape: Boolean(landscape)
      }
    }

    const pdfBuffer = await platform.pdf.printToPdf(html, { landscape: Boolean(landscape) })

    if (useSaveDialog && platform.name === 'electron') {
      const savePath = platform.dialogs.showSaveDialog({
        title: 'Save PDF',
        defaultPath: pdfName,
        filters: PDF_FILE_TYPES
      })
      if (!savePath) return null
      platform.fs.writeFileSync(savePath, pdfBuffer)
      return { savedPath: savePath, filename: pdfName, format: 'pdf' }
    }

    return {
      content: bufferToBase64(pdfBuffer),
      mime: 'application/pdf',
      ext: 'pdf',
      encoding: 'base64',
      filename: pdfName,
      format: 'pdf'
    }
  }

  return {
    selectImportFile,
    previewImport,
    commitImport,
    previewExport,
    exportTransactions,
    preparePrintData,
    exportPdf
  }
}

async function generateExcelBuffer(rows, fields, meta = {}, locale = DEFAULT_LOCALE) {
  return buildLedgerWorkbook({
    title: 'Ledger Transactions Export',
    sheetTitle: 'Transactions',
    rows,
    fields,
    locale,
    aggregates: meta.aggregates ?? null,
    filters: meta.filters ?? null,
    sort: meta.sort ?? null,
    extraMeta: meta.total != null ? [['Matched rows', meta.total]] : []
  })
}

function parseCsv(text) {
  const lines = []
  let current = ''
  let row = []
  let inQuotes = false

  for (let i = 0; i < text.length; i++) {
    const ch = text[i]
    const next = text[i + 1]

    if (inQuotes) {
      if (ch === '"' && next === '"') {
        current += '"'
        i++
      } else if (ch === '"') {
        inQuotes = false
      } else {
        current += ch
      }
    } else if (ch === '"') {
      inQuotes = true
    } else if (ch === ',') {
      row.push(current)
      current = ''
    } else if (ch === '\n' || (ch === '\r' && next === '\n')) {
      row.push(current)
      if (row.some((c) => String(c).trim() !== '')) lines.push(row)
      row = []
      current = ''
      if (ch === '\r') i++
    } else {
      current += ch
    }
  }
  if (current.length > 0 || row.length > 0) {
    row.push(current)
    if (row.some((c) => String(c).trim() !== '')) lines.push(row)
  }

  if (lines.length === 0) return { columns: [], rows: [] }
  return { columns: lines[0], rows: lines.slice(1) }
}

function resolveMappedRow(raw, mapping, options = {}, decimalSeparator) {
  const get = (key) => {
    const idx = mapping[key]
    if (idx === undefined || idx === null || idx === '') return undefined
    return raw[idx] ?? ''
  }

  let name = get('name')
  let amount = get('amount')
  let type = get('type')
  let txDate = get('txDate')
  let notes = get('notes') ?? ''
  let colorLabel = get('colorLabel') || null

  const signed = get('signedAmount')
  const debit = get('debit')
  const credit = get('credit')
  const typeLabel = get('typeLabel')
  const year = get('year')
  const month = get('month')
  const day = get('day')

  if (signed !== undefined && signed !== '') {
    const num = parseAmount(signed, { decimalSeparator })
    if (num < 0) {
      type = type || 'expense'
      amount = Math.abs(num)
    } else if (num > 0) {
      type = type || 'income'
      amount = num
    }
  }

  if (debit !== undefined && debit !== '' && parseAmount(debit, { decimalSeparator }) > 0) {
    type = type || 'expense'
    amount = amount ?? parseAmount(debit, { decimalSeparator })
  }
  if (credit !== undefined && credit !== '' && parseAmount(credit, { decimalSeparator }) > 0) {
    type = type || 'income'
    amount = amount ?? parseAmount(credit, { decimalSeparator })
  }

  if (typeLabel !== undefined && typeLabel !== '' && !type) {
    type = parseType(typeLabel)
  }

  if (!txDate && (year || month || day)) {
    txDate = combineDateParts(year, month, day)
  }

  if (amount !== undefined && amount !== '') amount = parseAmount(amount, { decimalSeparator })
  if (type !== undefined && type !== '') type = parseType(type)
  if (txDate !== undefined && txDate !== '') {
    txDate = parseImportDate(txDate, {
      dateOrder: options.dateOrder,
      locale: options.locale
    })
  }
  if (name !== undefined) name = String(name).trim()
  if (notes !== undefined) notes = String(notes).trim()
  if (colorLabel) colorLabel = String(colorLabel).trim() || null

  return { name, amount, type, txDate, notes, colorLabel }
}

function validateTransactionData(data) {
  const errors = []
  if (!data.name?.trim()) errors.push('Name is required.')
  if (typeof data.amount !== 'number' || Number.isNaN(data.amount)) {
    errors.push('Invalid amount format.')
  } else if (data.amount < 0) {
    errors.push('Amount cannot be negative.')
  } else if (data.amount > MAX_AMOUNT) {
    errors.push('Amount exceeds the maximum allowed value.')
  }
  if (!['income', 'expense'].includes(data.type)) {
    errors.push("Type must be 'income' or 'expense'.")
  }
  if (!isValidIsoDate(data.txDate)) {
    errors.push('A valid date is required.')
  }
  return errors
}

function parseType(value) {
  return parseTransactionType(value)
}

function buildUserMap(usersRepo) {
  const map = new Map()
  if (!usersRepo?.listAll) return map
  for (const u of usersRepo.listAll()) {
    map.set(u.id, u.full_name || u.username)
  }
  return map
}

function buildExportRows(rows, fields, userMap, locale = DEFAULT_LOCALE) {
  const loc = resolveLocale(locale)
  let runningBalance = 0
  return rows.map((tx, index) => {
    const row = {}
    const signed = tx.type === 'income' ? tx.amount : -tx.amount
    runningBalance += signed

    for (const field of fields) {
      switch (field) {
        case 'id':
          row.id = tx.id
          break
        case 'name':
          row.name = tx.name
          break
        case 'amount':
          row.amount = tx.amount
          break
        case 'type':
          row.type = getTypeLabel(loc, tx.type)
          break
        case 'txDate':
          row.txDate = tx.tx_date
          break
        case 'notes':
          row.notes = tx.notes ?? ''
          break
        case 'colorLabel':
          row.colorLabel = tx.color_label ?? ''
          break
        case 'createdBy':
          row.createdBy = userMap.get(tx.created_by) ?? tx.created_by ?? ''
          break
        case 'createdAt':
          row.createdAt = tx.created_at ?? ''
          break
        case 'updatedAt':
          row.updatedAt = tx.updated_at ?? ''
          break
        case 'signedAmount':
          row.signedAmount = signed
          break
        case 'debit':
          row.debit = tx.type === 'expense' ? tx.amount : ''
          break
        case 'credit':
          row.credit = tx.type === 'income' ? tx.amount : ''
          break
        case 'typeLabel':
          row.typeLabel = getTypeLabel(loc, tx.type)
          break
        case 'year':
          row.year = tx.tx_date ? tx.tx_date.slice(0, 4) : ''
          break
        case 'month':
          row.month = tx.tx_date ? tx.tx_date.slice(5, 7) : ''
          break
        case 'day':
          row.day = tx.tx_date ? tx.tx_date.slice(8, 10) : ''
          break
        case 'rowNumber':
          row.rowNumber = index + 1
          break
        case 'balance':
          row.balance = runningBalance
          break
        default:
          break
      }
    }
    return row
  })
}

function buildExportMeta(filters, aggregates, locale) {
  const t = createFilterTranslator(resolveLocale(locale))
  return {
    aggregates,
    filters: activeFilterChips(filters, t),
    sort: sortSummary(filters, t)
  }
}

function createFilterTranslator(locale) {
  const loc = resolveLocale(locale)
  const labels = {
    en: {
      'filters.search': 'Search',
      'filters.txId': 'Transaction ID',
      'filters.type': 'Type',
      'transactions.typeIncome': 'Income',
      'transactions.typeExpense': 'Expense',
      'filters.colorLabel': 'Color tag',
      'filters.person': 'Person',
      'filters.datePreset': 'Date',
      'filters.today': 'Today',
      'filters.yesterday': 'Yesterday',
      'filters.thisWeek': 'This week',
      'filters.lastWeek': 'Last week',
      'filters.thisMonth': 'This month',
      'filters.lastMonth': 'Last month',
      'filters.thisQuarter': 'This quarter',
      'filters.lastQuarter': 'Last quarter',
      'filters.thisYear': 'This year',
      'filters.lastYear': 'Last year',
      'filters.custom': 'Custom range',
      'filters.name': 'Name',
      'filters.startsWith': 'starts with',
      'filters.endsWith': 'ends with',
      'filters.exact': 'exactly',
      'filters.contains': 'contains',
      'filters.notesKeyword': 'Notes',
      'filters.matchAny': 'any word',
      'filters.matchAll': 'all words',
      'filters.amount': 'Amount',
      'filters.eq': 'equals',
      'filters.gt': 'greater than',
      'filters.gte': 'at least',
      'filters.lt': 'less than',
      'filters.lte': 'at most',
      'filters.sortDate': 'Date',
      'filters.sortAmount': 'Amount',
      'filters.sortName': 'Name',
      'filters.sortId': 'ID',
      'filters.sortCreated': 'Created',
      'filters.ascending': 'ascending',
      'filters.descending': 'descending'
    },
    ar: {
      'filters.search': 'بحث',
      'filters.txId': 'رقم المعاملة',
      'filters.type': 'النوع',
      'transactions.typeIncome': 'دخل',
      'transactions.typeExpense': 'مصروف',
      'filters.colorLabel': 'لون التصنيف',
      'filters.person': 'الشخص',
      'filters.datePreset': 'التاريخ',
      'filters.today': 'اليوم',
      'filters.yesterday': 'أمس',
      'filters.thisWeek': 'هذا الأسبوع',
      'filters.lastWeek': 'الأسبوع الماضي',
      'filters.thisMonth': 'هذا الشهر',
      'filters.lastMonth': 'الشهر الماضي',
      'filters.thisQuarter': 'هذا الربع',
      'filters.lastQuarter': 'الربع الماضي',
      'filters.thisYear': 'هذا العام',
      'filters.lastYear': 'العام الماضي',
      'filters.custom': 'نطاق مخصص',
      'filters.name': 'الاسم',
      'filters.startsWith': 'يبدأ بـ',
      'filters.endsWith': 'ينتهي بـ',
      'filters.exact': 'مطابق',
      'filters.contains': 'يحتوي',
      'filters.notesKeyword': 'ملاحظات',
      'filters.matchAny': 'أي كلمة',
      'filters.matchAll': 'كل الكلمات',
      'filters.amount': 'المبلغ',
      'filters.eq': 'يساوي',
      'filters.gt': 'أكبر من',
      'filters.gte': 'على الأقل',
      'filters.lt': 'أقل من',
      'filters.lte': 'على الأكثر',
      'filters.sortDate': 'التاريخ',
      'filters.sortAmount': 'المبلغ',
      'filters.sortName': 'الاسم',
      'filters.sortId': 'المعرف',
      'filters.sortCreated': 'تاريخ الإنشاء',
      'filters.ascending': 'تصاعدي',
      'filters.descending': 'تنازلي'
    },
    fr: {
      'filters.search': 'Recherche',
      'filters.txId': 'N° transaction',
      'filters.type': 'Type',
      'transactions.typeIncome': 'Revenu',
      'transactions.typeExpense': 'Dépense',
      'filters.colorLabel': 'Couleur',
      'filters.person': 'Personne',
      'filters.datePreset': 'Date',
      'filters.today': "Aujourd'hui",
      'filters.yesterday': 'Hier',
      'filters.thisWeek': 'Cette semaine',
      'filters.lastWeek': 'Semaine dernière',
      'filters.thisMonth': 'Ce mois',
      'filters.lastMonth': 'Mois dernier',
      'filters.thisQuarter': 'Ce trimestre',
      'filters.lastQuarter': 'Trimestre dernier',
      'filters.thisYear': 'Cette année',
      'filters.lastYear': 'Année dernière',
      'filters.custom': 'Période personnalisée',
      'filters.name': 'Nom',
      'filters.startsWith': 'commence par',
      'filters.endsWith': 'se termine par',
      'filters.exact': 'exactement',
      'filters.contains': 'contient',
      'filters.notesKeyword': 'Notes',
      'filters.matchAny': 'un mot',
      'filters.matchAll': 'tous les mots',
      'filters.amount': 'Montant',
      'filters.eq': 'égal à',
      'filters.gt': 'supérieur à',
      'filters.gte': 'au moins',
      'filters.lt': 'inférieur à',
      'filters.lte': 'au plus',
      'filters.sortDate': 'Date',
      'filters.sortAmount': 'Montant',
      'filters.sortName': 'Nom',
      'filters.sortId': 'ID',
      'filters.sortCreated': 'Création',
      'filters.ascending': 'croissant',
      'filters.descending': 'décroissant'
    }
  }

  const dict = labels[loc] ?? labels.en
  return (key) => dict[key] ?? labels.en[key] ?? key
}
