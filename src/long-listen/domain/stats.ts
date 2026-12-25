import type { Comparison, Concert, Explanation, Feedback, ISODate, ListeningEvent, Programme, ProgrammeItem, ProgrammeOption, ProposedRecording, Reaction, Recording, ThemeExploration, WeekKey, WeekRecord, Work } from './types'
import type { Room } from '../app/room'
import { groupByComposer } from './composerGroups'
import { hearingsOf, placesOf, type Hearing } from './hearings'
import { displaySurname, fold } from './identity'
import { setAsideProgrammes } from './library'
import { knownWorkIds, latestFeedback, listeningState } from './listening'
import { addWeeks } from './season'
import { heardAs, itemFeedback, nowhereToPlay, playedProposed, standInPlayersOf, standInsOf } from './standIns'
import { backlogOf, type Backlog } from './backlog'
import { isMarathon } from './marathon'
import { passedOver, tendenciesOf, type PassedOver, type Tendency } from './passedOver'
import { eraOf, erasIn, formFamily, yearOf } from './workKinds'
import { isoDateIn, weekFromKey, weekOfDate, weeksBetween } from './week'

/**
 * The stats page of a room (24 December 2026, the owner's ask): how much was listened to, what landed, what
 * it says about the listener's interests, and which works are worth keeping. The one page where counts and
 * hours are shown (LONG_LISTEN.md §1); no target, streak or score is made of them.
 *
 * Everything is worked out here, on the device, from the room's own records. It reads Spotify's history, so
 * none of it may be given to the curator (LONG_LISTEN.md, "Nothing from Spotify goes to the curator").
 */
export type Period = 'four' | 'twelve' | 'year' | 'all'
export const PERIODS: { value: Period; label: string }[] = [
  { value: 'four', label: 'Four weeks' },
  { value: 'twelve', label: 'Twelve weeks' },
  { value: 'year', label: 'This year' },
  { value: 'all', label: 'Everything' },
]

export interface StatsInput {
  works: Work[]
  recordings: Recording[]
  programmes: Programme[]
  comparisons: Comparison[]
  events: ListeningEvent[]
  feedback: Feedback[]
  concerts: Concert[]
  weeks: WeekRecord[]
  explorations: ThemeExploration[]
  explanations: Explanation[]
  options: ProgrammeOption[]
}

export interface StatsOptions {
  period: Period
  room: Room
  timeZone: string
  today: ISODate
  week: WeekKey
  /** The room's one-tap words for a note (components/FeedbackPanel). */
  phrases: readonly string[]
}

/** How a group of works landed: of those spoken of, how many were loved or liked. */
export interface Landing { said: number; warm: number }

export interface WorkStat {
  workId: string
  composer: string
  title: string
  /** The recording heard last, as it is credited. */
  played: ProposedRecording
  /** Its listening view. */
  programmeId: string
  itemId: string
  item: ProgrammeItem
  recordingId: string
  programmeTitle: string
  evening: boolean
  hearings: number
  /** Heard through at least once. */
  whole: boolean
  ms: number
  first: ISODate
  last: ISODate
  reaction?: Reaction
  note?: string
  more?: Feedback['more']
  known: boolean
}

export interface Bucket extends Landing { key: string; label: string; works: number; ms: number }

/** A week's programme, "more of this theme" beside it, or an evening asked for. */
export type ProgrammeKind = 'week' | 'more' | 'evening'
export interface ProgrammeStat { programme: Programme; kind: ProgrammeKind; ms: number; offered: number; heard: number; said: number; warm: number; reaction?: Reaction }

/** One column of time: listening from the week's programmes, and from evenings. */
export interface Slot { key: string; label: string; weeks: number; evenings: number; now: boolean }

/** Of the works presented in the period, those the listener said they knew already. */
export interface Familiar { presented: number; known: WorkRef[]; heardKnown: Landing & { works: number }; heardNew: Landing & { works: number }; tendencies: Tendency[] }
export interface WorkRef { workId: string; composer: string; title: string; proposed: ProposedRecording; programmeId: string; itemId: string }

