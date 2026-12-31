import ExcelJS from 'exceljs'
import * as XLSX from '@e965/xlsx'
import { getFieldLabel, getFieldLabels, resolveLocale } from './export-i18n.js'
import { toIsoDate } from './parse-import-date.js'
import {
  COL_WIDTHS,
  LEDGER_EXCEL_THEME as T,
  MONEY_FIELDS,
  NUMERIC_FIELDS,
  TEMPLATE_META,
  fillSolid,
  font,
  templateCopy,
  thinBorder
} from './excel-template.js'

const EXCEL_MIME = 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'
const MONEY_FORMAT = '#,##0.00'
const INT_FORMAT = '0'

export function excelMime() {
  return EXCEL_MIME
}

export function bufferToBase64(buffer) {
  if (typeof Buffer !== 'undefined' && Buffer.isBuffer(buffer)) {
    return buffer.toString('base64')
  }
  const bytes = buffer instanceof Uint8Array ? buffer : new Uint8Array(buffer)
  let binary = ''
  const chunk = 0x8000
  for (let i = 0; i < bytes.length; i += chunk) {
    binary += String.fromCharCode(...bytes.subarray(i, i + chunk))
  }
  return btoa(binary)
}

export function base64ToUint8(base64) {
  if (typeof Buffer !== 'undefined') {
    return new Uint8Array(Buffer.from(base64, 'base64'))
  }
  const binary = atob(base64)
  const bytes = new Uint8Array(binary.length)
  for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i)
  return bytes
}

function sheetName(name) {
  return String(name ?? 'Sheet')
    .replace(/[\\/?*[\]]/g, ' ')
    .slice(0, 31) || 'Sheet'
}

function cellValue(value) {
  if (value === null || value === undefined) return ''
  if (value instanceof Date) return value
  if (typeof value === 'number' && Number.isFinite(value)) return value
  return value
}

function styleTitleBand(ws, rowNumber, lastCol = 6) {
  ws.mergeCells(rowNumber, 1, rowNumber, lastCol)
  const cell = ws.getCell(rowNumber, 1)
  cell.fill = fillSolid(T.ink)
  cell.font = font({ size: 20, bold: true, color: T.brass })
  cell.alignment = { vertical: 'middle', horizontal: 'left', indent: 1 }
  ws.getRow(rowNumber).height = 36
}

function styleSubtitleBand(ws, rowNumber, lastCol = 6) {
  ws.mergeCells(rowNumber, 1, rowNumber, lastCol)
  const cell = ws.getCell(rowNumber, 1)
  cell.fill = fillSolid(T.ink)
  cell.font = font({ size: 11, color: T.surface })
  cell.alignment = { vertical: 'middle', horizontal: 'left', indent: 1 }
  ws.getRow(rowNumber).height = 20
}

function styleSectionHeader(ws, rowNumber, lastCol = 6) {
  ws.mergeCells(rowNumber, 1, rowNumber, lastCol)
  const cell = ws.getCell(rowNumber, 1)
  cell.fill = fillSolid(T.brass)
  cell.font = font({ size: 11, bold: true, color: T.ink })
  cell.alignment = { vertical: 'middle', horizontal: 'left', indent: 1 }
  ws.getRow(rowNumber).height = 22
}

function styleKeyValue(ws, rowNumber, label, value, { emphasize = false, valueColor = T.ink } = {}) {
  const labelCell = ws.getCell(rowNumber, 1)
  const valueCell = ws.getCell(rowNumber, 2)
  labelCell.value = label
  valueCell.value = value
  labelCell.font = font({ size: 10, bold: true, color: T.slate })
  valueCell.font = font({ size: 11, bold: emphasize, color: valueColor })
  labelCell.fill = fillSolid(T.surface)
  valueCell.fill = fillSolid(T.paper)
  labelCell.border = thinBorder()
  valueCell.border = thinBorder()
  labelCell.alignment = { vertical: 'middle', horizontal: 'left', indent: 1 }
  valueCell.alignment = { vertical: 'middle', horizontal: 'left', indent: 1 }
  ws.getRow(rowNumber).height = 20
}

function styleMetricCard(ws, rowNumber, col, label, value, accent) {
  const labelCell = ws.getCell(rowNumber, col)
  const valueCell = ws.getCell(rowNumber + 1, col)
  labelCell.value = label
  valueCell.value = value
  labelCell.fill = fillSolid(T.surface)
  valueCell.fill = fillSolid(T.paper)
  labelCell.font = font({ size: 9, bold: true, color: T.slate })
  valueCell.font = font({ size: 14, bold: true, color: accent })
  labelCell.border = thinBorder()
  valueCell.border = thinBorder()
  labelCell.alignment = { horizontal: 'center', vertical: 'middle' }
  valueCell.alignment = { horizontal: 'center', vertical: 'middle' }
  if (typeof value === 'number') valueCell.numFmt = MONEY_FORMAT
  ws.getRow(rowNumber).height = 18
  ws.getRow(rowNumber + 1).height = 26
}

