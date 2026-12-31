import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Input, Select } from './primitives.jsx'
import { isoToHijriParts, hijriPartsToISO, hijriMonthLength, todayHijri } from '../../lib/hijri.js'
import { formatDate } from '../../lib/format.js'
import { getStoredCalendar, setStoredCalendar } from '../../lib/calendar-pref.js'

function range(start, end) {
  const out = []
  for (let i = start; i <= end; i++) out.push(i)
  return out
}

export function HijriPicker({ value, onChange }) {
  const { t } = useTranslation()
  const parts = value ? isoToHijriParts(value) : null
  const today = todayHijri()

  const hy = parts?.hy ?? ''
  const hm = parts?.hm ?? ''
  const hd = parts?.hd ?? ''

  const years = range(today.hy - 10, today.hy + 2)
  const months = range(1, 12)
  const activeY = hy || today.hy
  const activeM = hm || today.hm
  const maxDay = hijriMonthLength(activeY, activeM)
  const days = range(1, maxDay)

  function commit(ny, nm, nd) {
    if (!ny || !nm || !nd) {
      onChange('')
      return
    }
    const clampedDay = Math.min(nd, hijriMonthLength(ny, nm))
    onChange(hijriPartsToISO(ny, nm, clampedDay))
  }

  return (
    <div className="space-y-1">
      <div className="flex gap-1" dir="ltr">
        <Select
          value={hy}
          onChange={(e) => commit(Number(e.target.value), activeM, hd || 1)}
          className="px-2"
          aria-label={t('hijri.year')}
        >
          <option value="">{t('hijri.year')}</option>
          {years.map((y) => (
            <option key={y} value={y}>{y}</option>
          ))}
        </Select>
        <Select
          value={hm}
          onChange={(e) => commit(activeY, Number(e.target.value), hd || 1)}
          className="px-2"
          aria-label={t('hijri.month')}
        >
          <option value="">{t('hijri.month')}</option>
          {months.map((m) => (
            <option key={m} value={m}>{t(`hijri.months.${m}`)}</option>
          ))}
        </Select>
        <Select
          value={hd}
          onChange={(e) => commit(activeY, activeM, Number(e.target.value))}
          className="px-2 w-20"
          aria-label={t('hijri.day')}
        >
          <option value="">{t('hijri.day')}</option>
          {days.map((d) => (
            <option key={d} value={d}>{d}</option>
          ))}
        </Select>
      </div>
      {value && (
        <div className="truncate text-[11px] leading-tight text-ledger-slate/80">
          {formatDate(value, undefined, 'gregorian')}
        </div>
      )}
    </div>
  )
}

export function GregorianPicker({ value, onChange }) {
  return (
    <div className="space-y-1">
      <Input type="date" value={value} onChange={(e) => onChange(e.target.value)} dir="ltr" className="w-full" />
      {value && (
        <div className="truncate text-[11px] leading-tight text-ledger-slate/80">{formatDate(value, undefined, 'hijri')}</div>
      )}
    </div>
  )
}

export function CalendarToggle({ calendar, onChange }) {
  const { t } = useTranslation()

  function switchCalendar(next) {
    onChange(next)
    setStoredCalendar(next)
  }

  return (
    <div className="inline-flex shrink-0 rounded-md border border-surface-border overflow-hidden text-xs shadow-sm">
      {['gregorian', 'hijri'].map((c) => (
        <button
          key={c}
          type="button"
          onClick={() => switchCalendar(c)}
          className={`px-3 py-1.5 font-medium transition ${
            calendar === c ? 'bg-ledger-brass text-brasstext' : 'bg-surface text-ledger-slate hover:bg-surface-raised hover:text-paper'
          }`}
        >
          {t(`filters.cal_${c}`)}
        </button>
      ))}
    </div>
  )
}

// Single date field with optional Hijri/Gregorian toggle. Always emits Gregorian ISO.
export function DateField({ value, onChange, showToggle = true }) {
  const [calendar, setCalendar] = useState(getStoredCalendar)
  const Picker = calendar === 'hijri' ? HijriPicker : GregorianPicker

  return (
    <div className="space-y-2">
      {showToggle && (
        <CalendarToggle
          calendar={calendar}
          onChange={(next) => {
            setCalendar(next)
            setStoredCalendar(next)
          }}
        />
      )}
      <Picker value={value || ''} onChange={onChange} />
    </div>
  )
}
