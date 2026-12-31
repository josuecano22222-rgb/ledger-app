import { useState } from 'react'
import { ResponsiveModal } from './BottomSheet.jsx'
import { PrimaryButton, SecondaryButton } from '../ui/primitives.jsx'

export function useConfirmDialog() {
  const [state, setState] = useState(null)

  function confirm({ title, message, confirmLabel, cancelLabel, destructive = false }) {
    return new Promise((resolve) => {
      setState({ title, message, confirmLabel, cancelLabel, destructive, resolve })
    })
  }

  function close(result) {
    state?.resolve(result)
    setState(null)
  }

  const dialog = state ? (
    <ResponsiveModal title={state.title} onClose={() => close(false)}>
      <p className="text-sm text-ledger-slate leading-relaxed">{state.message}</p>
      <div className="flex gap-3 pt-4">
        <SecondaryButton className="flex-1 min-h-11" onClick={() => close(false)}>
          {state.cancelLabel}
        </SecondaryButton>
        <PrimaryButton
          className={`flex-1 min-h-11 ${state.destructive ? 'bg-ledger-red hover:brightness-110' : ''}`}
          onClick={() => close(true)}
        >
          {state.confirmLabel}
        </PrimaryButton>
      </div>
    </ResponsiveModal>
  ) : null

  return { confirm, dialog }
}

export function usePromptDialog() {
  const [state, setState] = useState(null)
  const [value, setValue] = useState('')

  function prompt({ title, message, placeholder, confirmLabel, cancelLabel, defaultValue = '' }) {
    return new Promise((resolve) => {
      setValue(defaultValue)
      setState({ title, message, placeholder, confirmLabel, cancelLabel, resolve })
    })
  }

  function close(result) {
    state?.resolve(result)
    setState(null)
    setValue('')
  }

  const dialog = state ? (
    <ResponsiveModal title={state.title} onClose={() => close(null)}>
      {state.message && <p className="text-sm text-ledger-slate mb-4">{state.message}</p>}
      <input
        autoFocus
        value={value}
        onChange={(e) => setValue(e.target.value)}
        placeholder={state.placeholder}
        className="w-full bg-ink border border-surface-border rounded-lg px-4 py-3 text-paper text-sm focus:border-ledger-brass transition-colors min-h-11"
      />
      <div className="flex gap-3 pt-4">
        <SecondaryButton className="flex-1 min-h-11" onClick={() => close(null)}>
          {state.cancelLabel}
        </SecondaryButton>
        <PrimaryButton className="flex-1 min-h-11" onClick={() => close(value.trim() || null)}>
          {state.confirmLabel}
        </PrimaryButton>
      </div>
    </ResponsiveModal>
  ) : null

  return { prompt, dialog }
}
