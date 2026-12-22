import { useEffect, useRef, useState } from 'react'

/** The part of the Web Speech API used here (Chrome, Edge, Safari; Chrome on Android, where the notes are written). */
interface Recognition {
  lang: string
  continuous: boolean
  interimResults: boolean
  onresult: ((e: { resultIndex: number; results: ArrayLike<{ isFinal: boolean; 0: { transcript: string } }> }) => void) | null
  onend: (() => void) | null
  onerror: ((e: { error?: string }) => void) | null
  start(): void
  stop(): void
}
type RecognitionCtor = new () => Recognition

const PROBLEMS: Record<string, string> = {
  'not-allowed': 'The microphone isn’t allowed for this page. Allow it in the browser’s site settings.',
  'service-not-allowed': 'The microphone isn’t allowed for this page. Allow it in the browser’s site settings.',
  'audio-capture': 'No microphone was found.',
  network: 'Speaking needs a connection: the browser turns speech into text online.',
  'language-not-supported': 'This browser can’t write down that language.',
}

/** The one microphone open on the page: starting another field's stops this one first. */
let openNow: Recognition | null = null

function recognitionCtor(): RecognitionCtor | undefined {
  const w = globalThis as unknown as { SpeechRecognition?: RecognitionCtor; webkitSpeechRecognition?: RecognitionCtor }
  return w.SpeechRecognition ?? w.webkitSpeechRecognition
}

/**
 * Speaking a note instead of typing it (December 2026): the notes were short and
 * typed fast on a phone ("expericrboit", "avd"). What is said is added to the
 * note as each sentence settles; the listener reads it and keeps it as typed
 * text. `supported` is false where the browser has no speech recognition, and
 * the microphone is never shown there.
 */
export function useDictation(onText: (text: string) => void, lang = (typeof navigator !== 'undefined' && navigator.language) || 'en-GB', onHearing?: (text: string) => void): { supported: boolean; listening: boolean; toggle: () => void; stop: () => void; problem?: string } {
  const [listening, setListening] = useState(false)
  const [problem, setProblem] = useState<string>()
  const rec = useRef<Recognition | null>(null)
  const latest = useRef(onText)
  latest.current = onText
  const hearing = useRef(onHearing)
  hearing.current = onHearing
  const Ctor = recognitionCtor()
  // Stopped with the panel: a microphone left open behind a closed fold is never right.
  useEffect(() => () => { const r = rec.current; if (r) { r.onresult = null; r.stop() } }, [])

  function toggle() {
    if (!Ctor) return
    if (listening) { rec.current?.stop(); return }
    const r = new Ctor()
    r.lang = lang
    r.continuous = true
    r.interimResults = Boolean(hearing.current)
    r.onresult = (e) => {
      // Every sentence settled in this event, handed on once: the note is a plain string, so two
      // calls before a render would each add to the same old note and the first would be lost.
      const settled: string[] = []
      let heard = ''
      for (let i = e.resultIndex; i < e.results.length; i++) {
        const res = e.results[i]
        if (res.isFinal && res[0].transcript.trim()) settled.push(res[0].transcript.trim())
        else if (!res.isFinal) heard += res[0].transcript
      }
      hearing.current?.(heard.trim())
      if (settled.length) latest.current(settled.join(' '))
    }
    r.onerror = (e) => {
      // Silence, or a stop: nothing went wrong.
      if (e.error === 'no-speech' || e.error === 'aborted') return
      setProblem(PROBLEMS[e.error ?? ''] ?? 'Couldn’t hear that — try again, or type it.')
    }
    r.onend = () => { setListening(false); hearing.current?.(''); rec.current = null; if (openNow === r) openNow = null }
    setProblem(undefined)
    rec.current = r
    // Another field still listening ends first, and says nothing more: one voice, one box.
    if (openNow && openNow !== r) { openNow.onresult = null; openNow.stop() }
    openNow = r
    try {
      r.start()
      setListening(true)
    } catch {
      if (openNow === r) openNow = null
      rec.current = null
      setProblem('Couldn’t start listening — try again, or type it.')
    }
  }

  // Stopped at once, and nothing more is taken from it: a note kept, or the fold closed, ends the listening.
  function stop() {
    const r = rec.current
    if (!r) return
    r.onresult = null
    r.stop()
  }

  return { supported: Boolean(Ctor), listening, toggle, stop, problem }
}

/** A phrase added to a note, after what is there: "The horns" then "the build-up" → "The horns, the build-up". */
export function addToNote(note: string, phrase: string): string {
  const base = note.trimEnd()
  if (!base) return phrase.charAt(0).toUpperCase() + phrase.slice(1)
  if (/[.!?…]$/.test(base)) return `${base} ${phrase.charAt(0).toUpperCase()}${phrase.slice(1)}`
  // Already followed by its own separator ("The horns,"): a space, never a second comma.
  return /[,;:—–-]$/.test(base) ? `${base} ${phrase}` : `${base}, ${phrase}`
}
