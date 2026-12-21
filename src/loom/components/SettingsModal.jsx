import { useMemo, useState } from 'react'
import { Modal } from './Modal.jsx'
import { Field } from '../../ds/components/Field'
import { Button } from '../../ds/components/Button'
import {
  getToken, getDatabaseId, setToken, setDatabaseId, clearToken, hasCustomDatabase, testConnection,
} from '../lib/store.js'
import { getConfigPage, setConfigPage } from '../lib/configSync.js'
import { toJson, toCsv, download, readDemoThreads, demoThreadsToMove } from '../lib/portable.js'
import { dateKey } from '../lib/model.js'
import { useTheme } from '../lib/themeContext.jsx'
import { useLexicon } from '../lib/lexiconContext.jsx'
import { PRESETS } from '../lib/theme.js'
import styles from './SettingsModal.module.css'

// The Appearance picker — Loom's two SCUMM palettes as live swatches. Swatch
// hexes come from PRESETS (a colour preview OF each palette — the one place raw hex is legit
// outside the theme blocks).
function ThemePicker({ current, onPick }) {
  return (
    <div className={styles.themeGrid}>
      {PRESETS.map(p => {
        const [canvas, accent, ink] = p.swatch
        const selected = p.id === current
        return (
          <button
            key={p.id}
            type="button"
            className={`${styles.themeOption} ${selected ? styles.themeSelected : ''}`}
            aria-pressed={selected}
            onClick={() => onPick(p.id)}
          >
            <span className={styles.swatch} style={{ background: canvas }} aria-hidden="true">
              <span style={{ background: accent }} />
              <span style={{ background: ink }} />
            </span>
            <span className={styles.themeName}>{p.name}{selected ? ' ✓' : ''}</span>
          </button>
        )
      })}
    </div>
  )
}

// "The Guild" — where you bind Loom to your own Notion database (BYO token), pick
// a palette, or stay in the offline demo. Deliberately tiny schema, documented in
// the guide (a duplicatable Starter Template) and summarised right here.
// The two voices, previewed as a live line so you can see what each does before
// you pick. Loom's SCUMM flavour is the default; "Plain" aliases every term to a
// common planner word without changing a thing about how the app works.
function VoicePicker({ voice, onPick }) {
  const options = [
    { id: 'loom', name: 'Loom words', hint: 'threads · skeins · weave · the distaff' },
    { id: 'plain', name: 'Plain words', hint: 'tasks · projects · complete · the backlog' },
  ]
  return (
    <div className={styles.themeGrid}>
      {options.map(o => {
        const selected = o.id === voice
        return (
          <button
            key={o.id}
            type="button"
            className={`${styles.themeOption} ${styles.voiceOption} ${selected ? styles.themeSelected : ''}`}
            aria-pressed={selected}
            onClick={() => onPick(o.id)}
          >
            <span className={styles.themeName}>{o.name}{selected ? ' ✓' : ''}</span>
            <span className={styles.voiceHint}>{o.hint}</span>
          </button>
        )
      })}
    </div>
  )
}

