import { useCallback, useEffect, useReducer, useState } from 'react'
import { createSessionClock } from './sessionClock'

const initialState = {
  status: 'idle', // 'idle' | 'running' | 'paused' | 'done'
  currentIndex: 0,
  segmentStartedAt: null,
  accumulatedPauseMs: 0,
  pausedAt: null,
  // Time added to the current segment (the Player's "+15s"), in ms. Cleared
  // whenever the segment changes.
  extraMs: 0,
}

// Back within this many ms of a step's start goes to the previous step;
// later than that it restarts the current one (the music-player convention).
export const BACK_RESTART_MS = 3000

// Build the engine's starting state. With a `resumeFrom` snapshot (a session that
// survived the app closing), begin PAUSED at that segment/time — anchoring the
// clock so the derived remaining matches, and letting the user tap Resume rather
// than auto-running through however long the app was shut.
function makeInitialState(segments, resumeFrom, now) {
  if (resumeFrom && segments[resumeFrom.currentIndex]) {
    const seg = segments[resumeFrom.currentIndex]
    const remaining = Math.max(0, resumeFrom.secondsRemaining)
    // A snapshot can hold more than the step's planned length if time was
    // added to it; that excess comes back as added time.
    // The stored count is rounded up to a whole second, so a fractional step
    // (4-7-8 at a Quick or Slow pace) reads up to a second over its length
    // without any time having been added.
    const extraMs = Math.max(0, remaining - Math.ceil(seg.seconds)) * 1000
    const elapsed = Math.max(0, seg.seconds - remaining) * 1000
    return {
      status: 'paused',
      currentIndex: resumeFrom.currentIndex,
      segmentStartedAt: now - elapsed,
      accumulatedPauseMs: 0,
      pausedAt: now,
      extraMs,
    }
  }
  return { ...initialState }
}

// Never trusts a stored "seconds remaining" counter — everything is derived
// from timestamps on every read, so a late tick or a throttled background tab
// self-corrects instead of drifting.
function elapsedMs(state, now) {
  if (state.segmentStartedAt == null) return 0
  const pausedNow = state.pausedAt != null ? now - state.pausedAt : 0
  return now - state.segmentStartedAt - state.accumulatedPauseMs - pausedNow
}

function secondsRemainingFor(segment, state, now) {
  if (!segment) return 0
  const remainingMs = segment.seconds * 1000 + (state.extraMs || 0) - elapsedMs(state, now)
  return Math.max(0, Math.ceil(remainingMs / 1000))
}

// Walks forward while the current segment's time is exhausted, carrying any
// overshoot into the next segment's start time rather than losing it — this
// is what makes a late tick or a backgrounded tab land on the correct segment
// instead of drifting.
function advance(state, segments, now) {
  let { currentIndex, segmentStartedAt, accumulatedPauseMs } = state
  let extraMs = state.extraMs || 0
  for (;;) {
    const seg = segments[currentIndex]
    if (!seg) return { ...state, status: 'done', currentIndex }

    const remainingMs = seg.seconds * 1000 + extraMs - (now - segmentStartedAt - accumulatedPauseMs)
    if (remainingMs > 0) {
      return { ...state, currentIndex, segmentStartedAt, accumulatedPauseMs, extraMs, status: 'running' }
    }

    const nextIndex = currentIndex + 1
    if (nextIndex >= segments.length) {
      return { ...state, status: 'done', currentIndex }
    }
    currentIndex = nextIndex
    segmentStartedAt = now + remainingMs // remainingMs <= 0, so this carries the overshoot forward
    accumulatedPauseMs = 0
    extraMs = 0
  }
}

