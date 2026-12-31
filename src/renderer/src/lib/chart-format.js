/** Shared Recharts Y-axis props for currency values. */
import { formatCurrencyChart } from './format.js'

export const chartCurrencyYAxis = {
  width: 56,
  tickFormatter: (v) => formatCurrencyChart(v),
  tick: { fontSize: 10 }
}

export const chartCurrencyXAxisNumber = {
  tickFormatter: (v) => formatCurrencyChart(v)
}
