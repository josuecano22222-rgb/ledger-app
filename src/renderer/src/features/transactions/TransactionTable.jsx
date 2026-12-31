import { Pencil, Trash2 } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import { formatCurrency, formatDate, signedAmount, formatCurrencyFull } from '../../lib/format.js'
import AmountDisplay, { SignedAmountDisplay } from '../../components/ui/AmountDisplay.jsx'
import { SelectionCheckbox } from '../../components/mobile/BulkActionBar.jsx'

export default function TransactionTable({
  transactions,
  loading,
  aggregates,
  canEdit,
  canDelete,
  onEdit,
  onDelete,
  selectionEnabled = false,
  selectedIds,
  onToggleSelect
}) {
  const { t } = useTranslation()
  const colSpan = 7 + (selectionEnabled ? 1 : 0)

  return (
    <div className="overflow-x-auto">
      <table className="w-full text-sm min-w-[720px]">
        <thead>
          <tr className="text-start text-xs uppercase tracking-wide2 text-ledger-slate border-b border-surface-border bg-surface-raised/50">
            {selectionEnabled && <th className="px-3 py-3 font-normal w-12" />}
            <th className="px-5 py-3 font-normal w-8" />
            <th className="px-5 py-3 font-normal">{t('transactions.colName')}</th>
            <th className="px-5 py-3 font-normal">{t('transactions.colDate')}</th>
            <th className="px-5 py-3 font-normal">{t('transactions.colType')}</th>
            <th className="px-5 py-3 font-normal text-end">{t('transactions.colAmount')}</th>
            <th className="px-5 py-3 font-normal">{t('transactions.colNotes')}</th>
            {(canEdit || canDelete) && <th className="px-5 py-3 font-normal w-24" />}
          </tr>
        </thead>
        <tbody>
          {loading && (
            <tr>
              <td colSpan={colSpan} className="px-5 py-8 text-center text-ledger-slate">
                {t('transactions.loading')}
              </td>
            </tr>
          )}
          {!loading && transactions.length === 0 && (
            <tr>
              <td colSpan={colSpan} className="px-5 py-8 text-center text-ledger-slate">
                {t('transactions.empty')}
              </td>
            </tr>
          )}
          {!loading &&
            transactions.map((tx) => (
              <tr key={tx.id} className={`border-b border-surface-border/50 last:border-0 hover:bg-surface-raised/30 ${selectedIds?.has(tx.id) ? 'bg-ledger-brass/5' : ''}`}>
                {selectionEnabled && (
                  <td className="px-3 py-3">
                    <SelectionCheckbox
                      checked={selectedIds?.has(tx.id)}
                      onChange={() => onToggleSelect?.(tx.id)}
                      label={t('bulk.selectRow', { name: tx.name })}
                    />
                  </td>
                )}
                <td className="px-5 py-3">
                  {tx.color_label && (
                    <span className="inline-block w-2.5 h-2.5 rounded-full" style={{ background: tx.color_label }} />
                  )}
                </td>
                <td className="px-5 py-3 text-paper">{tx.name}</td>
                <td className="px-5 py-3 text-ledger-slate">{formatDate(tx.tx_date)}</td>
                <td className="px-5 py-3">
                  <span className={`text-xs uppercase tracking-wide2 ${tx.type === 'income' ? 'text-ledger-green' : 'text-ledger-red'}`}>
                    {tx.type === 'income' ? t('transactions.typeIncome') : t('transactions.typeExpense')}
                  </span>
                </td>
                <td className={`px-5 py-3 text-end amount-cell ${tx.type === 'income' ? 'text-ledger-green' : 'text-ledger-red'}`}>
                  <SignedAmountDisplay type={tx.type} amount={tx.amount} mode="full" className="text-end" />
                </td>
                <td className="px-5 py-3 text-ledger-slate max-w-xs truncate">{tx.notes || '—'}</td>
                {(canEdit || canDelete) && (
                  <td className="px-5 py-3">
                    <div className="flex items-center justify-end gap-1">
                      {canEdit && (
                        <button onClick={() => onEdit(tx)} className="p-1.5 rounded text-ledger-slate hover:text-paper hover:bg-surface-raised transition" title={t('transactions.edit')}>
                          <Pencil size={15} />
                        </button>
                      )}
                      {canDelete && (
                        <button onClick={() => onDelete(tx.id)} className="p-1.5 rounded text-ledger-slate hover:text-ledger-red hover:bg-ledger-red/10 transition" title={t('transactions.delete')}>
                          <Trash2 size={15} />
                        </button>
                      )}
                    </div>
                  </td>
                )}
              </tr>
            ))}
        </tbody>
        {!loading && transactions.length > 0 && aggregates && (
          <tfoot>
            <tr className="border-t-2 border-surface-border bg-surface-raised/40">
              <td className="px-5 py-3" colSpan={selectionEnabled ? 5 : 4}>
                <span className="text-xs uppercase tracking-wide2 text-ledger-slate">{t('transactions.resultTotal')}</span>
              </td>
              <td className="px-5 py-3 text-end figure text-ledger-brass font-medium amount-cell" title={formatCurrencyFull(aggregates.totalAmount)}>
                {formatCurrency(aggregates.totalAmount)}
              </td>
              <td className="px-5 py-3" colSpan={(canEdit || canDelete) ? 2 : 1} />
            </tr>
          </tfoot>
        )}
      </table>
    </div>
  )
}
