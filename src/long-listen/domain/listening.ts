import type { Feedback, ListeningEvent, ListeningState, Reaction, WantMore } from './types'

/**
 * Where a recording stands for the listener: not started, listening, heard,
 * skipped. This is memory for the curator and for the listener's notebook —
 * it is never shown as progress. It is added up on one page only, Stats (domain/stats.ts), at the owner's ask.
 *
 * Manual marks are the listener's word and always win when they are the most
 * recent. Spotify's recently-played history can only move a recording forward
 * (not started → listening → heard); it never undoes something the listener
 * said, and a partial play never downgrades "heard".
 */
const RANK: Record<ListeningState, number> = { 'not-started': 0, skipped: 0, listening: 1, heard: 2 }

function stateOfKind(e: ListeningEvent): ListeningState {
  switch (e.kind) {
    case 'heard': return 'heard'
    case 'skipped': return 'skipped'
    case 'reset': return 'not-started'
    default: return 'listening' // opened, play-started, listening, partial
  }
}

/**
 * When it happened: a Spotify play is placed at the time it was played, not
 * the later moment the app heard about it — so a reset made after a play is
 * not overturned by that play arriving on the next sync.
 */
/** When a listening event happened: a Spotify play at the time it was played, not when the app heard of it. */
export function when(e: ListeningEvent): string {
  return e.source === 'spotify-recent' ? (e.playedUntil ?? e.playedAt ?? e.at) : e.at
}

export function listeningState(events: ListeningEvent[], recordingId: string | string[]): ListeningState {
  // Several ids are one work's recordings read as one — the curator's and the stand-in that played in its place.
  const ids = new Set(Array.isArray(recordingId) ? recordingId : [recordingId])
  const mine = events.filter((e) => ids.has(e.recordingId)).sort((a, b) => when(a).localeCompare(when(b)))
  let state: ListeningState = 'not-started'
  for (const e of mine) {
    const next = stateOfKind(e)
    if (e.source === 'manual') state = next
    else if (RANK[next] > RANK[state] || (state === 'skipped' && next === 'heard')) state = next
  }
  return state
}

/**
 * The state shown on screen (26 December 2026): a work with a reaction and no mark ("Loved it" given from the
 * programme, or after Spotify played it elsewhere) was heard, as the curator is told (curation/ownListening.ts).
 * Without it the Library showed "Loved it" with no "Heard", and the Journal left the work out. Begun and then
 * reacted to counts the same (26 December 2026: "Started · Liked it" in the Journal), as the curator is told.
 */
export function shownState(state: ListeningState, reaction?: Reaction): ListeningState {
  return (state === 'not-started' || state === 'listening') && reaction ? 'heard' : state
}

/** How many separate times the listener has heard it — for "you've come back to this", never a count on screen. */
export function timesHeard(events: ListeningEvent[], recordingId: string): number {
  return events.filter((e) => e.recordingId === recordingId && e.kind === 'heard').length
}

export const REACTIONS: { value: Reaction; label: string }[] = [
  { value: 'loved', label: 'Loved it' },
  { value: 'liked', label: 'Liked it' },
  { value: 'interesting', label: 'Interesting' },
  { value: 'not-for-me', label: 'Not for me' },
  { value: 'too-difficult', label: 'Too difficult' },
]

export const WANT_MORE: { value: WantMore; label: string }[] = [
  { value: 'yes', label: 'More like this' },
  { value: 'maybe', label: 'Maybe' },
  { value: 'no', label: 'Less like this' },
]

/** Where a recording stands, in one word each — the same words on every screen that says it. */
export const STATE_WORDS: Record<ListeningState, string> = { 'not-started': 'Not started', listening: 'Started', heard: 'Heard', skipped: 'Skipped' }

export function reactionLabel(r?: Reaction): string | undefined {
  return REACTIONS.find((x) => x.value === r)?.label
}

export function wantMoreLabel(m?: WantMore): string | undefined {
  // "Maybe" answers a question the line no longer shows, so alone it says what it was about.
  return m === 'maybe' ? 'Maybe more' : WANT_MORE.find((x) => x.value === m)?.label
}

/** Two notes with the same words, whatever their case, spacing or closing stop. */
export function sameWords(a: string, b: string): boolean {
  const fold = (x: string) => x.trim().replace(/[.!…]+$/, '').replace(/\s+/g, ' ').toLowerCase()
  return fold(a) === fold(b)
}

/** The latest feedback on a target, merged: a later reaction replaces an earlier one; notes accumulate. */
export function latestFeedback(all: Feedback[], targetId: string): { reaction?: Reaction; more?: WantMore; notes: string[]; known?: boolean } {
  const mine = all.filter((f) => f.target.id === targetId).sort((a, b) => a.at.localeCompare(b.at))
  const out: { reaction?: Reaction; more?: WantMore; notes: string[]; known?: boolean } = { notes: [] }
  for (const f of mine) {
    if (f.reaction) out.reaction = f.reaction
    if (f.more) out.more = f.more
    // The same words twice (a chip tapped again, or said once more) are one note (26 December 2026).
    if (f.note && !out.notes.some((n) => sameWords(n, f.note!))) out.notes.push(f.note)
    if (f.known !== undefined) out.known = f.known
  }
  return out
}

/**
 * Something was said of how it landed: a reaction, a wish for more or less, or words. Having known a work, and
 * why it was skipped, are kept in the same records and are neither.
 */
export const says = (f: Feedback): boolean => Boolean(f.reaction || f.more || f.note)

/** Has anything been said of how any of these landed? */
export const saidAbout = (all: Feedback[], targetIds: string[]): boolean => all.some((f) => says(f) && targetIds.includes(f.target.id))

/**
 * The notes on a target as `latestFeedback` shows them, oldest first, each with every record that holds it: the
 * same words said twice are one note, so mending it must mend both, or the old words come back.
 */
export function notesOn(all: Feedback[], targetId: string): { ids: string[]; note: string }[] {
  const out: { ids: string[]; note: string }[] = []
  for (const f of all.filter((x) => x.target.id === targetId && x.note).sort((a, b) => a.at.localeCompare(b.at))) {
    const same = out.find((n) => sameWords(n.note, f.note!))
    if (same) same.ids.push(f.id)
    else out.push({ ids: [f.id], note: f.note! })
  }
  return out
}

/** Works the listener said they knew before the app suggested them (latest word wins). */
export function knownWorkIds(all: Feedback[]): Set<string> {
  const ids = new Set(all.filter((f) => f.target.type === 'work' && f.known !== undefined).map((f) => f.target.id))
  return new Set([...ids].filter((id) => latestFeedback(all, id).known))
}
