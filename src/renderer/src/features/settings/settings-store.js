import { create } from 'zustand'

export const useSettingsStore = create((set, get) => ({
  settings: null,
  loaded: false,

  async load(token) {
    const res = await window.api.settings.get({ token })
    if (res.ok) {
      set({ settings: res.settings, loaded: true })
      applyTheme(res.settings.theme || 'dark')
    }
    return res
  },

  async update(token, partial) {
    const res = await window.api.settings.update({ token, settings: partial })
    if (res.ok) {
      set({ settings: res.settings })
      if (partial.theme) applyTheme(partial.theme)
    }
    return res
  }
}))

export function applyTheme(theme) {
  document.documentElement.dataset.theme = theme
}
