import { useEffect } from 'react'

// A silent, looping WAV, for an app whose own sound is Web Audio (`holdAudio`).
//
// Chrome gives a page a media notification, and Android then lets it run with the
// screen off on battery, only while a media ELEMENT is playing something at least
// 5 s long. Web Audio alone doesn't count, and neither does a shorter clip.
// https://developer.chrome.com/blog/media-notifications
//
// Until 2026-12-23 this was a 0.1 s data: URL with a broken base64 tail: every
// browser refused it, play()'s rejection was swallowed, and nothing was ever held.
// Hence built in code, and checked by mediaSession.test.js.
const RATE = 8000
export const SILENCE_SEC = 10

export function silentWav() {
  const samples = RATE * SILENCE_SEC
  const bytes = new Uint8Array(44 + samples).fill(128) // 8-bit silence is 128, not 0
  const view = new DataView(bytes.buffer)
  const text = (at, s) => { for (let i = 0; i < s.length; i++) bytes[at + i] = s.charCodeAt(i) }
  text(0, 'RIFF')
  view.setUint32(4, 36 + samples, true)
  text(8, 'WAVEfmt ')
  view.setUint32(16, 16, true)
  view.setUint16(20, 1, true) // PCM
  view.setUint16(22, 1, true) // mono
  view.setUint32(24, RATE, true)
  view.setUint32(28, RATE, true) // bytes a second
  view.setUint16(32, 1, true)
  view.setUint16(34, 8, true)
  text(36, 'data')
  view.setUint32(40, samples, true)
  return bytes
}

let sharedAudio = null
function getSilentAudio() {
  if (typeof Audio === 'undefined') return null
  if (!sharedAudio) {
    sharedAudio = new Audio(URL.createObjectURL(new Blob([silentWav()], { type: 'audio/wav' })))
    sharedAudio.loop = true
  }
  return sharedAudio
}

// A browser throws a TypeError for an action it does not know (`stop` is newer than
// the other four). That control is then simply absent; the rest still get set.
function setHandler(action, handler) {
  try {
    navigator.mediaSession.setActionHandler(action, handler)
  } catch {
    // unsupported action: leave it out
  }
}

// `actions`: { play, pause, stop, nexttrack, previoustrack } — each optional;
// an action left out is unset (passed `null`), so the OS hides/disables that
// control rather than showing a dead button.
//
// `holdAudio`: keep the silent clip playing while active, so the page survives a
// locked screen. It takes the phone's audio focus, which PAUSES music from another
// app, so it is opt-in: Yoru asks for it, Tempo does not (TEMPO_AUDIT.md, "Pending
// device checks").
//
// Purely additive: does nothing on browsers without the Media Session API,
// and any failure (e.g. autoplay blocked) degrades silently back to
// foreground-only behaviour.
export function useMediaSession({ active, title, artist, album, status, actions = {}, holdAudio = false }) {
  const supported = typeof navigator !== 'undefined' && 'mediaSession' in navigator
  const { play, pause, stop, nexttrack, previoustrack } = actions

  useEffect(() => {
    if (!active || !supported) return undefined

    setHandler('play', play ?? null)
    setHandler('pause', pause ?? null)
    setHandler('stop', stop ?? null)
    setHandler('nexttrack', nexttrack ?? null)
    setHandler('previoustrack', previoustrack ?? null)

    return () => {
      setHandler('play', null)
      setHandler('pause', null)
      setHandler('stop', null)
      setHandler('nexttrack', null)
      setHandler('previoustrack', null)
    }
  }, [active, supported, play, pause, stop, nexttrack, previoustrack])

  // Apart from the handlers, so that a new callback never interrupts the clip.
  useEffect(() => {
    if (!active || !holdAudio) return undefined
    const audio = getSilentAudio()
    if (!audio) return undefined
    const hold = () => {
      if (document.visibilityState === 'visible' && audio.paused) audio.play().catch(() => {})
    }
    hold()
    // Refused without a tap (a reload mid-session), or stopped by a call or another
    // player: taken up again when you are back at the app.
    document.addEventListener('visibilitychange', hold)
    document.addEventListener('pointerup', hold)
    return () => {
      document.removeEventListener('visibilitychange', hold)
      document.removeEventListener('pointerup', hold)
      audio.pause()
    }
  }, [active, holdAudio])

  useEffect(() => {
    if (!active || !supported || typeof MediaMetadata === 'undefined') return
    navigator.mediaSession.metadata = new MediaMetadata({ title, artist, album })
  }, [active, supported, title, artist, album])

  useEffect(() => {
    if (!active || !supported) return undefined
    navigator.mediaSession.playbackState = status === 'running' ? 'playing' : status === 'paused' ? 'paused' : 'none'
    return () => { navigator.mediaSession.playbackState = 'none' }
  }, [active, supported, status])
}