/** The programmes of one kind now over. `ms` is every hour of the kind; `each`, a finished programme's share. */
export interface Side { programmes: number; offered: number; heard: number; ms: number; each: number; said: number; warm: number }

export interface Stats {
  /** Anything listened to at all, in any period. */
  begun: boolean
  /** The first listening day in the room. */
  since?: ISODate
  time: {
    ms: number
    works: number
    days: number
    /** Sittings whose length nothing says. */
    untimed: number
    /** An average week, over the period's finished weeks; and a month at that rate, once there are four of them. */
    usualWeek?: number
    usualMonth?: number
    /** The latest sixteen weeks at most, and every month. */
    byWeek: Slot[]
    byMonth: Slot[]
    /** The period has more weeks than byWeek holds. */
    weeksCut: boolean
    weekdays: { label: string; ms: number }[]
  }
  standsOut: string[]
  keepers: WorkStat[]
  reactions: { reaction: Reaction; count: number }[]
  unsaid: WorkStat[]
  eras: Bucket[]
  /** The era with least heard, once enough is heard to say so. */
  leastVisited?: string
  forms: Bucket[]
  composers: Bucket[]
  performers: (Bucket & { role: string })[]
  character: { word: string; count: number }[]
  noticing: { word: string; count: number }[]
  /** Skipped, or heard and not liked: when, where from, and what they have in common. */
  passed: PassedOver
  /** Offered in past weeks and not begun: as it stands now, whatever the period. */
  backlog: Backlog
  weekSide: Side
  eveningSide: Side
  /** Those that landed best, first. */
  programmes: ProgrammeStat[]
  /** Every programme of the period that stood, newest first. */
  each: ProgrammeStat[]
  familiar: Familiar
  again: WorkStat[]
  another: WorkStat[]
  partway: WorkStat[]
  questions: { id: string; question: string; programmeId: string; itemId: string; about: string }[]
  questionCount: number
  concerts: ConcertStats
}

export interface ConcertStats {
  count: number
  works: number
  halls: { name: string; count: number }[]
  performers: { name: string; count: number }[]
  composers: { name: string; count: number }[]
  /** Works heard at home before the evening. */
  prepared: number
  /** Works heard at home only after it. */
  followed: number
  /** Heard live and not yet at home. */
  onlyLive: { workId: string; composer: string; title: string; concertId: string }[]
  words: { concert: Concert; note: string }[]
  unsaid: Concert[]
}

const WARM = new Set<Reaction | undefined>(['loved', 'liked'])
const isWarm = (w: { reaction?: Reaction }) => WARM.has(w.reaction)
const landing = (ws: { reaction?: Reaction }[]): Landing => ({ said: ws.filter((w) => w.reaction).length, warm: ws.filter(isWarm).length })
const sum = <T>(xs: T[], of: (x: T) => number) => xs.reduce((n, x) => n + of(x), 0)
const daysBetween = (a: ISODate, b: ISODate) => Math.round((Date.parse(`${b}T00:00:00Z`) - Date.parse(`${a}T00:00:00Z`)) / 86_400_000)
const weekOfDay = (d: ISODate): WeekKey => { const [year, month, day] = d.split('-').map(Number); return weekOfDate({ year, month, day }).key }

/** The first day of a period; the empty string takes in everything. */
export function periodStart(period: Period, week: WeekKey, today: ISODate): ISODate {
  if (period === 'all') return ''
  if (period === 'year') return `${today.slice(0, 4)}-01-01`
  return weekFromKey(addWeeks(week, period === 'four' ? -3 : -11)).startsOn
}

