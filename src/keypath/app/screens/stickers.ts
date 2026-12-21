import { WARMUP_ID } from '../../engine/starterPack'
import type { EmblemName } from '../Emblem'
import type { StringKey } from '../i18n'
import { JOURNEY } from '../journey/steps'
import { PRACTICE_TYPES, type LogRecord } from '../log'
import { localDate } from '../progress/summary'
import { K, update, type KeyValueStore } from '../store'

// Stickers for firsts and milestones (KEYPATH_TUTOR.md §10, "Learning curve",
// slice 3; twenty-three since the second and third batches). Read
// from the engagement log, which only ever grows, so a sticker once earned is
// never taken away. Each is shown as new once, then kept on her Home.

/** What the log has shown so far, for stickers that depend on more than one record. */
export interface So {
  /** How each song was last started: 'wait' or 'running' (with a clock). */
  startedAs: Map<string, string>
  /** Songs finished at least once. */
  finished: Set<string>
  /** Songs with a part learnt (short of the whole song). */
  partLearnt: Set<string>
  /** Journey steps whose check was passed. */
  stepsPassed: Set<string>
  /** Days she practised on. */
  days: Set<string>
  /** The first of them, for the stickers that count months since she started. */
  firstDay?: string
  /** A song's level, when the phone knows the song. */
  level: (songId: string) => number | undefined
}

export interface Sticker {
  id: string
  icon: EmblemName
  title: StringKey
  /** The record that earns it, given everything before it (and it). */
  earns: (r: LogRecord, so: So) => boolean
}

/** Days she played on, for the practice-day stickers: any day with a song, a step, a game or a take. */
const PRACTICE: ReadonlySet<string> = PRACTICE_TYPES
export const WEEK_DAYS = 7
export const MONTH_DAYS = 30
/**
 * The calendar day `months` after `date` (YYYY-MM-DD), kept inside the month:
 * three months after 31 January is 30 April.
 */
export function monthsAfter(date: string, months: number): string {
  const [y, m, d] = date.split('-').map(Number)
  const total = y * 12 + (m - 1) + months
  const year = Math.floor(total / 12)
  const month = (total % 12) + 1
  const last = new Date(Date.UTC(year, month, 0)).getUTCDate()
  return `${year}-${String(month).padStart(2, '0')}-${String(Math.min(d, last)).padStart(2, '0')}`
}
/** Practising on a day at least `months` after the first: she has kept at it that long. */
const keptAt = (months: number) => (r: LogRecord, so: So) => PRACTICE.has(r.type) && !!so.firstDay && localDate(r.at) >= monthsAfter(so.firstDay, months)

/** Rhythm echo's round. */
const ECHO_ROUND = 5

