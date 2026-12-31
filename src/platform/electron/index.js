import Database from 'better-sqlite3'
import { app, BrowserWindow } from 'electron'
import path from 'path'
import fs from 'fs'
import { wrapBetterSqlite3 } from '../../core/db/adapters/better-sqlite.js'
import {
  backupDatabaseFile,
  replaceDatabaseFile,
  validateDatabaseFile
} from './sqlite-file-ops.js'

function delay(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms))
}

async function renderHtmlToPdf(html, { landscape = false } = {}) {
  const win = new BrowserWindow({
    show: false,
    width: landscape ? 1400 : 900,
    height: 1200,
    webPreferences: {
      sandbox: true,
      contextIsolation: true,
      nodeIntegration: false,
      javascript: false
    }
  })

  try {
    await win.loadURL(`data:text/html;charset=utf-8,${encodeURIComponent(html)}`)
    await delay(250)
    const pdf = await win.webContents.printToPDF({
      printBackground: true,
      landscape: Boolean(landscape),
      pageSize: 'A4',
      preferCSSPageSize: true
    })
    return pdf
  } finally {
    if (!win.isDestroyed()) win.destroy()
  }
}

export function createElectronPlatform({ dialog } = {}) {
  let openNative = null
  let dbFilePath = null

  const fsApi = {
    existsSync: fs.existsSync.bind(fs),
    mkdirSync: fs.mkdirSync.bind(fs),
    readFileSync: fs.readFileSync.bind(fs),
    writeFileSync: fs.writeFileSync.bind(fs),
    copyFileSync: fs.copyFileSync.bind(fs),
    readdirSync: fs.readdirSync.bind(fs),
    statSync: fs.statSync.bind(fs),
    unlinkSync: fs.unlinkSync.bind(fs),
    basename: path.basename.bind(path),
    join: path.join.bind(path),
    extname: path.extname.bind(path)
  }

  return {
    name: 'electron',
    getUserDataPath() {
      return app.getPath('userData')
    },
    fs: fsApi,
    dialogs: {
      showOpenDialog(options) {
        if (!dialog) return null
        const result = dialog.showOpenDialogSync(options)
        return result?.length ? result : null
      },
      showSaveDialog(options) {
        if (!dialog) return null
        return dialog.showSaveDialogSync(options) ?? null
      }
    },
    pdf: {
      async printToPdf(html, options = {}) {
        return renderHtmlToPdf(html, options)
      }
    },
    openDatabase() {
      const userDataDir = app.getPath('userData')
      if (!fs.existsSync(userDataDir)) fs.mkdirSync(userDataDir, { recursive: true })
      const dbPath = path.join(userDataDir, 'ledger.db')
      const native = new Database(dbPath)
      native.pragma('journal_mode = WAL')
      native.pragma('foreign_keys = ON')
      openNative = native
      dbFilePath = dbPath
      return { native, adapter: wrapBetterSqlite3(native), dbPath }
    },
    async persistDatabase() {},
    async reloadDatabase() {
      return null
    },
    getNativeDatabase() {
      return openNative
    },
    /** Consistent copy of the live database (includes committed WAL pages). */
    backupDatabase(filename) {
      const destination = path.join(app.getPath('userData'), 'backups', path.basename(filename))
      const result = backupDatabaseFile(openNative, destination)
      return { filename: path.basename(filename), size: result.size }
    },
    backupDatabaseSync(filename) {
      return this.backupDatabase(filename)
    },
    validateDatabaseFile(filePath) {
      return validateDatabaseFile(filePath)
    },
    replaceDatabaseFromFile(srcPath) {
      if (!dbFilePath) dbFilePath = path.join(app.getPath('userData'), 'ledger.db')
      return replaceDatabaseFile(srcPath, dbFilePath)
    },
    closeDatabase() {
      if (openNative && openNative.open) openNative.close()
      openNative = null
    },
    dbPath() {
      return dbFilePath ?? path.join(app.getPath('userData'), 'ledger.db')
    },
    relaunch() {
      // Give the IPC reply time to reach the renderer before restarting.
      setTimeout(() => {
        app.relaunch()
        app.exit(0)
      }, 400)
    }
  }
}
