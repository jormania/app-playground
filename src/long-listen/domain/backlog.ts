import type { ISODate, Programme, ProgrammeItem, ProposedRecording, WeekKey } from './types'
import type { Room } from '../app/room'
import { stillWaiting } from './leftovers'
import { isMarathon } from './marathon'
import { when } from './listening'
import { tendenciesOf, type Tendency } from './passedOver'
import { addWeeks } from './season'
import { heardAs, nowhereToPlay, standInsOf } from './standIns'
import type { StatsInput } from './stats'
import { isoDateIn, weekFromKey, weeksBetween } from './week'

/**
 * The backlog (24 December 2026, the owner's ask): works offered in weeks now past and never begun. How big
 * it is, whether it grows, what tends to be left, and how often a left work is gone back to. This week's
 * programme and this week's evenings are never in it. What waits now is read by domain/leftovers.ts, as on
 * This week and in the Library's *Still to hear*, so the counts are one.
 */
export interface Waiting {
  workId: string
  composer: string
  title: string
  proposed: ProposedRecording
  programmeId: string
  programmeTitle: string
  evening: boolean
  itemId: string
  weekKey: WeekKey
  ms?: number
}

export interface Backlog {
  /** Newest first. */
  waiting: Waiting[]
  /** The length of those whose length is known, and how many aren't. */
  ms: number
  untimed: number
  /** Works offered in past weeks, all told. */
  offered: number
  /** Of the rest, those Spotify has no recording of: nothing to go back to. */
  nowhere: number
  /** How many waited at the end of each week or month; the last is now. */
  over: { key: string; label: string; count: number; now: boolean }[]
  by: 'week' | 'month'
  /** The last four weeks: works that joined it as their week ended, and works that left it. Absent in the first weeks. */
  lately?: { joined: number; left: number }
  /** Of the works left when their week ended: gone back to since, or skipped since. */
  left: { works: number; returned: number; skipped: number; /** Weeks between, for the middle one. */ usually?: number }
  /** The kinds of work left more often than the rest. */
  tendencies: Tendency[]
  programmes: { programme: Programme; waiting: number; offered: number }[]
  /** Short enough to fit anywhere: the shortest first. */
  short: Waiting[]
}

const SHORT_MS = 15 * 60_000
const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']

