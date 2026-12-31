import { jsPDF } from 'jspdf'
import autoTable from 'jspdf-autotable'
import { getFieldLabel, resolveLocale } from '@shared/export-i18n.js'
import {
  buildTransactionsPrintHtml,
  columnWidthPercents,
  formatPrintCellValue
} from '@shared/print-document.js'
import { isCapacitorNative, shareOrDownloadFile } from './platform.js'

const NUMERIC_FIELDS = new Set(['amount', 'signedAmount', 'balance', 'debit', 'credit', 'income', 'expense', 'netBalance', 'txCount'])

/**
 * Generate a real PDF (not browser print).
 * Desktop: Chromium printToPDF via main process (best RTL + Windows column fix).
 * Fallback: jsPDF + autoTable with absolute column geometry (never collapses).
 */
export async function exportTransactionsPdf(options) {
  const {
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
    formatDate,
    filename,
    destination = 'share',
    token
  } = options

  const doc = buildTransactionsPrintHtml({
    title,
    subtitle,
    rows,
    fields,
    aggregates,
    total,
    filterChips,
    sortLabel,
    locale,
    layout,
    t,
    formatCurrency,
    formatDate
  })

  const pdfFilename = filename ?? `ledger-report-${new Date().toISOString().slice(0, 10)}.pdf`

  if (!isCapacitorNative() && window.api?.transactions?.exportPdf) {
    const res = await window.api.transactions.exportPdf({
      token,
      html: doc.html,
      landscape: doc.landscape,
      filename: pdfFilename,
      useSaveDialog: true
    })
    if (res?.cancelled) return { cancelled: true }
    if (res?.ok && res.pdf && !res.pdf.unsupported) {
      return { ...res.pdf, saved: true }
    }
    // Fall through to client PDF if main-process path is unavailable.
  }

  const blob = buildClientPdfBlob({
    title,
    subtitle,
    rows,
    fields,
    aggregates,
    total,
    filterChips,
    sortLabel,
    locale,
    layout,
    t,
    formatCurrency,
    formatDate,
    landscape: doc.landscape
  })

  const result = await shareOrDownloadFile({
    content: blob,
    filename: pdfFilename,
    mime: 'application/pdf',
    title: title ?? pdfFilename,
    destination
  })

  return { ...result, filename: pdfFilename, total, format: 'pdf' }
}

export function openTransactionsPrint(options) {
  // Legacy alias — print now exports PDF.
  return exportTransactionsPdf(options)
}

export function openPrintCenter({ title, report, t, formatCurrency, formatDate, locale, token, destination }) {
  const rows = (report.txs ?? []).map((tx) => ({
    name: tx.name,
    txDate: tx.tx_date,
    type: tx.type === 'income' ? t('transactions.typeIncome') : t('transactions.typeExpense'),
    amount: tx.amount,
    notes: tx.notes ?? ''
  }))

  return exportTransactionsPdf({
    title,
    subtitle: `${report.from} — ${report.to}`,
    rows,
    fields: ['name', 'txDate', 'type', 'amount', 'notes'],
    aggregates: {
      count: report.totals?.count ?? rows.length,
      totalAmount: (report.totals?.income ?? 0) + (report.totals?.expense ?? 0),
      totalIncome: report.totals?.income ?? 0,
      totalExpense: report.totals?.expense ?? 0,
      balance: (report.totals?.income ?? 0) - (report.totals?.expense ?? 0),
      avgAmount: report.totals?.avg_amount ?? 0,
      minAmount: 0,
      maxAmount: 0
    },
    total: report.totals?.count ?? rows.length,
    filterChips: [],
    sortLabel: t('print.defaultSort'),
    locale: locale ?? 'en',
    layout: 'table',
    t,
    formatCurrency: formatCurrency ?? ((value) => Number(value ?? 0).toFixed(2)),
    formatDate: formatDate ?? ((value) => value),
    token,
    destination
  })
}

