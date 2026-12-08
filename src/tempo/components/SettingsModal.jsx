import { Modal, SegmentedControl, SettingsToggle, Button } from '../../ds'
import { useTheme } from '../lib/themeContext'
import { cueSet, playChime, playTick, unlockAudio } from '../lib/sound'
import { soundIsOn } from '../lib/preferences'
import styles from './Settings.module.css'

const THEME_OPTIONS = [
  { value: 'light', label: 'Light' },
  { value: 'dark', label: 'Dark' },
]

const VOLUME_OPTIONS = [
  { value: 'soft', label: 'Soft' },
  { value: 'normal', label: 'Normal' },
  { value: 'loud', label: 'Loud' },
]

const CHIME_OPTIONS = [
  { value: '3', label: '3 min' },
  { value: '5', label: '5 min' },
  { value: '10', label: '10 min' },
]

const TICK_WINDOW_OPTIONS = [
  { value: '3', label: '3s' },
  { value: '5', label: '5s' },
  { value: '8', label: '8s' },
]

// Read once: neither API appears or disappears while the page is open.
const CAN_VIBRATE = typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function'
const CAN_WAKE_LOCK = typeof navigator !== 'undefined' && 'wakeLock' in navigator
const UNSUPPORTED = 'Not supported in this browser.'

function Preview({ disabled, onPlay }) {
  return (
    <Button
      type="button"
      variant="ghost"
      size="sm"
      className={styles.preview}
      disabled={disabled}
      onClick={() => {
        unlockAudio()
        onPlay()
      }}
    >
      ▶ Preview
    </Button>
  )
}

export function SettingsModal({ open, onClose, preferences, onChange, cueKind = 'ding', chimeMode = null }) {
  const { resolved, setTheme } = useTheme()

  // One Sound switch. Two stored flags sit behind it (`sound`, and the older
  // master mute `silent`), and they always gated exactly the same sounds, so
  // the switch shows what is in effect and writes both. Nothing stored is
  // reinterpreted: a saved `silent: true` simply reads as Sound off.
  const soundOn = soundIsOn(preferences)

  return (
    <Modal open={open} onClose={onClose} title="Settings">
      <div className={styles.groups}>
        <section className={styles.group} aria-labelledby="tempo-set-sound">
          <h3 id="tempo-set-sound" className={styles.groupTitle}>
            Sound
          </h3>
          <SettingsToggle
            label="Sound"
            hint="A cue at each change and at the end. Vibration is separate."
            checked={soundOn}
            onChange={(e) => onChange({ sound: e.target.checked, silent: false })}
          />
          <div className={soundOn ? '' : styles.dimmed}>
            <p className={styles.label}>Volume</p>
            <SegmentedControl
              size="sm"
              label="Volume"
              disabled={!soundOn}
              options={VOLUME_OPTIONS}
              value={preferences.volume}
              onChange={(v) => onChange({ volume: v })}
            />
            <Preview disabled={!soundOn} onPlay={() => cueSet(cueKind, preferences.volume).transition()} />
          </div>
          <div className={soundOn ? '' : styles.dimmed}>
            <SettingsToggle
              label="Interval chime"
              hint="Sit–Walk and Custom only: a distinct sound every few minutes, to mark time passing."
              checked={preferences.intervalChime}
              disabled={!soundOn}
              onChange={(e) => onChange({ intervalChime: e.target.checked })}
            />
            {preferences.intervalChime && (
              <div className={styles.sub}>
                <SegmentedControl
                  size="sm"
                  label="Chime every"
                  disabled={!soundOn}
                  options={CHIME_OPTIONS}
                  value={String(preferences.chimeInterval)}
                  onChange={(v) => onChange({ chimeInterval: Number(v) })}
                />
                {chimeMode && (
                  <Preview disabled={!soundOn} onPlay={() => playChime(preferences.volume, chimeMode)} />
                )}
              </div>
            )}
          </div>
        </section>

        <section className={styles.group} aria-labelledby="tempo-set-timing">
          <h3 id="tempo-set-timing" className={styles.groupTitle}>
            Timing
          </h3>
          <div>
            <p className={styles.label}>Heads-up before a step ends</p>
            <SegmentedControl
              size="sm"
              label="Heads-up before a step ends"
              options={TICK_WINDOW_OPTIONS}
              value={String(preferences.tickWindow)}
              onChange={(v) => onChange({ tickWindow: Number(v) })}
            />
            {cueKind === 'ding' && <Preview disabled={!soundOn} onPlay={() => playTick(preferences.volume)} />}
            <p className={styles.hint}>
              A quiet tick, a glow on the ring and a light pulse. Rounds, Cycles and Custom only; the breathing and
              sitting practices keep their bells uninterrupted.
            </p>
          </div>
          <SettingsToggle
            label="Count-in"
            hint="3 · 2 · 1 before the first step."
            checked={preferences.prepare}
            onChange={(e) => onChange({ prepare: e.target.checked })}
          />
        </section>

        <section className={styles.group} aria-labelledby="tempo-set-device">
          <h3 id="tempo-set-device" className={styles.groupTitle}>
            Device
          </h3>
          <SettingsToggle
            label="Vibration"
            hint={CAN_VIBRATE ? 'At each change, at the end, and with the heads-up.' : UNSUPPORTED}
            checked={CAN_VIBRATE && preferences.haptics}
            disabled={!CAN_VIBRATE}
            onChange={(e) => onChange({ haptics: e.target.checked })}
          />
          <SettingsToggle
            label="Keep screen awake"
            hint={CAN_WAKE_LOCK ? 'While a session is running.' : UNSUPPORTED}
            checked={CAN_WAKE_LOCK && preferences.wakeLock}
            disabled={!CAN_WAKE_LOCK}
            onChange={(e) => onChange({ wakeLock: e.target.checked })}
          />
        </section>

        <section className={styles.group} aria-labelledby="tempo-set-look">
          <h3 id="tempo-set-look" className={styles.groupTitle}>
            Appearance
          </h3>
          <SegmentedControl size="sm" label="Theme" options={THEME_OPTIONS} value={resolved} onChange={setTheme} />
          <a className={styles.guideLink} href="/tempo-guide.html" target="_blank" rel="noopener">
            Open the guide →
          </a>
        </section>
      </div>
    </Modal>
  )
}
