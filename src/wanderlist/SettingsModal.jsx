import { NotionPanel } from '../shared/NotionPanel'
import { SettingsLayout } from '../shared/SettingsLayout'
import { useState, useEffect } from 'react'
import {
  getToken, setToken, clearToken,
  getDatabaseId, setDatabaseId, hasCustomDatabase,
  testConnection, PRESETS,
} from './store.js'
import { loadServerPrefs, saveServerPrefs, getLocalPrefs, sendTestReminder } from './remindersConfig.js'
import { SharedSettings } from '../city/SharedSettings.jsx'
import Modal from './Modal.jsx'
import { CheckIcon } from './icons.jsx'

// The palette picker — the eight presets grouped dark / light, each a live swatch (canvas +
// accent + ink dots). Mirrors Sol Odyssey's Settings → Appearance; the header ◐ button still
// cycles, this just lets you jump straight to one. The swatch hexes come from PRESETS (a
// colour preview OF each palette — the one place raw hex is legitimate outside the theme
// blocks, same exception Sol Odyssey makes).
function ThemePicker({ preset, onSetPreset }) {
  return (
    <div className="theme-picker">
      {['dark', 'light'].map(mode => (
        <div key={mode} className="theme-group">
          <p className="theme-group-label">{mode === 'dark' ? 'Dark' : 'Light'}</p>
          <div className="theme-grid">
            {PRESETS.filter(p => p.mode === mode).map(p => {
              const selected = p.id === preset
              const [canvas, accent, ink] = p.swatch
              return (
                <button key={p.id} type="button" className={`theme-option${selected ? ' selected' : ''}`}
                  aria-pressed={selected} onClick={() => onSetPreset(p.id)}>
                  <span className="theme-swatch" aria-hidden style={{ background: canvas }}>
                    <span style={{ background: accent }} />
                    <span style={{ background: ink }} />
                  </span>
                  <span className="theme-name">{p.name}</span>
                  {selected && <CheckIcon />}
                </button>
              )
            })}
          </div>
        </div>
      ))}
    </div>
  )
}