function aggregateEntries(aggregates) {
  if (!aggregates || typeof aggregates !== 'object') return []
  const preferred = [
    ['count', 'Count'],
    ['totalIncome', 'Income'],
    ['income', 'Income'],
    ['totalExpense', 'Expense'],
    ['expense', 'Expense'],
    ['balance', 'Balance'],
    ['totalAmount', 'Total amount'],
    ['avgAmount', 'Average'],
    ['minAmount', 'Min'],
    ['maxAmount', 'Max'],
    ['netBalance', 'Net balance']
  ]
  const seen = new Set()
  const out = []
  for (const [key, label] of preferred) {
    if (aggregates[key] === undefined || aggregates[key] === null) continue
    if (seen.has(label)) continue
    seen.add(label)
    out.push([label, aggregates[key], key])
  }
  for (const [key, value] of Object.entries(aggregates)) {
    if (preferred.some(([k]) => k === key)) continue
    out.push([key, value, key])
  }
  return out
}

function accentForMetric(key, value) {
  if (key === 'totalIncome' || key === 'income') return T.green
  if (key === 'totalExpense' || key === 'expense') return T.crimson
  if (key === 'balance' || key === 'netBalance') {
    return typeof value === 'number' && value < 0 ? T.crimson : T.green
  }
  return T.ink
}

/**
 * Build a coordinated multi-sheet Ledger workbook (async).
 * Sheets: Summary (branded cover) · Data · Guide
 * Includes APP_VERSION and ANDROID_VERSION_CODE from source.
 */