export function backlogOf(input: StatsInput, opts: { today: ISODate; week: WeekKey; timeZone: string; room: Room }, setAside: Set<string>): Backlog {
  const { programmes, events, comparisons, recordings } = input
  const recById = new Map(recordings.map((r) => [r.id, r]))
  const workById = new Map(input.works.map((w) => [w.id, w]))
  const standIns = standInsOf(comparisons)
  // Eight hours of one work isn't a backlog (domain/marathon.ts): out of the count and the hours.
  const itemsOf = (p: Programme) => p.sections.flatMap((s) => s.items).filter((i) => !isMarathon(i, heardAs(i, p.id, standIns), recById))
  const past = programmes.filter((p) => p.weekKey < opts.week && !setAside.has(p.id)).sort((a, b) => a.weekKey.localeCompare(b.weekKey) || a.createdAt.localeCompare(b.createdAt))

  // Heard live, it isn't waiting to be heard: as the Library's view has it.
  const live = new Map<string, ISODate>()
  for (const c of [...input.concerts].sort((a, b) => a.date.localeCompare(b.date))) if (c.date <= opts.today) for (const w of c.works) if (!live.has(w.workId)) live.set(w.workId, c.date)

  const lengthOf = (item: ProgrammeItem, p: Programme) => {
    for (const id of heardAs(item, p.id, standIns)) { const r = recById.get(id); if (r?.verification === 'verified' && r.spotify?.durationMs) return r.spotify.durationMs }
    return item.usualMinutes ? item.usualMinutes * 60_000 : undefined
  }
  const waiting: Waiting[] = stillWaiting(programmes, events, comparisons, setAside, opts.week, recById).filter((w) => !live.has(w.workId)).flatMap((w) => {
    const p = programmes.find((x) => x.id === w.programmeId)
    const item = p && itemsOf(p).find((i) => i.workId === w.workId)
    return p && item ? [{
      workId: w.workId, composer: w.composer, title: workById.get(w.workId)?.title ?? w.work, proposed: item.proposed,
      programmeId: p.id, programmeTitle: p.title, evening: Boolean(p.sitting), itemId: item.id, weekKey: p.weekKey, ms: lengthOf(item, p),
    }] : []
  })
  const now = new Set(waiting.map((w) => w.workId))

  // ── each work of the past weeks: when its week ended, and when it was first begun or skipped ──
  const idsOf = new Map<string, Set<string>>()
  for (const p of programmes) for (const i of itemsOf(p)) idsOf.set(i.workId, new Set([...(idsOf.get(i.workId) ?? []), ...heardAs(i, p.id, standIns)]))
  const nowhere = new Set<string>()
  const back = new Map<string, WeekKey>()
  for (const p of programmes) if (p.weekKey >= opts.week) for (const i of itemsOf(p)) back.set(i.workId, p.weekKey)
  const offered = new Map<string, { composer: string; joined: ISODate; gone?: ISODate; skipped: boolean; returned: boolean }>()
  for (const p of past) for (const i of itemsOf(p)) {
    if (offered.has(i.workId)) continue
    const ids = idsOf.get(i.workId)!
    // Unplayable and never met: nothing was missed. One heard another way counts as any other.
    if (nowhereToPlay(heardAs(i, p.id, standIns), recById) && !live.has(i.workId) && !events.some((e) => ids.has(e.recordingId) && e.kind !== 'reset')) { nowhere.add(i.workId); continue }
    const first = now.has(i.workId) ? undefined : events.filter((e) => ids.has(e.recordingId) && e.kind !== 'reset').sort((a, b) => when(a).localeCompare(when(b)))[0]
    const met = first && isoDateIn(new Date(when(first)), opts.timeZone)
    const liveOn = live.get(i.workId)
    const backOn = back.has(i.workId) ? weekFromKey(back.get(i.workId)!).startsOn : undefined
    // Begun, heard live, or brought back into this week's programme: whichever came first.
    const gone = now.has(i.workId) ? undefined : [met, liveOn, backOn].filter((d): d is ISODate => Boolean(d)).sort()[0]
    if (!gone && !now.has(i.workId)) continue
    offered.set(i.workId, { composer: i.proposed.composer, joined: weekFromKey(addWeeks(p.weekKey, 1)).startsOn, gone, skipped: gone !== undefined && gone === met && first?.kind === 'skipped', returned: gone !== undefined && gone !== backOn })
  }
  const left = [...offered].filter(([, w]) => !w.gone || w.gone >= w.joined)
  const at = (d: ISODate) => left.filter(([, w]) => w.joined <= d && (!w.gone || w.gone > d)).length

  // ── its size through time ────────────────────────────────────────────────
  const first = past[0] ? addWeeks(past[0].weekKey, 1) : opts.week
  const n = weeksBetween(first, opts.week) + 1
  const by: 'week' | 'month' = n > 16 ? 'month' : 'week'
  const over: Backlog['over'] = []
  if (past.length && by === 'week') {
    for (let i = 0; i < n; i++) {
      const w = weekFromKey(addWeeks(first, i))
      const isNow = w.key === opts.week
      over.push({ key: w.key, label: `${Number(w.startsOn.slice(8))} ${MONTHS[Number(w.startsOn.slice(5, 7)) - 1]}`, count: at(isNow ? opts.today : w.endsOn), now: isNow })
    }
  } else if (past.length) {
    for (let [y, m] = weekFromKey(first).startsOn.split('-').map(Number); ; m === 12 ? (y++, m = 1) : m++) {
      const key = `${y}-${String(m).padStart(2, '0')}`
      const isNow = key >= opts.today.slice(0, 7)
      over.push({ key, label: MONTHS[m - 1], count: at(isNow ? opts.today : `${key}-31`), now: isNow })
      if (isNow) break
    }
  }
  // From the end of the week four back, so the sentence and the columns tell the same story.
  const since = weekFromKey(addWeeks(opts.week, -4)).endsOn
  const lately = past.length && weekFromKey(first).startsOn <= since
    ? { joined: left.filter(([, w]) => w.joined > since).length, left: left.filter(([, w]) => w.gone && w.gone > since).length }
    : undefined

  const returned = left.filter(([, w]) => w.gone && w.returned && !w.skipped).map(([, w]) => Math.floor((Date.parse(w.gone!) - Date.parse(w.joined)) / (7 * 86_400_000)) + 1).sort((a, b) => a - b)
  const perProgramme = past.map((p) => ({ programme: p, waiting: waiting.filter((w) => w.programmeId === p.id).length, offered: itemsOf(p).length }))
  return {
    waiting, ms: waiting.reduce((k, w) => k + (w.ms ?? 0), 0), untimed: waiting.filter((w) => !w.ms).length,
    offered: offered.size, nowhere: [...nowhere].filter((id) => !offered.has(id)).length, over, by, lately,
    left: { works: left.length, returned: returned.length, skipped: left.filter(([, w]) => w.skipped).length, ...(returned.length >= 3 ? { usually: returned[Math.floor((returned.length - 1) / 2)] } : {}) },
    tendencies: tendenciesOf(new Map([...offered].map(([id, w]) => [id, w.composer])), new Set(left.map(([id]) => id)), workById, opts.room).slice(0, 5),
    programmes: perProgramme.filter((p) => p.waiting > 0).sort((a, b) => b.waiting - a.waiting || b.programme.createdAt.localeCompare(a.programme.createdAt)),
    short: waiting.filter((w) => w.ms && w.ms <= SHORT_MS).sort((a, b) => a.ms! - b.ms!),
  }
}
