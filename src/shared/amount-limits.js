// Shared amount bounds for validation and UI inputs.
export const MIN_AMOUNT = 0
export const MAX_AMOUNT = 999_999_999.99

export function isAmountInRange(value) {
  return typeof value === 'number' && !Number.isNaN(value) && value >= MIN_AMOUNT && value <= MAX_AMOUNT
}

export function clampAmount(value) {
  const num = Number(value)
  if (Number.isNaN(num)) return MIN_AMOUNT
  return Math.min(Math.max(num, MIN_AMOUNT), MAX_AMOUNT)
}
