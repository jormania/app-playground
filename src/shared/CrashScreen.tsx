import { Component, type CSSProperties, type ErrorInfo, type ReactNode } from 'react'
import { UpdateNotice } from './UpdateNotice'

/**
 * Last line of defence for every app: a render that throws shows this instead
 * of the blank page React leaves behind, with a way back and the details to
 * copy out of a phone. It touches nothing saved.
 *
 * Styled inline with the browser's own system colours, on purpose: it has to
 * work when the app's CSS is what failed, and the legacy apps may not import
 * src/ds. While all is well it only adds UpdateNotice, "a newer version is ready".
 * `dark` holds it dark whatever the phone is set to (Yoru).
 */

interface Props { app: string; dark?: boolean; children: ReactNode }
interface State { failed: boolean; error: unknown; where: string; copied: 'no' | 'yes' | 'refused' }

/** Plain text for a bug report. The path only: a query or hash can carry what you typed. */
export function crashDetails(app: string, error: unknown, where: string, now = new Date()): string {
  const e = error instanceof Error ? error : null
  return [
    `${app} stopped`,
    `When: ${now.toISOString()}`,
    `Page: ${window.location.pathname}`,
    `Browser: ${navigator.userAgent}`,
    '',
    e?.stack || String(error),
    where ? `\nIn:${where}` : '',
  ].join('\n').trim()
}

const button: CSSProperties = {
  font: 'inherit', minHeight: 44, padding: '0 20px', borderRadius: 10, cursor: 'pointer',
  border: '1px solid currentColor', background: 'transparent', color: 'inherit',
}

export class CrashScreen extends Component<Props, State> {
  state: State = { failed: false, error: null, where: '', copied: 'no' }

  static getDerivedStateFromError(error: unknown): Partial<State> {
    return { failed: true, error }
  }

  componentDidCatch(error: unknown, info: ErrorInfo) {
    console.error(`${this.props.app} crashed:`, error, info.componentStack)
    this.setState({ where: info.componentStack ?? '' })
  }

  copy = async () => {
    try {
      await navigator.clipboard.writeText(crashDetails(this.props.app, this.state.error, this.state.where))
      this.setState({ copied: 'yes' })
    } catch {
      this.setState({ copied: 'refused' })
    }
  }

  render() {
    const { failed, error, where, copied } = this.state
    if (!failed) return <>{this.props.children}<UpdateNotice /></>
    return (
      <main role="alert" style={{
        colorScheme: this.props.dark ? 'dark' : 'light dark', background: 'Canvas', color: 'CanvasText',
        position: 'fixed', inset: 0, overflow: 'auto', boxSizing: 'border-box', padding: '15vh 24px 32px',
        font: '16px/1.5 system-ui, sans-serif', textAlign: 'left',
      }}>
        <div style={{ maxWidth: 480, margin: '0 auto' }}>
          <h1 style={{ font: '600 24px/1.25 system-ui, sans-serif', margin: '0 0 12px', color: 'inherit' }}>{this.props.app} stopped working</h1>
          <p style={{ margin: '0 0 24px' }}>Reloading usually fixes it. What you’d already saved hasn’t been touched.</p>
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 12 }}>
            <button type="button" style={{ ...button, background: 'CanvasText', color: 'Canvas' }} onClick={() => window.location.reload()}>Reload</button>
            <button type="button" style={button} onClick={() => void this.copy()}>{copied === 'yes' ? 'Copied' : 'Copy details'}</button>
          </div>
          {copied === 'refused' && <p style={{ margin: '16px 0 0' }}>The browser refused to copy. Open the details below and select the text.</p>}
          <details style={{ marginTop: 24 }} open={copied === 'refused' || undefined}>
            <summary style={{ cursor: 'pointer', padding: '8px 0' }}>What went wrong</summary>
            <pre style={{ whiteSpace: 'pre-wrap', overflowWrap: 'anywhere', userSelect: 'text', font: '12px/1.5 ui-monospace, monospace', margin: '8px 0 0' }}>
              {crashDetails(this.props.app, error, where)}
            </pre>
          </details>
        </div>
      </main>
    )
  }
}
