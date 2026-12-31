import { addDays, addMonths, addWeeks, addYears, format, parseISO } from 'date-fns'
import { dateRangeForPreset } from '../../../shared/date-range.js'

function buildDateFilter(from, to) {
  const parts = []
  const params = []
  if (from) {
    parts.push('tx_date >= ?')
    params.push(from)
  }
  if (to) {
    parts.push('tx_date <= ?')
    params.push(to)
  }
  return {
    clause: parts.length ? ` AND ${parts.join(' AND ')}` : '',
    params
  }
}

const SORT_COLUMNS = {
  date: 'tx_date',
  amount: 'amount',
  name: 'name',
  id: 'id',
  created: 'created_at'
}

function buildOrderBy(filters = {}) {
  const column = SORT_COLUMNS[filters.sortBy] || 'tx_date'
  const dir = String(filters.sortDir).toLowerCase() === 'asc' ? 'ASC' : 'DESC'
  // Stable secondary sort on id so equal keys keep deterministic order.
  return `ORDER BY ${column} ${dir}, id ${dir}`
}

function buildSearchClause(filters = {}) {
  const clauses = ['is_deleted = 0']
  const params = []

  // Global smart search: name, notes, id, amount in one box.
  if (filters.query?.trim()) {
    const q = `%${filters.query.trim()}%`
    clauses.push('(name LIKE ? OR notes LIKE ? OR CAST(id AS TEXT) LIKE ? OR CAST(amount AS TEXT) LIKE ?)')
    params.push(q, q, q, q)
  }

  // Transaction ID — exact lookup.
  if (filters.txId !== undefined && filters.txId !== null && String(filters.txId).trim() !== '') {
    const idNum = parseInt(String(filters.txId).trim(), 10)
    if (!Number.isNaN(idNum)) {
      clauses.push('id = ?')
      params.push(idNum)
    }
  }

  // Bulk selection — filter by specific IDs.
  if (Array.isArray(filters.ids) && filters.ids.length > 0) {
    const idList = filters.ids.map((id) => parseInt(id, 10)).filter((id) => !Number.isNaN(id))
    if (idList.length > 0) {
      clauses.push(`id IN (${idList.map(() => '?').join(',')})`)
      params.push(...idList)
    }
  }

  // Type.
  if (filters.type && ['income', 'expense'].includes(filters.type)) {
    clauses.push('type = ?')
    params.push(filters.type)
  }

  // Color label.
  if (filters.colorLabel?.trim()) {
    clauses.push('color_label = ?')
    params.push(filters.colorLabel.trim())
  }

  // Statement person — exact match on the transaction name field.
  if (filters.person?.trim()) {
    clauses.push('name = ?')
    params.push(filters.person.trim())
  }

  // Created by — legacy filter for saved presets (system user who recorded it).
  if (filters.createdBy !== undefined && filters.createdBy !== null && String(filters.createdBy).trim() !== '') {
    const uid = parseInt(String(filters.createdBy).trim(), 10)
    if (!Number.isNaN(uid)) {
      clauses.push('created_by = ?')
      params.push(uid)
    }
  }

  // Date — preset overrides custom range; custom uses dateFrom/dateTo.
  let dateFrom = filters.dateFrom
  let dateTo = filters.dateTo
  if (filters.datePreset && filters.datePreset !== 'custom') {
    const range = dateRangeForPreset(filters.datePreset)
    if (range) {
      dateFrom = range.from
      dateTo = range.to
    }
  }
  if (dateFrom) {
    clauses.push('tx_date >= ?')
    params.push(dateFrom)
  }
  if (dateTo) {
    clauses.push('tx_date <= ?')
    params.push(dateTo)
  }

  // Name — starts/ends/contains/exact.
  if (filters.name?.trim()) {
    const n = filters.name.trim()
    switch (filters.nameOp) {
      case 'starts':
        clauses.push('name LIKE ?')
        params.push(`${n}%`)
        break
      case 'ends':
        clauses.push('name LIKE ?')
        params.push(`%${n}`)
        break
      case 'exact':
        clauses.push('name = ?')
        params.push(n)
        break
      default:
        clauses.push('name LIKE ?')
        params.push(`%${n}%`)
    }
  }

  // Notes — one or many keywords, matched with ALL (AND) or ANY (OR).
  if (filters.notesKeyword?.trim()) {
    const keywords = filters.notesKeyword
      .split(/[\s,]+/)
      .map((k) => k.trim())
      .filter(Boolean)
    if (keywords.length > 0) {
      const joiner = filters.notesMode === 'any' ? ' OR ' : ' AND '
      const sub = keywords.map(() => 'notes LIKE ?').join(joiner)
      clauses.push(`(${sub})`)
      for (const kw of keywords) params.push(`%${kw}%`)
    }
  }

  // Amount — equal / greater / less / between.
  if (filters.amountOp === 'eq' && filters.amount !== '' && filters.amount != null) {
    clauses.push('amount = ?')
    params.push(Number(filters.amount))
  } else if (filters.amountOp === 'gt' && filters.amount !== '' && filters.amount != null) {
    clauses.push('amount > ?')
    params.push(Number(filters.amount))
  } else if (filters.amountOp === 'lt' && filters.amount !== '' && filters.amount != null) {
    clauses.push('amount < ?')
    params.push(Number(filters.amount))
  } else if (
    filters.amountOp === 'between' &&
    filters.amountMin !== '' &&
    filters.amountMin != null &&
    filters.amountMax !== '' &&
    filters.amountMax != null
  ) {
    const lo = Math.min(Number(filters.amountMin), Number(filters.amountMax))
    const hi = Math.max(Number(filters.amountMin), Number(filters.amountMax))
    clauses.push('amount BETWEEN ? AND ?')
    params.push(lo, hi)
  }

  return { where: clauses.join(' AND '), params }
}

