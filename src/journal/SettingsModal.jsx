import { AppLinks } from '../shared/AppLinks'
import { NotionPanel } from '../shared/NotionPanel'
import { useState } from 'react'
import {
  getToken, setToken, clearToken,
  getDatabaseId, setDatabaseId, hasCustomDatabase,
  testConnection, PRESETS,
  getRemindersEnabled, setRemindersEnabled,
  getRemindersNudge, setRemindersNudge,
  getRemindersOnThisDay, setRemindersOnThisDay,
  getDictationEnabled, setDictationEnabled, getDictationLang, setDictationLang,
} from './store.js'
import { speechSupported, DICTATION_LANGS } from './voice.js'
import { enableReminders, unregisterPeriodicSync, REMINDERS_DB } from './reminders.js'
import { ReminderPanel } from '../shared/ReminderPanel'
import Modal from './Modal.jsx'
import { CheckIcon } from './icons.jsx'

const DIAG_KEYS = ['state', 'lastNudgeSent', 'lastOnThisDaySent']

// The palette picker — the six presets grouped dark / light, each a live swatch (canvas +
// accent + ink dots). Journal of Delights already had the six-palette theme system and the
// header cycle button, but no way to jump straight to a palette; this adds that in Settings,
// mirroring Sol Odyssey's Appearance section. Swatch hexes come from PRESETS (a colour
// preview OF each palette — the one place raw hex is legitimate).
function ThemePicker({ preset, onSetPreset }) {
  return (
    <div className="theme-picker">
      {['dark', 'light'].map(mode => (
        <div key={mode} className="theme-group">
          <p className="theme-group-label">{mode}</p>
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

// Connects the app to a real journal. The two BYO pieces (token + database) are
// stored locally, never on a server, so any user can point at their own copy.
// "Test connection" verifies them before you commit.
export default function SettingsModal({ preset, onSetPreset, onClose, onChanged }) {
  const live = Boolean(getToken())
  // Notion comes first until it is connected, and then takes the place it has in every app.
  // Decided as Settings opens, so the panel doesn't move under a finger.
  const [connectedFirst] = useState(live)

  const [remindersOn, setRemindersOn] = useState(getRemindersEnabled())
  const [nudgeOn, setNudgeOn] = useState(getRemindersNudge())
  const [onThisDayOn, setOnThisDayOn] = useState(getRemindersOnThisDay())
  const [dictationOn, setDictationOn] = useState(getDictationEnabled())
  const [dictationLang, setDictationLangState] = useState(getDictationLang())
  const canDictate = speechSupported()

  function setReminders(on) {
    setRemindersEnabled(on)
    setRemindersOn(on)
    void (on ? enableReminders() : unregisterPeriodicSync())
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
    return { ok: true, message: hasEntries ? 'Connected. Your journal is there.' : 'Connected. The database is empty so far.' }
  }

  const labelStyle = { fontFamily: 'var(--mono)', fontSize: 11.5, color: 'var(--muted)', marginBottom: 6, display: 'block' }

  const notion = (
    <div className="field" style={{ marginTop: 22 }}>
      <NotionPanel
        template="https://app.notion.com/p/Journal-of-Delights-Starter-Template-390d3e6d60db811ca03ed1fa20412f78"
        guide="/journal-of-delights-guide.html"
        without="These are sample delights, kept on this device."
        connected={live}
        saved={{ token: getToken(), db: hasCustomDatabase() ? getDatabaseId() : '' }}
        links={[{ key: 'db', label: 'Journal database', optional: true, hint: 'Empty, the app’s built-in database is used, which only its owner’s integration can open.' }]}
        test={test}
        onSave={save}
        onDisconnect={disconnect}
      />
    </div>
  )

  return (
    <Modal title="Settings" onClose={onClose}>
        {!connectedFirst && notion}

        <div className="field" style={{ marginTop: 22 }}>
          <label style={labelStyle}>Appearance</label>
          <p className="hint" style={{ marginBottom: 10 }}>
            Pick a palette — three dark, three light. The header <b>◐</b> button cycles through
            them in order; this jumps straight to one.
          </p>
          <ThemePicker preset={preset} onSetPreset={onSetPreset} />
        </div>

        <div className="field" style={{ marginTop: 22 }}>
          <label style={labelStyle} id="set-dictation">Dictation</label>
          <p className="hint" style={{ marginBottom: 8 }}>
            A microphone beside the entry, to speak a delight instead of typing it. Your
            browser turns the speech into text using its maker’s online speech service (Google’s, in
            Chrome), so the audio leaves this device while you dictate. This app records and keeps
            nothing, and only adds finished phrases to the end of what you’ve written.
          </p>
          {canDictate ? (
            <div className="btn-row" style={{ marginTop: 0 }}>
              <button type="button" className="btn" aria-pressed={dictationOn}
                onClick={() => { const next = !dictationOn; setDictationEnabled(next); setDictationOn(next) }}>
                {dictationOn ? 'Dictation on' : 'Dictation off'}
              </button>
              {dictationOn && (
                <select className="btn btn-sm" aria-label="Dictation language" value={dictationLang}
                  onChange={e => { setDictationLang(e.target.value); setDictationLangState(e.target.value) }}>
                  {DICTATION_LANGS.map(l => <option key={l.value} value={l.value}>{l.label}</option>)}
                </select>
              )}
            </div>
          ) : (
            <p className="hint">This browser can’t dictate. Chrome, Edge and Samsung Internet can.</p>
          )}
        </div>

        <div className="field" style={{ marginTop: 22 }}>
          <ReminderPanel
            what="At 9 in the evening, if today’s delight isn’t written yet; at 7, when past years share this day."
            items={[
              { id: 'all', label: 'Gentle reminders', on: remindersOn, onChange: setReminders },
              { id: 'nudge', label: 'Evening nudge', on: nudgeOn, onChange: (on) => { setRemindersNudge(on); setNudgeOn(on) } },
              { id: 'day', label: 'On this day', on: onThisDayOn, onChange: (on) => { setRemindersOnThisDay(on); setOnThisDayOn(on) } },
            ]}
            sample={{ title: 'Journal of Delights', body: 'What delighted you today?' }}
            diagnostics={{ dbName: REMINDERS_DB, keys: DIAG_KEYS }}
          />
        </div>

        {connectedFirst && notion}

        <AppLinks guide="/journal-of-delights-guide.html" />
    </Modal>
  )
}