// A length is never split between two lines.
const NBSP = '\u00a0'
/** "45 min", "3 h 20 min", "31 h": to five minutes past the hour, and to the hour past ten. */
export function hoursWords(ms: number): string {
  const min = Math.round(ms / 60_000)
  if (min < 60) return `${min}${NBSP}min`
  if (min >= 600) return `${Math.round(min / 60)}${NBSP}h`
  const five = Math.round(min / 5) * 5
  return five % 60 ? `${Math.floor(five / 60)}${NBSP}h${NBSP}${five % 60}${NBSP}min` : `${five / 60}${NBSP}h`
}

export function stats(input: StatsInput, opts: StatsOptions): Stats {
  const { works, recordings, programmes, comparisons, events, feedback } = input
  const from = periodStart(opts.period, opts.week, opts.today)
  const inPeriod = (d: ISODate) => d >= from && d <= opts.today
  const dayOf = (at: string) => isoDateIn(new Date(at), opts.timeZone)
  const workById = new Map(works.map((w) => [w.id, w]))
  const recById = new Map(recordings.map((r) => [r.id, r]))
  const programmeById = new Map(programmes.map((p) => [p.id, p]))
  const places = placesOf(input)
  const players = standInPlayersOf(comparisons)
  const standIns = standInsOf(comparisons)
  const known = knownWorkIds(feedback)
  const setAside = setAsideProgrammes(input.weeks, input.explorations, programmes)
  const all = hearingsOf(input, opts.timeZone)
  const evening = (h: Hearing) => Boolean(h.programmeId && programmeById.get(h.programmeId)?.sitting)

  // ── each work heard, over the hearings given ─────────────────────────────
  const recordingsOf = new Map<string, string[]>()
  for (const r of recordings) recordingsOf.set(r.workId, [...(recordingsOf.get(r.workId) ?? []), r.id])
  const worksHeard = (hearings: Hearing[]): WorkStat[] => {
    const byWork = new Map<string, Hearing[]>()
    for (const h of hearings) byWork.set(h.workId, [...(byWork.get(h.workId) ?? []), h])
    return [...byWork].flatMap(([workId, hs]) => {
      const last = hs[hs.length - 1]
      const at = places.get(last.recordingId) ?? []
      const place = at.find((x) => x.programme.id === last.programmeId) ?? at[at.length - 1]
      // Heard through something no programme holds any more: nothing to name or open.
      if (!place) return []
      const { programme, item } = place
      const said = itemFeedback(feedback, recordingsOf.get(workId) ?? [last.recordingId], workId)
      const pair = comparisons.find((c) => !c.standIn && c.perspectives.some((p) => p.recordingId === last.recordingId))
      const own = last.recordingId === item.recordingId ? undefined : pair?.perspectives.find((p) => p.recordingId === last.recordingId)
      return [{
        workId, composer: item.proposed.composer, title: workById.get(workId)?.title ?? item.proposed.work,
        played: own?.proposed ?? playedProposed(item, programme.id, players, events, feedback),
        programmeId: programme.id, itemId: item.id, item, recordingId: last.recordingId, programmeTitle: programme.title, evening: Boolean(programme.sitting),
        hearings: hs.length, whole: hs.some((h) => h.whole), ms: sum(hs, (h) => h.ms ?? 0), first: hs[0].day, last: last.day,
        reaction: said.reaction, more: said.more, note: said.notes[said.notes.length - 1], known: known.has(workId),
      }]
    })
  }
  const hearings = all.filter((h) => inPeriod(h.day))
  const heard = worksHeard(hearings)
  const ever = worksHeard(all)

  // ── time ─────────────────────────────────────────────────────────────────
  const since = all[0]?.day
  const firstWeek = since ? [weekOfDay(since), from ? weekOfDay(from) : ''].sort().pop()! : opts.week
  const weekKeys = Array.from({ length: Math.max(1, weeksBetween(firstWeek, opts.week) + 1) }, (_, i) => addWeeks(firstWeek, i))
  const slots = (keys: string[], keyOf: (h: Hearing) => string, label: (key: string) => string, now: string): Slot[] => keys.map((key) => {
    const mine = hearings.filter((h) => keyOf(h) === key)
    const eve = sum(mine.filter(evening), (h) => h.ms ?? 0)
    return { key, label: label(key), weeks: sum(mine, (h) => h.ms ?? 0) - eve, evenings: eve, now: key === now }
  })
  const byWeek = slots(weekKeys.slice(-16), (h) => h.week, (k) => shortDate(weekFromKey(k).startsOn), opts.week)
  const byMonth = slots(monthsFrom([since ?? opts.today, from].sort().pop()!, opts.today), (h) => h.day.slice(0, 7), monthLabel, opts.today.slice(0, 7))
  const finished = weekKeys.filter((k) => k !== opts.week)
  const usualWeek = finished.length >= 2 ? sum(hearings.filter((h) => finished.includes(h.week)), (h) => h.ms ?? 0) / finished.length : undefined

  // ── interests ────────────────────────────────────────────────────────────
  const bucket = (key: string, ws: WorkStat[]): Bucket => ({ key, label: key, works: ws.length, ms: sum(ws, (w) => w.ms), ...landing(ws) })
  const grouped = (of: (w: WorkStat) => string | undefined): Bucket[] => {
    const m = new Map<string, WorkStat[]>()
    for (const w of heard) { const k = of(w); if (k) m.set(k, [...(m.get(k) ?? []), w]) }
    return [...m].map(([k, ws]) => bucket(k, ws))
  }
  const eraFound = grouped((w) => { const y = yearOf(workById.get(w.workId)?.composed); return y === undefined ? undefined : eraOf(y, opts.room) })
  const eras = erasIn(opts.room).map(([, label]) => eraFound.find((b) => b.key === label) ?? bucket(label, []))
  const most = (a: Bucket, b: Bucket) => b.works - a.works || b.ms - a.ms
  const forms = grouped((w) => formFamily(workById.get(w.workId)?.form)).sort(most)
  const composers = [...groupByComposer(heard, (w) => w.composer)].map(([name, ws]) => bucket(name, ws)).sort((a, b) => b.ms - a.ms || most(a, b))
  const performers = performersOf(heard).map(({ name, role, works: ws }) => ({ ...bucket(name, ws), role })).filter((p) => p.works >= 2).sort((a, b) => b.works - a.works || b.warm - a.warm || b.ms - a.ms)

  // ── weeks and evenings: what each offered, and what came of it ────────────
  const standing: ProgrammeStat[] = programmes.filter((p) => !setAside.has(p.id) && inPeriod(countsFrom(p, from, dayOf))).map((p) => {
    // One too long for any sitting counts only if it was heard (domain/marathon.ts).
    const items = p.sections.flatMap((s) => s.items).filter((i) => { const ids = heardAs(i, p.id, standIns); return !isMarathon(i, ids, recById) || listeningState(events, ids) === 'heard' })
    const said = items.map((i) => itemFeedback(feedback, heardAs(i, p.id, standIns), i.workId))
    return { programme: p, kind: p.sitting ? 'evening' : p.extends ? 'more' : 'week', ms: sum(hearings.filter((h) => h.programmeId === p.id), (h) => h.ms ?? 0), offered: items.length, heard: items.filter((i) => listeningState(events, heardAs(i, p.id, standIns)) === 'heard').length, ...landing(said), reaction: latestFeedback(feedback, p.id).reaction }
  })
  const side = (eve: boolean): Side => {
    // Only what is over: this week's programme, or an evening made today, is still being listened to.
    const mine = standing.filter(({ programme: p }) => Boolean(p.sitting) === eve && (eve ? dayOf(p.createdAt) < opts.today : p.weekKey < opts.week))
    return { programmes: mine.length, each: mine.length ? sum(mine, (x) => x.ms) / mine.length : 0, offered: sum(mine, (x) => x.offered), heard: sum(mine, (x) => x.heard), said: sum(mine, (x) => x.said), warm: sum(mine, (x) => x.warm), ms: sum(hearings.filter((h) => evening(h) === eve), (h) => h.ms ?? 0) }
  }

  // ── what was presented, and what of it was familiar ──────────────────────
  const presented = new Map<string, WorkRef>()
  for (const { programme: p } of standing) for (const i of p.sections.flatMap((x) => x.items)) {
    if (isMarathon(i, heardAs(i, p.id, standIns), recById)) continue
    if (!presented.has(i.workId)) presented.set(i.workId, { workId: i.workId, composer: i.proposed.composer, title: workById.get(i.workId)?.title ?? i.proposed.work, proposed: i.proposed, programmeId: p.id, itemId: i.id })
  }
  const heardOf = (isKnown: boolean) => { const ws = heard.filter((w) => w.known === isKnown); return { works: ws.length, ...landing(ws) } }
  const familiar: Familiar = {
    presented: presented.size, known: [...presented.values()].filter((w) => known.has(w.workId)), heardKnown: heardOf(true), heardNew: heardOf(false),
    tendencies: tendenciesOf(new Map([...presented].map(([id, w]) => [id, w.composer])), known, workById, opts.room).slice(0, 5),
  }

  // ── what to do next: from everything heard, whatever the period ──────────
  const rested = (w: WorkStat) => daysBetween(w.last, opts.today) >= 28
  const byRest = (a: WorkStat, b: WorkStat) => a.last.localeCompare(b.last)
  const stateOf = (w: WorkStat) => listeningState(events, recordingsOf.get(w.workId) ?? [])
  const playable = (w: WorkStat) => !nowhereToPlay(heardAs(w.item, w.programmeId, standIns), recById)
  const newest = (a: WorkStat, b: WorkStat) => b.last.localeCompare(a.last)
  const spoken = new Set(feedback.filter((f) => f.reaction || f.note || f.more).map((f) => f.target.id))

  const questions = input.explanations.filter((e) => e.question && inPeriod(dayOf(e.createdAt))).sort((a, b) => b.createdAt.localeCompare(a.createdAt))
  const passed = passedOver(input, { ...opts, from }, { all, heard, setAside, places })
  const result: Stats = {
    begun: all.length > 0 || passed.skips.length > 0 || input.concerts.some((c) => c.date <= opts.today),
    since,
    time: {
      ms: sum(hearings, (h) => h.ms ?? 0), works: heard.filter((w) => w.whole).length, days: new Set(hearings.map((h) => h.day)).size,
      untimed: hearings.filter((h) => !h.ms).length, usualWeek, usualMonth: usualWeek !== undefined && finished.length >= 4 ? (usualWeek * 365.25) / 12 / 7 : undefined, byWeek, byMonth, weeksCut: weekKeys.length > 16,
      weekdays: ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'].map((label, i) => ({ label, ms: sum(hearings.filter((h) => h.weekday === (i + 1) % 7), (h) => h.ms ?? 0) })),
    },
    standsOut: [],
    // Loved or liked, and not known before the app suggested it nor from a hall: what the app has brought.
    keepers: heard.filter((w) => isWarm(w) && !w.known && !input.concerts.some((c) => c.date < (ever.find((x) => x.workId === w.workId)?.first ?? w.first) && c.works.some((x) => x.workId === w.workId)))
      .sort((a, b) => Number(b.reaction === 'loved') - Number(a.reaction === 'loved') || newest(a, b)),
    reactions: (['loved', 'liked', 'interesting', 'not-for-me', 'too-difficult'] as const).map((reaction) => ({ reaction, count: heard.filter((w) => w.reaction === reaction).length })).filter((x) => x.count > 0),
    unsaid: ever.filter((w) => w.whole && stateOf(w) === 'heard' && !spoken.has(w.workId) && !(recordingsOf.get(w.workId) ?? []).some((id) => spoken.has(id))).sort(newest),
    eras,
    leastVisited: sum(eras, (e) => e.works) >= 12 ? [...eras].sort((a, b) => a.works - b.works)[0].label : undefined,
    forms, composers, performers,
    character: characterOf(heard, recById),
    noticing: noticingIn(feedback.filter((f) => f.note && f.target.type !== 'observation' && inPeriod(dayOf(f.at))), opts.phrases),
    passed, backlog: backlogOf(input, opts, setAside), weekSide: side(false), eveningSide: side(true),
    each: [...standing].sort((a, b) => b.programme.createdAt.localeCompare(a.programme.createdAt)), familiar,
    programmes: standing.filter((x) => x.warm >= 2 && x.warm / x.said > 0.5).sort((a, b) => b.warm / b.said - a.warm / a.said || b.warm - a.warm || b.programme.createdAt.localeCompare(a.programme.createdAt)),
    again: ever.filter((w) => isWarm(w) && w.whole && rested(w) && playable(w)).sort((a, b) => Number(b.reaction === 'loved') - Number(a.reaction === 'loved') || byRest(a, b)),
    another: ever.filter((w) => (w.reaction === 'too-difficult' || (w.reaction === 'interesting' && w.more !== 'no')) && rested(w) && playable(w)).sort(byRest),
    partway: ever.filter((w) => stateOf(w) === 'listening' && playable(w)).sort(newest),
    questions: questions.flatMap((e) => {
      const [programmeId, itemId] = e.id.split(':')
      const item = programmeById.get(programmeId)?.sections.flatMap((s) => s.items).find((i) => i.id === itemId)
      return item ? [{ id: e.id, question: e.question!, programmeId, itemId, about: `${displaySurname(item.proposed.composer)}, ${item.proposed.work}` }] : []
    }),
    questionCount: questions.length,
    concerts: concertStats(input.concerts.filter((c) => inPeriod(c.date)), all),
  }
  return { ...result, standsOut: standsOut(result, heard, all, opts) }
}

