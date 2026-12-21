import { WARMUP_ID } from '../../engine/starterPack'
import type { EmblemName } from '../Emblem'
import type { StringKey } from '../i18n'
import { JOURNEY } from '../journey/steps'
import { PRACTICE_TYPES, type LogRecord } from '../log'
import { addDays } from '../progress/streak'
import { localDate } from '../progress/summary'
import { K, update, type KeyValueStore } from '../store'

// Stickers for firsts and milestones (KEYPATH_TUTOR.md §10, "Learning curve",
// slice 3), and platinum ones a long way off ("Platinum stickers"). Read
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
  /** Songs last started from the written notes. */
  readFrom: Set<string>
  /** What the platinum stickers count: different songs, steps, takes and games, bars, weeks. */
  threeStarsBoth: Set<string>
  threeStarsHarder: Set<string>
  threeStarsWritten: Set<string>
  cleanSteps: Set<string>
  perfectGames: Set<string>
  takes: Set<string>
  cleanBars: number
  /** The doors practised in, by the Monday of the week. */
  weeks: Map<string, Set<string>>
  /** The stickers earned so far. */
  earned: ReadonlyMap<string, string>
}

export interface Sticker {
  id: string
  icon: EmblemName
  title: StringKey
  /** The record that earns it, given everything before it (and it). */
  earns: (r: LogRecord, so: So) => boolean
  /** A platinum sticker: a long way off, and shown with how far along she is. */
  platinum?: { goal: number; count: (so: So) => number }
}

/** A platinum sticker is earned when its count reaches its goal. */
const platinum = (id: string, icon: EmblemName, title: StringKey, goal: number, count: (so: So) => number): Sticker => ({ id, icon, title, earns: (_, so) => count(so) >= goal, platinum: { goal, count } })

/** The door each kind of practice belongs to. */
const DOOR_OF: Partial<Record<LogRecord['type'], string>> = { song_started: 'songs', journey_started: 'journey', challenge_started: 'challenges', studio_recorded: 'studio' }
/** Games with a round of five, which can be played without a slip. */
const ROUND_GAMES: ReadonlySet<string> = new Set(['echo', 'ear', 'read'])
const TOP_LEVEL = 3
const mondayOf = (date: string) => addDays(date, -((new Date(`${date}T12:00`).getDay() + 6) % 7))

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
/** The level the song had when it was finished; before 2026-12-21 the log didn't say, so what the phone knows now. */
const levelIn = (r: LogRecord & { type: 'song_finished' }, so: So) => r.level ?? so.level(r.songId)
/** Practising on a day at least `months` after the first: she has kept at it that long. */
const keptAt = (months: number) => (r: LogRecord, so: So) => PRACTICE.has(r.type) && !!so.firstDay && localDate(r.at) >= monthsAfter(so.firstDay, months)

/** Whole months between her first practice day and her latest. */
function monthsKept(so: So): number {
  const last = [...so.days].pop()
  if (!so.firstDay || !last) return 0
  let n = 0
  while (n < 24 && last >= monthsAfter(so.firstDay, n + 1)) n++
  return n
}

/** A round of Rhythm echo, Ear check or Read and play. */
const ROUND = 5

