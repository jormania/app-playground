import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import { Button } from '../../ds'
import { useTimerEngine } from '../lib/useTimerEngine'
import { useWakeLock } from '../lib/useWakeLock'
import { cueSet, playChime, playTick, unlockAudio } from '../lib/sound'
import { say, spokenLength, stopSpeech, unlockSpeech } from '../lib/speech'
import { useBackToClose } from '../../shared/useBackToClose'
import { vibrateTransition, vibrateComplete, vibrateTick } from '../lib/haptics'
import { useMediaSession } from '../lib/mediaSession'
import { saveActiveSession, clearActiveSession } from '../lib/storage'
import { cuesFor, soundIsOn } from '../lib/preferences'
import { usePreferences } from '../lib/preferencesContext'
import { SettingsModal } from './SettingsModal'
import { CountdownRing } from './CountdownRing'
import { BreathGuide } from './BreathGuide'
import { RhythmLine } from './RhythmLine'
import { RhythmTrack } from './RhythmTrack'
import { progressParts } from '../lib/rhythm'
import { DurationPill } from './DurationPill'
import { sumSeconds, formatClock, formatLength } from '../lib/duration'
import {
  IconSettings,
  IconPause,
  IconPlay,
  IconSkipForward,
  IconSkipBack,
  IconExitDoor,
  IconConfirm,
} from './icons'
import styles from './Player.module.css'

const EXIT_CONFIRM_MS = 2000

