import { useTranslation } from 'react-i18next'
import { CHART_DATE_PRESETS } from '@shared/chart-date-range.js'
import DateFilterPanel from './DateFilterPanel.jsx'
import { Label, Select } from './primitives.jsx'

const PRESET_LABEL_KEYS = {
  all: 'filters.allTime',
  today: 'filters.today',
  this_week: 'filters.thisWeek',
  this_month: 'filters.thisMonth',
  this_quarter: 'filters.thisQuarter',
  this_year: 'filters.thisYear',
  last_month: 'filters.lastMonth',
  last_year: 'filters.lastYear',
  custom: 'filters.custom'
}

export default function ChartDateFilter({
  preset,
  from,
  to,
  calendar,
  onPresetChange,
  onRangeChange,
  onCalendarChange,
  onApply,
  loading = false,
  applyLabel,
  showPresets = true,
  title
}) {
  const { t } = useTranslation()

  const leading = showPresets ? (
    <div>
      <Label>{t('filters.datePreset')}</Label>
      <Select value={preset} onChange={(e) => onPresetChange(e.target.value)}>
        {CHART_DATE_PRESETS.map((p) => (
          <option key={p} value={p}>
            {t(PRESET_LABEL_KEYS[p])}
          </option>
        ))}
      </Select>
    </div>
  ) : null

  return (
    <DateFilterPanel
      title={title ?? t('dashboard.dateFilterTitle')}
      leading={leading}
      from={from}
      to={to}
      calendar={calendar}
      onRangeChange={onRangeChange}
      onCalendarChange={onCalendarChange}
      onApply={onApply}
      applyLabel={applyLabel ?? t('dashboard.applyCharts')}
      loading={loading}
      applyDisabled={preset !== 'all' && (!from || !to)}
      showSummary={preset !== 'all' && !!from && !!to}
    />
  )
}