export function createTransactionsRepository(db) {
  return {
    findById(id) {
      return db
        .prepare('SELECT * FROM transactions WHERE id = ? AND is_deleted = 0')
        .get(id)
    },

    list({ limit = 100, offset = 0 } = {}) {
      return db
        .prepare(
          `SELECT * FROM transactions WHERE is_deleted = 0
           ORDER BY tx_date DESC, id DESC LIMIT ? OFFSET ?`
        )
        .all(limit, offset)
    },

    search(filters = {}, { limit = 200, offset = 0 } = {}) {
      const { where, params } = buildSearchClause(filters)
      const orderBy = buildOrderBy(filters)

      const rows = db
        .prepare(`SELECT * FROM transactions WHERE ${where} ${orderBy} LIMIT ? OFFSET ?`)
        .all(...params, limit, offset)

      const agg = this.aggregateWhere(where, params)

      return {
        rows,
        total: agg.count,
        aggregates: agg
      }
    },

    searchAll(filters = {}) {
      const { where, params } = buildSearchClause(filters)
      const orderBy = buildOrderBy(filters)

      const rows = db
        .prepare(`SELECT * FROM transactions WHERE ${where} ${orderBy}`)
        .all(...params)

      const agg = this.aggregateWhere(where, params)

      return { rows, total: agg.count, aggregates: agg }
    },

    aggregateWhere(where, params) {
      const agg = db
        .prepare(
          `SELECT
             COUNT(*) as count,
             COALESCE(SUM(amount), 0) as total_amount,
             COALESCE(SUM(CASE WHEN type = 'income' THEN amount ELSE 0 END), 0) as total_income,
             COALESCE(SUM(CASE WHEN type = 'expense' THEN amount ELSE 0 END), 0) as total_expense,
             COALESCE(AVG(amount), 0) as avg_amount,
             COALESCE(MAX(amount), 0) as max_amount,
             COALESCE(MIN(amount), 0) as min_amount
           FROM transactions WHERE ${where}`
        )
        .get(...params)

      return {
        count: agg.count,
        totalAmount: agg.total_amount,
        totalIncome: agg.total_income,
        totalExpense: agg.total_expense,
        balance: agg.total_income - agg.total_expense,
        avgAmount: agg.avg_amount,
        maxAmount: agg.max_amount,
        minAmount: agg.min_amount
      }
    },

    findMatching({ name, amount, type, txDate }) {
      return db
        .prepare(
          `SELECT id FROM transactions
           WHERE is_deleted = 0 AND name = ? AND amount = ? AND type = ? AND tx_date = ?
           LIMIT 1`
        )
        .get(name, amount, type, txDate)
    },

    insertMany(items = []) {
      if (items.length === 0) return []
      const stmt = db.prepare(
        `INSERT INTO transactions (name, amount, type, tx_date, notes, color_label, created_by)
         VALUES (?, ?, ?, ?, ?, ?, ?)`
      )
      const insert = db.transaction((rows) => {
        const created = []
        for (const row of rows) {
          const result = stmt.run(
            row.name,
            row.amount,
            row.type,
            row.txDate,
            row.notes ?? '',
            row.colorLabel ?? null,
            row.createdBy ?? null
          )
          created.push(this.findById(result.lastInsertRowid))
        }
        return created
      })
      return insert(items)
    },

    insert({ name, amount, type, txDate, notes, colorLabel, createdBy }) {
      const result = db
        .prepare(
          `INSERT INTO transactions (name, amount, type, tx_date, notes, color_label, created_by)
           VALUES (?, ?, ?, ?, ?, ?, ?)`
        )
        .run(name, amount, type, txDate, notes ?? '', colorLabel ?? null, createdBy ?? null)
      return this.findById(result.lastInsertRowid)
    },

    update(id, fields) {
      const current = this.findById(id)
      if (!current) return null

      const merged = {
        name: fields.name ?? current.name,
        amount: fields.amount ?? current.amount,
        type: fields.type ?? current.type,
        tx_date: fields.txDate ?? fields.tx_date ?? current.tx_date,
        notes: fields.notes ?? current.notes,
        color_label: fields.colorLabel ?? fields.color_label ?? current.color_label
      }

      db.prepare(
        `UPDATE transactions
         SET name = ?, amount = ?, type = ?, tx_date = ?, notes = ?, color_label = ?,
             updated_at = datetime('now')
         WHERE id = ?`
      ).run(
        merged.name,
        merged.amount,
        merged.type,
        merged.tx_date,
        merged.notes,
        merged.color_label,
        id
      )
      return this.findById(id)
    },

    softDelete(id) {
      db.prepare("UPDATE transactions SET is_deleted = 1, updated_at = datetime('now') WHERE id = ?").run(
        id
      )
    },

    softDeleteMany(ids = []) {
      if (!ids.length) return 0
      const del = db.transaction((idList) => {
        const stmt = db.prepare("UPDATE transactions SET is_deleted = 1, updated_at = datetime('now') WHERE id = ?")
        let count = 0
        for (const id of idList) {
          const result = stmt.run(id)
          count += result.changes
        }
        return count
      })
      return del(ids)
    },

    summary() {
      const totals = db
        .prepare(
          `SELECT
             COALESCE(SUM(CASE WHEN type = 'income' THEN amount ELSE 0 END), 0) as total_income,
             COALESCE(SUM(CASE WHEN type = 'expense' THEN amount ELSE 0 END), 0) as total_expense,
             COUNT(*) as tx_count
           FROM transactions WHERE is_deleted = 0`
        )
        .get()

      const highestExpense = db
        .prepare(
          `SELECT * FROM transactions WHERE type = 'expense' AND is_deleted = 0
           ORDER BY amount DESC LIMIT 1`
        )
        .get()

      const highestIncome = db
        .prepare(
          `SELECT * FROM transactions WHERE type = 'income' AND is_deleted = 0
           ORDER BY amount DESC LIMIT 1`
        )
        .get()

      const periodCounts = db
        .prepare(
          `SELECT
             SUM(CASE WHEN tx_date = date('now') THEN 1 ELSE 0 END) as today,
             SUM(CASE WHEN tx_date >= date('now', 'weekday 0', '-6 days') THEN 1 ELSE 0 END) as this_week,
             SUM(CASE WHEN strftime('%Y-%m', tx_date) = strftime('%Y-%m', 'now') THEN 1 ELSE 0 END) as this_month,
             SUM(CASE WHEN strftime('%Y', tx_date) = strftime('%Y', 'now') THEN 1 ELSE 0 END) as this_year
           FROM transactions WHERE is_deleted = 0`
        )
        .get()

      const avgDaily = db
        .prepare(
          `SELECT COALESCE(AVG(daily_total), 0) as avg_daily FROM (
             SELECT tx_date, SUM(CASE WHEN type = 'expense' THEN amount ELSE 0 END) as daily_total
             FROM transactions WHERE is_deleted = 0
             GROUP BY tx_date
           )`
        )
        .get()

      const avgMonthly = db
        .prepare(
          `SELECT COALESCE(AVG(monthly_total), 0) as avg_monthly FROM (
             SELECT strftime('%Y-%m', tx_date) as m,
                    SUM(CASE WHEN type = 'expense' THEN amount ELSE 0 END) as monthly_total
             FROM transactions WHERE is_deleted = 0
             GROUP BY m
           )`
        )
        .get()

      const frequentNames = db
        .prepare(
          `SELECT name, COUNT(*) as count FROM transactions WHERE is_deleted = 0
           GROUP BY name ORDER BY count DESC LIMIT 8`
        )
        .all()

      return {
        ...totals,
        highestExpense,
        highestIncome,
        periodCounts,
        avgDaily: avgDaily.avg_daily,
        avgMonthly: avgMonthly.avg_monthly,
        frequentNames
      }
    },

    monthlyTrend({ from, to } = {}) {
      const { clause, params } = buildDateFilter(from, to)
      return db
        .prepare(
          `SELECT
             strftime('%Y-%m', tx_date) as month,
             COALESCE(SUM(CASE WHEN type = 'income' THEN amount ELSE 0 END), 0) as income,
             COALESCE(SUM(CASE WHEN type = 'expense' THEN amount ELSE 0 END), 0) as expense
           FROM transactions
           WHERE is_deleted = 0${clause}
           GROUP BY month
           ORDER BY month ASC`
        )
        .all(...params)
    },

    dailyTrend({ from, to } = {}) {
      const { clause, params } = buildDateFilter(from, to)
      return db
        .prepare(
          `SELECT tx_date as date,
             COALESCE(SUM(CASE WHEN type = 'income' THEN amount ELSE 0 END), 0) as income,
             COALESCE(SUM(CASE WHEN type = 'expense' THEN amount ELSE 0 END), 0) as expense,
             COUNT(*) as count
           FROM transactions
           WHERE is_deleted = 0${clause}
           GROUP BY tx_date ORDER BY tx_date ASC`
        )
        .all(...params)
    },

    weeklyTrend({ from, to } = {}) {
      const { clause, params } = buildDateFilter(from, to)
      return db
        .prepare(
          `SELECT strftime('%Y-W%W', tx_date) as week,
             COALESCE(SUM(CASE WHEN type = 'income' THEN amount ELSE 0 END), 0) as income,
             COALESCE(SUM(CASE WHEN type = 'expense' THEN amount ELSE 0 END), 0) as expense
           FROM transactions
           WHERE is_deleted = 0${clause}
           GROUP BY week ORDER BY week ASC`
        )
        .all(...params)
    },

    yearlyTrend({ from, to } = {}) {
      const { clause, params } = buildDateFilter(from, to)
      return db
        .prepare(
          `SELECT strftime('%Y', tx_date) as year,
             COALESCE(SUM(CASE WHEN type = 'income' THEN amount ELSE 0 END), 0) as income,
             COALESCE(SUM(CASE WHEN type = 'expense' THEN amount ELSE 0 END), 0) as expense
           FROM transactions WHERE is_deleted = 0${clause}
           GROUP BY year ORDER BY year ASC`
        )
        .all(...params)
    },

    balanceOverTime({ from, to } = {}) {
      const { clause, params } = buildDateFilter(from, to)
      const rows = db
        .prepare(
          `SELECT tx_date as date,
             SUM(CASE WHEN type = 'income' THEN amount ELSE -amount END) as delta
           FROM transactions WHERE is_deleted = 0${clause}
           GROUP BY tx_date ORDER BY tx_date ASC`
        )
        .all(...params)
      let balance = 0
      return rows.map((r) => {
        balance += r.delta
        return { date: r.date, balance }
      })
    },

    topCategories(limit = 8, { from, to } = {}) {
      const { clause, params } = buildDateFilter(from, to)
      return db
        .prepare(
          `SELECT name, SUM(amount) as total, COUNT(*) as count
           FROM transactions WHERE type = 'expense' AND is_deleted = 0${clause}
           GROUP BY name ORDER BY total DESC LIMIT ?`
        )
        .all(...params, limit)
    },

    topIncomeSources(limit = 8, { from, to } = {}) {
      const { clause, params } = buildDateFilter(from, to)
      return db
        .prepare(
          `SELECT name, SUM(amount) as total, COUNT(*) as count
           FROM transactions WHERE type = 'income' AND is_deleted = 0${clause}
           GROUP BY name ORDER BY total DESC LIMIT ?`
        )
        .all(...params, limit)
    },

    largestTransactions(limit = 10, { from, to } = {}) {
      const { clause, params } = buildDateFilter(from, to)
      return db
        .prepare(
          `SELECT * FROM transactions WHERE is_deleted = 0${clause}
           ORDER BY amount DESC LIMIT ?`
        )
        .all(...params, limit)
    },

    distributionByType({ from, to } = {}) {
      const { clause, params } = buildDateFilter(from, to)
      return db
        .prepare(
          `SELECT type, SUM(amount) as total, COUNT(*) as count
           FROM transactions WHERE is_deleted = 0${clause} GROUP BY type`
        )
        .all(...params)
    },

    recent(limit = 8) {
      return db
        .prepare(
          `SELECT * FROM transactions WHERE is_deleted = 0
           ORDER BY created_at DESC LIMIT ?`
        )
        .all(limit)
    },

    reportForRange(from, to) {
      const txs = db
        .prepare(
          `SELECT * FROM transactions WHERE is_deleted = 0 AND tx_date >= ? AND tx_date <= ?
           ORDER BY tx_date ASC`
        )
        .all(from, to)

      const totals = db
        .prepare(
          `SELECT
             COALESCE(SUM(CASE WHEN type = 'income' THEN amount ELSE 0 END), 0) as income,
             COALESCE(SUM(CASE WHEN type = 'expense' THEN amount ELSE 0 END), 0) as expense,
             COUNT(*) as count,
             COALESCE(AVG(amount), 0) as avg_amount,
             COALESCE(MAX(amount), 0) as max_amount,
             COALESCE(MIN(amount), 0) as min_amount
           FROM transactions WHERE is_deleted = 0 AND tx_date >= ? AND tx_date <= ?`
        )
        .get(from, to)

      const highestExpense = db
        .prepare(
          `SELECT * FROM transactions WHERE type = 'expense' AND is_deleted = 0
           AND tx_date >= ? AND tx_date <= ? ORDER BY amount DESC LIMIT 1`
        )
        .get(from, to)

      const lowestExpense = db
        .prepare(
          `SELECT * FROM transactions WHERE type = 'expense' AND is_deleted = 0
           AND tx_date >= ? AND tx_date <= ? ORDER BY amount ASC LIMIT 1`
        )
        .get(from, to)

      const dailyBreakdown = db
        .prepare(
          `SELECT tx_date as date,
             COALESCE(SUM(CASE WHEN type = 'expense' THEN amount ELSE 0 END), 0) as expense,
             COALESCE(SUM(CASE WHEN type = 'income' THEN amount ELSE 0 END), 0) as income,
             COUNT(*) as count
           FROM transactions WHERE is_deleted = 0 AND tx_date >= ? AND tx_date <= ?
           GROUP BY tx_date ORDER BY tx_date ASC`
        )
        .all(from, to)

      return { txs, totals, highestExpense, lowestExpense, dailyBreakdown, from, to }
    },

    statistics({ from, to } = {}) {
      const { clause, params } = buildDateFilter(from, to)
      const amounts = db
        .prepare(`SELECT amount FROM transactions WHERE is_deleted = 0${clause} ORDER BY amount ASC`)
        .all(...params)
        .map((r) => r.amount)

      const median =
        amounts.length === 0
          ? 0
          : amounts.length % 2 === 0
            ? (amounts[amounts.length / 2 - 1] + amounts[amounts.length / 2]) / 2
            : amounts[Math.floor(amounts.length / 2)]

      const mostActiveDay = db
        .prepare(
          `SELECT strftime('%w', tx_date) as dow, COUNT(*) as count
           FROM transactions WHERE is_deleted = 0${clause} GROUP BY dow ORDER BY count DESC LIMIT 1`
        )
        .get(...params)

      const mostActiveMonth = db
        .prepare(
          `SELECT strftime('%m', tx_date) as month, COUNT(*) as count
           FROM transactions WHERE is_deleted = 0${clause} GROUP BY month ORDER BY count DESC LIMIT 1`
        )
        .get(...params)

      const highestExpenseMonth = db
        .prepare(
          `SELECT strftime('%Y-%m', tx_date) as month, SUM(amount) as total
           FROM transactions WHERE type = 'expense' AND is_deleted = 0${clause}
           GROUP BY month ORDER BY total DESC LIMIT 1`
        )
        .get(...params)

      const monthlyGrowth = db
        .prepare(
          `SELECT strftime('%Y-%m', tx_date) as month,
             SUM(CASE WHEN type = 'expense' THEN amount ELSE 0 END) as expense
           FROM transactions WHERE is_deleted = 0${clause}
           GROUP BY month ORDER BY month ASC`
        )
        .all(...params)

      return {
        median,
        mostActiveDay,
        mostActiveMonth,
        highestExpenseMonth,
        monthlyGrowth,
        transactionCount: amounts.length
      }
    },

    findDuplicates() {
      return db
        .prepare(
          `SELECT name, amount, tx_date, type, COUNT(*) as count
           FROM transactions WHERE is_deleted = 0
           GROUP BY name, amount, tx_date, type HAVING count > 1`
        )
        .all()
    },

    findLargeTransactions(threshold = 1000) {
      return db
        .prepare(
          `SELECT * FROM transactions WHERE is_deleted = 0 AND amount >= ?
           ORDER BY amount DESC LIMIT 20`
        )
        .all(threshold)
    },

    totalsByPerson({ from, to, sortBy = 'balance' } = {}) {
      const { clause, params } = buildDateFilter(from, to)
      const orderBy = {
        name: 'name COLLATE NOCASE ASC',
        balance: 'balance DESC',
        income: 'income DESC',
        expense: 'expense DESC',
        count: 'count DESC'
      }[sortBy] ?? 'balance DESC'

      return db
        .prepare(
          `SELECT
             name,
             COUNT(*) as count,
             COALESCE(SUM(CASE WHEN type = 'income' THEN amount ELSE 0 END), 0) as income,
             COALESCE(SUM(CASE WHEN type = 'expense' THEN amount ELSE 0 END), 0) as expense,
             COALESCE(SUM(CASE WHEN type = 'income' THEN amount ELSE -amount END), 0) as balance
           FROM transactions
           WHERE is_deleted = 0${clause}
           GROUP BY name
           ORDER BY ${orderBy}`
        )
        .all(...params)
    }
  }
}

export function advanceRecurringDate(dateStr, frequency) {
  const d = parseISO(dateStr)
  switch (frequency) {
    case 'daily':
      return format(addDays(d, 1), 'yyyy-MM-dd')
    case 'weekly':
      return format(addWeeks(d, 1), 'yyyy-MM-dd')
    case 'monthly':
      return format(addMonths(d, 1), 'yyyy-MM-dd')
    case 'quarterly':
      return format(addMonths(d, 3), 'yyyy-MM-dd')
    case 'yearly':
      return format(addYears(d, 1), 'yyyy-MM-dd')
    default:
      return format(addMonths(d, 1), 'yyyy-MM-dd')
  }
}

export { dateRangeForPreset, buildSearchClause }