export async function buildLedgerWorkbook({
  title = 'Ledger Export',
  sheetTitle = 'Transactions',
  rows = [],
  fields = [],
  locale = 'en',
  aggregates = null,
  filters = null,
  sort = null,
  extraMeta = []
} = {}) {
  const loc = resolveLocale(locale)
  const copy = templateCopy(loc)
  const exportedAt = new Date().toISOString()
  const dataSheetName = sheetName(sheetTitle)
  const headers = getFieldLabels(loc, fields)

  const workbook = new ExcelJS.Workbook()
  workbook.creator = TEMPLATE_META.creator
  workbook.lastModifiedBy = TEMPLATE_META.creator
  workbook.created = new Date()
  workbook.modified = new Date()
  workbook.company = TEMPLATE_META.company
  workbook.title = title
  workbook.subject = `${title} · v${TEMPLATE_META.appVersion}`
  workbook.keywords = TEMPLATE_META.keywords
  workbook.description = `${title} | Ledger ${TEMPLATE_META.appVersion} | ANDROID_VERSION_CODE ${TEMPLATE_META.androidVersionCode}`
  workbook.properties = {
    title,
    subject: workbook.subject,
    keywords: TEMPLATE_META.keywords,
    category: 'Finance',
    description: workbook.description
  }

  // ── Summary / cover ─────────────────────────────────────────────
  const summary = workbook.addWorksheet(sheetName(copy.summarySheet), {
    properties: { tabColor: { argb: `FF${T.brass}` } },
    views: [{ showGridLines: false }]
  })
  summary.columns = [
    { width: 28 },
    { width: 42 },
    { width: 16 },
    { width: 16 },
    { width: 16 },
    { width: 16 }
  ]

  let r = 1
  summary.getCell(r, 1).value = copy.coverTitle
  styleTitleBand(summary, r)
  r += 1
  summary.getCell(r, 1).value = `${copy.coverSubtitle} · ${title}`
  styleSubtitleBand(summary, r)
  r += 2

  summary.getCell(r, 1).value = copy.sectionDocument
  styleSectionHeader(summary, r)
  r += 1
  styleKeyValue(summary, r, copy.labelExportedAt, exportedAt); r += 1
  styleKeyValue(summary, r, copy.labelLocale, loc); r += 1
  styleKeyValue(summary, r, copy.labelRowCount, rows.length, { emphasize: true }); r += 1
  styleKeyValue(summary, r, copy.labelSheet, dataSheetName); r += 1
  r += 1

  summary.getCell(r, 1).value = copy.sectionVersion
  styleSectionHeader(summary, r)
  r += 1
  styleKeyValue(summary, r, copy.labelAppVersion, TEMPLATE_META.appVersion, {
    emphasize: true,
    valueColor: T.brassDark
  })
  r += 1
  styleKeyValue(summary, r, copy.labelAndroidCode, TEMPLATE_META.androidVersionCode, {
    emphasize: true,
    valueColor: T.brassDark
  })
  r += 1
  // Keep raw constant name visible for release/traceability
  summary.getCell(r, 1).value = 'Source'
  summary.getCell(r, 2).value = `src/shared/app-version.js → APP_VERSION / ANDROID_VERSION_CODE`
  summary.getCell(r, 1).font = font({ size: 9, color: T.slate })
  summary.getCell(r, 2).font = font({ size: 9, color: T.slate })
  r += 2

  const metrics = aggregateEntries(aggregates)
  if (metrics.length) {
    summary.getCell(r, 1).value = copy.sectionTotals
    styleSectionHeader(summary, r)
    r += 1
    const metricRow = r
    metrics.slice(0, 6).forEach((entry, index) => {
      const [label, value, key] = entry
      styleMetricCard(summary, metricRow, index + 1, label, value, accentForMetric(key, value))
    })
    r += 3
  }

  summary.getCell(r, 1).value = copy.sectionFilters
  styleSectionHeader(summary, r)
  r += 1
  if (Array.isArray(filters) && filters.length > 0) {
    for (const chip of filters) {
      styleKeyValue(summary, r, '•', String(chip))
      r += 1
    }
  } else {
    styleKeyValue(summary, r, '•', copy.labelNoFilters)
    r += 1
  }
  r += 1

  if (sort) {
    summary.getCell(r, 1).value = copy.sectionSort
    styleSectionHeader(summary, r)
    r += 1
    styleKeyValue(summary, r, copy.sectionSort, String(sort))
    r += 2
  }

  if (extraMeta?.length) {
    summary.getCell(r, 1).value = copy.sectionNotes
    styleSectionHeader(summary, r)
    r += 1
    for (const row of extraMeta) {
      if (Array.isArray(row)) {
        styleKeyValue(summary, r, String(row[0] ?? ''), row[1] ?? '')
      } else {
        styleKeyValue(summary, r, '•', String(row))
      }
      r += 1
    }
    r += 1
  }

  summary.getCell(r, 1).value = copy.footer
  summary.mergeCells(r, 1, r, 6)
  summary.getCell(r, 1).font = font({ size: 9, italic: true, color: T.slate })
  summary.getCell(r, 1).alignment = { horizontal: 'left', indent: 1 }

  // ── Data sheet ──────────────────────────────────────────────────
  const data = workbook.addWorksheet(dataSheetName, {
    properties: { tabColor: { argb: `FF${T.green}` } },
    views: [{ state: 'frozen', ySplit: 1, activeCell: 'A2', showGridLines: true }]
  })

  data.columns = fields.map((field) => ({
    header: getFieldLabel(loc, field),
    key: field,
    width: COL_WIDTHS[field] ?? 16
  }))

  // Re-style header after columns assignment
  const headerRow = data.getRow(1)
  headerRow.height = 24
  fields.forEach((field, index) => {
    const cell = headerRow.getCell(index + 1)
    cell.value = headers[index]
    cell.fill = fillSolid(T.brass)
    cell.font = font({ size: 10, bold: true, color: T.ink })
    cell.border = thinBorder(T.brassDark)
    cell.alignment = {
      vertical: 'middle',
      horizontal: MONEY_FIELDS.has(field) || NUMERIC_FIELDS.has(field) ? 'right' : 'left',
      wrapText: true
    }
  })

  rows.forEach((row, rowIndex) => {
    const excelRow = data.addRow(fields.map((field) => cellValue(row[field])))
    excelRow.height = 18
    fields.forEach((field, colIndex) => {
      const cell = excelRow.getCell(colIndex + 1)
      const alt = rowIndex % 2 === 1
      cell.fill = fillSolid(alt ? T.rowAlt : T.paper)
      cell.border = thinBorder()
      cell.font = font({ size: 10 })
      cell.alignment = {
        vertical: 'middle',
        horizontal: MONEY_FIELDS.has(field) || NUMERIC_FIELDS.has(field) ? 'right' : 'left',
        wrapText: field === 'notes'
      }
      if (MONEY_FIELDS.has(field) && typeof cell.value === 'number') {
        cell.numFmt = MONEY_FORMAT
        if (field === 'signedAmount' || field === 'balance' || field === 'netBalance') {
          cell.font = font({
            size: 10,
            bold: true,
            color: cell.value < 0 ? T.crimson : T.green
          })
        }
      } else if (NUMERIC_FIELDS.has(field) && typeof cell.value === 'number') {
        cell.numFmt = INT_FORMAT
      }
      if (field === 'type' || field === 'typeLabel') {
        const text = String(cell.value ?? '').toLowerCase()
        if (text.includes('income') || text.includes('revenu') || text.includes('دخل')) {
          cell.font = font({ size: 10, bold: true, color: T.green })
        } else if (text.includes('expense') || text.includes('dépense') || text.includes('مصروف')) {
          cell.font = font({ size: 10, bold: true, color: T.crimson })
        }
      }
    })
  })

  if (fields.length > 0) {
    data.autoFilter = {
      from: { row: 1, column: 1 },
      to: { row: Math.max(1, rows.length + 1), column: fields.length }
    }
  }

  // Totals row
  if (rows.length > 0 && aggregates) {
    const totalRow = data.addRow([])
    totalRow.height = 22
    fields.forEach((field, colIndex) => {
      const cell = totalRow.getCell(colIndex + 1)
      cell.fill = fillSolid(T.surfaceRaised)
      cell.border = thinBorder(T.brassDark)
      cell.font = font({ size: 10, bold: true })
      if (colIndex === 0) {
        cell.value = 'TOTAL'
      } else if (field === 'amount' && aggregates.totalAmount != null) {
        cell.value = aggregates.totalAmount
        cell.numFmt = MONEY_FORMAT
      } else if ((field === 'balance' || field === 'signedAmount') && aggregates.balance != null) {
        cell.value = aggregates.balance
        cell.numFmt = MONEY_FORMAT
        cell.font = font({
          size: 10,
          bold: true,
          color: aggregates.balance < 0 ? T.crimson : T.green
        })
      } else if (field === 'income' && (aggregates.income ?? aggregates.totalIncome) != null) {
        cell.value = aggregates.income ?? aggregates.totalIncome
        cell.numFmt = MONEY_FORMAT
        cell.font = font({ size: 10, bold: true, color: T.green })
      } else if (field === 'expense' && (aggregates.expense ?? aggregates.totalExpense) != null) {
        cell.value = aggregates.expense ?? aggregates.totalExpense
        cell.numFmt = MONEY_FORMAT
        cell.font = font({ size: 10, bold: true, color: T.crimson })
      } else if (field === 'netBalance' && (aggregates.netBalance ?? aggregates.balance) != null) {
        cell.value = aggregates.netBalance ?? aggregates.balance
        cell.numFmt = MONEY_FORMAT
      }
    })
  }

  // ── Guide sheet ─────────────────────────────────────────────────
  const guide = workbook.addWorksheet(sheetName(copy.guideSheet), {
    properties: { tabColor: { argb: `FF${T.slate}` } },
    views: [{ showGridLines: false }]
  })
  guide.columns = [{ width: 22 }, { width: 48 }, { width: 28 }]
  guide.getCell(1, 1).value = copy.coverTitle
  styleTitleBand(guide, 1, 3)
  guide.getCell(2, 1).value = copy.guideIntro
  styleSubtitleBand(guide, 2, 3)

  guide.getCell(4, 1).value = copy.guideColumns
  styleSectionHeader(guide, 4, 3)
  guide.getCell(5, 1).value = 'Key'
  guide.getCell(5, 2).value = 'Label'
  guide.getCell(5, 3).value = 'Type'
  ;[1, 2, 3].forEach((c) => {
    const cell = guide.getCell(5, c)
    cell.fill = fillSolid(T.surfaceRaised)
    cell.font = font({ size: 10, bold: true })
    cell.border = thinBorder()
  })

  fields.forEach((field, index) => {
    const row = 6 + index
    guide.getCell(row, 1).value = field
    guide.getCell(row, 2).value = getFieldLabel(loc, field)
    guide.getCell(row, 3).value = MONEY_FIELDS.has(field)
      ? 'money'
      : NUMERIC_FIELDS.has(field)
        ? 'number'
        : 'text'
    ;[1, 2, 3].forEach((c) => {
      const cell = guide.getCell(row, c)
      cell.fill = fillSolid(index % 2 ? T.rowAlt : T.paper)
      cell.border = thinBorder()
      cell.font = font({ size: 10 })
    })
  })

  const tipStart = 7 + fields.length
  ;[copy.guideTip1, copy.guideTip2, copy.guideTip3].forEach((tip, i) => {
    const row = tipStart + i
    guide.mergeCells(row, 1, row, 3)
    guide.getCell(row, 1).value = `▸ ${tip}`
    guide.getCell(row, 1).font = font({ size: 10, color: T.slate })
  })

  const versionRow = tipStart + 4
  guide.mergeCells(versionRow, 1, versionRow, 3)
  guide.getCell(versionRow, 1).value =
    `${copy.labelAppVersion} ${TEMPLATE_META.appVersion}  ·  ${copy.labelAndroidCode} ${TEMPLATE_META.androidVersionCode}`
  guide.getCell(versionRow, 1).font = font({ size: 10, bold: true, color: T.brassDark })

  const buffer = await workbook.xlsx.writeBuffer()
  if (typeof Buffer !== 'undefined') {
    return Buffer.from(buffer)
  }
  return new Uint8Array(buffer)
}