// Roughly in the order she'll meet them: first steps, then songs, then the longer haul.
const FIRSTS: Sticker[] = [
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
  { id: 'harder', icon: 'mountain', title: 'stHarder', earns: (r, so) => r.type === 'song_finished' && levelIn(r, so) === 3 },
  { id: 'journeyDone', icon: 'flag', title: 'stJourneyDone', earns: (r, so) => r.type === 'journey_finished' && JOURNEY.every((s) => so.stepsPassed.has(s.id)) },
  { id: 'newBest', icon: 'bolt', title: 'stNewBest', earns: (r) => r.type === 'challenge_finished' && r.best },
  { id: 'echoAll', icon: 'drum', title: 'stEchoAll', earns: (r) => r.type === 'challenge_finished' && r.game === 'echo' && r.score >= ROUND },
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

// The platinum ones: months or years away, and spread over all four doors.
const FAR: Sticker[] = [
  platinum('p25Songs', 'songbook', 'stP25Songs', 25, (so) => so.finished.size),
  platinum('pBothHands', 'grandPiano', 'stPBothHands', 10, (so) => so.threeStarsBoth.size),
  platinum('pHarder', 'summit', 'stPHarder', 5, (so) => so.threeStarsHarder.size),
  platinum('pWritten', 'quill', 'stPWritten', 10, (so) => so.threeStarsWritten.size),
  platinum('pBars', 'gem', 'stPBars', 50, (so) => so.cleanBars),
  platinum('pJourney', 'globe', 'stPJourney', JOURNEY.length, (so) => JOURNEY.filter((s) => so.cleanSteps.has(s.id)).length),
  platinum('pGames', 'crown', 'stPGames', ROUND_GAMES.size, (so) => so.perfectGames.size),
  platinum('pTakes', 'record', 'stPTakes', 25, (so) => so.takes.size),
  platinum('pDoors', 'clover', 'stPDoors', 10, (so) => [...so.weeks.values()].filter((d) => d.size === 4).length),
  platinum('pHundredDays', 'beads', 'stPHundredDays', 100, (so) => so.days.size),
  { ...platinum('pTwoYears', 'lighthouse', 'stPTwoYears', 24, (so) => monthsKept(so)), earns: keptAt(24) },
]

/**
 * Every sticker. The last asks for all those before it, so a sticker added
 * later goes after it: put before, it would take the last away from someone who has it.
 */
export const STICKERS: Sticker[] = [...FIRSTS, ...FAR, platinum('pAll', 'laurel', 'stPAll', FIRSTS.length + FAR.length, (so) => [...FIRSTS, ...FAR].filter((s) => so.earned.has(s.id)).length)]

/** The stickers for time kept at it, which any practice can earn: the warm-up included. */
const DAY_BASED = new Set(['week', 'month', 'threeMonths', 'sixMonths', 'year', 'pHundredDays', 'pTwoYears', 'pAll'])

/** Each sticker earned, with the day it was earned on. `level` tells a song's level, for "a Harder song". */
export function earnedStickers(records: readonly LogRecord[], level: So['level'] = () => undefined): Map<string, string> {
  return stickerState(records, level).earned
}

/** Those earned, and how far along each platinum one is (never past its goal). */
export function stickerState(records: readonly LogRecord[], level: So['level'] = () => undefined): { earned: Map<string, string>; progress: Map<string, number> } {
  const out = new Map<string, string>()
  const so: So = { startedAs: new Map(), finished: new Set(), partLearnt: new Set(), stepsPassed: new Set(), days: new Set(), level, readFrom: new Set(), threeStarsBoth: new Set(), threeStarsHarder: new Set(), threeStarsWritten: new Set(), cleanSteps: new Set(), perfectGames: new Set(), takes: new Set(), cleanBars: 0, weeks: new Map(), earned: out }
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
    if (r.type === 'song_started') {
      so.startedAs.set(r.songId, r.mode)
      if (r.view === 'written') so.readFrom.add(r.songId)
      else so.readFrom.delete(r.songId)
    }
    if (r.type === 'song_finished') {
      so.finished.add(r.songId)
      if (r.stars === 3) {
        if (r.practice === 'both') so.threeStarsBoth.add(r.songId)
        if (levelIn(r, so) === 3) so.threeStarsHarder.add(r.songId)
        if (so.readFrom.has(r.songId)) so.threeStarsWritten.add(r.songId)
      }
    }
    if (r.type === 'song_loop' && r.done) so.cleanBars++
    if (r.type === 'studio_kept') so.takes.add(r.takeId)
    if (r.type === 'challenge_finished' && r.level === TOP_LEVEL && r.score >= ROUND && ROUND_GAMES.has(r.game)) so.perfectGames.add(r.game)
    if (r.type === 'song_part' && r.passed && r.part !== 'whole') so.partLearnt.add(r.songId)
    if (r.type === 'journey_finished' && r.mode === 'check' && r.passed) {
      so.stepsPassed.add(r.step)
      if (r.wrong === 0) so.cleanSteps.add(r.step)
    }
    const door = DOOR_OF[r.type]
    if (door) {
      const week = mondayOf(localDate(r.at))
      so.weeks.set(week, (so.weeks.get(week) ?? new Set()).add(door))
    }
    if (PRACTICE.has(r.type)) {
      so.days.add(localDate(r.at))
      so.firstDay ??= localDate(r.at)
    }
    for (const s of STICKERS) if (!out.has(s.id) && s.earns(r, so)) out.set(s.id, localDate(r.at))
  }
  return { earned: out, progress: new Map(STICKERS.flatMap((s) => (s.platinum ? [[s.id, Math.min(s.platinum.goal, s.platinum.count(so))]] : []))) }
}

/** Stickers already shown to her; the rest of those earned are new. */
export async function seenStickers(store: KeyValueStore, profileId: string): Promise<Set<string>> {
  return new Set((await store.get<string[]>(K.stickers(profileId))) ?? [])
}

export async function markSeen(store: KeyValueStore, profileId: string, ids: Iterable<string>): Promise<void> {
  await update<string[]>(store, K.stickers(profileId), (seen = []) => [...new Set([...seen, ...ids])])
}
