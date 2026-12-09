import { Button, SegmentedControl } from '../../ds'
import { usePreferences } from '../lib/preferencesContext'
import { CHIME_MODES, CHIME_OPTIONS, TICK_MODES, TICK_OPTIONS, cuePatch, cuesFor, soundIsOn } from '../lib/preferences'
import { playChime, playTick, unlockAudio } from '../lib/sound'
import styles from './ModeCues.module.css'

const TICK_LABELS = TICK_OPTIONS.map((v) => ({ value: String(v), label: v === 0 ? 'Off' : `${v}s` }))
const CHIME_LABELS = CHIME_OPTIONS.map((v) => ({ value: String(v), label: v === 0 ? 'Off' : `${v} min` }))

// The cue options that belong to one practice: the heads-up before each change
// (Rounds, Cycles, Custom) and the interval chime (Sit–Walk, Custom). They live
// beside the practice they affect, on its setup screen and in the Player's
// Settings, rather than as global switches that need a paragraph explaining
// where they apply. Renders nothing for the practices that have neither.
export function ModeCues({ modeId }) {
  const { preferences, updatePreferences } = usePreferences()
  const hasTick = TICK_MODES.has(modeId)
  const hasChime = CHIME_MODES.has(modeId)
  if (!hasTick && !hasChime) return null

  const { tick, chime } = cuesFor(preferences, modeId)
  const soundOn = soundIsOn(preferences)

  function preview(play) {
    unlockAudio()
    play()
  }

  return (
    <div className={styles.cues}>
      {hasTick && (
        <div>
          <p className={styles.label}>Heads-up before each change</p>
          <div className={styles.line}>
            <SegmentedControl
              size="sm"
              label="Heads-up before each change"
              options={TICK_LABELS}
              value={String(tick)}
              onChange={(v) => updatePreferences(cuePatch(preferences, modeId, { tick: Number(v) }))}
            />
            <Button
              type="button"
              variant="ghost"
              size="sm"
              aria-label="Preview the heads-up tick"
              disabled={!soundOn || tick === 0}
              onClick={() => preview(() => playTick(preferences.volume))}
            >
              ▶
            </Button>
          </div>
          <p className={styles.hint}>A quiet tick, a glow on the ring and a light pulse in the last seconds.</p>
        </div>
      )}
      {hasChime && (
        <div>
          <p className={styles.label}>Interval chime</p>
          <div className={styles.line}>
            <SegmentedControl
              size="sm"
              label="Interval chime"
              options={CHIME_LABELS}
              value={String(chime)}
              onChange={(v) => updatePreferences(cuePatch(preferences, modeId, { chime: Number(v) }))}
            />
            <Button
              type="button"
              variant="ghost"
              size="sm"
              aria-label="Preview the interval chime"
              disabled={!soundOn || chime === 0}
              onClick={() => preview(() => playChime(preferences.volume, modeId))}
            >
              ▶
            </Button>
          </div>
          <p className={styles.hint}>A distinct sound that marks time passing, counted in session time.</p>
        </div>
      )}
    </div>
  )
}