/** The day a programme counts from: an evening's own day; a week's first day within the period, so a week half in is in. */
function countsFrom(p: Programme, from: ISODate, dayOf: (at: string) => ISODate): ISODate {
  if (p.sitting) return dayOf(p.createdAt)
  const w = weekFromKey(p.weekKey)
  return w.startsOn >= from ? w.startsOn : w.endsOn >= from ? from : w.startsOn
}

function monthsFrom(day: ISODate, today: ISODate): string[] {
  const out: string[] = []
  let [y, m] = day.split('-').map(Number)
  for (;;) {
    const key = `${y}-${String(m).padStart(2, '0')}`
    out.push(key)
    if (key >= today.slice(0, 7)) return out
    if (++m > 12) { m = 1; y++ }
  }
}

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']
const shortDate = (d: ISODate) => `${Number(d.slice(8))} ${MONTHS[Number(d.slice(5, 7)) - 1]}`
const monthLabel = (key: string) => MONTHS[Number(key.slice(5, 7)) - 1]

/** Who played what was heard: each name once a work, by what they did in it. */
function performersOf(heard: WorkStat[]): { name: string; role: string; works: WorkStat[] }[] {
  const m = new Map<string, { name: string; role: string; works: WorkStat[] }>()
  for (const w of heard) {
    const p = w.played
    const names: [string | undefined, string][] = [[p.conductor, 'conductor'], [p.orchestra, 'orchestra'], [p.ensemble, 'ensemble'], ...p.soloists.map((x): [string, string] => [x.name, x.instrument || 'soloist'])]
    const seen = new Set<string>()
    for (const [name, role] of names) {
      const k = fold(name ?? '')
      // A composer at their own piano is the composer again, not a performer met (most of the side room).
      if (!name || !k || seen.has(k) || k === fold(w.composer)) continue
      seen.add(k)
      const g = m.get(k)
      if (g) g.works.push(w)
      else m.set(k, { name, role, works: [w] })
    }
  }
  return [...m.values()]
}