// "+15s" on short steps (a rest you need a breath more of), "+1 min" on long
// ones (a focus block running over), where 15 seconds would take four taps.
function extraFor(plannedSeconds) {
  return plannedSeconds < 120 ? { ms: 15000, label: '+15s', spoken: '15 seconds' } : { ms: 60000, label: '+1 min', spoken: '1 minute' }
}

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
    return preferences.countIn > 0
      ? [{ id: 'countin', label: 'Get ready', seconds: preferences.countIn, kind: 'prepare', progress: 'Starting' }, ...segments]
      : segments
  })

  const {
    status,
    currentSegment,
    currentIndex,
    totalSegments,
    secondsRemaining,
    segmentSeconds,
    start,
    pause,
    resume,
    skip,
    back,
    addTime,
    reset,
  } = useTimerEngine(playSegments, resumeFrom)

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
    actions: { play: resume, pause, nexttrack: skip, previoustrack: back },
  })

  // Auto-start a fresh session; a resumed one begins paused, awaiting Resume.
  useLayoutEffect(() => {
    if (!resumeFrom) start()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  // ── Cues (sound, voice, haptics) on transitions and completion ────────────
  const soundOn = soundIsOn(preferences)
  const voice = soundOn ? preferences.voice : 'off'
  const isDing = mode.cue === 'ding'

  // What the voice says as a step starts: its name, and for the timed
  // practices its length ("Rest, 20 seconds"). The breathing and sitting
  // practices keep to the name, so the voice stays as quiet as their bells.
  const announce = useCallback(
    (index) => {
      const seg = playSegments[index]
      if (!seg) return
      if (seg.id === 'countin') {
        say('Get ready', preferences.volume)
        return
      }
      const last = index === playSegments.length - 1 && playSegments.length > 2 ? 'Last one. ' : ''
      say(isDing ? `${last}${seg.label}, ${spokenLength(seg.seconds)}` : `${last}${seg.label}`, preferences.volume)
    },
    [playSegments, isDing, preferences.volume],
  )

  const prevRef = useRef({ index: currentIndex, status })
  useLayoutEffect(() => {
    const was = prevRef.current
    if (status === 'done' && was.status !== 'done') {
      if (soundOn) cue.complete()
      if (voice !== 'off') say('Done', preferences.volume)
      if (preferences.haptics) vibrateComplete()
    } else if (status === 'running' && currentIndex !== was.index) {
      if (soundOn) cue.transition()
      if (voice !== 'off') announce(currentIndex)
      if (preferences.haptics) vibrateTransition()
    } else if (status === 'running' && was.status === 'idle' && voice !== 'off') {
      // The very first step of a fresh session has no transition to ride on.
      announce(currentIndex)
    } else if (status === 'paused' && was.status === 'running') {
      stopSpeech()
    }
    prevRef.current = { index: currentIndex, status }
  }, [currentIndex, status, soundOn, voice, preferences.haptics, preferences.volume, cue, announce])

  useEffect(() => () => stopSpeech(), [])

  // ── Anticipatory tick — last few seconds of a segment (length set in
  // Settings), ding-family only, so there's a "heads up" before the
  // transition instead of it arriving cold. Paired with the ring's pulse
  // and (on supported phones) a light vibrate — same trigger, reinforced
  // three ways, since sound alone can get lost over wind or traffic.
  const modeCues = cuesFor(preferences, mode.id)
  const tickWindow = isDing ? modeCues.tick : 0
  // Never on a step's first second: a step no longer than the window would
  // otherwise tick in the same instant as the transition cue that started it.
  const running = status === 'running'
  const endingSoon =
    running && secondsRemaining > 0 && secondsRemaining <= tickWindow && secondsRemaining < segmentSeconds
  // "Steps + count" says 3, 2, 1 in place of the last three ticks, on timed
  // steps long enough for it not to crowd the announcement.
  const counting =
    voice === 'count' && isDing && running && (currentSegment?.seconds ?? 0) >= 5 && secondsRemaining <= 3 && secondsRemaining > 0
  const prevSecondsRef = useRef(secondsRemaining)
  // The step "Halfway" was last said for, so added time can't make it say it twice.
  const halfwayRef = useRef(null)
  useLayoutEffect(() => {
    const prev = prevSecondsRef.current
    prevSecondsRef.current = secondsRemaining
    if (!running || secondsRemaining === prev) return
    if (counting) {
      say(String(secondsRemaining), preferences.volume)
      if (preferences.haptics && endingSoon) vibrateTick()
      return
    }
    if (endingSoon) {
      if (soundOn) playTick(preferences.volume)
      if (preferences.haptics) vibrateTick()
    }
    // "Halfway" on long timed steps: a minute or more, counted on the plan.
    const planned = currentSegment?.seconds ?? 0
    const half = Math.floor(planned / 2)
    if (
      voice === 'count' &&
      isDing &&
      planned >= 60 &&
      prev > half &&
      secondsRemaining <= half &&
      secondsRemaining > 3 &&
      halfwayRef.current !== currentIndex
    ) {
      halfwayRef.current = currentIndex
      say('Halfway', preferences.volume)
    }
  }, [secondsRemaining, running, counting, endingSoon, soundOn, voice, isDing, currentSegment, currentIndex, preferences.volume, preferences.haptics])

  // A new step (or Back to this one) may call its halfway again.
  useEffect(() => {
    halfwayRef.current = null
  }, [currentIndex, segmentSeconds])

  // ── Interval chime — every few minutes of the session itself (paused time
  // and the count-in don't count, so it marks practice, not the wall clock).
  // Set per practice, on Sit–Walk and Custom only. Skipped when it would land
  // on the same second as a step's own cue.
  const chimeMinutes = modeCues.chime
  const elapsedBefore = useMemo(
    () => playSegments.slice(0, currentIndex).reduce((sum, seg) => sum + (seg.id === 'countin' ? 0 : seg.seconds), 0),
    [playSegments, currentIndex],
  )
  const sessionElapsed =
    currentSegment?.id === 'countin' ? 0 : elapsedBefore + Math.max(0, segmentSeconds - secondsRemaining)
  const chimeRef = useRef({ bucket: null, index: currentIndex })
  useEffect(() => {
    const was = chimeRef.current
    const bucket = chimeMinutes > 0 ? Math.floor(sessionElapsed / (chimeMinutes * 60)) : null
    chimeRef.current = { bucket, index: currentIndex }
    if (!running || bucket === null || was.bucket === null || bucket <= was.bucket) return
    if (was.index !== currentIndex) return
    if (soundOn) playChime(preferences.volume, mode.id)
  }, [sessionElapsed, chimeMinutes, running, currentIndex, soundOn, preferences.volume, mode.id])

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
    unlockSpeech()
    reset()
    start()
  }, [reset, start])

  const handleResume = useCallback(() => {
    unlockAudio()
    unlockSpeech()
    resume()
  }, [resume])

  const extra = extraFor(currentSegment?.seconds ?? 0)
  const handleAddTime = useCallback(() => {
    addTime(extra.ms)
    if (voice !== 'off' && status === 'running') say(`Plus ${extra.spoken}`, preferences.volume)
  }, [addTime, extra.ms, extra.spoken, voice, status, preferences.volume])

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

  // The phone's Back is that same tap: a brush against the edge of the screen used to leave
  // the app in the middle of a practice. When it's over, Back simply goes home.
  useBackToClose(true, () => {
    if (status === 'done') { onExit(); return true }
    handleExitRequest()
    return exitArmed
  })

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
      } else if (e.key === 'ArrowLeft' || e.key.toLowerCase() === 'b') {
        if (status === 'running' || status === 'paused') back()
      } else if (e.key === '+' || e.key === '=') {
        if ((status === 'running' || status === 'paused') && mode.guide !== 'breath') handleAddTime()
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
  }, [settingsOpen, status, pause, handleResume, skip, back, handleAddTime, handleExitRequest, handleRestart, onExit, mode.guide])

  const fractionRemaining = segmentSeconds > 0 ? secondsRemaining / segmentSeconds : 0
  const previousKind = playSegments[currentIndex - 1]?.kind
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

  const inRing = paused ? 'Paused' : currentSegment?.label ?? ''
  const progressText = currentSegment?.progress ?? `Step ${currentIndex + 1} of ${totalSegments}`
  const progress = progressParts(progressText)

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

      {/* Not on the paced breathing practices: a longer inhale would break the
          very rhythm they exist to keep. */}
      {status !== 'done' && mode.guide !== 'breath' && (
        <Button
          type="button"
          variant="ghost"
          size="sm"
          className={styles.addTime}
          aria-label={`Add ${extra.spoken} to this step`}
          onClick={handleAddTime}
        >
          {extra.label}
        </Button>
      )}

      {status === 'done' ? (
        <div className={styles.done}>
          <h1 className={styles.doneTitle}>Done — nicely paced.</h1>
          <p className={styles.doneNote}>That’s {mode.name.toLowerCase()} complete. Come back whenever it suits you.</p>
          <RhythmLine segments={playSegments} className={styles.doneLine} />
          <DurationPill seconds={totalDurationSeconds} />
          <div className={styles.controls}>
            <Button variant="outline" className={styles.doneControl} onClick={onExit}>
              Home
            </Button>
            <Button className={styles.doneControl} onClick={handleRestart}>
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
              backdrop={
                mode.guide === 'breath' ? (
                  <BreathGuide
                    kind={currentSegment?.kind}
                    previousKind={previousKind}
                    // Aim at where the breath will be at the next whole second;
                    // the disc's one-second glide then arrives on time.
                    elapsedFraction={segmentSeconds > 0 ? (segmentSeconds - secondsRemaining + 1) / segmentSeconds : 0}
                  />
                ) : null
              }
            >
              <p className={styles.segmentLabel} data-long={inRing.length > 7 ? '' : undefined}>{inRing}</p>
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
                {/* The ring says "Paused", so while it does this line says what is paused. */}
                {!nextSegment ? (
                  'Last step'
                ) : paused ? (
                  <>
                    Now <strong>{currentSegment?.label}</strong>
                  </>
                ) : (
                  <>
                    Next <strong>{nextSegment.label}</strong> {formatLength(nextSegment.seconds)}
                  </>
                )}
              </p>
              <RhythmTrack segments={playSegments} index={currentIndex} stepFraction={1 - Math.min(1, fractionRemaining)} />
              {/* The figures are sized to be read from about 2 m; the words under them, up close. */}
              <div className={styles.progress}>
                <p>
                  <span className={styles.srOnly}>{progressText}</span>
                  <span className={styles.figure} aria-hidden="true">{progress.figure}</span>
                  <span className={styles.words} aria-hidden="true">{progress.words}</span>
                </p>
                <p>
                  <span className={styles.figure}>{formatClock(secondsRemaining + sessionRemaining)}</span>
                  <span className={styles.words}>left</span>
                </p>
              </div>
            </div>
          </div>
          <div className={styles.controls}>
            {status === 'running' ? (
              <Button variant="secondary" className={styles.primaryControl} onClick={pause}>
                <IconPause
                  width={24}
                  height={24}
                  fill="currentColor"
                  stroke="none"
                />
                <span className={styles.controlLabel}>Pause</span>
              </Button>
            ) : (
              <Button variant="secondary" className={styles.primaryControl} onClick={handleResume}>
                <IconPlay width={24} height={24} />
                <span className={styles.controlLabel}>Resume</span>
              </Button>
            )}
            <Button variant="ghost" className={`${styles.secondaryControl} ${styles.quiet}`} onClick={back}>
              <IconSkipBack width={26} height={26} />
              <span className={styles.controlLabel}>Back</span>
            </Button>
            <Button variant="ghost" className={`${styles.secondaryControl} ${styles.quiet}`} onClick={skip}>
              <IconSkipForward width={26} height={26} />
              <span className={styles.controlLabel}>Skip</span>
            </Button>
            <Button
              variant={exitArmed ? 'primary' : 'ghost'}
              className={`${styles.secondaryControl} ${exitArmed ? '' : styles.quiet}`}
              onClick={handleExitRequest}
            >
              {exitArmed ? (
                <IconConfirm width={26} height={26} />
              ) : (
                <IconExitDoor width={26} height={26} />
              )}
              <span className={styles.controlLabel}>{exitArmed ? 'Sure?' : 'Exit'}</span>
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
        modeId={mode.id}
        modeTitle={mode.name}
      />
    </div>
  )
}
