import { ipcMain } from 'electron'
import { IPC } from '../../shared/ipc-channels.js'

function safeHandle(channel, handler) {
  ipcMain.removeHandler(channel)
  ipcMain.handle(channel, async (_event, payload) => handler(payload ?? {}))
}

export function registerAuthIpc(api) {
  safeHandle(IPC.AUTH_LOGIN, api.auth.login)
  safeHandle(IPC.AUTH_LOGOUT, api.auth.logout)
  safeHandle(IPC.AUTH_CURRENT_USER, api.auth.currentUser)
  safeHandle(IPC.AUTH_CHANGE_PASSWORD, api.auth.changePassword)
  safeHandle(IPC.AUTH_REGISTER_USER, api.auth.registerUser)
  safeHandle(IPC.AUTH_SETUP_REQUIRED, api.auth.setupRequired)
  safeHandle(IPC.AUTH_SETUP_OWNER, api.auth.setupOwner)
  safeHandle(IPC.AUTH_COMPLETE_PASSWORD_CHANGE, api.auth.completePasswordChange)
  safeHandle(IPC.USERS_LIST, api.users.list)
  safeHandle(IPC.USERS_UPDATE_ROLE, api.users.updateRole)
  safeHandle(IPC.USERS_DEACTIVATE, api.users.setActive)
}