/** The curator's words for the playing, on the recordings that landed and more often than on those that didn't. */
function characterOf(heard: WorkStat[], recById: Map<string, Recording>): { word: string; count: number }[] {
  const count = (ws: WorkStat[]) => {
    const m = new Map<string, number>()
    for (const w of ws) for (const word of new Set((recById.get(w.recordingId)?.character ?? []).map((c) => c.trim().toLowerCase()).filter(Boolean))) m.set(word, (m.get(word) ?? 0) + 1)
    return m
  }
  const warm = count(heard.filter(isWarm))
  const cold = count(heard.filter((w) => w.reaction === 'not-for-me' || w.reaction === 'too-difficult'))
  return [...warm].filter(([word, n]) => n >= 2 && n > (cold.get(word) ?? 0)).map(([word, n]) => ({ word, count: n })).sort((a, b) => b.count - a.count || a.word.localeCompare(b.word)).slice(0, 10)
}

/** The room's own words for what is heard in the music, counted in the listener's notes: once a note. */
function noticingIn(notes: Feedback[], phrases: readonly string[]): { word: string; count: number }[] {
  return phrases.map((word) => {
    const bare = fold(word.replace(/^the /, ''))
    const re = new RegExp(`(^|[^a-z])${bare.replace(/[^a-z0-9]+/g, '[^a-z0-9]+')}([^a-z]|$)`)
    return { word, count: notes.filter((f) => re.test(fold(f.note!))).length }
  }).filter((x) => x.count >= 2).sort((a, b) => b.count - a.count)
}