// Roughly in the order she'll meet them: first steps, then songs, then the longer haul.
export const STICKERS: Sticker[] = [
  { id: 'firstSong', icon: 'note', title: 'stFirstSong', earns: (r) => r.type === 'song_finished' },
  { id: 'fingers', icon: 'hand', title: 'stFingers', earns: (r) => r.type === 'journey_finished' && r.step === 'fingers' && r.mode === 'check' && r.passed },
  { id: 'cleanStep', icon: 'map', title: 'stCleanStep', earns: (r) => r.type === 'journey_finished' && r.mode === 'check' && r.passed && r.wrong === 0 },
  { id: 'reading', icon: 'score', title: 'stReading', earns: (r) => r.type === 'journey_finished' && r.step === 'notation' && r.mode === 'check' && r.passed },
  { id: 'threeStars', icon: 'star', title: 'stThreeStars', earns: (r) => r.type === 'song_finished' && r.stars === 3 },
  { id: 'part', icon: 'puzzle', title: 'stPart', earns: (r) => r.type === 'song_part' && r.passed && r.part !== 'whole' },
  { id: 'wholeInParts', icon: 'medal', title: 'stWholeInParts', earns: (r, so) => r.type === 'song_part' && r.part === 'whole' && r.passed && so.partLearnt.has(r.songId) },
  { id: 'cleanBar', icon: 'loop', title: 'stCleanBar', earns: (r) => r.type === 'song_loop' && r.done },
  { id: 'bothHands', icon: 'hands', title: 'stBothHands', earns: (r) => r.type === 'song_finished' && r.practice === 'both' },
  { id: 'inTime', icon: 'stopwatch', title: 'stInTime', earns: (r, so) => r.type === 'song_finished' && so.startedAs.get(r.songId) === 'running' },
  { id: 'fiveSongs', icon: 'notes', title: 'stFiveSongs', earns: (r, so) => r.type === 'song_finished' && so.finished.size >= 5 },
  { id: 'harder', icon: 'mountain', title: 'stHarder', earns: (r, so) => r.type === 'song_finished' && so.level(r.songId) === 3 },
  { id: 'journeyDone', icon: 'flag', title: 'stJourneyDone', earns: (r, so) => r.type === 'journey_finished' && JOURNEY.every((s) => so.stepsPassed.has(s.id)) },
  { id: 'newBest', icon: 'bolt', title: 'stNewBest', earns: (r) => r.type === 'challenge_finished' && r.best },
  { id: 'echoAll', icon: 'drum', title: 'stEchoAll', earns: (r) => r.type === 'challenge_finished' && r.game === 'echo' && r.score >= ECHO_ROUND },
  { id: 'recording', icon: 'palette', title: 'stRecording', earns: (r) => r.type === 'studio_kept' },
  { id: 'ownSong', icon: 'tray', title: 'stOwnSong', earns: (r) => r.type === 'song_added' },
  { id: 'today', icon: 'sun', title: 'stToday', earns: (r) => r.type === 'today_done' },
  { id: 'week', icon: 'week', title: 'stWeek', earns: (r, so) => PRACTICE.has(r.type) && so.days.size >= WEEK_DAYS },
  { id: 'month', icon: 'month', title: 'stMonth', earns: (r, so) => PRACTICE.has(r.type) && so.days.size >= MONTH_DAYS },
  // How long she has kept at it, in calendar time from her first practice day.
  { id: 'threeMonths', icon: 'sprig', title: 'stThreeMonths', earns: keptAt(3) },
  { id: 'sixMonths', icon: 'tree', title: 'stSixMonths', earns: keptAt(6) },
  { id: 'year', icon: 'trophy', title: 'stYear', earns: keptAt(12) },
]

/** The stickers for time kept at it, which any practice can earn: the warm-up included. */
const DAY_BASED = new Set(['week', 'month', 'threeMonths', 'sixMonths', 'year'])

/** Each sticker earned, with the day it was earned on. `level` tells a song's level, for "a Harder song". */
export function earnedStickers(records: readonly LogRecord[], level: So['level'] = () => undefined): Map<string, string> {
  const out = new Map<string, string>()
  const so: So = { startedAs: new Map(), finished: new Set(), partLearnt: new Set(), stepsPassed: new Set(), days: new Set(), level }
  for (const r of records) {
    // The five-finger warm-up is a song only in name: it counts as a day of practice, and earns nothing about songs.
    const warm = 'songId' in r && r.songId === WARMUP_ID
    // What this record adds comes first, so the fifth song finished counts on the fifth.
    if (warm) {
      if (PRACTICE.has(r.type)) {
        so.days.add(localDate(r.at))
        so.firstDay ??= localDate(r.at)
      }
      for (const s of STICKERS) if (DAY_BASED.has(s.id) && !out.has(s.id) && s.earns(r, so)) out.set(s.id, localDate(r.at))
      continue
    }
    if (r.type === 'song_started') so.startedAs.set(r.songId, r.mode)
    if (r.type === 'song_finished') so.finished.add(r.songId)
    if (r.type === 'song_part' && r.passed && r.part !== 'whole') so.partLearnt.add(r.songId)
    if (r.type === 'journey_finished' && r.mode === 'check' && r.passed) so.stepsPassed.add(r.step)
    if (PRACTICE.has(r.type)) {
      so.days.add(localDate(r.at))
      so.firstDay ??= localDate(r.at)
    }
    for (const s of STICKERS) if (!out.has(s.id) && s.earns(r, so)) out.set(s.id, localDate(r.at))
  }
  return out
}

/** Stickers already shown to her; the rest of those earned are new. */
export async function seenStickers(store: KeyValueStore, profileId: string): Promise<Set<string>> {
  return new Set((await store.get<string[]>(K.stickers(profileId))) ?? [])
}

export async function markSeen(store: KeyValueStore, profileId: string, ids: Iterable<string>): Promise<void> {
  await update<string[]>(store, K.stickers(profileId), (seen = []) => [...new Set([...seen, ...ids])])
}
