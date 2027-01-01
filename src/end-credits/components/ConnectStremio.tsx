import { useState, type FormEvent } from 'react'
import { Field } from '../../ds'
import { useDiary } from '../app/state'
import { keyIn } from '../lib/stremio'
import styles from '../styles'
import { More } from './bits'

/** Signing in, or the key for who can't. */
export function ConnectStremio() {
  const { connectStremio, stremio: s, online } = useDiary()
  const [v, setV] = useState({ email: '', password: '', key: '' })
  const go = (by: Parameters<typeof connectStremio>[0]) => async (e: FormEvent) => { e.preventDefault(); await connectStremio(by); setV({ email: '', password: '', key: '' }) }
  const off = s.busy || !online
  return (
    <div className={styles.connect}>
      <p>Your library and what you watch come in each time you open the app.</p>
      <p className={styles.quiet}>The app only reads, and never changes anything at Stremio. The key Stremio gives it opens your whole account, though, so it stays on this device, out of Notion and out of backups.</p>
      {s.error && <p className={styles.warn} role="alert">{s.error}</p>}
      <form onSubmit={go({ email: v.email, password: v.password })}>
        <Field label="Your Stremio email" type="email" autoComplete="username" value={v.email} onChange={(e) => setV({ ...v, email: e.target.value })} />
        <Field label="Password" type="password" autoComplete="current-password" value={v.password} onChange={(e) => setV({ ...v, password: e.target.value })} hint="Sent once, straight to Stremio, and not kept." />
        <button type="submit" className={styles.main} disabled={off || !v.email.trim() || !v.password}>{s.busy ? 'Connecting…' : 'Connect'}</button>
      </form>
      <More words="If you sign in with Facebook or Apple">
        <form onSubmit={go({ key: keyIn(v.key) })}>
          <ol className={styles.says}><li>Open <a href="https://web.stremio.com" target="_blank" rel="noopener noreferrer">web.stremio.com</a> on a computer and sign in.</li><li>Press F12, open <b>Application</b>, then <b>Local storage</b>, and copy the value of <b>profile</b>.</li><li>Paste it here. The app takes only the key out of it.</li></ol>
          <Field label="Key or profile" type="password" autoComplete="off" value={v.key} onChange={(e) => setV({ ...v, key: e.target.value })} error={v.key && !keyIn(v.key) ? 'There’s no key in that.' : undefined} />
          <button type="submit" className={styles.plain} disabled={off || !keyIn(v.key)}>Connect with the key</button>
        </form>
      </More>
    </div>
  )
}