function concertStats(concerts: Concert[], hearings: Hearing[]): ConcertStats {
  const tally = (names: (string | undefined)[][]) => {
    const m = new Map<string, { name: string; count: number }>()
    for (const evening of names) {
      const seen = new Set<string>()
      for (const name of evening) {
        const k = fold(name ?? '')
        if (!name || !k || seen.has(k)) continue
        seen.add(k)
        const g = m.get(k)
        if (g) g.count++
        else m.set(k, { name, count: 1 })
      }
    }
    return [...m.values()].sort((a, b) => b.count - a.count || a.name.localeCompare(b.name))
  }
  const newest = [...concerts].sort((a, b) => b.date.localeCompare(a.date))
  const firstAtHome = new Map<string, ISODate>()
  for (const h of hearings) if (!firstAtHome.has(h.workId)) firstAtHome.set(h.workId, h.day)
  // Each work once, by the first evening it was heard.
  const live = new Map<string, { workId: string; composer: string; title: string; concertId: string; date: ISODate }>()
  for (const c of [...newest].reverse()) for (const w of c.works) if (!live.has(w.workId)) live.set(w.workId, { workId: w.workId, composer: w.composer, title: w.title, concertId: c.id, date: c.date })
  const met = [...live.values()]
  return {
    count: concerts.length,
    works: live.size,
    halls: tally(concerts.map((c) => [c.venue])),
    performers: tally(concerts.map((c) => [c.conductor, c.orchestra, ...c.soloists.map((x) => x.name)])).filter((x) => x.count >= 2),
    // The composer, not the arranger: Mussorgsky / Ravel and Mussorgsky / Shostakovich are one Mussorgsky (26 December 2026).
    composers: [...groupByComposer(met, (w) => w.composer.split(' / ')[0])].map(([name, ws]) => ({ name, count: ws.length })).sort((a, b) => b.count - a.count || a.name.localeCompare(b.name)),
    prepared: met.filter((w) => (firstAtHome.get(w.workId) ?? '9999') <= w.date).length,
    followed: met.filter((w) => { const d = firstAtHome.get(w.workId); return d !== undefined && d > w.date }).length,
    onlyLive: met.filter((w) => !firstAtHome.has(w.workId)).reverse().map(({ date: _d, ...w }) => w),
    words: newest.filter((c) => c.note).map((c) => ({ concert: c, note: c.note! })),
    unsaid: newest.filter((c) => !c.note),
  }
}

