import type { Comparison, Feedback, ISODate, ListeningEvent, Programme, ProgrammeItem, Recording, WeekKey } from './types'
import { localParts } from './habits'
import { MARATHON_MS } from './marathon'
import { heardAs, standInsOf } from './standIns'
import { weekOfDate } from './week'

/**
 * Hearings, read out of the listening events (24 December 2026, for the stats page): one sitting-down
 * with one performance, when it was, and about how long it lasted.
 *
 * The events can't be added up as they stand. One evening with one symphony may leave a Play pressed in
 * the app, a session from Spotify's history and a tap on "Heard"; one play may be filed under two
 * recording ids; and a mark can come days after the music. So events are gathered by performance first,
 * then into sittings, and the listener's own word outranks the rest, as in domain/listening.ts.
 */
export interface Hearing {
  workId: string
  /** The recording it was filed under (the one that played, where that is known). */
  recordingId: string
  /** The listening day it belongs to: the small hours are the evening before's (domain/habits.ts). */
  day: ISODate
  week: WeekKey
  /** 0 = Sunday. */
  weekday: number
  /** Heard through, or only part of it. */
  whole: boolean
  /** About how long: undefined when nothing says (a single track only started, a work whose length isn't known). */
  ms?: number
  programmeId?: string
}

export interface HearingsInput {
  events: ListeningEvent[]
  feedback: Feedback[]
  recordings: Recording[]
  programmes: Programme[]
  comparisons: Comparison[]
}

const HOUR = 3_600_000
/** Events of one performance closer than this are one sitting (as spotify/verify.ts reads Spotify's sessions). */
const SITTING_GAP = 3 * HOUR
/** A "Heard" tapped within this long of a part-hearing says how that hearing ended; later, it is a hearing of its own. */
const MARK_WITHIN = 7 * 24 * HOUR

/** Where each recording was met: the programmes that hold it, a second perspective's included, oldest first. */
export function placesOf({ programmes, comparisons }: Pick<HearingsInput, 'programmes' | 'comparisons'>): Map<string, { programme: Programme; item: ProgrammeItem }[]> {
  const standIns = standInsOf(comparisons)
  const out = new Map<string, { programme: Programme; item: ProgrammeItem }[]>()
  const add = (id: string, at: { programme: Programme; item: ProgrammeItem }) => {
    const list = out.get(id) ?? []
    if (!list.some((x) => x.item === at.item)) out.set(id, [...list, at])
  }
  for (const programme of [...programmes].sort((a, b) => a.createdAt.localeCompare(b.createdAt))) {
    const items = programme.sections.flatMap((s) => s.items)
    for (const item of items) for (const id of heardAs(item, programme.id, standIns)) add(id, { programme, item })
    for (const c of comparisons) {
      if (c.standIn || !(c.id.startsWith(`cmp:${programme.id}:`) || programme.comparisonIds.includes(c.id))) continue
      const item = items.find((i) => c.id === `cmp:${programme.id}:${i.id}`) ?? items.find((i) => i.workId === c.workId)
      if (item) for (const pv of c.perspectives) add(pv.recordingId, { programme, item })
    }
  }
  return out
}

/** Recordings that are one performance: the same tracks under two ids, or a stand-in and the recording it plays for. */
export function performances(input: Pick<HearingsInput, 'recordings' | 'programmes' | 'comparisons'>): (id: string) => string {
  const parent = new Map<string, string>()
  const root = (id: string): string => { let x = id; while (parent.has(x)) x = parent.get(x)!; return x }
  const join = (a: string, b: string) => { const x = root(a); const y = root(b); if (x !== y) parent.set(y, x) }
  const byTracks = new Map<string, string>()
  for (const r of input.recordings) {
    if (r.verification !== 'verified' || !r.spotify?.trackIds.length) continue
    const k = r.spotify.trackIds.join(' ')
    const first = byTracks.get(k)
    if (first) join(first, r.id)
    else byTracks.set(k, r.id)
  }
  const standIns = standInsOf(input.comparisons)
  for (const p of input.programmes) {
    for (const item of p.sections.flatMap((s) => s.items)) {
      const [a, b] = heardAs(item, p.id, standIns)
      if (b) join(a, b)
    }
  }
  return root
}

