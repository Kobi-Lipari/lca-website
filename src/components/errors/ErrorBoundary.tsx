import { Component, type ErrorInfo, type ReactNode } from 'react'
import { Link } from 'react-router-dom'

import { Button } from '@/components/ui/button'
import { isFileFailure } from '@/lib/fileFailure'

interface Props {
  children: ReactNode
  /** When this changes, the error screen is put away and the children are drawn again: the page boundary passes the address. */
  resetKey?: string
}

interface State {
  hasError: boolean
  /** A page's own file would not come, which is a matter of the connection. */
  file: boolean
  /** Try again was pressed with no signal. */
  offline: boolean
}

const CLEAR: State = { hasError: false, file: false, offline: false }

export class ErrorBoundary extends Component<Props, State> {
  state: State = CLEAR

  static getDerivedStateFromError(error: unknown): State {
    return { hasError: true, file: isFileFailure(error), offline: false }
  }

  componentDidCatch(error: Error, info: ErrorInfo) {
    console.error('Application error:', error, info)
  }

  componentDidUpdate(before: Props) {
    if (this.state.hasError && before.resetKey !== this.props.resetKey) this.setState(CLEAR)
  }

  render() {
    if (this.state.hasError) {
      const { file, offline } = this.state
      return (
        <div
          className="mx-auto flex max-w-lg flex-col items-center px-4 sm:px-6 py-24 text-center"
          role="alert"
        >
          <h1 className="text-2xl font-bold text-ink">
            Something went wrong
          </h1>
          <p className="mt-2 text-muted-foreground">
            {file
              ? 'This page could not load. Check your connection and try again.'
              : 'An unexpected error occurred. Please refresh the page or return home.'}
          </p>
          {offline && <p className="mt-2 font-semibold text-ink">No connection</p>}
          <div className="mt-6 flex gap-3">
            <Button
              type="button"
              className="min-h-11"
              onClick={() => {
                // A reload with no signal would leave the site for the browser's own offline page.
                if (navigator.onLine === false) this.setState({ offline: true })
                else window.location.reload()
              }}
            >
              {file ? 'Try again' : 'Refresh'}
            </Button>
            <Button asChild variant="outline" className="min-h-11">
              {/* Cleared once the address has changed, so the page that failed is not drawn again on the way. */}
              <Link to="/" onClick={() => { setTimeout(() => this.setState(CLEAR), 0) }}>Go home</Link>
            </Button>
          </div>
        </div>
      )
    }

    return this.props.children
  }
}
