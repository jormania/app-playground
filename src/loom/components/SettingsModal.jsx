import { AppLinks } from '../../shared/AppLinks'
import { ConfirmModal } from '../../ds/components/Dialogs'
import { NotionPanel } from '../../shared/NotionPanel'
import { useMemo, useState } from 'react'
import { Modal } from './Modal.jsx'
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
            <span className={styles.themeName}>{p.name}</span>
            {selected && <span className={styles.tick} aria-hidden="true">✓</span>}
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
            <span className={styles.themeName}>{o.name}</span>
            {selected && <span className={styles.tick} aria-hidden="true">✓</span>}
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
  // Notion comes first until it is connected, and then takes the place it has in every app.
  // Decided as Settings opens, so the panel doesn't move under a finger.
  const [connectedFirst] = useState(mode === 'live')
  const [moved, setMoved] = useState(null) // count moved from the demo store
  const toMove = useMemo(
    () => (open && mode === 'live' ? demoThreadsToMove(readDemoThreads(), threads) : []),
    [open, mode, threads],
  )
  const stamp = dateKey(new Date())

  const [asking, setAsking] = useState(false)
  function moveDemo() {
    setAsking(false)
    const list = toMove
    if (!list.length || !addThread) return
    list.forEach(t => addThread(t))
    setMoved(list.length)
  }

  function save({ token, db, page }) {
    setToken(token)
    setDatabaseId(db)
    setConfigPage(page)
    onSaved()
    onClose()
    notify?.('Notion settings saved — loading your board')
  }

  function disconnect() {
    clearToken()
    onSaved()
    onClose()
    notify?.('Disconnected from Notion — back to the demo on this device')
  }

  const notion = (
    <div className={`${styles.section} ${styles.connect}`}>
    <h3 className={styles.sectionTitle}>Notion</h3>
    <NotionPanel
      untitled
      guide="/loom-guide.html"
      without={`These are sample ${lex.t('threads')}, kept on this device.`}
      connected={mode === 'live'}
      saved={{ token: getToken(), db: hasCustomDatabase() ? getDatabaseId() : '', page: getConfigPage() }}
      links={[
        { key: 'db', label: 'Threads database', optional: true, hint: 'Your copy of the Starter Template (see the guide). Empty, Loom uses the built-in database, which only its owner’s integration can open.' },
        { key: 'page', label: 'Settings page', optional: true, hint: 'A page to keep rhythms, drafts and skein order in step between devices. Share it with your integration too.' },
      ]}
      test={async ({ token, db }) => {
        const r = await testConnection(token, db)
        return { ok: true, message: r.hasEntries ? 'Connected. Threads found.' : 'Connected. The database is empty.' }
      }}
      onSave={save}
      onDisconnect={disconnect}
    >
      {mode === 'live' && configState === 'error' && getConfigPage() && (
        <p className={styles.sectionHint}>Couldn’t reach the settings page. Check that it is shared with your integration.</p>
      )}
    </NotionPanel>
    </div>
  )

  return (
    <Modal open={open} onClose={onClose} title={lex.t('Guild')}>
      <div className={styles.body}>
        {!connectedFirst && notion}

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

        {connectedFirst && notion}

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
              <button type="button" className={styles.inlineBtn} onClick={() => setAsking(true)}>Bring them to Notion</button>
            </p>
          )}
          {moved != null && <p className={styles.sectionHint} role="status">Sending {moved} to Notion — they appear as each one lands.</p>}
        </div>

        <AppLinks guide="/loom-guide.html" />
        <p className={styles.tribute}>For Bobbin, and for the Guild of Weavers. ✧</p>
      </div>
      <ConfirmModal
        isOpen={asking}
        title="Bring them to Notion?"
        message={`${toMove.length} ${toMove.length === 1 ? 'thread' : 'threads'} from the demo will be created in your Notion database. Threads already there are skipped.`}
        confirmText="Bring them"
        onConfirm={moveDemo}
        onCancel={() => setAsking(false)}
      />
    </Modal>
  )
}