const PLAYING = new Set<ListeningEvent['kind']>(['play-started', 'listening', 'partial', 'heard'])

interface Sitting {
  recordingId: string
  workId: string
  start: number
  end: number
  whole: boolean
  /** Lengths of the movements seen played, when Spotify's history says which. */
  part?: number
  /** Only a tap on Play is known of it: not yet listening. */
  onlyStarted: boolean
  programmeId?: string
  /** When the app itself saw it end: a second ending, a whole length later, is a second hearing. */
  endedAt?: number
  /** What the earlier sittings of the same hearing already account for (movements on Monday, the rest on Tuesday). */
  before: number
}

export function hearingsOf(input: HearingsInput, timeZone: string): Hearing[] {
  const performance = performances(input)
  const recById = new Map(input.recordings.map((r) => [r.id, r]))
  const places = placesOf(input)

  // Each performance's events; a recording's reaction with no listening recorded is its hearing, as for the curator (curation/ownListening.ts).
  const byPerformance = new Map<string, ListeningEvent[]>()
  const add = (e: ListeningEvent) => { const k = performance(e.recordingId); byPerformance.set(k, [...(byPerformance.get(k) ?? []), e]) }
  for (const e of input.events) add(e)
  const listened = new Set(input.events.filter((e) => PLAYING.has(e.kind)).map((e) => performance(e.recordingId)))
  // A word about a work the listener skipped unheard says why it was skipped, not that it was heard.
  for (const [k, events] of byPerformance) {
    const word = events.filter((e) => e.source === 'manual').sort((a, b) => a.at.localeCompare(b.at)).pop()
    if (word?.kind === 'skipped') listened.add(k)
  }
  for (const f of [...input.feedback].sort((a, b) => a.at.localeCompare(b.at))) {
    const rec = f.target.type === 'recording' && f.reaction ? recById.get(f.target.id) : undefined
    if (!rec || listened.has(performance(rec.id))) continue
    listened.add(performance(rec.id))
    add({ id: `said:${f.id}`, at: f.at, kind: 'heard', recordingId: rec.id, workId: rec.workId, source: 'manual', ...(f.programmeId ? { programmeId: f.programmeId } : {}) })
  }

  const lengthOf = (ids: string[]): number | undefined => {
    for (const id of ids) { const r = recById.get(id); if (r?.verification === 'verified' && r.spotify?.durationMs) return r.spotify.durationMs }
    for (const id of ids) for (const at of places.get(id) ?? []) if (at.item.usualMinutes) return at.item.usualMinutes * 60_000
    return undefined
  }

  const out: Hearing[] = []
  for (const events of byPerformance.values()) {
    const ids = [...new Set(events.map((e) => e.recordingId))]
    const sittings = sittingsOf(events, recById)
    for (const x of sittings) {
      const parts = localParts(new Date(x.start).toISOString(), timeZone)
      if (!parts) continue
      const [year, month, day] = parts.day.split('-').map(Number)
      const length = lengthOf([x.recordingId, ...ids])
      // Eight hours marked heard weren't sat through: only what was seen playing counts.
      const full = length !== undefined && length < MARATHON_MS ? length : undefined
      const ms = x.whole ? (full === undefined ? x.part : Math.max(x.part ?? 0, full - x.before)) : x.part
      out.push({
        workId: x.workId, recordingId: x.recordingId, day: parts.day, week: weekOfDate({ year, month, day }).key, weekday: parts.weekday,
        whole: x.whole, ...(ms ? { ms } : {}), programmeId: x.programmeId ?? heardIn(places.get(x.recordingId), x.start),
      })
    }
  }
  return out.sort((a, b) => a.day.localeCompare(b.day))
}

