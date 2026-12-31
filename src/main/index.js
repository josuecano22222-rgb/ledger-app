import { app, shell, BrowserWindow, dialog } from 'electron'
import fs from 'fs'
import path, { join } from 'path'
import { createElectronPlatform } from '../platform/electron/index.js'
import { wireLedger, processRecurringOnStartup } from '../core/wire.js'
import { createLedgerApi } from '../core/api/create-api.js'
import { registerAuthIpc } from './ipc/auth-ipc.js'
import {
  registerTransactionsIpc,
  registerAuditIpc,
  registerReportsIpc,
  registerSettingsIpc,
  registerImportExportIpc
} from './ipc/app-ipc.js'

const isDev = !app.isPackaged

function getPreloadPath() {
  const dir = path.resolve(__dirname, '../preload')
  for (const file of ['index.cjs', 'index.js', 'index.mjs']) {
    const full = join(dir, file)
    if (fs.existsSync(full)) {
      if (isDev) console.log('[main] preload:', full)
      return full
    }
  }
  const fallback = join(dir, 'index.js')
  console.error('[main] preload not found, expected:', fallback)
  return fallback
}

function createMainWindow() {
  const win = new BrowserWindow({
    width: 1440,
    height: 900,
    minWidth: 1024,
    minHeight: 680,
    show: false,
    autoHideMenuBar: true,
    backgroundColor: '#0B0E14',
    webPreferences: {
      preload: getPreloadPath(),
      sandbox: false,
      contextIsolation: true,
      nodeIntegration: false
    }
  })

  win.webContents.on('did-fail-load', (_event, code, description) => {
    console.error('[main] renderer failed to load:', code, description)
  })

  win.webContents.on('preload-error', (_event, preloadPath, error) => {
    console.error('[main] preload error:', preloadPath, error)
  })

  win.on('ready-to-show', () => win.show())

  win.webContents.setWindowOpenHandler((details) => {
    shell.openExternal(details.url)
    return { action: 'deny' }
  })

  if (isDev && process.env['ELECTRON_RENDERER_URL']) {
    win.loadURL(process.env['ELECTRON_RENDERER_URL'])
  } else {
    win.loadFile(join(__dirname, '../renderer/index.html'))
  }
}

function wireDependencies() {
  const platform = createElectronPlatform({ dialog })
  const deps = wireLedger(platform)
  processRecurringOnStartup(deps)
  const api = createLedgerApi(deps)

  registerAuthIpc(api)
  registerTransactionsIpc(api)
  registerAuditIpc(api)
  registerReportsIpc(api)
  registerSettingsIpc(api)
  registerImportExportIpc(api)
}

app.whenReady().then(() => {
  wireDependencies()
  createMainWindow()

  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) createMainWindow()
  })
})

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') app.quit()
})
