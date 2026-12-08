import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import { Button } from '../../ds'
import { useTimerEngine } from '../lib/useTimerEngine'
import { useWakeLock } from '../lib/useWakeLock'
import { cueSet, playChime, playTick, unlockAudio } from '../lib/sound'
import { vibrateTransition, vibrateComplete, vibrateTick } from '../lib/haptics'
import { useMediaSession } from '../lib/mediaSession'
import { saveActiveSession, clearActiveSession } from '../lib/storage'
import { soundIsOn } from '../lib/preferences'
import { usePreferences } from '../lib/preferencesContext'
import { SettingsModal } from './SettingsModal'
import { CountdownRing } from './CountdownRing'
import { DurationPill } from './DurationPill'
import { sumSeconds, formatClock, formatLength } from '../lib/duration'
import { IconSettings, IconPause, IconPlay, IconSkipForward, IconExitDoor, IconConfirm } from './icons'
import styles from './Player.module.css'

const EXIT_CONFIRM_MS = 2000

export function Player({ mode, segments, resumeFrom = null, onExit }) {
  const { preferences, updatePreferences } = usePreferences()
  const [settingsOpen, setSettingsOpen] = useState(false)
  const [exitArmed, setExitArmed] = useState(false)
  const exitTimerRef = useRef(null)
  // A session brought back from a snapshot opens paused; say why, until it runs.
  const [resumedNote, setResumedNote] = useState(Boolean(resumeFrom))

  // The list the engine actually plays: a resumed session replays exactly what
  // was saved; a fresh one optionally gets a "Get ready" count-in prepended.
  // Fixed at mount so toggling count-in mid-session can't reshuffle indices.
  const [playSegments] = useState(() => {
    if (resumeFrom) return resumeFrom.segments
    return preferences.prepare
      ? [{ id: 'countin', label: 'Get ready', seconds: 3, kind: 'prepare' }, ...segments]
      : segments
  })

  const { status, currentSegment, currentIndex, totalSegments, secondsRemaining, start, pause, resume, skip, reset } =
    useTimerEngine(playSegments, resumeFrom)

  const totalDurationSeconds = useMemo(() => sumSeconds(playSegments), [playSegments])

  const cue = useMemo(() => cueSet(mode.cue, preferences.volume), [mode.cue, preferences.volume])
  useWakeLock(preferences.wakeLock && status === 'running')

  // Lock-screen / headset / smartwatch transport controls — Pause, Resume and
  // Skip without touching the phone. Live for the whole session (paused or
  // running), gone once it's done.
  useMediaSession({
    active: status !== 'done',
    title: currentSegment?.label ?? mode.name,
    artist: mode.name,
    album: 'Tempo',
    status,
    actions: { play: resume, pause, nexttrack: skip },
  })

  // Auto-start a fresh session; a resumed one begins paused, awaiting Resume.
  useLayoutEffect(() => {
    if (!resumeFrom) start()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  // ── Cues (sound + haptics) on transitions and completion ──────────────────
  const soundOn = soundIsOn(preferences)
  const prevRef = useRef({ index: currentIndex, status })
  useLayoutEffect(() => {
    const wasStatus = prevRef.current.status
    if (status === 'done' && wasStatus !== 'done') {
      if (soundOn) cue.complete()
      if (preferences.haptics) vibrateComplete()
    } else if (status === 'running' && currentIndex !== prevRef.current.index) {
      if (soundOn) cue.transition()
      if (preferences.haptics) vibrateTransition()
    }
    prevRef.current = { index: currentIndex, status }
  }, [currentIndex, status, soundOn, preferences.haptics, cue])

  // ── Anticipatory tick — last few seconds of a segment (length set in
  // Settings), ding-family only, so there's a "heads up" before the
  // transition instead of it arriving cold. Paired with the ring's pulse
  // and (on supported phones) a light vibrate — same trigger, reinforced
  // three ways, since sound alone can get lost over wind or traffic.
  const tickWindow = preferences.tickWindow
  // Never on a step's first second: a step no longer than the window would
  // otherwise tick in the same instant as the transition cue that started it.
  const tickEligible = mode.cue === 'ding'
  const segmentSeconds = currentSegment?.seconds ?? 0
  const endingSoon =
    tickEligible &&
    status === 'running' &&
    secondsRemaining > 0 &&
    secondsRemaining <= tickWindow &&
    secondsRemaining < segmentSeconds
  const prevSecondsRef = useRef(secondsRemaining)
  useLayoutEffect(() => {
    const inTickWindow = endingSoon && secondsRemaining !== prevSecondsRef.current
    if (inTickWindow) {
      if (soundOn) playTick(preferences.volume)
      if (preferences.haptics) vibrateTick()
    }
    prevSecondsRef.current = secondsRemaining
  }, [secondsRemaining, endingSoon, soundOn, preferences.volume, preferences.haptics])

  // ── Interval chime — every few minutes while running, but only on the two
  // long-session modes: Sit–Walk (a distinct doubled bell) and Custom (a short
  // soft alarm). The other four modes never chime, so it can't clutter a short
  // Rounds set or double up with the mindfulness step bells.
  const chimeMode = mode.id === 'sitwalk' || mode.id === 'custom'
  useEffect(() => {
    if (!preferences.intervalChime || status !== 'running' || !chimeMode) return undefined
    const id = setInterval(() => {
      if (soundOn) playChime(preferences.volume, mode.id)
    }, preferences.chimeInterval * 60 * 1000)
    return () => clearInterval(id)
  }, [preferences.intervalChime, preferences.chimeInterval, preferences.volume, soundOn, status, chimeMode, mode.id])

  // ── Persist the in-progress session so it survives the app closing ────────
  const latestRef = useRef({ currentIndex, secondsRemaining, status })
  latestRef.current = { currentIndex, secondsRemaining, status }

  const persist = useCallback(() => {
    const snap = latestRef.current
    if (snap.status === 'done' || snap.status === 'idle') {
      clearActiveSession()
      return
    }
    saveActiveSession({
      modeId: mode.id,
      segments: playSegments,
      currentIndex: snap.currentIndex,
      secondsRemaining: snap.secondsRemaining,
      savedAt: Date.now(),
    })
  }, [mode.id, playSegments])

  // Snapshot at each segment boundary and status change (cheap, meaningful points).
  useEffect(() => {
    persist()
  }, [currentIndex, status, persist])

  // And on the way out (tab hidden / app backgrounded) to catch mid-segment time.
  useEffect(() => {
    const onHide = () => {
      if (document.visibilityState === 'hidden') persist()
    }
    document.addEventListener('visibilitychange', onHide)
    window.addEventListener('pagehide', persist)
    return () => {
      document.removeEventListener('visibilitychange', onHide)
      window.removeEventListener('pagehide', persist)
    }
  }, [persist])

  const handleRestart = useCallback(() => {
    unlockAudio()
    reset()
    start()
  }, [reset, start])

  const handleResume = useCallback(() => {
    unlockAudio()
    resume()
  }, [resume])

  useEffect(() => {
    if (status === 'running') setResumedNote(false)
  }, [status])

  // ── Exit needs a deliberate second tap mid-session — a stray touch while
  // moving shouldn't end a practice. First tap arms it (button reads "Tap
  // again"); a second tap within the window actually exits; anything else
  // (pause/resume/skip, or just waiting) disarms it. ─────────────────────────
  const handleExitRequest = useCallback(() => {
    if (exitArmed) {
      if (exitTimerRef.current) clearTimeout(exitTimerRef.current)
      setExitArmed(false)
      onExit()
      return
    }
    setExitArmed(true)
    exitTimerRef.current = setTimeout(() => setExitArmed(false), EXIT_CONFIRM_MS)
  }, [exitArmed, onExit])

  useEffect(() => {
    setExitArmed(false)
    if (exitTimerRef.current) clearTimeout(exitTimerRef.current)
  }, [status, currentIndex])

  useEffect(
    () => () => {
      if (exitTimerRef.current) clearTimeout(exitTimerRef.current)
    },
    [],
  )

  // ── Keyboard shortcuts ────────────────────────────────────────────────────
  // Off for any key aimed inside a dialog (Settings owns its controls and its
  // Escape), when a modifier is held (Ctrl/⌘+S is the browser's), and for
  // Space/Enter on a focused button, which the browser already activates —
  // handling it here too would act twice. The dialog test is on the event's
  // target, not on `settingsOpen`: Escape closes the dialog from a document
  // listener, React re-renders before this window listener runs, and by then
  // `settingsOpen` already reads false.
  useEffect(() => {
    function onKey(e) {
      if (settingsOpen || e.ctrlKey || e.metaKey || e.altKey) return
      if (e.target instanceof Element && e.target.closest('[role="dialog"]')) return
      const onControl = e.target instanceof Element && e.target.closest('button, a, input, select, textarea')
      if (e.key === ' ' || e.code === 'Space') {
        if (onControl) return
        e.preventDefault()
        if (e.repeat) return
        if (status === 'running') pause()
        else if (status === 'paused') handleResume()
      } else if (e.key === 'ArrowRight' || e.key.toLowerCase() === 's') {
        if (status === 'running' || status === 'paused') skip()
      } else if (e.key === 'Escape') {
        // Nothing left to lose once it's done, so no second press.
        if (status === 'done') onExit()
        else handleExitRequest()
      } else if (e.key === 'Enter' && status === 'done' && !onControl) {
        handleRestart()
      }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [settingsOpen, status, pause, handleResume, skip, handleExitRequest, handleRestart, onExit])

  const fractionRemaining = currentSegment ? secondsRemaining / currentSegment.seconds : 0
  const paused = status === 'paused'
  // Under a minute the clock drops its "0:" and shows bare seconds, so the
  // digits can be far larger: the number that matters mid-set, readable from
  // across the room.
  const clockText = secondsRemaining < 60 ? String(secondsRemaining) : formatClock(secondsRemaining)

  // What's after this step, and how much of the whole session is left (this
  // step's remainder plus every planned step after it).
  const nextSegment = playSegments[currentIndex + 1] ?? null
  const sessionRemaining = useMemo(
    () => playSegments.slice(currentIndex + 1).reduce((sum, seg) => sum + seg.seconds, 0),
    [playSegments, currentIndex],
  )

  return (
    <div className={styles.page} data-state={status}>
      <Button
        type="button"
        variant="ghost"
        size="sm"
        className={styles.gear}
        aria-label="Settings"
        onClick={() => setSettingsOpen(true)}
      >
        <IconSettings width={20} height={20} />
      </Button>

      {status === 'done' ? (
        <div className={styles.done}>
          <h1 className={styles.doneTitle}>Done — nicely paced.</h1>
          <p className={styles.doneNote}>That’s {mode.name.toLowerCase()} complete. Come back whenever it suits you.</p>
          <DurationPill seconds={totalDurationSeconds} />
          <div className={styles.controls}>
            <Button variant="secondary" className={styles.secondaryControl} onClick={onExit}>
              Home
            </Button>
            <Button className={styles.secondaryControl} onClick={handleRestart}>
              Again
            </Button>
          </div>
        </div>
      ) : (
        <>
          <div className={styles.stage}>
            <CountdownRing
              fractionRemaining={fractionRemaining}
              kind={currentSegment?.kind}
              pulsing={endingSoon}
              dimmed={paused}
            >
              <p className={styles.stateLabel} aria-hidden={!paused}>
                {paused ? 'Paused' : '\u00a0'}
              </p>
              <p className={styles.segmentLabel}>{currentSegment?.label}</p>
              <p
                key={endingSoon ? secondsRemaining : 'steady'}
                className={`${styles.countdown} ${endingSoon ? styles.beat : ''}`}
                data-len={clockText.length}
              >
                {clockText}
              </p>
            </CountdownRing>
            {/* Announces each new step by name; the clock itself stays silent. */}
            <p className={styles.srOnly} aria-live="polite">
              {currentSegment?.label}
            </p>
            <div className={styles.meta}>
              {resumedNote && <p className={styles.resumedNote}>Picked up where you left off.</p>}
              <p className={styles.next}>
                {nextSegment ? (
                  <>
                    Next: <strong>{nextSegment.label}</strong> · {formatLength(nextSegment.seconds)}
                  </>
                ) : (
                  'Last step'
                )}
              </p>
              <p className={styles.progress}>
                Step {currentIndex + 1} of {totalSegments} · {formatClock(secondsRemaining + sessionRemaining)} left
              </p>
            </div>
          </div>
          <div className={styles.controls}>
            {status === 'running' ? (
              <Button variant="secondary" className={styles.primaryControl} onClick={pause}>
                <IconPause
                  width={30}
                  height={30}
                  fill="currentColor"
                  stroke="none"
                  className={styles.controlIcon}
                />
                <span className={styles.controlLabel}>Pause</span>
              </Button>
            ) : (
              <Button variant="secondary" className={styles.primaryControl} onClick={handleResume}>
                <IconPlay width={30} height={30} className={styles.controlIcon} />
                <span className={styles.controlLabel}>Resume</span>
              </Button>
            )}
            <Button variant="secondary" className={styles.secondaryControl} onClick={skip}>
              <IconSkipForward width={26} height={26} className={styles.controlIcon} />
              <span className={styles.controlLabel}>Skip</span>
            </Button>
            <Button
              variant={exitArmed ? 'primary' : 'secondary'}
              className={styles.secondaryControl}
              onClick={handleExitRequest}
            >
              {exitArmed ? (
                <IconConfirm width={26} height={26} className={styles.controlIcon} />
              ) : (
                <IconExitDoor width={26} height={26} className={styles.controlIcon} />
              )}
              <span className={styles.controlLabel}>{exitArmed ? 'Tap again' : 'Exit'}</span>
            </Button>
          </div>
        </>
      )}

      <SettingsModal
        open={settingsOpen}
        onClose={() => setSettingsOpen(false)}
        preferences={preferences}
        onChange={updatePreferences}
        cueKind={mode.cue}
        chimeMode={chimeMode ? mode.id : null}
      />
    </div>
  )
}
