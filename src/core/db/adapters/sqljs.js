export function wrapSqlJs(nativeDb, { onPersist } = {}) {
  function schedulePersist() {
    if (onPersist) onPersist(nativeDb)
  }

  return {
    exec(sql) {
      nativeDb.exec(sql)
      schedulePersist()
    },
    pragma(key, value) {
      if (value !== undefined) {
        nativeDb.run(`PRAGMA ${key} = ${value}`)
        schedulePersist()
      }
    },
    prepare(sql) {
      return {
        get(...params) {
          const stmt = nativeDb.prepare(sql)
          try {
            if (params.length) stmt.bind(params)
            if (!stmt.step()) return undefined
            return stmt.getAsObject()
          } finally {
            stmt.free()
          }
        },
        all(...params) {
          const stmt = nativeDb.prepare(sql)
          try {
            if (params.length) stmt.bind(params)
            const rows = []
            while (stmt.step()) rows.push(stmt.getAsObject())
            return rows
          } finally {
            stmt.free()
          }
        },
        run(...params) {
          const stmt = nativeDb.prepare(sql)
          try {
            if (params.length) stmt.bind(params)
            stmt.step()
            const changes = nativeDb.getRowsModified()
            const lastIdResult = nativeDb.exec('SELECT last_insert_rowid() AS id')
            const lastInsertRowid = lastIdResult[0]?.values[0][0] ?? 0
            schedulePersist()
            return { changes, lastInsertRowid }
          } finally {
            stmt.free()
          }
        }
      }
    },
    transaction(fn) {
      return (...args) => {
        nativeDb.run('BEGIN')
        try {
          const result = fn(...args)
          nativeDb.run('COMMIT')
          schedulePersist()
          return result
        } catch (err) {
          nativeDb.run('ROLLBACK')
          throw err
        }
      }
    },
    export() {
      return nativeDb.export()
    },
    close() {
      nativeDb.close()
    }
  }
}
