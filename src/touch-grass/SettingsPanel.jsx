import { useRef, useState } from 'react'
import { useWorld } from './world.jsx'
import Switch from './Switch.jsx'
import { callStatus, reminderStatus, locationStatus, maskKey, looksLikeAnthropicKey } from './status.js'
import { gatherDiagnostics } from '../shared/notify/diagnostics'
import { useDiagnosticsReveal } from '../shared/notify/useDiagnosticsReveal'

const DIAG_KEYS = ['callEnabled', 'coords', 'lastWalkDay', 'lastCallDay', 'lastGoldenDay', 'lastAlmanacDay', 'almanacBody']

// The Threshold's three readings, each said in a line so the choice can be made
// without trying them all. The last two read the real sky, so they need a place.
const READINGS = [
  { key: 'almanac', name: 'Living World', desc: 'The month’s character, and a line on what the living world outside is doing now.', sky: false },
  { key: 'tonight', name: 'Tonight’s Sky', desc: 'When the light turns, the moon’s rising or setting, when the stars come out.', sky: true },
  { key: 'arc', name: 'Sun & Moon', desc: 'Today’s paths of the sun and moon, with where and when each rises and sets.', sky: true },
]

function Section({ title, children }) {
  return (
    <section className="tg-sec">
      <h2 className="tg-sec-title">{title}</h2>
      {children}
    </section>
  )
}

// The Oracle: an Anthropic API key, kept in this browser. Saving, replacing and
// removing are separate, visible steps; the status says what is saved, not what
// has been typed.
function OracleKey({ currentKey, onSaveKey, onHintTap }) {
  const hasKey = !!currentKey
  const [editing, setEditing] = useState(!hasKey)
  const [draft, setDraft] = useState('')
  const [confirmRemove, setConfirmRemove] = useState(false)
  const [saved, setSaved] = useState(false)
  const trimmed = draft.trim()
  const suspicious = trimmed && !looksLikeAnthropicKey(trimmed)

  function save(e) {
    e.preventDefault()
    if (!trimmed) return
    onSaveKey(trimmed)
    setDraft('')
    setEditing(false)
    setSaved(true)
  }

  return (
    <div className="tg-set">
      <p className="tg-set-label tg-set-label-static">Anthropic API key</p>
      <p className={`tg-key-state${hasKey ? ' is-set' : ''}`} role="status">
        {hasKey
          ? <>Saved <span className="tg-mono">{maskKey(currentKey)}</span>{saved ? ' — the oracle will answer.' : ''}</>
          : 'Not set — finds come from the old book, a fixed set of fifteen.'}
      </p>
      <p className="tg-set-note" onClick={onHintTap}>
        With a key, Claude (Haiku) writes each find, the invitation and the Threshold reading: a few small
        requests a walk. The key stays in this browser and is sent only to Anthropic, straight from this
        device. Other pages on this site could read it, so give it a low monthly spend limit.
      </p>

      {editing ? (
        <form className="tg-key-form" onSubmit={save}>
          <label className="tg-visually-hidden" htmlFor="tg-apikey">API key</label>
          <input
            id="tg-apikey"
            className="tg-input"
            type="password"
            value={draft}
            onChange={e => { setDraft(e.target.value); setSaved(false) }}
            placeholder="sk-ant-…"
            autoComplete="off"
            spellCheck="false"
          />
          {suspicious && <p className="tg-set-note is-warn">That doesn’t look like an Anthropic key (they begin <span className="tg-mono">sk-ant-</span>). It can still be saved.</p>}
          <div className="tg-btn-row">
            <button type="submit" className="tg-btn tg-btn-primary" disabled={!trimmed}>Save key</button>
            {hasKey && <button type="button" className="tg-btn" onClick={() => { setEditing(false); setDraft('') }}>Keep the saved key</button>}
          </div>
        </form>
      ) : confirmRemove ? (
        <div className="tg-btn-row" role="group" aria-label="Remove the key?">
          <span className="tg-confirm-q">Remove the key?</span>
          <button type="button" className="tg-btn tg-btn-danger" onClick={() => { onSaveKey(''); setConfirmRemove(false); setEditing(true); setSaved(false) }}>Remove</button>
          <button type="button" className="tg-btn" onClick={() => setConfirmRemove(false)}>Keep it</button>
        </div>
      ) : (
        <div className="tg-btn-row">
          <button type="button" className="tg-btn" onClick={() => { setEditing(true); setSaved(false) }}>Replace</button>
          <button type="button" className="tg-btn" onClick={() => setConfirmRemove(true)}>Remove</button>
        </div>
      )}
    </div>
  )
}

