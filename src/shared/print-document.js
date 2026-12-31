import { getFieldLabel, resolveLocale } from './export-i18n.js'

const NUMERIC_FIELDS = new Set(['amount', 'signedAmount', 'balance', 'debit', 'credit', 'income', 'expense', 'netBalance', 'txCount'])
const AMOUNT_ALIGN_FIELDS = new Set([...NUMERIC_FIELDS, 'rowNumber', 'id'])

/** Stable column width percentages — prevents Windows print drivers from collapsing all columns into one. */
export function columnWidthPercents(fields, layout = 'table') {
  if (!fields.length) return []
  if (layout === 'statement') {
    const map = { txDate: 14, name: 34, type: 14, amount: 16, balance: 22 }
    const weights = fields.map((f) => map[f] ?? 12)
    const sum = weights.reduce((a, b) => a + b, 0) || 1
    return weights.map((w) => (w / sum) * 100)
  }

  const weightFor = (field) => {
    if (field === 'notes') return 22
    if (field === 'name') return 18
    if (NUMERIC_FIELDS.has(field) || field === 'amount') return 11
    if (field === 'txDate' || field === 'createdAt' || field === 'updatedAt') return 12
    if (field === 'id' || field === 'rowNumber' || field === 'year' || field === 'month' || field === 'day') return 7
    return 10
  }

  const weights = fields.map(weightFor)
  const sum = weights.reduce((a, b) => a + b, 0) || 1
  return weights.map((w) => (w / sum) * 100)
}

export function formatPrintCellValue(field, value, { formatCurrency, formatDate }) {
  if (value === null || value === undefined || value === '') return '—'
  if (NUMERIC_FIELDS.has(field) && typeof value === 'number') return formatCurrency(value)
  if (field === 'txDate' && formatDate) return formatDate(value)
  return String(value)
}

export function escapeHtml(str) {
  return String(str)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
}

/**
 * Build a print/PDF HTML document with table-layout:fixed + colgroup.
 * This avoids the Windows Chromium bug where table columns collapse into one.
 */
