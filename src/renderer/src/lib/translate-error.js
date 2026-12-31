// Maps backend English error strings to i18n keys.
// As the API matures, prefer stable error codes from the server.

const ERROR_KEY_MAP = {
  'Invalid username or password.': 'errors.invalidCredentials',
  'Not authenticated.': 'errors.notAuthenticated',
  'Not authorized.': 'errors.notAuthorized',
  'You do not have permission to do that.': 'errors.notAuthorized',
  'Something went wrong. Please try again.': 'errors.generic',
  'User not found.': 'errors.userNotFound',
  'Current password is incorrect.': 'errors.wrongPassword',
  'New password must be at least 8 characters.': 'errors.passwordTooShort',
  'Password must be at least 8 characters.': 'errors.passwordTooShort',
  'Name is required.': 'errors.nameRequired',
  'Amount must be a positive number.': 'errors.amountInvalid',
  'Amount cannot be negative.': 'errors.amountNegative',
  'Amount exceeds the maximum allowed value.': 'errors.amountTooLarge',
  "Type must be 'income' or 'expense'.": 'errors.typeInvalid',
  'A valid date is required.': 'errors.dateInvalid',
  'Start date must be on or before end date.': 'dailyTotals.invalidRange',
  'Date range cannot exceed 366 days.': 'dailyTotals.rangeTooLarge',
  'Transaction not found.': 'errors.notFound',
  'Unsupported file format. Use CSV, XLSX, XLS, or JSON.': 'errors.unsupportedFormat',
  'JSON file must contain a non-empty array of transactions.': 'errors.jsonEmpty',
  'No columns found in file.': 'errors.noColumns',
  'Spreadsheet is empty.': 'errors.spreadsheetEmpty',
  'You do not have permission to import transactions.': 'errors.importPermission',
  'You do not have permission to export transactions.': 'errors.exportPermission'
}

export function translateError(t, message) {
  if (!message) return t('errors.generic')
  const key = ERROR_KEY_MAP[message]
  return key ? t(key) : message
}