// "Your collection": backup and restore of the Reliquary and the saved mixes.
function Collection({ count, onExport, onImport, persisted, onPersist }) {
  const fileRef = useRef(null)
  const [msg, setMsg] = useState(null)

  async function pick(e) {
    const file = e.target.files && e.target.files[0]
    e.target.value = ''
    if (!file) return
    const text = await file.text()
    setMsg(onImport(text))
  }

  return (
    <div className="tg-set">
      <p className="tg-set-label tg-set-label-static">Backup</p>
      <p className="tg-set-note">
        {count === 0 ? 'Nothing kept yet. ' : `${count} ${count === 1 ? 'find is' : 'finds are'} kept in this browser only. `}
        Clearing site data, or a browser tidying away a site you haven’t opened in a while, would lose them.
        A backup file keeps them safe; importing one only ever adds.
      </p>
      <div className="tg-btn-row">
        <button type="button" className="tg-btn" onClick={onExport} disabled={count === 0}>Export backup</button>
        <button type="button" className="tg-btn" onClick={() => fileRef.current && fileRef.current.click()}>Import…</button>
        <input ref={fileRef} type="file" accept="application/json,.json" hidden onChange={pick} />
      </div>
      {msg && <p className={`tg-set-note${msg.ok ? '' : ' is-warn'}`} role="status">{msg.text}</p>}
      {persisted === false && (
        <>
          <p className="tg-set-note">This browser may clear the collection if it runs short of space.</p>
          <div className="tg-btn-row">
            <button type="button" className="tg-btn" onClick={onPersist}>Ask the browser to keep it</button>
          </div>
        </>
      )}
      {persisted === true && <p className="tg-set-note">This browser has agreed to keep it.</p>}
    </div>
  )
}

