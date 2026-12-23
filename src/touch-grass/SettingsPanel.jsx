import { ClaudePanel } from '../shared/ClaudePanel'
import { BackupPanel } from '../shared/BackupPanel'
import { usage } from './usage.js'
import { useWorld } from './world.jsx'
import Switch from './Switch.jsx'
import { locationStatus } from './status.js'
import { ReminderPanel } from '../shared/ReminderPanel'

import { SettingsLayout } from '../shared/SettingsLayout'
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

// "Your collection": the shared backup panel.
function Collection({ backup }) {
  return (
    <div className="tg-set tg-panel">
      <BackupPanel source={backup} what="your finds and saved mixes" without="your API key" />
    </div>
  )
}

export default function SettingsPanel({
  soundOn, onToggleSound, mixLabel, onOpenMixer,
  thresholdMode, onThreshold,
  motionOn, onToggleMotion, osReduce,
  callOn, onToggleCall, reminderOn, onToggleReminder,
  backup,
  onClose,
}) {
  const { locationEnabled, toggleLocation, locationStatus: locStat, hasCachedCoords, retryLocation } = useWorld()
  const loc = locationStatus(locationEnabled, locStat, hasCachedCoords)

  return (
    <div className="tg-back-panel">
      <div className="tg-back-scroll">
        <SettingsLayout
          reminders={(
            <Section title="Reminders">
              <div className="tg-set tg-panel">
                <ReminderPanel
                  untitled
                  separate
                  what="At most three calls a day: two hours before sunset, before golden hour, and on almanac days."
                  items={[
                    { id: 'call', label: 'Calls to go out', on: callOn, onChange: onToggleCall },
                    { id: 'walk', label: 'Walk reminder', hint: 'A silent note stays while you are out; tap it to turn the card over.', on: reminderOn, onChange: onToggleReminder },
                  ]}
                  sample={{ title: 'Touch Grass', body: 'The light is good. Go out for a little.' }}
                  diagnostics={{ dbName: 'tg-call', keys: DIAG_KEYS }}
                />
              </div>
            </Section>
          )}
          claude={(
            <Section title="Oracle">
              <div className="tg-set tg-panel">
                <p className="tg-set-note">
                  With a key, Claude (Haiku) writes each find, the invitation and the Threshold reading: a few small
                  requests a walk. Without one, finds come from the old book, a fixed set of fifteen.
                </p>
                <ClaudePanel app="touch-grass" ledger={usage} switchable />
              </div>
            </Section>
          )}
          backup={(
            <Section title="Your collection">
              <Collection backup={backup} />
            </Section>
          )}
        >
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
          </Section>
        </SettingsLayout>

      </div>
      <div className="tg-back-foot">
        <button type="button" className="tg-btn tg-btn-primary" onClick={onClose}>Done</button>
      </div>
    </div>
  )
}