export default function SettingsModal({ open, onClose, onSaved, mode, threads = [], addThread, configState, notify }) {
  const theme = useTheme()
  const lex = useLexicon()
  const [token, setTok] = useState(getToken())
  const [db, setDb] = useState(hasCustomDatabase() ? getDatabaseId() : '')
  const [probe, setProbe] = useState({ state: 'idle', msg: '' })
  const [busy, setBusy] = useState(false)
  const [page, setPage] = useState(getConfigPage())
  const [moved, setMoved] = useState(null) // count moved from the demo store
  const toMove = useMemo(
    () => (open && mode === 'live' ? demoThreadsToMove(readDemoThreads(), threads) : []),
    [open, mode, threads],
  )
  const stamp = dateKey(new Date())

  function moveDemo() {
    const list = toMove
    if (!list.length || !addThread) return
    if (!window.confirm(`Create ${list.length} ${list.length === 1 ? 'thread' : 'threads'} from the demo in your Notion database? Threads already there are skipped.`)) return
    list.forEach(t => addThread(t))
    setMoved(list.length)
  }

  async function test() {
    setProbe({ state: 'testing', msg: '' })
    try {
      const r = await testConnection(token, db)
      setProbe({ state: 'ok', msg: r.hasEntries ? 'Connected — threads found.' : 'Connected — the database is empty.' })
    } catch (err) {
      setProbe({ state: 'err', msg: err?.message || 'Could not reach that database.' })
    }
  }

  function save() {
    setBusy(true)
    setToken(token)
    setDatabaseId(db)
    setConfigPage(page)
    setBusy(false)
    onSaved()
    onClose()
    notify?.(token ? 'Notion settings saved — loading your board' : 'Settings saved')
  }

  function disconnect() {
    clearToken()
    setTok('')
    setProbe({ state: 'idle', msg: '' })
    onSaved()
    onClose()
    notify?.('Disconnected from Notion — back to the demo on this device')
  }

  return (
    <Modal open={open} onClose={onClose} title={lex.t('Guild')}>
      <div className={styles.body}>
        {/* ── Notion connection ── */}
        <div className={`${styles.section} ${styles.connect}`}>
        <h3 className={styles.sectionTitle}>Notion</h3>
        <p className={`${styles.status} ${mode === 'live' ? styles.live : styles.demo}`}>
          {mode === 'live' ? lex.t('settingsLive') : lex.t('settingsDemo')}
        </p>

        <p className={styles.intro}>
          {lex.t('settingsIntroA')}{' '}
          <a className={styles.link} href="/loom-guide.html" target="_blank" rel="noopener">guide</a>{' '}
          {lex.t('settingsIntroB')}
        </p>

        <Field
          label="Notion integration token"
          type="password"
          placeholder="ntn_…"
          value={token}
          autoComplete="off"
          spellCheck={false}
          onChange={e => { setTok(e.target.value); setProbe({ state: 'idle', msg: '' }) }}
          hint="Create an internal integration at notion.so/my-integrations, then share your database with it."
        />
        <Field
          label="Database link or id"
          placeholder="paste your database link — or leave blank for the default"
          value={db}
          autoComplete="off"
          spellCheck={false}
          onChange={e => { setDb(e.target.value); setProbe({ state: 'idle', msg: '' }) }}
          hint="Paste the link to your copy of the Starter Template (see the guide). Left blank, Loom uses the built-in database, which only its owner's integration can open."
        />
        <Field
          label="Settings page (optional)"
          placeholder="a Notion page link, to sync rhythms and drafts"
          value={page}
          autoComplete="off"
          spellCheck={false}
          onChange={e => setPage(e.target.value)}
          hint={mode === 'live' && getConfigPage()
            ? (configState === 'error' ? 'Couldn’t reach the settings page — check it is shared with your integration.' : 'Rhythms, drafts and skein order sync through this page.')
            : 'Rhythms, drafts and skein order otherwise stay on this device. Share the page with your integration too.'}
        />

        {probe.state !== 'idle' && (
          <p className={`${styles.probe} ${styles[probe.state]}`}>
            {probe.state === 'testing' ? lex.t('reachingLoom') : probe.msg}
          </p>
        )}

        <div className={styles.actions}>
          <Button variant="secondary" onClick={test} disabled={!token || probe.state === 'testing'}>
            Test connection
          </Button>
          <Button
            variant="primary"
            onClick={save}
            disabled={busy || !token}
            style={{ '--color-accent': 'var(--color-accent-strong)', '--color-accent-hover': 'var(--color-accent-strong-hover)' }}
          >
            {lex.t('weaveLive')}
          </Button>
        </div>

        {mode === 'live' && (
          <button type="button" className={styles.disconnect} onClick={disconnect}>
            {lex.t('disconnectDemo')}
          </button>
        )}
        </div>

        {/* ── Your data ── */}
        <div className={styles.section}>
          <h3 className={styles.sectionTitle}>Your data</h3>
          <p className={styles.sectionHint}>
            Download every {lex.t('thread')} on the board. JSON keeps everything, settings included; CSV has the
            Starter Template’s columns, ready to import into Notion.
          </p>
          <div className={styles.actions}>
            <Button variant="secondary" onClick={() => { download(`loom-${stamp}.json`, toJson(threads), 'application/json'); notify?.(`Exported ${threads.length} ${threads.length === 1 ? lex.t('thread') : lex.t('threads')} as JSON`) }}>Export JSON</Button>
            <Button variant="secondary" onClick={() => { download(`loom-${stamp}.csv`, toCsv(threads), 'text/csv'); notify?.(`Exported ${threads.length} ${threads.length === 1 ? lex.t('thread') : lex.t('threads')} as CSV`) }}>Export CSV</Button>
          </div>
          {mode === 'live' && toMove.length > 0 && moved == null && (
            <p className={styles.sectionHint}>
              The demo on this device holds {toMove.length} {toMove.length === 1 ? lex.t('thread') : lex.t('threads')} your
              Notion board doesn’t.{' '}
              <button type="button" className={styles.inlineBtn} onClick={moveDemo}>Bring them to Notion</button>
            </p>
          )}
          {moved != null && <p className={styles.sectionHint} role="status">Sending {moved} to Notion — they appear as each one lands.</p>}
        </div>

        {/* ── Appearance ── */}
        <div className={styles.section}>
          <h3 className={styles.sectionTitle}>Appearance</h3>
          <p className={styles.sectionHint}>Two moods, Twilight and Parchment. The guide follows your choice.</p>
          <ThemePicker current={theme.themeId} onPick={theme.setTheme} />
        </div>

        {/* ── Vocabulary ── */}
        <div className={styles.section}>
          <h3 className={styles.sectionTitle}>Vocabulary</h3>
          <p className={styles.sectionHint}>
            Loom speaks the loom-house tongue by default. Prefer plain planner words? Switch the whole
            app over — every feature works exactly the same, only the names change.
          </p>
          <VoicePicker voice={lex.voice} onPick={lex.setVoice} />
        </div>

        <p className={styles.tribute}>For Bobbin, and for the Guild of Weavers. ✧</p>
      </div>
    </Modal>
  )
}
