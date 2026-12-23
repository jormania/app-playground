import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import BreathOrb from './BreathOrb'
import Note from './Note'
import NightSky from './NightSky'
import { useDescent } from '../lib/useDescent'
import { useWakeLock } from '../lib/useWakeLock'
import { useMediaSession } from '../../shared/mediaSession'
import { useBackToClose } from '../../shared/useBackToClose'
import { useCoords } from '../lib/useCoords'
import { createNightSoundscape, ebbStartSec, resolveMix } from '../lib/soundscape'
import { phaseLabel } from '../lib/breath'
import MoonGlyph from './MoonGlyph'
import { moonBrief, moonPhase } from '../lib/sky'
import styles from './Session.module.css'

// The three display modes, as a quiet in-session control. Short forms of the
// Settings labels (Stay lit / Go dark / Turn off).
const MODES = [
  { value: 'lit', label: 'lit' },
  { value: 'dark', label: 'dark' },
  { value: 'off', label: 'off' },
]
// How long a peek reveals the session (and the mode control) before the overlay
// eases back over a covered mode.
const PEEK_MS = 6000

// The running descent: the breathing orb, the night soundscape ebbing beneath
// it, and the note. Everything dims toward the end; nothing announces the finish
// with a jolt — the sound simply reaches silence and we ease to the close.
export default function Session({ session, onNote, onFinish }) {
  const sound = useRef(null)

  // Three display modes, switchable mid-session (see switchMode): 'lit' shows the
  // orb; 'dark' covers the screen with a night sky but stays awake so audio keeps
  // playing; 'off' releases the wake lock so the device screen can truly sleep to
  // save power — and comes back to 'lit' the moment you re-engage with the app.
  const [screenMode, setScreenMode] = useState(session.screen || 'lit')
  const dark = screenMode === 'dark'
  const off = screenMode === 'off'
  const covered = dark || off

  // The orb (and breathwork) only make sense when the screen is lit.
  const breathwork = session.breathwork !== false && screenMode === 'lit'

  // Location is asked for in EVERY display mode, not just "go dark" as it used
  // to be: the moon line below is shown in all three, and without coordinates it
  // can only name the phase — it can't say where the moon is or when it's due,
  // which is the useful half. Still fully optional; declining just shortens the
  // line to the phase.
  const { coords, status: geoStatus, request: requestLocation } = useCoords(true)

  // While `veiled`, a covered mode draws its overlay (the sky for 'dark', black
  // for 'off'). A tap peeks — hiding it briefly to reveal the session and the
  // mode control — then it eases back over. 'lit' has no overlay.
  const [veiled, setVeiled] = useState(covered)
  const peekTimer = useRef(0)
  const peek = () => {
    setVeiled(false)
    clearTimeout(peekTimer.current)
    peekTimer.current = setTimeout(() => setVeiled(true), PEEK_MS)
  }
  useEffect(() => () => clearTimeout(peekTimer.current), [])

  // Change display mode without disturbing the rest of the session — the sound,
  // the clock and the breath all keep going. Entering a covered mode draws its
  // overlay at once; 'lit' clears it.
  const switchMode = (mode) => {
    clearTimeout(peekTimer.current)
    setScreenMode(mode)
    setVeiled(mode === 'dark' || mode === 'off')
  }

  // The mode control is offered whenever the session itself is showing: always in
  // 'lit', and during a peek in the covered modes.
  const showModes = screenMode === 'lit' || !veiled

  // A quiet line on the moon — what it is, and either where it's hanging or when
  // it's next due. Shown in ALL THREE display modes: only "go dark" ever draws
  // the sky, so lit and off would otherwise give you no way of knowing there's a
  // moon out at all, which is half the reason you'd think to look.
  //
  // Computed here rather than inside NightSky, which is unmounted while peeking
  // — the sky itself is what a peek hides — so the line is there exactly when
  // there's nowhere else to see it. Refreshed every few minutes; the phase and
  // the moon's whole rise/set window both move slowly.
  // The shape and the words come off ONE reading of the clock, so the glyph can
  // never show a phase the line beside it doesn't name.
  const [moon, setMoon] = useState(null)
  useEffect(() => {
    const refresh = () => {
      const now = new Date()
      setMoon({ phase: moonPhase(now).phase, text: moonBrief(now, coords) })
    }
    refresh()
    const id = setInterval(refresh, 5 * 60000)
    return () => clearInterval(id)
  }, [coords])

  // Paused from the lock screen or a headset: silent, with the night still running.
  const [hushed, setHushed] = useState(false)
  const hush = useCallback(() => { sound.current?.setQuiet(true); setHushed(true) }, [])
  const unhush = useCallback(() => { sound.current?.setQuiet(false); setHushed(false) }, [])

  // On returning to the app: revive the soundscape if the browser suspended it
  // while backgrounded (iOS Safari does this on tab-hide / screen-lock, in every
  // display mode), and — only from 'off' — come back to 'lit'.
  useEffect(() => {
    const onVis = () => {
      if (document.visibilityState !== 'visible') return
      sound.current?.resume()
      unhush() // no control for it on screen, so opening the app brings the sound back
      if (screenMode === 'off') {
        clearTimeout(peekTimer.current)
        setScreenMode('lit')
        setVeiled(false)
      }
    }
    document.addEventListener('visibilitychange', onVis)
    return () => document.removeEventListener('visibilitychange', onVis)
  }, [screenMode, unhush])

  // Keep the screen awake except in 'off' (there we let the device sleep).
  useWakeLock(!off)

  // An active Media Session — even with no on-screen player to match it — is
  // what keeps Android Chrome from throttling or suspending the soundscape
  // once the screen locks (most relevant in 'off', which deliberately drops
  // the wake lock above, but any display mode can end up screen-off from a
  // manual lock). `holdAudio` is the part that does it; a night with no sound
  // doesn't ask, so it leaves your own music playing. Chrome's notification
  // always has a pause button, and earbuds send one when they fall out: it
  // hushes the sound and never ends the night. A lock-screen/headset stop does
  // end it, at once, without the press-and-hold confirmation the on-screen orb requires (that friction is
  // for a stray touch through fabric, which doesn't apply to a deliberate
  // remote control).
  useMediaSession({
    active: true,
    title: 'Yoru — 夜',
    artist: 'a wind-down for the night',
    status: hushed ? 'paused' : 'running',
    holdAudio: resolveMix(session.mix).master > 0,
    actions: { play: unhush, pause: hush, stop: onFinish },
  })

  const { progress, scale, phase, remainingSec } = useDescent({
    startedAt: session.startedAt,
    totalSec: session.totalSec,
    breath: session.breath,
    running: true,
    onDone: onFinish,
  })

  // Build the soundscape once, resuming its envelope at the current elapsed so a
  // mid-night resume doesn't restart the ebb from the top. Skipped entirely when
  // sound is off (a breath-only night).
  useEffect(() => {
    const s = createNightSoundscape()
    sound.current = s
    const elapsedSec = Math.max(0, (Date.now() - session.startedAt) / 1000)
    s.start({
      totalSec: session.totalSec,
      elapsedSec,
      mix: session.mix,
      stereo: session.stereo !== false,
      voicing: session.voicing,
      loudness: session.loudness,
    })
    return () => s.stop()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  // Couple the bed's tidal swell to the breath (only when breathwork is on).
  useEffect(() => {
    if (breathwork) sound.current?.setBreath(scale)
  }, [scale, breathwork])

  // Optional breath haptics — a barely-there tick on each phase change, so the
  // breath can be followed with eyes closed.
  const haptics = session.haptics && breathwork
  useEffect(() => {
    if (haptics && typeof navigator !== 'undefined' && navigator.vibrate) navigator.vibrate(16)
  }, [phase, haptics])

  // Ending requires a deliberate press-and-hold on the orb (a filling ring shows
  // the progress), so a stray touch can't end the night. A short tap shows a
  // hint instead. On completion the whole screen fades to black, then hands over
  // to the close — no hard cut.
  const HOLD_MS = 1170 // 780ms base, +50%
  const holdTimer = useRef(0)
  const hintTimer = useRef(0)
  const [holding, setHolding] = useState(false)
  const [tapHint, setTapHint] = useState(false)
  const [ending, setEnding] = useState(false)
  const end = () => {
    setHolding(false)
    setEnding(true)
    setTimeout(onFinish, 620) // let the fade-to-black land before the close
  }
  const showHint = () => {
    setTapHint(true)
    clearTimeout(hintTimer.current)
    hintTimer.current = setTimeout(() => setTapHint(false), 2200)
  }
  const startHold = () => {
    if (ending) return
    setHolding(true)
    holdTimer.current = setTimeout(() => {
      holdTimer.current = 0
      end()
    }, HOLD_MS)
  }
  const endHold = () => {
    setHolding(false)
    if (holdTimer.current) {
      clearTimeout(holdTimer.current)
      holdTimer.current = 0
      showHint()
    }
  }
  // The phone's Back is a stray touch too: it used to leave the app, and the sound with it.
  // Once shows the hint; again while the hint is up ends the night, as holding does.
  useBackToClose(true, () => {
    if (ending) return false
    if (tapHint) end()
    else showHint()
    return false
  })
  useEffect(() => () => {
    clearTimeout(holdTimer.current)
    clearTimeout(hintTimer.current)
  }, [])

  // Keyboard equivalent of the press-and-hold, so ending isn't pointer-only:
  // holding Enter/Space behaves exactly like holding the orb.
  const onKeyDown = (e) => {
    if (e.key !== 'Enter' && e.key !== ' ') return
    e.preventDefault()
    if (e.repeat) return
    startHold()
  }
  const onKeyUp = (e) => {
    if (e.key !== 'Enter' && e.key !== ' ') return
    endHold()
  }

  const label = useMemo(() => phaseLabel(phase), [phase])

  return (
    <main className={styles.session} style={{ '--dim': dimFor(progress, session.totalSec) }}>
      <div className={styles.enter} aria-hidden="true" />
      <div className={styles.top}>
        {showModes && (
          <div className={styles.topStack}>
            <div className={styles.modes} role="group" aria-label="Display mode">
              {MODES.map((m) => (
                <button
                  key={m.value}
                  type="button"
                  className={m.value === screenMode ? `${styles.mode} ${styles.modeOn}` : styles.mode}
                  aria-pressed={m.value === screenMode}
                  onClick={() => switchMode(m.value)}
                >
                  {m.label}
                </button>
              ))}
            </div>
            {moon && (
              <p className={styles.moonCaption}>
                <MoonGlyph phase={moon.phase} className={styles.moonCaptionGlyph} />
                {moon.text}
              </p>
            )}
          </div>
        )}
      </div>

      <button
        type="button"
        className={holding ? `${styles.center} ${styles.holding}` : styles.center}
        onPointerDown={startHold}
        onPointerUp={endHold}
        onPointerLeave={endHold}
        onPointerCancel={endHold}
        onKeyDown={onKeyDown}
        onKeyUp={onKeyUp}
        onContextMenu={(e) => e.preventDefault()}
        aria-label="Press and hold to end the night"
      >
        {/* Wraps the glyph/orb with the hint, so the hint anchors to the top of
            whichever is showing — it sits just above the small 夜 or the much
            larger orb without a fixed offset that could only suit one. */}
        <span className={styles.glyphWrap}>
          <span className={tapHint ? `${styles.holdHint} ${styles.holdHintShow}` : styles.holdHint}>
            hold to end the night
          </span>
          {breathwork ? (
            <BreathOrb scale={scale} label={label} />
          ) : (
            <span className={styles.ambient} aria-hidden="true">夜</span>
          )}
        </span>
        <svg className={styles.ring} viewBox="0 0 100 100" aria-hidden="true">
          <circle className={styles.ringFill} cx="50" cy="50" r="47" style={{ animationDuration: `${HOLD_MS}ms` }} />
        </svg>
      </button>

      <div className={styles.bottom}>
        <Note value={session.note} onChange={onNote} />
      </div>

      <span className={styles.countdown} aria-hidden="true" style={{ opacity: fadeLate(progress, 0.5) }}>
        {formatTime(remainingSec)}
      </span>

      <div className={styles.progress} aria-hidden="true" style={{ opacity: fadeLate(progress, 1) }}>
        <div className={styles.progressFill} style={{ transform: `scaleX(${progress.toFixed(4)})` }} />
      </div>

      {dark && veiled && (
        // A div, not a button: it needs to contain the sky's own "enable
        // location" button, and buttons can't nest.
        <div
          className={styles.veil}
          role="button"
          tabIndex={0}
          onClick={peek}
          onKeyDown={(e) => {
            if (e.key !== 'Enter' && e.key !== ' ') return
            e.preventDefault()
            peek()
          }}
          aria-label="Tap to peek"
        >
          <NightSky
            coords={coords}
            moonPath={session.moonPath !== false}
            starReveal={session.starReveal !== false}
            geoStatus={geoStatus}
            onRequestLocation={requestLocation}
          />
        </div>
      )}

      {off && veiled && (
        <button type="button" className={styles.blackout} onClick={peek} aria-label="Tap to peek" />
      )}
      {ending && <div className={styles.endFade} aria-hidden="true" />}
    </main>
  )
}

// mm:ss for the discrete countdown.
function formatTime(sec) {
  const s = Math.max(0, Math.floor(sec))
  const m = Math.floor(s / 60)
  return `${m}:${String(s % 60).padStart(2, '0')}`
}

// The countdown and progress hairline fade to nothing over the last quarter, so
// nothing is lit near sleep. `max` is the starting opacity.
function fadeLate(progress, max) {
  if (progress < 0.6) return max
  return (max * (1 - Math.min(1, (progress - 0.6) / 0.25))).toFixed(3)
}

// The whole screen fades toward black over the final stretch, matching the
// sound's ebb — the room goes quiet and dark together. Starts where the ebb
// does (soundscape.js), so a long night isn't dimmed while its sound is full.
function dimFor(progress, totalSec) {
  const from = totalSec > 0 ? ebbStartSec(totalSec) / totalSec : 0
  if (progress < from) return 1
  const t = (progress - from) / Math.max(1e-6, 1 - from)
  return (1 - 0.72 * Math.min(1, t)).toFixed(3)
}