export default function SettingsPanel({
  soundOn, onToggleSound, mixLabel, onOpenMixer,
  thresholdMode, onThreshold,
  motionOn, onToggleMotion, osReduce,
  callOn, onToggleCall, reminderOn, onToggleReminder, notifPerm, onRequestNotif,
  currentKey, onSaveKey,
  historyCount, onExport, onImport, persisted, onPersist,
  onClose,
}) {
  const { locationEnabled, toggleLocation, locationStatus: locStat, hasCachedCoords, retryLocation } = useWorld()
  const loc = locationStatus(locationEnabled, locStat, hasCachedCoords)
  const call = callStatus(callOn, notifPerm)
  const reminder = reminderStatus(reminderOn, notifPerm)

  // Undocumented: seven quick taps on the Oracle's note dumps the notification
  // scheduling state (permission, periodic sync registration, last-sent days) —
  // a way to see why the daily/golden call went quiet without a laptop + devtools.
  const [diag, setDiag] = useState(null)
  const handleHintTap = useDiagnosticsReveal(async () => {
    setDiag(await gatherDiagnostics({ dbName: 'tg-call', keys: DIAG_KEYS }))
  })

  return (
    <div className="tg-back-panel">
      <div className="tg-back-scroll">
        <Section title="Atmosphere">
          <Switch
            label="Ambient sound"
            checked={soundOn}
            onChange={onToggleSound}
            note={soundOn ? 'A soundscape plays on every screen; it starts with your first tap.' : 'Silent. Taps and the reveal are quiet too.'}
          />
          <div className="tg-set">
            <button type="button" className="tg-link-row" onClick={onOpenMixer}>
              <span>
                <span className="tg-set-label">The Chorus</span>
                <span className="tg-link-sub">{mixLabel}{soundOn ? '' : ' · sound is off'}</span>
              </span>
              <span className="tg-chev" aria-hidden="true">›</span>
            </button>
          </div>
        </Section>

        <Section title="World">
          <Switch label="Use my location" checked={locationEnabled} onChange={toggleLocation} note={loc.text} tone={loc.tone}>
            {loc.retry && <div className="tg-btn-row"><button type="button" className="tg-btn" onClick={retryLocation}>Try again</button></div>}
          </Switch>
          <fieldset className="tg-set tg-choices">
            <legend className="tg-set-label">On the Threshold, show</legend>
            {READINGS.map(r => (
              <label key={r.key} className={`tg-choice${thresholdMode === r.key ? ' is-on' : ''}`}>
                <input type="radio" name="tg-reading" value={r.key} checked={thresholdMode === r.key} onChange={() => onThreshold(r.key)} />
                <span className="tg-choice-mark" aria-hidden="true" />
                <span className="tg-choice-text">
                  <span className="tg-choice-name">{r.name}</span>
                  <span className="tg-choice-desc">{r.desc}{r.sky && !locationEnabled ? ' Needs your location.' : ''}</span>
                </span>
              </label>
            ))}
          </fieldset>
        </Section>

        <Section title="Experience">
          <Switch
            label="Motion"
            checked={motionOn}
            onChange={onToggleMotion}
            note={osReduce
              ? 'Your device asks for reduced motion, so everything stays still whatever this says.'
              : motionOn ? 'Clouds drift, stars turn, the find is revealed.' : 'The scene and the reveals hold still.'}
          />
          <Switch
            label="Calls to go out"
            checked={call.effective}
            onChange={onToggleCall}
            disabled={notifPerm === 'unsupported' || notifPerm === 'denied'}
            note={call.text}
            tone={call.tone}
          >
            {call.canAsk && <div className="tg-btn-row"><button type="button" className="tg-btn" onClick={onRequestNotif}>Allow notifications</button></div>}
          </Switch>
          <Switch
            label="Walk reminder"
            checked={reminder.effective}
            onChange={onToggleReminder}
            disabled={notifPerm === 'unsupported' || notifPerm === 'denied'}
            note={reminder.text}
            tone={reminder.tone}
          />
        </Section>

        <Section title="Oracle">
          <OracleKey currentKey={currentKey} onSaveKey={onSaveKey} onHintTap={handleHintTap} />
          {diag && (
            <div className="tg-diag">
              <p>permission: {diag.permission}</p>
              <p>periodicSync: {diag.periodicSyncTags.length ? diag.periodicSyncTags.join(', ') : 'not registered'}</p>
              <p>callEnabled: {String(!!diag.values.callEnabled)}</p>
              <p>coords: {diag.values.coords ? `${diag.values.coords.lat.toFixed(2)}, ${diag.values.coords.lon.toFixed(2)}` : 'none'}</p>
              <p>lastWalkDay: {diag.values.lastWalkDay || '—'}</p>
              <p>lastCallDay: {diag.values.lastCallDay || '—'}</p>
              <p>lastGoldenDay: {diag.values.lastGoldenDay || '—'}</p>
              <p>lastAlmanacDay: {diag.values.lastAlmanacDay || '—'}</p>
              <p>almanacBody: {diag.values.almanacBody ? 'set' : 'none'}</p>
            </div>
          )}
        </Section>

        <Section title="Your collection">
          <Collection count={historyCount} onExport={onExport} onImport={onImport} persisted={persisted} onPersist={onPersist} />
        </Section>

        <p className="tg-back-foot-note"><a href="/touch-grass-react-guide.html" target="_blank" rel="noopener">Read the Guide ↗</a></p>
      </div>
      <div className="tg-back-foot">
        <button type="button" className="tg-btn tg-btn-primary" onClick={onClose}>Done</button>
      </div>
    </div>
  )
}