const names = (w: { composer: string }) => displaySurname(w.composer)

/** Up to five sentences worth reading before the figures, each said only when there is enough behind it. */
function standsOut(s: Stats, heard: WorkStat[], all: Hearing[], opts: StatsOptions): string[] {
  const out: string[] = []
  const best = (bs: Bucket[]) => bs.filter((b) => b.said >= 4 && b.warm / b.said >= 0.6).sort((a, b) => b.warm / b.said - a.warm / a.said || b.warm - a.warm)[0]

  // The recent four weeks against the four before: only with both to read, and only when they differ.
  const span = (a: number, b: number) => { const lo = weekFromKey(addWeeks(opts.week, a)).startsOn; const hi = weekFromKey(addWeeks(opts.week, b)).endsOn; return sum(all.filter((h) => h.day >= lo && h.day <= hi), (h) => h.ms ?? 0) }
  // Everything is said of everything (26 December 2026): the four-week comparisons belong to the shorter views.
  if (opts.period === 'all') {
    if (s.since && s.time.ms > 0) out.push(`Since ${new Date(`${s.since}T12:00:00Z`).toLocaleDateString('en-GB', { month: 'long', year: 'numeric', timeZone: 'UTC' })} you’ve listened to ${hoursWords(s.time.ms)} of music here.`)
  } else if (s.since && weeksBetween(weekOfDay(s.since), opts.week) >= 8) {
    const now = span(-4, -1)
    const then = span(-8, -5)
    if (then > 0 && now > 0 && Math.abs(now - then) / then >= 0.25) out.push(`The last four full weeks held ${hoursWords(now)} of music, ${now > then ? 'more' : 'less'} than the four before (${hoursWords(then)}).`)
  }
  const { lately, waiting } = s.backlog
  if (opts.period === 'all') { if (waiting.length) out.push(`${waiting.length} ${waiting.length === 1 ? 'work waits' : 'works wait'} to be heard, from every week so far.`) }
  else if (lately && Math.abs(lately.joined - lately.left) >= 3) out.push(`What’s left to hear has ${lately.joined > lately.left ? 'grown' : 'shrunk'} by ${Math.abs(lately.joined - lately.left)} works in four weeks: ${waiting.length} ${waiting.length === 1 ? 'waits' : 'wait'} now.`)
  const [top] = s.composers
  if (top && top.works >= 2 && top.ms > 0) out.push(`You’ve spent longest with ${displaySurname(top.label)}: ${hoursWords(top.ms)}, over ${top.works} works.`)
  const era = best(s.eras)
  const form = best(s.forms)
  if (era) out.push(`Music from ${era.label.replace(/^Before/, 'before').replace(/^Since/, 'since').replace(/^(\d{4}s)$/, 'the $1')} lands well: you loved or liked ${era.warm} of the ${era.said} works you spoke of.`)
  if (form) out.push(`${form.label} suit you: ${form.warm} of ${form.said} loved or liked.`)
  const { weekSide: w, eveningSide: e } = s
  if (w.offered >= 6 && e.offered >= 4 && Math.abs(w.heard / w.offered - e.heard / e.offered) >= 0.15) {
    const more = e.heard / e.offered > w.heard / w.offered
    out.push(`You hear more of ${more ? 'an evening than of a week' : 'a week than of an evening'}: ${e.heard} of ${e.offered} works on evenings, ${w.heard} of ${w.offered} in the weeks.`)
  }
  const loved = heard.filter((x) => x.reaction === 'loved')
  if (loved.length >= 3) {
    const fresh = loved.filter((x) => !x.known).length
    if (fresh >= 2) out.push(fresh === loved.length ? `Every one of the ${loved.length} works you loved was new to you.` : `Of the ${loved.length} works you loved, ${fresh} were new to you.`)
  }
  const back = heard.filter((x) => x.hearings >= 2)
  if (back.length) { const [m] = [...back].sort((a, b) => b.hearings - a.hearings || b.ms - a.ms); out.push(`${back.length === 1 ? 'One work' : `${back.length} works`} drew you back for another hearing${back.length === 1 ? ': ' : ', most of all '}${names(m)}’s ${m.title}.`) }
  return out.slice(0, 5)
}
