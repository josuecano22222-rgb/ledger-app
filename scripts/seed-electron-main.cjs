/**
 * Run with: npm run seed:test-data [-- --force]
 * Uses Electron's Node so better-sqlite3 loads correctly.
 */
const { app } = require('electron')
const Database = require('better-sqlite3')
const fs = require('fs')
const os = require('os')
const path = require('path')

function resolveDbPath() {
  if (process.env.LEDGER_DB && fs.existsSync(process.env.LEDGER_DB)) {
    return process.env.LEDGER_DB
  }
  const appData = process.env.APPDATA || path.join(os.homedir(), 'AppData', 'Roaming')
  return path.join(appData, 'ledger-app', 'ledger.db')
}

function daysAgo(n) {
  const d = new Date()
  d.setDate(d.getDate() - n)
  return d.toISOString().slice(0, 10)
}

const SAMPLE = [
  { name: 'Ahmed Hassan', amount: 8500, type: 'income', txDate: daysAgo(2), notes: 'Client payment — project milestone', color: '#1A7F5A' },
  { name: 'Office Rent', amount: 3200, type: 'expense', txDate: daysAgo(3), notes: 'Monthly rent', color: '#B8473D' },
  { name: 'Sarah Al-Rashid', amount: 1250.5, type: 'income', txDate: daysAgo(5), notes: 'Consulting fee', color: '#1A7F5A' },
  { name: 'Utilities', amount: 485.75, type: 'expense', txDate: daysAgo(6), notes: 'Electric + water', color: '#B8473D' },
  { name: 'Mohammed Ali', amount: 2200, type: 'income', txDate: daysAgo(8), notes: 'Freelance design work', color: '#4A90D9' },
  { name: 'Groceries', amount: 156.3, type: 'expense', txDate: daysAgo(9), notes: 'Weekly shopping', color: '#C9A227' },
  { name: 'Fatima Noor', amount: 5000, type: 'income', txDate: daysAgo(12), notes: 'Retainer — March', color: '#1A7F5A' },
  { name: 'Internet', amount: 89.99, type: 'expense', txDate: daysAgo(14), notes: 'Fiber subscription', color: '#B8473D' },
  { name: 'Khalid Omar', amount: 750, type: 'expense', txDate: daysAgo(15), notes: 'Equipment purchase', color: '#9B59B6' },
  { name: 'Layla Mansour', amount: 1800, type: 'income', txDate: daysAgo(18), notes: 'Training session', color: '#1A7F5A' },
  { name: 'Transport', amount: 45, type: 'expense', txDate: daysAgo(20), notes: 'Fuel', color: '#C9A227' },
  { name: 'Youssef Ibrahim', amount: 12500, type: 'income', txDate: daysAgo(22), notes: 'Quarterly contract', color: '#4A90D9' },
  { name: 'Insurance', amount: 620, type: 'expense', txDate: daysAgo(25), notes: 'Business liability', color: '#B8473D' },
  { name: 'Nadia Saleh', amount: 950, type: 'income', txDate: daysAgo(28), notes: 'Workshop fee', color: '#1A7F5A' },
  { name: 'Software', amount: 299, type: 'expense', txDate: daysAgo(30), notes: 'Annual license', color: '#9B59B6' },
  { name: 'Omar Farouk', amount: 3400, type: 'income', txDate: daysAgo(35), notes: 'Website maintenance', color: '#1A7F5A' },
  { name: 'Salaries', amount: 15000, type: 'expense', txDate: daysAgo(38), notes: 'Staff payroll', color: '#B8473D' },
  { name: 'Hana Tariq', amount: 675.25, type: 'income', txDate: daysAgo(42), notes: 'Translation services', color: '#4A90D9' },
  { name: 'Marketing', amount: 1200, type: 'expense', txDate: daysAgo(45), notes: 'Social ads campaign', color: '#C9A227' },
  { name: 'Rami Khalil', amount: 4200, type: 'income', txDate: daysAgo(50), notes: 'App development phase 2', color: '#1A7F5A' },
  { name: 'Office Supplies', amount: 78.5, type: 'expense', txDate: daysAgo(55), notes: 'Stationery', color: null },
  { name: 'Dina Mahmoud', amount: 2100, type: 'income', txDate: daysAgo(60), notes: 'Legal consultation', color: '#1A7F5A' },
  { name: 'Tax Payment', amount: 4500, type: 'expense', txDate: daysAgo(65), notes: 'Quarterly estimated tax', color: '#B8473D' },
  { name: 'Tariq Nasser', amount: 880, type: 'income', txDate: daysAgo(70), notes: 'Photography session', color: '#4A90D9' },
  { name: 'Maintenance', amount: 350, type: 'expense', txDate: daysAgo(75), notes: 'AC service', color: '#C9A227' },
  { name: 'Zainab Karim', amount: 5600, type: 'income', txDate: daysAgo(80), notes: 'Brand identity package', color: '#1A7F5A' },
  { name: 'Bank Fees', amount: 25, type: 'expense', txDate: daysAgo(85), notes: 'Monthly account fee', color: null },
  { name: 'Imad Fadel', amount: 150000, type: 'income', txDate: daysAgo(90), notes: 'Large contract payment (display test)', color: '#1A7F5A' },
  { name: 'Equipment Lease', amount: 87500, type: 'expense', txDate: daysAgo(95), notes: 'Heavy machinery lease', color: '#B8473D' },
  { name: 'Petty Cash', amount: 12.5, type: 'expense', txDate: daysAgo(1), notes: 'Coffee meeting', color: null }
]

app.whenReady().then(() => {
  const dbPath = resolveDbPath()
  console.log('Using database:', dbPath)

  if (!fs.existsSync(dbPath)) {
    console.error('Database not found. Run "npm run dev" once, log in, then seed again.')
    app.quit()
    return
  }

  const db = new Database(dbPath)
  db.pragma('foreign_keys = ON')

  const admin = db.prepare("SELECT id FROM users WHERE username = 'admin' LIMIT 1").get()
  if (!admin) {
    console.error('No admin user found. Run the app once and log in first.')
    app.quit()
    return
  }

  const existing = db.prepare('SELECT COUNT(*) as c FROM transactions WHERE is_deleted = 0').get().c
  const force = process.argv.includes('--force')

  if (existing > 0 && !force) {
    console.log(`Database already has ${existing} transactions. Pass --force to add samples anyway.`)
    app.quit()
    return
  }

  const insert = db.prepare(
    `INSERT INTO transactions (name, amount, type, tx_date, notes, color_label, created_by)
     VALUES (?, ?, ?, ?, ?, ?, ?)`
  )

  const seed = db.transaction((rows) => {
    for (const row of rows) {
      insert.run(row.name, row.amount, row.type, row.txDate, row.notes, row.color, admin.id)
    }
  })

  seed(SAMPLE)
  console.log(`Inserted ${SAMPLE.length} sample transactions for testing.`)
  app.quit()
})