/** Spotify's history names no programme: the latest one that held the recording by then, else the first that ever did. */
function heardIn(at: { programme: Programme }[] | undefined, start: number): string | undefined {
  if (!at?.length) return undefined
  const by = at.filter((x) => Date.parse(x.programme.createdAt) <= start)
  return (by[by.length - 1] ?? at[0]).programme.id
}

function sittingsOf(events: ListeningEvent[], recById: Map<string, Recording>): Sitting[] {
  const timed = events.map((e): { e: ListeningEvent; start: number; end: number } => {
    const spotify = e.source === 'spotify-recent'
    return { e, start: Date.parse((spotify && e.playedAt) || e.at), end: Date.parse((spotify && (e.playedUntil ?? e.playedAt)) || e.at) }
  }).filter((x) => !Number.isNaN(x.start) && !Number.isNaN(x.end)).sort((a, b) => a.end - b.end)

  let sittings: Sitting[] = []
  for (const { e, start, end } of timed) {
    // "Not started" is the listener taking it all back: what was filed before it wasn't a hearing.
    if (e.kind === 'reset') { sittings = []; continue }
    if (!PLAYING.has(e.kind)) continue
    const last = sittings[sittings.length - 1]
    const whole = e.kind === 'heard'
    const part = partLength(e, recById.get(e.recordingId))
    // Heard twice in an evening: the app saw it end, and end again no sooner than its own length after.
    const again = last?.endedAt !== undefined && whole && e.source === 'app' && start - last.endedAt >= (recById.get(e.recordingId)?.spotify?.durationMs ?? SITTING_GAP)
    const near = last && !again && start - last.end < SITTING_GAP
    // A word said later about a hearing left open: how it ended, not another hearing. Its day stays the music's.
    const word = last && !near && !again && whole && e.source === 'manual' && !last.whole && start - last.end < MARK_WITHIN
    if (near || word) {
      if (whole && !last.whole) {
        const run = sittings.slice(0, -1).reverse()
        const until = run.findIndex((x) => x.whole || last.start - x.end > MARK_WITHIN)
        last.before = (until < 0 ? run : run.slice(0, until)).reduce((n, x) => n + (x.part ?? 0), 0)
        last.whole = true
      }
      if (near) { last.start = Math.min(last.start, start); last.end = Math.max(last.end, end) }
      if (part !== undefined) { last.part = Math.max(last.part ?? 0, part); last.recordingId = e.recordingId; last.workId = e.workId }
      if (e.kind !== 'play-started') last.onlyStarted = false
      if (whole && e.source === 'app') last.endedAt ??= end
      last.programmeId ??= e.programmeId
    } else {
      sittings.push({ recordingId: e.recordingId, workId: e.workId, start, end, whole, part, onlyStarted: e.kind === 'play-started', programmeId: e.programmeId, before: 0, ...(whole && e.source === 'app' ? { endedAt: end } : {}) })
    }
  }
  return sittings.filter((x) => !x.onlyStarted)
}

/** The length of the movements Spotify saw played. A single track says nothing: thirty seconds and the whole look alike. */
function partLength(e: ListeningEvent, r: Recording | undefined): number | undefined {
  const sp = r?.spotify
  if (e.source !== 'spotify-recent' || !sp || sp.trackIds.length < 2) return undefined
  if (e.tracksSeen?.length && sp.trackDurationsMs?.length === sp.trackIds.length) {
    const ms = [...new Set(e.tracksSeen)].reduce((n, t) => n + (sp.trackDurationsMs![sp.trackIds.indexOf(t)] ?? 0), 0)
    if (ms) return ms
  }
  return sp.durationMs && e.tracksPlayed ? Math.round(sp.durationMs * Math.min(1, e.tracksPlayed / sp.trackIds.length)) : undefined
}