function reducer(state, action, segments) {
  switch (action.type) {
    case 'START':
      return advance(
        { status: 'running', currentIndex: 0, segmentStartedAt: action.now, accumulatedPauseMs: 0, pausedAt: null, extraMs: 0 },
        segments,
        action.now,
      )

    case 'PAUSE':
      if (state.status !== 'running') return state
      return { ...state, status: 'paused', pausedAt: action.now }

    case 'RESUME': {
      if (state.status !== 'paused') return state
      const extraPause = action.now - state.pausedAt
      return advance(
        { ...state, status: 'running', pausedAt: null, accumulatedPauseMs: state.accumulatedPauseMs + extraPause },
        segments,
        action.now,
      )
    }

    case 'TICK':
      if (state.status !== 'running') return state
      return advance(state, segments, action.now)

    case 'SKIP': {
      if (state.status !== 'running' && state.status !== 'paused') return state
      const nextIndex = state.currentIndex + 1
      if (nextIndex >= segments.length) return { ...state, status: 'done' }
      return {
        status: 'running',
        currentIndex: nextIndex,
        segmentStartedAt: action.now,
        accumulatedPauseMs: 0,
        pausedAt: null,
        extraMs: 0,
      }
    }

    // Restart the current step, or (near its start) step back to the previous
    // one. Keeps running or paused as it was.
    case 'BACK': {
      if (state.status !== 'running' && state.status !== 'paused') return state
      const nearStart = elapsedMs(state, action.now) < BACK_RESTART_MS
      const target = nearStart && state.currentIndex > 0 ? state.currentIndex - 1 : state.currentIndex
      return {
        status: state.status,
        currentIndex: target,
        segmentStartedAt: action.now,
        accumulatedPauseMs: 0,
        pausedAt: state.status === 'paused' ? action.now : null,
        extraMs: 0,
      }
    }

    // Lengthen the current step by `ms` (the Player's "+15s" / "+1 min").
    case 'ADD_TIME':
      if (state.status !== 'running' && state.status !== 'paused') return state
      return { ...state, extraMs: (state.extraMs || 0) + action.ms }

    case 'RESET':
      return initialState

    default:
      return state
  }
}

export function useTimerEngine(segments, resumeFrom = null) {
  // One sleep-aware clock per engine (see sessionClock.js). Every timestamp the
  // reducer sees, and every read below, comes from it.
  const [clock] = useState(() => createSessionClock())
  const [state, dispatch] = useReducer(
    (s, a) => reducer(s, a, segments),
    resumeFrom,
    (rf) => makeInitialState(segments, rf, clock()),
  )

  useEffect(() => {
    if (state.status !== 'running') return undefined

    const tick = () => dispatch({ type: 'TICK', now: clock() })
    const id = setInterval(tick, 250)

    const onVisibility = () => {
      if (document.visibilityState === 'visible') tick()
    }
    document.addEventListener('visibilitychange', onVisibility)

    return () => {
      clearInterval(id)
      document.removeEventListener('visibilitychange', onVisibility)
    }
  }, [state.status, clock])

  const start = useCallback(() => dispatch({ type: 'START', now: clock() }), [clock])
  const pause = useCallback(() => dispatch({ type: 'PAUSE', now: clock() }), [clock])
  const resume = useCallback(() => dispatch({ type: 'RESUME', now: clock() }), [clock])
  const skip = useCallback(() => dispatch({ type: 'SKIP', now: clock() }), [clock])
  const back = useCallback(() => dispatch({ type: 'BACK', now: clock() }), [clock])
  const addTime = useCallback((ms) => dispatch({ type: 'ADD_TIME', ms }), [])
  const reset = useCallback(() => dispatch({ type: 'RESET' }), [])

  const currentSegment = segments[state.currentIndex] ?? null
  const now = clock()
  let secondsRemaining
  if (state.status === 'running' || state.status === 'paused') {
    secondsRemaining = secondsRemainingFor(currentSegment, state, now)
  } else if (state.status === 'done') {
    secondsRemaining = 0
  } else {
    secondsRemaining = currentSegment ? currentSegment.seconds : 0
  }

  return {
    status: state.status,
    currentIndex: state.currentIndex,
    currentSegment,
    secondsRemaining,
    totalSegments: segments.length,
    // The current step's length including any added time, for the ring.
    segmentSeconds: currentSegment ? currentSegment.seconds + (state.extraMs || 0) / 1000 : 0,
    back,
    addTime,
    start,
    pause,
    resume,
    skip,
    reset,
  }
}
