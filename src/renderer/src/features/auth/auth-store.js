import { create } from 'zustand'

const TOKEN_KEY = 'ledger_session_token'

export const useAuthStore = create((set, get) => ({
  user: null,
  token: null,
  status: 'checking',

  async login(username, password) {
    const res = await window.api.auth.login({ username, password })
    if (!res.ok) return res
    localStorage.setItem(TOKEN_KEY, res.token)
    set({ user: res.user, token: res.token, status: 'authenticated' })
    return res
  },

  async logout() {
    const { token } = get()
    if (token) await window.api.auth.logout({ token })
    localStorage.removeItem(TOKEN_KEY)
    set({ user: null, token: null, status: 'guest' })
  },

  async restoreSession() {
    const token = localStorage.getItem(TOKEN_KEY)
    if (!token) {
      set({ status: 'guest' })
      return
    }
    const res = await window.api.auth.currentUser({ token })
    if (res.ok) {
      set({ user: res.user, token, status: 'authenticated' })
    } else {
      localStorage.removeItem(TOKEN_KEY)
      set({ user: null, token: null, status: 'guest' })
    }
  }
}))