function buildClientPdfBlob({
  title,
  subtitle,
  rows,
  fields,
  aggregates,
  total,
  filterChips,
  sortLabel,
  locale,
  layout,
  t,
  formatCurrency,
  formatDate,
  landscape
}) {
  const loc = resolveLocale(locale)
  const isRtl = loc === 'ar'
  const pdf = new jsPDF({
    orientation: landscape ? 'landscape' : 'portrait',
    unit: 'mm',
    format: 'a4'
  })

  const pageWidth = pdf.internal.pageSize.getWidth()
  const margin = 12
  let y = 14

  pdf.setFont('helvetica', 'bold')
  pdf.setFontSize(16)
  pdf.text(String(title ?? ''), isRtl ? pageWidth - margin : margin, y, { align: isRtl ? 'right' : 'left' })
  y += 7

  pdf.setFont('helvetica', 'normal')
  pdf.setFontSize(10)
  pdf.setTextColor(80)
  pdf.text(String(subtitle ?? ''), isRtl ? pageWidth - margin : margin, y, { align: isRtl ? 'right' : 'left' })
  y += 6
  pdf.text(
    `${t('print.generatedAt')}: ${new Date().toLocaleString(loc)}  |  ${t('print.rowCount')}: ${total}`,
    isRtl ? pageWidth - margin : margin,
    y,
    { align: isRtl ? 'right' : 'left' }
  )
  y += 5
  pdf.text(
    `${t('print.sortBy')}: ${sortLabel || t('print.defaultSort')}  |  ${t('print.layout')}: ${t(`print.layouts.${layout}`)}`,
    isRtl ? pageWidth - margin : margin,
    y,
    { align: isRtl ? 'right' : 'left' }
  )
  y += 6

  if (filterChips?.length) {
    pdf.setFontSize(9)
    pdf.text(`${t('print.activeFilters')}: ${filterChips.join(' · ')}`, isRtl ? pageWidth - margin : margin, y, {
      align: isRtl ? 'right' : 'left',
      maxWidth: pageWidth - margin * 2
    })
    y += 8
  }

  if (aggregates) {
    const summary = [
      [t('transactions.resultCount'), String(aggregates.count ?? '')],
      [t('dashboard.totalIncome'), formatCurrency(aggregates.totalIncome)],
      [t('dashboard.totalExpenses'), formatCurrency(aggregates.totalExpense)],
      [t('transactions.resultBalance'), formatCurrency(aggregates.balance)]
    ]
    autoTable(pdf, {
      startY: y,
      margin: { left: margin, right: margin },
      theme: 'grid',
      styles: { fontSize: 8, cellPadding: 2, overflow: 'linebreak', halign: isRtl ? 'right' : 'left' },
      head: [[t('print.summary') || 'Summary', '']],
      body: summary,
      tableWidth: 'auto',
      columnStyles: {
        0: { cellWidth: 50 },
        1: { cellWidth: 40, halign: 'right', fontStyle: 'bold' }
      }
    })
    y = (pdf.lastAutoTable?.finalY ?? y) + 6
  }

  const widths = columnWidthPercents(fields, layout)
  const usable = pageWidth - margin * 2
  const head = [fields.map((field) => getFieldLabel(loc, field))]
  const body = rows.map((row) =>
    fields.map((field) => formatPrintCellValue(field, row[field], { formatCurrency, formatDate }))
  )

  const columnStyles = {}
  fields.forEach((field, index) => {
    columnStyles[index] = {
      cellWidth: (widths[index] / 100) * usable,
      halign: NUMERIC_FIELDS.has(field) || field === 'id' || field === 'rowNumber' ? 'right' : isRtl ? 'right' : 'left'
    }
  })

  autoTable(pdf, {
    startY: y,
    margin: { left: margin, right: margin },
    head,
    body,
    theme: 'grid',
    tableWidth: usable,
    styles: {
      fontSize: layout === 'compact' ? 7 : 8,
      cellPadding: layout === 'compact' ? 1.2 : 1.8,
      overflow: 'linebreak',
      valign: 'top',
      minCellHeight: 5
    },
    headStyles: {
      fillColor: [243, 243, 243],
      textColor: [60, 60, 60],
      fontStyle: 'bold',
      fontSize: 7
    },
    columnStyles,
    // Absolute column widths — prevents the Windows “one column” merge.
    horizontalPageBreak: false,
    showHead: 'everyPage',
    didParseCell(data) {
      if (data.section === 'body' || data.section === 'head') {
        data.cell.styles.cellWidth = columnStyles[data.column.index]?.cellWidth
      }
    }
  })

  const finalY = (pdf.lastAutoTable?.finalY ?? y) + 6
  pdf.setFontSize(8)
  pdf.setTextColor(120)
  pdf.text(t('print.footer', { count: rows.length, total }), margin, finalY)

  return pdf.output('blob')
}