export async function buildSimpleWorkbook({
  sheetTitle = 'Data',
  rows = [],
  fields = [],
  locale = 'en',
  title = 'Ledger Export',
  meta = {}
} = {}) {
  return buildLedgerWorkbook({
    title,
    sheetTitle,
    rows,
    fields,
    locale,
    aggregates: meta.aggregates ?? null,
    filters: meta.filters ?? null,
    sort: meta.sort ?? null
  })
}

export function defaultExcelFilename(prefix = 'transactions') {
  return `${prefix}-${toIsoDate(new Date())}.xlsx`
}

/**
 * Parse .xlsx / .xls buffer into columns + row arrays (same shape as CSV parser).
 * Prefers the Transactions / data sheet; skips Summary & Guide covers.
 */
export function parseExcelBuffer(input) {
  let data = input
  if (typeof input === 'string') {
    data = base64ToUint8(input)
  } else if (typeof Buffer !== 'undefined' && Buffer.isBuffer(input)) {
    data = input
  } else if (input instanceof ArrayBuffer) {
    data = new Uint8Array(input)
  }

  const readType =
    typeof Buffer !== 'undefined' && Buffer.isBuffer(data)
      ? 'buffer'
      : 'array'

  const workbook = XLSX.read(data, {
    type: readType,
    cellDates: true,
    cellNF: false,
    cellText: false,
    raw: false
  })

  if (!workbook.SheetNames?.length) {
    throw new Error('Excel file has no sheets.')
  }

  const skip = /^(summary|résumé|الملخص|guide|دليل)$/i
  const preferred =
    workbook.SheetNames.find((name) => /transaction|person/i.test(name)) ||
    workbook.SheetNames.find((name) => /data|export|ledger/i.test(name)) ||
    workbook.SheetNames.find((name) => !skip.test(name.trim())) ||
    workbook.SheetNames[0]

  const sheet = workbook.Sheets[preferred]
  const matrix = XLSX.utils.sheet_to_json(sheet, {
    header: 1,
    defval: '',
    raw: false,
    blankrows: false,
    dateNF: 'yyyy-mm-dd'
  })

  if (!matrix.length) {
    throw new Error('Excel sheet is empty.')
  }

  // Skip decorative title rows — find the first row that looks like headers
  let headerIndex = 0
  for (let i = 0; i < Math.min(matrix.length, 8); i++) {
    const row = matrix[i] ?? []
    const nonEmpty = row.filter((c) => String(c ?? '').trim() !== '').length
    if (nonEmpty >= 2) {
      headerIndex = i
      break
    }
  }

  const columns = (matrix[headerIndex] ?? []).map((cell, idx) => {
    const label = String(cell ?? '').trim()
    return label || `Column ${idx + 1}`
  })

  const rows = matrix
    .slice(headerIndex + 1)
    .filter((row) => row.some((cell) => String(cell ?? '').trim() !== ''))
    .filter((row) => String(row[0] ?? '').trim().toUpperCase() !== 'TOTAL')
    .map((row) => {
      const cells = []
      for (let i = 0; i < columns.length; i++) {
        cells.push(normalizeExcelCell(row[i]))
      }
      return cells
    })

  return {
    columns,
    rows,
    sheetName: preferred,
    sheetNames: workbook.SheetNames
  }
}

function normalizeExcelCell(value) {
  if (value === null || value === undefined) return ''
  if (value instanceof Date && !Number.isNaN(value.getTime())) {
    const y = value.getFullYear()
    const m = String(value.getMonth() + 1).padStart(2, '0')
    const d = String(value.getDate()).padStart(2, '0')
    return `${y}-${m}-${d}`
  }
  if (typeof value === 'number' && Number.isFinite(value)) {
    return String(value)
  }
  return String(value).trim()
}

export function fieldHeaderAliases(fieldKey, locale) {
  return [getFieldLabel(locale, fieldKey), fieldKey]
}

export { TEMPLATE_META, LEDGER_EXCEL_THEME } from './excel-template.js'
