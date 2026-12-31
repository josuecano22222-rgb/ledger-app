import { Component } from 'react'

export default class ErrorBoundary extends Component {
  constructor(props) {
    super(props)
    this.state = { error: null }
  }

  static getDerivedStateFromError(error) {
    return { error }
  }

  componentDidCatch(error, info) {
    console.error('[ErrorBoundary]', error, info)
  }

  render() {
    if (this.state.error) {
      const message = this.state.error?.message ?? String(this.state.error)
      return (
        <div className="min-h-[50vh] flex items-center justify-center p-6">
          <div className="max-w-md text-center space-y-4">
            <div className="text-lg font-semibold text-paper">{this.props.title ?? 'Something went wrong'}</div>
            <div className="text-sm text-ledger-slate leading-relaxed break-words">{message}</div>
            <button
              type="button"
              onClick={() => {
                this.setState({ error: null })
                this.props.onRetry?.()
                window.location.hash = this.props.fallbackRoute ?? '#/transactions'
                window.location.reload()
              }}
              className="inline-flex items-center justify-center min-h-11 px-5 rounded-lg bg-ledger-brass text-brasstext text-sm font-medium hover:brightness-110 transition"
            >
              {this.props.retryLabel ?? 'Reload page'}
            </button>
          </div>
        </div>
      )
    }
    return this.props.children
  }
}
