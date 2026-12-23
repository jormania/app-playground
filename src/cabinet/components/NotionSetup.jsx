import { useEffect, useId, useState } from 'react'
import { useSharedNotionToken } from '../../shared/notionShared'
import styles from '../../shared/panels.module.css'
import { CONNECTIONS, connectApps, connectionsNow, disconnectApps, lookAround } from '../lib/notionSetup'
import { serverTokenLines } from '../lib/serverTokens'
import own from './AllApps.module.css'

const list = (names) => new Intl.ListFormat('en-GB').format(names)
const apps = (n) => `${n} ${n === 1 ? 'app' : 'apps'}`
const main = `${styles.button} ${styles.main}`

/** One line on each app: what this token can't open, or what ticking it changes. */
function say({ app, state, closed, unset, ok, old, waiting }) {
  if (old) {
    const one = old.labels.length === 1
    const saved = `This device has ${one ? 'an older link' : 'older links'} saved for ${list(old.labels)}, which your integration can’t open. Your “Cabinet setup” page has ${one ? 'another' : 'others'}.`
    if (old.how === 'offer') return `${saved} Tick it to use ${one ? 'that one' : 'those'} here. Nothing in Notion changes.`
    if (old.how === 'queued') return `${saved} But there are changes here that haven’t been sent. Open ${app.title} and let them send, or discard them, then check again.`
    return `${saved} Change ${one ? 'it' : 'them'} in ${app.title}’s own Settings.`
  }
  if (unset.length) return `Needs its links: ${list(unset)}. Connect it once in its own Settings, with this token.`
  if (!ok) return `Your integration can’t open ${list(closed)}. In Notion, open ${closed.length === 1 ? 'it' : 'each one'}, tap •••, then Connections, and add the integration. Then check again here${waiting ? ', and it will be ticked for you' : ''}.`
  const now = state === 'shared' ? 'Uses this already' : state === 'own' ? 'Has its own token now; keeps its databases' : app.data ? `Not connected. ${app.data}` : 'Not connected yet'
  return closed.length ? `${now}. Works without ${list(closed)}, which can’t be opened` : now
}

/**
 * One Notion token for all the apps: it is tried on every app's databases first, then put in the
 * ones that are ticked. Any app can be given another in its own Settings, and is then left alone.
 */
