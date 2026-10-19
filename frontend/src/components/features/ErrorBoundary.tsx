import { Component, type ErrorInfo, type ReactNode } from 'react'
import { Button } from '@/components/ui'

interface State {
  error: Error | null
}

/** Last line of defence: a render crash shows a recoverable screen instead of a blank page. */
export class ErrorBoundary extends Component<{ children: ReactNode }, State> {
  state: State = { error: null }

  static getDerivedStateFromError(error: Error): State {
    return { error }
  }

  componentDidCatch(error: Error, info: ErrorInfo) {
    console.error('Unhandled UI error', error, info.componentStack)
  }

  render() {
    if (!this.state.error) return this.props.children
    return (
      <div className="mx-auto flex min-h-dvh max-w-xl items-center p-6">
        <div role="alert" className="brut w-full bg-sev-critical p-6 text-ink shadow-brut-lg">
          <h1 className="text-3xl">UI crashed</h1>
          <p className="mt-2 break-words font-mono text-sm normal-case">{this.state.error.message}</p>
          <div className="mt-5 flex gap-3">
            <Button variant="secondary" onClick={() => this.setState({ error: null })}>
              Try again
            </Button>
            <Button variant="ghost" onClick={() => window.location.assign('/')}>
              Go to dashboard
            </Button>
          </div>
        </div>
      </div>
    )
  }
}
