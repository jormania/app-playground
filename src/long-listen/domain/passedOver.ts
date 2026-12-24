import type { ISODate, OptionMood, Programme, ProgrammeItem, ProposedRecording, Reaction, SkipReason, WeekKey, Work } from './types'
import type { Room } from '../app/room'
import { LONG_MS } from './habits'
import type { Hearing, placesOf } from './hearings'
import { displaySurname, fold } from './identity'
import { isMarathon } from './marathon'
import { skipReason } from './skips'
import { knownWorkIds, listeningState } from './listening'
import { heardAs, itemFeedback, standInsOf } from './standIns'
import type { StatsInput, WorkStat } from './stats'
import { isoDateIn, weekFromKey } from './week'
import { eraOf, formFamily, yearOf } from './workKinds'

/**
 * What the listener passed over (24 December 2026, the owner's ask): the works skipped, when and out of which
 * programme, the ones heard and not liked, and what they have in common. A work skipped because it was known
 * already, or because it wasn't the evening for it, says nothing against it (LONG_LISTEN.md §34, §45), so it is
 * listed as that and counted in no pattern.
 */
export interface Skip {
  workId: string
  composer: string
  title: string
  proposed: ProposedRecording
  programmeId: string
  programmeTitle: string
  evening: boolean
  itemId: string
  day: ISODate
  /** Some of it was played first. */
  begun: boolean
  /** Known before the app suggested it, or already heard through here in another recording. */
  known: boolean
  /** Too long for any sitting (domain/marathon.ts): named, and counted in nothing. */
  marathon: boolean
  /** The reason given in one tap, when there is one (domain/skips.ts). */
  why?: SkipReason
  reaction?: Reaction
  note?: string
}

/** Of the works met of one kind, how many were skipped or not liked. */
export interface Tendency { key: string; label: string; met: number; over: number }

export interface PassedOver {
  /** Newest first. */
  skips: Skip[]
  /** Heard, and not for the listener: said so, found too difficult, or no more of it wanted. */
  disliked: WorkStat[]
  /** What the two have in common, in sentences: each only with enough behind it. */
  patterns: string[]
  tendencies: Tendency[]
  /** The curator's words for recordings passed over, more often than for those liked. */
  character: string[]
  /** The programmes with most skipped (two or more). */
  programmes: { programme: Programme; skipped: number; offered: number }[]
  /** Programmes left for another direction. */
  setAside: Programme[]
  /** Each kind of direction: how often it was offered, and taken. */
  moods: { mood: OptionMood; offered: number; taken: number }[]
}

interface Found { all: Hearing[]; heard: WorkStat[]; setAside: Set<string>; places: ReturnType<typeof placesOf> }
interface Options { from: ISODate; today: ISODate; week: WeekKey; timeZone: string; room: Room }

export const isCold = (w: Pick<WorkStat, 'reaction' | 'more'>) => w.reaction === 'not-for-me' || w.reaction === 'too-difficult' || (w.more === 'no' && w.reaction !== 'loved' && w.reaction !== 'liked')