export function NotionSetup({ onDone = () => {} }) {
  const id = useId()
  const saved = useSharedNotionToken()
  const [draft, setDraft] = useState('')
  const [mode, setMode] = useState('rest')
  const [step, setStep] = useState('')
  const [look, setLook] = useState(null)
  const [chosen, setChosen] = useState([])
  const [said, setSaid] = useState(null)
  const [, again] = useState(0)
  // Coming back from an app that was connected, or changed, on its own.
  useEffect(() => {
    const seen = () => { if (document.visibilityState === 'visible') again((n) => n + 1) }
    document.addEventListener('visibilitychange', seen)
    return () => document.removeEventListener('visibilitychange', seen)
  }, [])

  // The jobs on the server have tokens of their own, which nothing on this device can change.
  const [server, setServer] = useState(null)
  useEffect(() => {
    let live = true
    setServer(null)
    if (saved) void serverTokenLines(saved).then((lines) => { if (live) setServer(lines) })
    return () => { live = false }
  }, [saved])

  const now = connectionsNow(CONNECTIONS, saved)
  const of = (state) => now.filter((a) => a.state === state).map((a) => a.app.title)
  const busy = !!step

  async function check(token) {
    setSaid(null)
    setLook(null)
    setStep('Asking Notion…')
    try {
      const found = await lookAround(token, { step: (title) => setStep(`Checking ${title}…`) })
      setLook(found)
      setChosen(found.apps.filter((a) => a.chosen).map((a) => a.app.id))
    } catch (e) {
      setSaid({ bad: true, text: e.message || 'Notion couldn’t be reached. Nothing was changed.' })
    }
    setStep('')
  }
  async function connect() {
    setStep('Connecting…')
    try {
      const { done, failed, listed } = await connectApps(look, chosen)
      setSaid({
        bad: failed.length > 0,
        text: [
          done.length ? `Connected ${apps(done.length)}. Close any that are open, and open them again.` : '',
          failed.length ? `${list(failed)} couldn’t be changed here.` : '',
          listed ? 'The list of databases is in your Notion, for your next device.' : 'The list of databases couldn’t be saved to Notion. Check again later, or a new device will ask for the links.',
        ].filter(Boolean).join(' '),
      })
      setLook(null)
      setDraft('')
      setMode('rest')
      onDone()
    } catch (e) {
      setSaid({ bad: true, text: e.message })
    }
    setStep('')
  }
  async function leave() {
    const failed = await disconnectApps()
    onDone()
    setMode('rest')
    setSaid(failed.length
      ? { bad: true, text: `${list(failed)} still ${failed.length === 1 ? 'has' : 'have'} changes to send, so the token stays for now. Open ${failed.length === 1 ? 'it' : 'them'} online first.` }
      : { text: 'Removed from this device. Nothing in Notion was changed.' })
  }
  const stop = () => { setLook(null); setDraft(''); setMode('rest'); setSaid(null) }
  const flip = (app) => setChosen((c) => (c.includes(app) ? c.filter((x) => x !== app) : [...c, app]))

  return (
    <section className={styles.panel} aria-label="Notion">
      <h3 className={styles.title}>Notion</h3>
      <p>{saved
        ? `${of('shared').length ? `${apps(of('shared').length)} ${of('shared').length === 1 ? 'uses' : 'use'} the token kept here.` : 'A token is kept here, and no app uses it yet.'}`
        : 'One token for all the apps that use Notion.'}
      </p>
      {look ? (
        <form className={styles.formWide} onSubmit={(e) => { e.preventDefault(); if (chosen.length && !busy) void connect() }}>
          <p>Nothing has been changed yet. {look.setup ? 'The databases come from your “Cabinet setup” page.' : 'There is no “Cabinet setup” page in your Notion yet; one is made when you connect.'}</p>
          <div className={own.choose} role="group" aria-label="Apps to connect">
            {look.apps.map((a) => (
              <label key={a.app.id}>
                <input type="checkbox" checked={chosen.includes(a.app.id)} disabled={!a.ok || busy} onChange={() => flip(a.app.id)} />
                <span>{a.app.title}<small>{say(a)}</small></span>
              </label>
            ))}
          </div>
          <div className={styles.actions}>
            <button type="submit" className={main} disabled={busy || !chosen.length}>Connect {apps(chosen.length)}</button>
            <button type="button" className={styles.button} disabled={busy} onClick={stop}>Cancel</button>
          </div>
        </form>
      ) : !saved || mode === 'replace' ? (
        <form className={styles.form} onSubmit={(e) => { e.preventDefault(); if (draft.trim() && !busy) void check(draft.trim()) }}>
          <label htmlFor={id}>{saved ? 'New Notion token' : 'Notion token'}</label>
          <input
            id={id} type="password" className={styles.input} value={draft} placeholder="ntn_…" disabled={busy}
            autoComplete="off" autoCapitalize="off" spellCheck={false} aria-describedby={`${id}-hint`}
            onChange={(e) => { setDraft(e.target.value); setSaid(null) }}
          />
          <p id={`${id}-hint`} className={styles.quiet}>
            From <a href="https://www.notion.so/my-integrations" target="_blank" rel="noopener noreferrer">notion.so/my-integrations</a>. Connect the integration to the page your databases are under. The token stays on this device, goes only to Notion, and is never in a backup.
          </p>
          <div className={styles.actions}>
            <button type="submit" className={main} disabled={busy || !draft.trim()}>Check it</button>
            {saved && <button type="button" className={styles.button} disabled={busy} onClick={stop}>Cancel</button>}
          </div>
        </form>
      ) : mode === 'leave' ? (
        <div role="alertdialog" aria-label="Remove the Notion token?" className={styles.form}>
          <p><strong>Remove the token from this device?</strong> The apps that use it go back to their samples or to what is on this device. Your Notion stays as it is.</p>
          <div className={styles.actions}>
            <button type="button" className={main} onClick={() => void leave()}>Remove</button>
            <button type="button" className={styles.button} onClick={() => setMode('rest')}>Cancel</button>
          </div>
        </div>
      ) : (
        <div className={styles.actions}>
          <button type="button" className={main} disabled={busy} onClick={() => void check(saved)}>Check the apps</button>
          <button type="button" className={styles.button} disabled={busy} onClick={() => { setMode('replace'); setSaid(null) }}>Replace</button>
          <button type="button" className={styles.button} disabled={busy} onClick={() => { setMode('leave'); setSaid(null) }}>Remove</button>
        </div>
      )}
      <p role="status" className={styles.quiet} data-tone={said && !step ? (said.bad ? 'bad' : 'good') : undefined}>{step || said?.text || ''}</p>
      {saved && !look && (of('own').length > 0 || of('none').length > 0) && (
        <p className={styles.quiet}>{[of('own').length && `With a token of their own: ${list(of('own'))}.`, of('none').length && `Not connected: ${list(of('none'))}.`].filter(Boolean).join(' ')}</p>
      )}
      {server?.length > 0 && !look && (
        <div role="group" aria-label="On the server">
          <p className={styles.quiet}>Sent from the server, with tokens kept on Vercel:</p>
          {server.map((l) => <p key={l.id} className={styles.quiet} data-tone={l.bad ? 'bad' : undefined}>{l.text}</p>)}
        </div>
      )}
      <p className={styles.quiet}>Any app can use another token and other databases, set in its own Settings.</p>
    </section>
  )
}
