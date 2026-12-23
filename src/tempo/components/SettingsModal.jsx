import { useState } from 'react'
import { Modal, SegmentedControl, SettingsToggle, Button } from '../../ds'
import { BackupPanel } from '../../shared/BackupPanel'
import { SettingsLayout } from '../../shared/SettingsLayout'
import { tempoBackup } from '../lib/backup'
import { useTheme } from '../lib/themeContext'
import { cueSet, unlockAudio } from '../lib/sound'
import { CHIME_MODES, COUNT_IN_OPTIONS, TICK_MODES, soundIsOn } from '../lib/preferences'
import { canSpeak, say, unlockSpeech } from '../lib/speech'
import { loadRoutines, routinesLink } from '../lib/routines'
import { shareLink, SHARE_MESSAGES } from '../lib/shareLink'
import { ModeCues } from './ModeCues'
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

const VOICE_LABELS = [
  { value: 'off', label: 'Off' },
  { value: 'steps', label: 'Steps' },
  { value: 'count', label: 'Steps + count' },
]

const COUNT_IN_LABELS = COUNT_IN_OPTIONS.map((v) => ({ value: String(v), label: v === 0 ? 'Off' : `${v}s` }))

// Read once: none of these APIs appears or disappears while the page is open.
const CAN_VIBRATE = typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function'
const CAN_WAKE_LOCK = typeof navigator !== 'undefined' && 'wakeLock' in navigator
const CAN_SPEAK = canSpeak()
const UNSUPPORTED = 'Not supported in this browser.'

function Preview({ disabled, onPlay, label = '▶ Preview' }) {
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
      {label}
    </Button>
  )
}

const backupSource = tempoBackup.source()

// `modeId` is set when Settings is opened from inside a session: the cues that
// belong to that practice (heads-up, interval chime) then show under "This
// practice". From the home screen they live on each practice's setup screen.
export function SettingsModal({ open, onClose, preferences, onChange, cueKind = 'ding', modeId = null, modeTitle }) {
  const { resolved, setTheme } = useTheme()
  const [linkNote, setLinkNote] = useState(null)

  // One Sound switch. Two stored flags sit behind it (`sound`, and the older
  // master mute `silent`), and they always gated exactly the same sounds, so
  // the switch shows what is in effect and writes both. Nothing stored is
  // reinterpreted: a saved `silent: true` simply reads as Sound off.
  const soundOn = soundIsOn(preferences)
  const voiceOn = CAN_SPEAK && preferences.voice !== 'off'

  async function shareRoutines() {
    const routines = loadRoutines()
    if (!routines.length) {
      setLinkNote('No Custom routines saved yet.')
      return
    }
    const result = await shareLink(routinesLink(routines), 'Tempo routines')
    setLinkNote(SHARE_MESSAGES[result])
  }

  return (
    <Modal open={open} onClose={onClose} title="Settings">
      <div className={styles.groups}>
        <SettingsLayout
          backup={(
            <section className={styles.group}>
              <BackupPanel source={backupSource} what="your Custom routines, each practice’s setup and your preferences">
                <div>
                  <Button type="button" variant="ghost" size="sm" className={styles.preview} onClick={shareRoutines}>
                    Share Custom routines as a link
                  </Button>
                  <p className={styles.hint} aria-live="polite">
                    {linkNote ?? 'Opening the link adds them to Tempo, on another phone or for someone else.'}
                  </p>
                </div>
              </BackupPanel>
            </section>
          )}
        >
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
            <div className={soundOn && CAN_SPEAK ? '' : styles.dimmed}>
              <p className={styles.label}>Spoken cues</p>
              <SegmentedControl
                size="sm"
                label="Spoken cues"
                disabled={!soundOn || !CAN_SPEAK}
                options={VOICE_LABELS}
                value={preferences.voice}
                onChange={(v) => onChange({ voice: v })}
              />
              <Preview
                disabled={!soundOn || !voiceOn}
                onPlay={() => {
                  unlockSpeech()
                  say(preferences.voice === 'count' ? 'Rest, 20 seconds. … 3, 2, 1' : 'Rest, 20 seconds', preferences.volume)
                }}
              />
              <p className={styles.hint}>
                {CAN_SPEAK
                  ? 'Says each step as it starts (“Rest, 20 seconds”), so you needn’t look. “Steps + count” also counts the last three seconds aloud and calls the halfway point of long steps.'
                  : UNSUPPORTED}
              </p>
            </div>
          </section>

          {modeId && (TICK_MODES.has(modeId) || CHIME_MODES.has(modeId)) && (
            <ModeCuesSection modeId={modeId} modeTitle={modeTitle} />
          )}

          <section className={styles.group} aria-labelledby="tempo-set-timing">
            <h3 id="tempo-set-timing" className={styles.groupTitle}>
              Timing
            </h3>
            <div>
              <p className={styles.label}>Count-in</p>
              <SegmentedControl
                size="sm"
                label="Count-in"
                options={COUNT_IN_LABELS}
                value={String(preferences.countIn)}
                onChange={(v) => onChange({ countIn: Number(v), prepare: Number(v) > 0 })}
              />
              <p className={styles.hint}>Time to get into place before the first step. Applies from the next start.</p>
            </div>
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
          </section>
        </SettingsLayout>
      </div>
    </Modal>
  )
}

function ModeCuesSection({ modeId, modeTitle }) {
  return (
    <section className={styles.group} aria-labelledby="tempo-set-practice">
      <h3 id="tempo-set-practice" className={styles.groupTitle}>
        {modeTitle ? `This practice · ${modeTitle}` : 'This practice'}
      </h3>
      <ModeCues modeId={modeId} />
    </section>
  )
}