export function passedOver(input: StatsInput, opts: Options, { all, heard, setAside, places }: Found): PassedOver {
  const { programmes, events, feedback, recordings, comparisons } = input
  const inPeriod = (d: ISODate) => d >= opts.from && d <= opts.today
  const dayOf = (at: string) => isoDateIn(new Date(at), opts.timeZone)
  const workById = new Map(input.works.map((w) => [w.id, w]))
  const recById = new Map(recordings.map((r) => [r.id, r]))
  const known = knownWorkIds(feedback)
  const standIns = standInsOf(comparisons)
  const byAge = [...programmes].sort((a, b) => a.createdAt.localeCompare(b.createdAt))

  // ── the skips: one to a work, from the programme it was skipped in ───────
  const found = new Map<string, Skip & { item: ProgrammeItem }>()
  const skippedIn = new Map<string, Set<string>>()
  for (const p of byAge) {
    for (const item of p.sections.flatMap((x) => x.items)) {
      const ids = new Set(heardAs(item, p.id, standIns))
      if (listeningState(events, [...ids]) !== 'skipped') continue
      const last = events.filter((e) => e.kind === 'skipped' && ids.has(e.recordingId)).sort((a, b) => a.at.localeCompare(b.at)).pop()
      // The same recording may stand in two programmes: the skip belongs to the one it was made in.
      if (!last || (last.programmeId && last.programmeId !== p.id && programmes.some((x) => x.id === last.programmeId))) continue
      const day = dayOf(last.at)
      if (!inPeriod(day)) continue
      const said = itemFeedback(feedback, [...ids], item.workId)
      // Loved or liked, and skipped another time: the listener's word outranks the skip.
      if (said.reaction === 'loved' || said.reaction === 'liked') continue
      const skip = {
        workId: item.workId, composer: item.proposed.composer, title: workById.get(item.workId)?.title ?? item.proposed.work, proposed: item.proposed, item,
        programmeId: p.id, programmeTitle: p.title, evening: Boolean(p.sitting), itemId: item.id, day,
        begun: events.some((e) => ids.has(e.recordingId) && e.at <= last.at && (e.kind === 'play-started' || e.kind === 'listening' || e.kind === 'partial')),
        known: known.has(item.workId) || all.some((h) => h.workId === item.workId && h.whole),
        marathon: isMarathon(item, ids, recById),
        why: skipReason(events, feedback, [...ids], item.workId),
        reaction: said.reaction, note: said.notes[said.notes.length - 1],
      }
      const held = found.get(item.workId)
      if (!held || held.day <= day) found.set(item.workId, skip)
    }
  }
  for (const x of found.values()) if (!x.marathon) skippedIn.set(x.programmeId, (skippedIn.get(x.programmeId) ?? new Set()).add(x.workId))
  const skips = [...found.values()].sort((a, b) => b.day.localeCompare(a.day))
  // Passed over for itself, not because it was familiar or the evening wrong.
  const real = skips.filter((x) => !x.known && !x.marathon && x.why !== 'not-tonight')
  const disliked = heard.filter((w) => isCold(w) && !found.has(w.workId)).sort((a, b) => b.last.localeCompare(a.last))

  // ── what they have in common ─────────────────────────────────────────────
  const over = new Set([...real.map((x) => x.workId), ...disliked.map((w) => w.workId)])
  const met = new Map<string, string>([...heard.map((w): [string, string] => [w.workId, w.composer]), ...real.map((x): [string, string] => [x.workId, x.composer])])
  const tendencies = tendenciesOf(met, over, workById, opts.room).slice(0, 6)

  const offered = byAge.filter((p) => !setAside.has(p.id) && inPeriod(p.sitting ? dayOf(p.createdAt) : weekFromKey(p.weekKey).startsOn))
  const sizeOf = (p: Programme) => p.sections.flatMap((x) => x.items).filter((i) => !isMarathon(i, heardAs(i, p.id, standIns), recById)).length

  return {
    skips: skips.map(({ item: _i, ...x }) => x), disliked, tendencies,
    patterns: patternsOf(real, heard, offered, programmes, { recById, places, sizeOf }),
    character: characterOver([...real.map((x) => x.item.recordingId), ...disliked.map((w) => w.recordingId)], heard.filter((w) => w.reaction === 'loved' || w.reaction === 'liked').map((w) => w.recordingId), recById),
    programmes: byAge.map((p) => ({ programme: p, skipped: skippedIn.get(p.id)?.size ?? 0, offered: sizeOf(p) })).filter((x) => x.skipped >= 2).sort((a, b) => b.skipped / b.offered - a.skipped / a.offered || b.skipped - a.skipped),
    setAside: byAge.filter((p) => setAside.has(p.id) && !p.extends && inPeriod(dayOf(p.createdAt))).reverse(),
    moods: moodsOf(input, opts),
  }
}

/** Eras, forms and composers where `over` happens more than usual, among the works met (id → composer): the most marked first. */
export function tendenciesOf(met: Map<string, string>, over: Set<string>, workById: Map<string, Work>, room: Room): Tendency[] {
  const kinds = new Map<string, Tendency>()
  for (const [id, composer] of met) {
    const work = workById.get(id)
    const y = yearOf(work?.composed)
    const labels: [string, string | undefined][] = [['era', y === undefined ? undefined : eraOf(y, room)], ['form', formFamily(work?.form)], ['composer', displaySurname(composer)]]
    for (const [kind, label] of labels) {
      if (!label) continue
      const key = `${kind}:${fold(label)}`
      const k = kinds.get(key) ?? { key, label, met: 0, over: 0 }
      kinds.set(key, { ...k, met: k.met + 1, over: k.over + (over.has(id) ? 1 : 0) })
    }
  }
  // More than the usual share, so that a kind met often isn't named for being met often.
  const usual = met.size ? [...met.keys()].filter((id) => over.has(id)).length / met.size : 0
  return [...kinds.values()].filter((k) => k.over >= 2 && k.over / k.met >= Math.max(usual * 1.25, 0.25)).sort((a, b) => b.over / b.met - a.over / a.met || b.over - a.over)
}