export function buildTransactionsPrintHtml({
  title,
  subtitle,
  rows,
  fields,
  aggregates,
  total,
  filterChips = [],
  sortLabel,
  locale,
  layout = 'table',
  t,
  formatCurrency,
  formatDate
}) {
  const loc = resolveLocale(locale)
  const isRtl = loc === 'ar'
  const dir = isRtl ? 'rtl' : 'ltr'
  const widths = columnWidthPercents(fields, layout)
  const headers = fields.map((field) => getFieldLabel(loc, field))

  const colgroup = widths
    .map((pct) => `<col style="width:${pct.toFixed(2)}%" />`)
    .join('')

  const headerCells = headers
    .map((label, index) => {
      const field = fields[index]
      const align = AMOUNT_ALIGN_FIELDS.has(field) ? 'right' : isRtl ? 'right' : 'left'
      return `<th scope="col" style="text-align:${align};width:${widths[index].toFixed(2)}%">${escapeHtml(label)}</th>`
    })
    .join('')

  const tableRows = rows
    .map((row) => {
      const cells = fields
        .map((field, index) => {
          const value = formatPrintCellValue(field, row[field], { formatCurrency, formatDate })
          const align = AMOUNT_ALIGN_FIELDS.has(field) ? 'right' : isRtl ? 'right' : 'left'
          const cellDir = NUMERIC_FIELDS.has(field) ? 'ltr' : dir
          return `<td style="text-align:${align};width:${widths[index].toFixed(2)}%" dir="${cellDir}"><span class="cell">${escapeHtml(value)}</span></td>`
        })
        .join('')
      return `<tr>${cells}</tr>`
    })
    .join('')

  const filterBlock =
    filterChips.length > 0
      ? `<div class="filters"><strong>${escapeHtml(t('print.activeFilters'))}</strong><ul>${filterChips.map((chip) => `<li>${escapeHtml(chip)}</li>`).join('')}</ul></div>`
      : `<div class="filters muted">${escapeHtml(t('print.noFilters'))}</div>`

  const aggregateCards = aggregates
    ? `
    <table class="totals" role="presentation">
      <tr>
        <td><span>${escapeHtml(t('transactions.resultCount'))}</span><strong>${aggregates.count}</strong></td>
        <td><span>${escapeHtml(t('transactions.resultTotal'))}</span><strong dir="ltr">${escapeHtml(formatCurrency(aggregates.totalAmount))}</strong></td>
        <td class="income"><span>${escapeHtml(t('dashboard.totalIncome'))}</span><strong dir="ltr">${escapeHtml(formatCurrency(aggregates.totalIncome))}</strong></td>
        <td class="expense"><span>${escapeHtml(t('dashboard.totalExpenses'))}</span><strong dir="ltr">${escapeHtml(formatCurrency(aggregates.totalExpense))}</strong></td>
      </tr>
      <tr>
        <td><span>${escapeHtml(t('transactions.resultBalance'))}</span><strong dir="ltr">${escapeHtml(formatCurrency(aggregates.balance))}</strong></td>
        <td><span>${escapeHtml(t('transactions.resultAvg'))}</span><strong dir="ltr">${escapeHtml(formatCurrency(aggregates.avgAmount))}</strong></td>
        <td colspan="2"><span>${escapeHtml(t('transactions.resultRange'))}</span><strong dir="ltr">${escapeHtml(formatCurrency(aggregates.minAmount))} – ${escapeHtml(formatCurrency(aggregates.maxAmount))}</strong></td>
      </tr>
    </table>`
    : ''

  const footerRow = aggregates
    ? `<tfoot><tr>${fields
        .map((field, index) => {
          if (index === 0) return `<td>${escapeHtml(t('transactions.resultTotal'))}</td>`
          if (field === 'amount') {
            return `<td style="text-align:right" dir="ltr">${escapeHtml(formatCurrency(aggregates.totalAmount))}</td>`
          }
          if (field === 'signedAmount' || field === 'balance') {
            return `<td style="text-align:right" dir="ltr">${escapeHtml(formatCurrency(aggregates.balance))}</td>`
          }
          return '<td></td>'
        })
        .join('')}</tr></tfoot>`
    : ''

  const layoutClass =
    layout === 'compact' ? 'layout-compact' : layout === 'statement' ? 'layout-statement' : 'layout-table'
  const landscape = fields.length > 6 || layout === 'compact'

  return {
    html: `<!DOCTYPE html>
<html lang="${loc}" dir="${dir}">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1" />
  <title>${escapeHtml(title)}</title>
  <style>
    @page { size: A4 ${landscape ? 'landscape' : 'portrait'}; margin: 12mm; }
    :root { color-scheme: light; }
    * { box-sizing: border-box; }
    html, body { margin: 0; padding: 0; }
    body {
      font-family: "Segoe UI", Tahoma, "Noto Naskh Arabic", "IBM Plex Sans Arabic", Arial, sans-serif;
      color: #111;
      line-height: 1.4;
      padding: 10mm 8mm;
      background: #fff;
      -webkit-print-color-adjust: exact;
      print-color-adjust: exact;
    }
    h1 { font-size: 20px; border-bottom: 2px solid #C9A227; padding-bottom: 8px; margin: 0 0 6px; font-weight: 700; }
    .subtitle { color: #555; font-size: 12px; margin-bottom: 14px; }
    .meta { width: 100%; border-collapse: collapse; font-size: 11px; color: #444; margin-bottom: 14px; }
    .meta td { padding: 3px 8px 3px 0; vertical-align: top; width: 50%; }
    .meta strong { color: #111; }
    .filters { font-size: 11px; margin-bottom: 14px; }
    .filters ul { margin: 6px 0 0; padding-${isRtl ? 'right' : 'left'}: 18px; }
    .filters.muted { color: #777; }
    table.totals { width: 100%; border-collapse: separate; border-spacing: 8px; margin: 0 0 16px; table-layout: fixed; }
    table.totals td {
      background: #f7f7f7;
      border: 1px solid #e0e0e0;
      padding: 8px 10px;
      vertical-align: top;
      width: 25%;
    }
    table.totals span { display: block; font-size: 9px; text-transform: uppercase; letter-spacing: 0.04em; color: #666; margin-bottom: 3px; }
    table.totals strong { font-size: 13px; font-variant-numeric: tabular-nums; font-family: "Segoe UI", Consolas, monospace; }
    table.totals .income strong { color: #1A7F5A; }
    table.totals .expense strong { color: #B8473D; }

    /* Critical: fixed layout + colgroup prevents Windows single-column collapse */
    table.data {
      width: 100% !important;
      max-width: 100% !important;
      border-collapse: collapse !important;
      table-layout: fixed !important;
      display: table !important;
      font-size: 10.5px;
    }
    table.data thead { display: table-header-group !important; }
    table.data tbody { display: table-row-group !important; }
    table.data tfoot { display: table-footer-group !important; }
    table.data tr { display: table-row !important; page-break-inside: avoid; break-inside: avoid; }
    table.data col { display: table-column !important; }
    table.data th, table.data td {
      display: table-cell !important;
      border-bottom: 1px solid #d8d8d8;
      padding: 5px 4px;
      vertical-align: top;
      overflow: hidden;
      word-wrap: break-word;
      overflow-wrap: anywhere;
      white-space: normal;
      unicode-bidi: isolate;
    }
    table.data th {
      text-transform: uppercase;
      font-size: 9px;
      letter-spacing: 0.04em;
      color: #555;
      background: #f3f3f3;
      font-weight: 700;
      border-bottom: 1.5px solid #bbb;
    }
    table.data td .cell { display: inline-block; max-width: 100%; }
    table.data tfoot td { font-weight: 700; border-top: 2px solid #999; background: #fafafa; }
    .layout-compact table.data { font-size: 9px; }
    .layout-compact table.data th, .layout-compact table.data td { padding: 3px 2px; }
    .footnote { margin-top: 12px; font-size: 10px; color: #777; }
    @media print {
      body { padding: 0; }
      table.totals { page-break-inside: avoid; }
    }
  </style>
</head>
<body class="${layoutClass}">
  <h1>${escapeHtml(title)}</h1>
  <div class="subtitle">${escapeHtml(subtitle)}</div>
  <table class="meta" role="presentation">
    <tr>
      <td><strong>${escapeHtml(t('print.generatedAt'))}</strong> ${escapeHtml(new Date().toLocaleString(loc))}</td>
      <td><strong>${escapeHtml(t('print.rowCount'))}</strong> ${total}</td>
    </tr>
    <tr>
      <td><strong>${escapeHtml(t('print.sortBy'))}</strong> ${escapeHtml(sortLabel || t('print.defaultSort'))}</td>
      <td><strong>${escapeHtml(t('print.layout'))}</strong> ${escapeHtml(t(`print.layouts.${layout}`))}</td>
    </tr>
  </table>
  ${filterBlock}
  ${aggregateCards}
  <table class="data">
    <colgroup>${colgroup}</colgroup>
    <thead><tr>${headerCells}</tr></thead>
    <tbody>${tableRows}</tbody>
    ${footerRow}
  </table>
  <div class="footnote">${escapeHtml(t('print.footer', { count: rows.length, total }))}</div>
</body>
</html>`,
    landscape,
    locale: loc,
    dir
  }
}
