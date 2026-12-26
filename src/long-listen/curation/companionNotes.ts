import { creditLine, fold } from '../domain/identity'
import type { ProposedRecording, Recording } from '../domain/types'
import { playedBy } from '../spotify/verify'

/**
 * The listening companion without Spotify's data (December 2026). From 7 January
 * 2027 Spotify's Developer Policy (III.14) forbids putting Spotify Content into
 * an AI model, so the curator no longer sees the album's track titles or the
 * performers Spotify credits. It writes a note for each movement of the work as
 * it knows it, and code puts each note under the track it belongs to. See
 * LONG_LISTEN.md, "Nothing from Spotify goes to the curator".
 */

/** One movement as the curator writes it: its numeral ("" for none), its title, the note. */
export interface WrittenMovement {
  numeral: string
  title: string
  note: string
}

/**
 * What the notes are written about: the curator's performers, by their line, or
 * "music" when Spotify credits others. In that case the notes stay with the
 * music, so they never praise a player who isn't playing (Sarah Chang's tone
 * over Joshua Bell's recording). The comparison is made here, in code; only
 * "write about the music" reaches the curator, never who Spotify credits.
 */
export function noteSubject(proposed: ProposedRecording, recording: Recording | undefined): string {
  return playedBy(proposed, recording).instead.length ? 'music' : creditLine(proposed)
}

const NUMERAL_AT = /(?:^|[–—-]\s*|&\s*|\/\s*)([IVXL]{1,6})\.\s/g
const SMALL = new Set(['and', 'the', 'des', 'les', 'der', 'die', 'das', 'und', 'del', 'con', 'una', 'from', 'with', 'non'])

/** The track names with the work's title in front dropped, when every track carries the same one. */
function rests(trackNames: string[]): string[] {
  const names = trackNames.map((n) => n.trim())
  const prefixes = names.map((n) => (n.includes(': ') ? n.slice(0, n.indexOf(': ')) : null))
  const shared = names.length > 1 && prefixes[0] !== null && prefixes.every((p) => p === prefixes[0])
  return names.map((n) => (shared ? n.slice(n.indexOf(': ') + 2).trim() : n))
}

/** The movement numerals a track's title really carries ("III. Allegro – IV. Allegro" → III, IV); none made up. */
function numeralsOf(rest: string): string[] {
  return [...rest.matchAll(NUMERAL_AT)].map((m) => m[1])
}

const words = (s: string) => fold(s).split(/[^a-z0-9]+/).filter((w) => w.length > 2 && !SMALL.has(w))

/** A movement's title found in a track's: most of its words there (at least one, all of a short one). */
function titleIn(title: string, rest: string): boolean {
  const want = words(title)
  if (!want.length) return false
  const have = new Set(words(rest))
  const hits = want.filter((w) => have.has(w)).length
  return want.length <= 2 ? hits === want.length : hits / want.length >= 0.6
}

/**
 * The curator's notes laid under the recording's tracks, one string per track
 * ("" where none fits). A track takes the note of each movement whose numeral
 * it carries; a track without a numeral, the movement whose title it carries.
 * Nothing found that way, and as many movements as tracks: in order. Otherwise
 * a track is left without a note rather than given a wrong one.
 */
export function alignNotes(trackNames: string[], written: WrittenMovement[]): string[] {
  const notes = written.filter((w) => w.note.trim())
  if (!trackNames.length || !notes.length) return trackNames.map(() => '')
  // One track for a work written about in parts (an album that keeps the Enigma Variations' theme, fourteen
  // variations and finale as one track): the opening part's note, where the music starts, rather than none at all
  // for half an hour (26 December 2026).
  if (trackNames.length === 1) return [notes[0].note]
  const byNumeral = new Map(notes.filter((w) => w.numeral).map((w) => [w.numeral.toUpperCase().replace(/\.$/, ''), w.note]))
  const out = rests(trackNames).map((rest) => {
    const found = numeralsOf(rest).map((n) => byNumeral.get(n)).filter((n): n is string => Boolean(n))
    if (found.length) return found.join(' ')
    return notes.find((w) => titleIn(w.title, rest))?.note ?? ''
  })
  if (out.every((n) => !n) && notes.length === trackNames.length) return notes.map((w) => w.note)
  return out
}

/** The movement sounding, as the curator may be told of it: its numeral, when the track's title gives one. */
export function movementNumeral(trackName: string | undefined): string | undefined {
  if (!trackName) return undefined
  const [rest] = rests([trackName])
  const m = /^\s*([IVXL]{1,6})\.\s/.exec(rest.includes(': ') ? rest.slice(rest.lastIndexOf(': ') + 2) : rest)
  return m?.[1]
}