// Connects the app to a real backlog and configures the email reminder. Token + database
// are BYO and stored only in this browser (relayed to Notion through the proxy). The
// reminder prefs, by contrast, are saved server-side (Vercel KV) so the daily cron can
// read them with the app closed — see remindersConfig.js.
export default function SettingsModal({ preset, onSetPreset, onClose, onChanged, shared, onShared }) {
  const live = Boolean(getToken())

  // Reminders
  const localPrefs = getLocalPrefs()
  const [remOn, setRemOn] = useState(localPrefs.enabled)
  const [morning, setMorning] = useState(localPrefs.morning)
  const [email, setEmail] = useState(localPrefs.email)
  const [name, setName] = useState(localPrefs.name)
  const [remStatus, setRemStatus] = useState(live ? 'loading' : 'offline') // loading|configured|unconfigured|error|offline|saved
  const [remMsg, setRemMsg] = useState('')
  const [remSaving, setRemSaving] = useState(false)
  const [testSending, setTestSending] = useState(false)
  const [testMsg, setTestMsg] = useState(null) // { ok, message } | null

  useEffect(() => {
    let cancelled = false
    if (!live) return
    loadServerPrefs().then(res => {
      if (cancelled) return
      if (res.configured) {
        setRemStatus('configured')
        if (res.prefs) { setRemOn(res.prefs.enabled); setMorning(res.prefs.morning !== false); setEmail(res.prefs.email); setName(res.prefs.name) }
      } else if (res.error) {
        setRemStatus('error'); setRemMsg(res.error)
      } else {
        setRemStatus('unconfigured'); setRemMsg(res.message || '')
      }
    })
    return () => { cancelled = true }
  }, [live])

  async function saveReminders() {
    setRemSaving(true)
    setRemMsg('')
    const res = await saveServerPrefs({ enabled: remOn, morning, email: email.trim(), name: name.trim() })
    setRemSaving(false)
    if (res.ok) { setRemStatus('saved'); setRemMsg('Saved — your reminder is set.') }
    else if (res.configured === false) { setRemStatus('unconfigured'); setRemMsg(res.message || '') }
    else { setRemStatus('error'); setRemMsg(res.error || 'Could not save.') }
  }

  async function testReminder() {
    setTestSending(true)
    setTestMsg(null)
    const res = await sendTestReminder()
    setTestSending(false)
    setTestMsg(res)
  }

  function save({ token, db }) {
    setToken(token)
    setDatabaseId(db) // empty -> the built-in default
    onChanged()
    onClose()
  }
  function disconnect() {
    clearToken()
    onChanged()
    onClose()
  }

  async function test({ token, db }) {
    const { hasEntries } = await testConnection(token, db)
    return { ok: true, message: hasEntries ? 'Connected. Your list is there.' : 'Connected. The database is empty so far.' }
  }

  const notion = (
    <div className="field">
      <NotionPanel
        guide="/wanderlist-guide.html"
        without="These are sample things to do, kept on this device."
        connected={live}
        saved={{ token: getToken(), db: hasCustomDatabase() ? getDatabaseId() : '' }}
        links={[{ key: 'db', label: 'Findings database', optional: true, hint: 'Empty, the app’s built-in database is used, which only its owner’s integration can open.' }]}
        test={test}
        onSave={save}
        onDisconnect={disconnect}
      />
    </div>
  )

  return (
    <Modal title="Settings" onClose={onClose}>
      <SettingsLayout
        connected={live}
        reminders={<>
          {/* ── Email reminder ── */}
          <div className="field">
            <h4 className="ct-section">Reminders</h4>
            <p style={{ marginTop: 0, marginBottom: 10 }}>
              One email around <b>7pm the evening before</b> — for anything unattended that's
              <b> Expiring</b>, <b>Planned</b>, or <b>Going</b> the next day, each labelled with
              which it is. Another around <b>8am on a day you’re Going</b>, with the time, the place
              and your tickets attached. Sent server-side, so it reaches you even with the app closed.
            </p>

            {!live && <p className="hint">Connect Notion to set up reminders.</p>}

            {live && (
              <>
                <label className="check-row">
                  <input type="checkbox" className="ct-switch" checked={remOn} onChange={e => setRemOn(e.target.checked)} />
                  <span>Email me the evening before things are due</span>
                </label>
                {remOn && (
                  <label className="check-row" style={{ marginBottom: 12 }}>
                    <input type="checkbox" className="ct-switch" checked={morning} onChange={e => setMorning(e.target.checked)} />
                    <span>And on the morning of a day I’m going</span>
                  </label>
                )}
                <div className="field">
                  <label htmlFor="r-email">Send to</label>
                  <input id="r-email" type="email" value={email} placeholder="you@example.com"
                    onChange={e => setEmail(e.target.value)} autoComplete="off" />
                </div>
                <div className="field">
                  <label htmlFor="r-name">Your name <span className="opt">— for the greeting</span></label>
                  <input id="r-name" type="text" value={name} placeholder="optional"
                    onChange={e => setName(e.target.value)} autoComplete="off" />
                </div>
                <div className="btn-row" style={{ marginTop: 4 }}>
                  <button className="btn" onClick={saveReminders} disabled={remSaving || remStatus === 'loading' || remStatus === 'unconfigured'}>
                    {remSaving ? 'Saving…' : 'Save reminder'}
                  </button>
                  <button className="btn" onClick={testReminder} disabled={testSending || !email.trim() || remStatus === 'loading' || remStatus === 'unconfigured'}
                    title="Sends a real email right now, so you can confirm the pipeline works">
                    {testSending ? 'Sending…' : 'Send test reminder'}
                  </button>
                </div>
                {testMsg && (
                  <p className="hint" style={{ marginTop: 6, color: testMsg.ok ? 'var(--color-accent)' : 'var(--color-danger)' }}>{testMsg.message}</p>
                )}
                {remStatus === 'loading' && <p className="hint" style={{ marginTop: 6 }}>Checking reminder setup…</p>}
                {remStatus === 'unconfigured' && (
                  <p className="hint" style={{ marginTop: 6, color: 'var(--color-warning)' }}>
                    {remMsg || 'Reminders need a one-time server setup.'} See the <a className="link" href="/wanderlist-guide.html" target="_blank" rel="noopener">guide</a>.
                  </p>
                )}
                {remStatus === 'saved' && <p className="hint" style={{ marginTop: 6, color: 'var(--color-accent)' }}>{remMsg}</p>}
                {remStatus === 'error' && <p className="hint" style={{ marginTop: 6, color: 'var(--color-danger)' }}>{remMsg}</p>}
              </>
            )}
          </div>
        </>}
        notion={notion}
      >
        <div className="field">
          <SharedSettings {...shared} swipeNote="Right says you are going, or went; left sets the date" onSet={onShared} />
        </div>

        {/* ── Palette ── this app's own; light or dark above picks its half. */}
        <div className="field">
          <h4 className="ct-section">Palette</h4>
          <p style={{ marginTop: 0, marginBottom: 10 }}>
            Atlas is the app’s own, by day and by night. The other six are here if you prefer them.
            The guide follows your choice.
          </p>
          <ThemePicker preset={preset} onSetPreset={onSetPreset} />
        </div>
      </SettingsLayout>

    </Modal>
  )
}