function patternsOf(real: (Skip & { item: ProgrammeItem })[], heard: WorkStat[], offered: Programme[], programmes: Programme[], { recById, places, sizeOf }: {
  recById: Map<string, StatsInput['recordings'][number]>; places: Found['places']; sizeOf: (p: Programme) => number
}): string[] {
  const out: string[] = []
  const n = real.length
  if (n < 4) return out

  const begun = real.filter((x) => x.begun).length
  out.push(begun === 0 ? 'You skipped all of them without playing a note.' : begun === n ? 'You gave every one of them a start before skipping it.' : `You began ${begun} of the ${n} before skipping; the other ${n - begun} went unheard.`)

  // Late in the running order: the last third of a programme of three works or more.
  const placed = real.flatMap((x) => {
    const items = programmes.find((p) => p.id === x.programmeId)?.sections.flatMap((s) => s.items) ?? []
    return items.length >= 3 ? [(items.findIndex((i) => i.id === x.itemId) + 1) / items.length] : []
  })
  const late = placed.filter((at) => at > 2 / 3).length
  if (placed.length >= 4 && late / placed.length >= 0.6) out.push(`${late} of ${placed.length} came near the end of a programme: it may be the length of the week, not the music.`)

  const said = (why: SkipReason) => real.filter((x) => x.why === why).length
  if (said('too-long') >= 2) out.push(`You called ${said('too-long')} of them too long.`)
  if (said('not-my-kind') >= 2) out.push(`${said('not-my-kind')} weren’t your kind of music, you said.`)

  const minutes = (id: string, usual?: number) => recById.get(id)?.spotify?.durationMs ?? (usual ? usual * 60_000 : undefined)
  const lengths = real.map((x) => minutes(x.item.recordingId, x.item.usualMinutes)).filter((m): m is number => m !== undefined)
  const through = heard.filter((w) => w.whole).map((w) => minutes(w.recordingId, places.get(w.recordingId)?.[0]?.item.usualMinutes)).filter((m): m is number => m !== undefined)
  const long = (ms: number[]) => ms.filter((m) => m >= LONG_MS).length
  if (lengths.length >= 4 && through.length >= 4 && long(lengths) >= 2 && long(lengths) / lengths.length - long(through) / through.length >= 0.2) {
    out.push(`Length plays a part: ${long(lengths)} of ${lengths.length} run forty minutes or more, against ${long(through)} of the ${through.length} you heard through.`)
  }

  const ofSide = (eve: boolean) => ({ skipped: real.filter((x) => x.evening === eve).length, of: offered.filter((p) => Boolean(p.sitting) === eve).reduce((k, p) => k + sizeOf(p), 0) })
  const w = ofSide(false)
  const e = ofSide(true)
  if (w.of >= 10 && e.of >= 10 && Math.abs(w.skipped / w.of - e.skipped / e.of) >= 0.1) {
    out.push(`You skip more ${w.skipped / w.of > e.skipped / e.of ? 'in the weeks than on evenings' : 'on evenings than in the weeks'}: ${w.skipped} of ${w.of} works in the weeks, ${e.skipped} of ${e.of} on evenings.`)
  }
  return out
}

function characterOver(cold: string[], warm: string[], recById: Map<string, StatsInput['recordings'][number]>): string[] {
  const count = (ids: string[]) => {
    const m = new Map<string, number>()
    for (const id of ids) for (const word of new Set((recById.get(id)?.character ?? []).map((c) => c.trim().toLowerCase()).filter(Boolean))) m.set(word, (m.get(word) ?? 0) + 1)
    return m
  }
  const liked = count(warm)
  return [...count(cold)].filter(([word, n]) => n >= 2 && n > (liked.get(word) ?? 0)).sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0])).slice(0, 8).map(([word]) => word)
}

/** The weeks' three directions, by mood: from the weeks where one was taken, so an undecided week counts against none. */
function moodsOf({ weeks, options }: StatsInput, { from, today }: Options): PassedOver['moods'] {
  const byId = new Map(options.map((o) => [o.id, o]))
  const moods = (['immersive', 'curious', 'adventurous'] as const).map((mood) => ({ mood, offered: 0, taken: 0 }))
  let decided = 0
  for (const w of weeks) {
    if (!w.chosenOptionId || w.endsOn < from || w.startsOn > today) continue
    const three = [...new Set([...(w.earlierOptionIds ?? []), ...w.optionIds])].map((id) => byId.get(id)).filter((o) => o && o.status !== 'reworked')
    if (three.length < 2) continue
    decided++
    for (const o of three) { const m = moods.find((x) => x.mood === o!.mood); if (m) { m.offered++; if (o!.id === w.chosenOptionId) m.taken++ } }
  }
  return decided >= 4 ? moods.filter((m) => m.offered > 0) : []
}
