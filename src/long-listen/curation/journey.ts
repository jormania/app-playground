import type {
  Comparison, Concert, Explanation, Feedback, FeedbackTargetType, ListeningEvent, ListeningKind, Programme, ProgrammeItem,
  EveningIdea, ProgrammeOption, Reaction, SkipReason, Resource, Sitting, SittingMinutes, SittingShape, Theme, ThemeExploration, WantMore, WeekKey, WeekMood, WeekRecord,
} from '../domain/types'
import { inLanguage } from '../domain/types'
import { creditLine, fold, newId, sameWork } from '../domain/identity'
import { bakedDefinition, termMark } from '../domain/glossary'
import { pathKey } from '../domain/openPaths'
import { forgetPlaceBefore, setAside, takeBack } from '../app/place'
import { AlreadyKept, ConcertRefused, PREPARE_DAYS, goingKey, whenWords, type Going } from '../domain/going'
import { stillWaiting } from '../domain/leftovers'
import { setAsideProgrammes } from '../domain/library'
import { sameEvening, type LiveEvent } from '../live/live'
import { listeningState, latestFeedback, says } from '../domain/listening'
import { DEFAULT_TIME_ZONE, isoDateIn, weekAfter, weekFromKey, weekOf, weeksBetween, type ListeningWeek } from '../domain/week'
import { emptyShape, shapeBasis, shapeKey, shapeSaysSomething, shapedBrief, shapedSlots, staleSlots, type Sketch, type WeekShape } from '../domain/shaping'
import { NotFound, type Repo } from '../store/repo'
import type {
  CompanionResponse, EveningsResponse, TagsResponse, DefineResponse, PrepareResponse, PortraitResponse, SketchResponse, CompareResponse, ConcertResponse, ContinuityResponse, CuratorClient, ExplainResponse, BackgroundResponse, ProgrammeResponse, ResourcesResponse, SeasonResponse, TasteResponse, ThemesResponse,
} from './api'
import { season as seasonOf, seasonNumberAt, type Season } from '../domain/season'
import { seasonContext } from './season'
import { buildContext, type CuratorContext } from './context'
import type { OtherRoomContext } from './otherRoom'
import type { Room } from '../app/room'
import { bundleOf, removeEvening, writeEvening, type EveningBundle } from './moveEvening'
import { directionChanges, type DirectionChange } from '../domain/directionChanges'
import { feedbackOnAny, heardAs, playedProposed, standInPlayersOf, standInsOf, threadDigest } from './continuity'
import { Ingest, comparisonOf, ingestProgramme } from './ingest'
import { TASTE_TIDY_ABOVE, applyTasteUpdate, pendingFeedback, temperSkips } from './taste'
import { skipReason, skipWords } from '../domain/skips'
import { isConfirmed } from '../spotify/verify'
import { alignNotes, noteSubject, type WrittenMovement } from './companionNotes'
import { everyListeningOf, feedbackOnRecordOf, ownListeningOf } from './ownListening'
import { offRecordOf } from '../domain/offRecord'
import { hoursOf } from '../domain/sittings'

/** A concert as the form holds it, before it's kept. */
export interface ConcertDraft {
  venue: string
  hall?: string
  date: string
  time?: string
  orchestra?: string
  conductor?: string
  soloists: { name: string; instrument?: string }[]
  /** `soloists`: who of the evening's soloists plays in this work, by name; absent when nobody said. */
  works: { composer: string; title: string; catalogue?: string; soloists?: string[] }[]
  note?: string
  source: 'screenshot' | 'typed'
}

export interface JourneyOptions {
  timeZone?: string
  now?: () => Date
  /** What this room's curator may know of the other room (curation/otherRoom.ts): read afresh for every context. */
  otherRoom?: () => Promise<OtherRoomContext | undefined>
  /** Or, for three rooms, what it may know of each room beside it (curation/otherRoom.ts `roomsContext`). */
  rooms?: () => Promise<{ otherRoom?: OtherRoomContext; backRoom?: OtherRoomContext }>
  /** Whose journey this is: the side room's defines its words from its own book (domain/sideGlossary.ts). */
  room?: Room
}

/**
 * The listening journey, as operations. Screens call these; these call the
 * curator only when something new is genuinely needed, and persist whatever
 * the curator produced so it is never asked twice for the same thing:
 *
 * - a week's three directions are generated once, the first time the week is
 *   opened, and kept;
 * - a programme is generated once, when a direction is chosen, and is then an
 *   immutable snapshot — changing direction makes a second programme and keeps
 *   the first in the record;
 * - the continuity planner runs once per exploration, after its week ends;
 * - taste interpretation runs only over feedback not yet read;
 * - resources, a deeper note, a second interpretation: once each, on request,
 *   cached.
 */

/**
 * "Three others" after a setting or the week's tuning changed: the three on
 * offer, sent back to be reworked for what changed rather than replaced.
 */
interface Rework {
  changed: DirectionChange[]
  directions: { mood: string; title: string; pitch: string; angle: string; form: string; returningThemeId: string }[]
}

/**
 * Stand-ins tried for one work at most, the first included, before the work is left as Spotify lacking it:
 * two of the curator's ranked lists of five (spotify/standInPass.ts holds the same cap).
 */
const MAX_STAND_INS = 10

/** Whole days from one YYYY-MM-DD to another. */
const daysBetween = (from: string, to: string): number => Math.round((Date.parse(`${to}T00:00:00Z`) - Date.parse(`${from}T00:00:00Z`)) / 86_400_000)

/** A sitting keeps its closing note; any other programme drops one the curator wrote anyway. */
function forSitting(p: Programme, sitting?: Sitting): Programme {
  if (sitting) return { ...p, sitting }
  const { closingNote: _c, ...rest } = p
  return rest
}

/** Without the fields left undefined, so a record says only what was asked. */
function strip<T extends object>(o: T): T {
  return Object.fromEntries(Object.entries(o).filter(([, v]) => v !== undefined)) as T
}

export class Journey {
  readonly timeZone: string
  private readonly now: () => Date
  /** Per store: two rooms ask about the same week under the same key, and must never share an answer. */
  private static readonly inflight = new WeakMap<Repo, Map<string, Promise<unknown>>>()
  /** Per store, the tail of each queue of jobs that must not overlap (see `serial`). */
  private static readonly queues = new WeakMap<Repo, Map<string, Promise<unknown>>>()

  constructor(readonly repo: Repo, readonly curator: CuratorClient, opts: JourneyOptions = {}) {
    this.timeZone = opts.timeZone ?? DEFAULT_TIME_ZONE
    this.now = opts.now ?? (() => new Date())
    this.otherRoom = opts.otherRoom
    this.rooms = opts.rooms
    this.room = opts.room ?? 'journal'
  }

  /** Whose journey: the main hall's ('journal'), the side room's or the back room's. */
  readonly room: Room

  private readonly otherRoom?: () => Promise<OtherRoomContext | undefined>
  private readonly rooms?: () => Promise<{ otherRoom?: OtherRoomContext; backRoom?: OtherRoomContext }>

  /** The curator's context for a week, with what it may know of the other room (curation/otherRoom.ts). */
  private async contextFor(week: ListeningWeek, requestedNext?: string): Promise<CuratorContext> {
    const [context, other, rooms] = await Promise.all([
      buildContext(this.repo, week, requestedNext, this.timeZone, this.today()),
      this.otherRoom ? this.otherRoom().catch(() => undefined) : Promise.resolve(undefined),
      this.rooms ? this.rooms().catch(() => undefined) : Promise.resolve(undefined),
    ])
    return { ...context, ...(other ? { otherRoom: other } : {}), ...(rooms ?? {}) }
  }

  private stamp(): string {
    return this.now().toISOString()
  }

  /** Today, in the listener's time zone — what the curator is told, never the UTC date. */
  today(): string {
    return isoDateIn(this.now(), this.timeZone)
  }

  currentWeek(): ListeningWeek {
    return weekOf(this.now(), this.timeZone)
  }

  /** One call per key at a time: React's double effects and a quick second tap don't double the bill. */
  private once<T>(key: string, fn: () => Promise<T>): Promise<T> {
    let mine = Journey.inflight.get(this.repo)
    if (!mine) { mine = new Map(); Journey.inflight.set(this.repo, mine) }
    const held = mine
    const running = held.get(key) as Promise<T> | undefined
    if (running) return running
    const p = fn().finally(() => held.delete(key))
    held.set(key, p)
    return p
  }

  /**
   * One job at a time per key, in the order asked: each waits for the one before
   * to finish, failed or not. `once` only shares a call with an identical one;
   * this is for different jobs on the same record — choosing, a sitting, three
   * other directions — that each read the week, wait a minute on the curator,
   * and write it back, so that run together the last to answer undid the others.
   * Keyed per store, since that is what they share. A job must never wait on
   * its own queue from inside it.
   */
  private serial<T>(key: string, fn: () => Promise<T>): Promise<T> {
    let queues = Journey.queues.get(this.repo)
    if (!queues) Journey.queues.set(this.repo, queues = new Map())
    const run = (queues.get(key) ?? Promise.resolve()).then(fn, fn)
    const tail = run.then(() => {}, () => {})
    queues.set(key, tail)
    void tail.then(() => { if (queues.get(key) === tail) queues.delete(key) })
    return run
  }

  /** The queue every job that writes a week's record goes through. */
  private weekJob<T>(weekKey: WeekKey, fn: () => Promise<T>): Promise<T> {
    return this.serial(`week:${weekKey}`, fn)
  }

  /**
   * Refuse to write a curator's answer into a journey that was started afresh
   * while the curator thought: what it answered was about the journey cleared,
   * and writing it would bring that journey back in pieces.
   */
  private stillCurrent(generation: number): void {
    if (this.repo.generation !== generation) throw new Error('The journey was started afresh meanwhile, so that answer was not kept.')
  }

  // ── the week ──────────────────────────────────────────────────────────

  /**
   * This week's record — generating the three directions if the week is new.
   * Before generating, the previous weeks are closed (continuity) and any
   * unread feedback is read (taste), so the new options see both. Either of
   * those failing never blocks the week: they are retried next time.
   */
  ensureWeek(requestedNext?: string): Promise<WeekRecord> {
    const week = this.currentWeek()
    return this.once(`week:${week.key}`, async () => {
      const existing = await this.repo.weeks.get(week.key)
      // A week begun without directions (a path from Threads, a sitting) whose
      // programme never came — the curator failed — has nothing to choose
      // from and nothing to listen to: it gets its directions now, or it would
      // stay empty for good.
      if (existing && !existing.programmeId && existing.optionIds.length && !existing.madeWith) return this.noteMadeWithNow(existing)
      if (existing && (existing.programmeId || existing.optionIds.length)) return existing
      await this.repo.ensureMeta(this.stamp())
      // Last week's directions still on offer are left open now, so the new three know them as paths not taken.
      await this.leaveOpenWhatWeeksLeft()
      // Independent of each other, so side by side: the week waits for the slower one, not the sum.
      await Promise.all([
        this.closeEndedExplorations().catch(() => {}),
        this.interpretPendingFeedback().catch(() => {}),
      ])
      return this.weekJob(week.key, async () => {
        // Looked at again in the queue: a sitting may have given the week its programme meanwhile.
        const now = await this.repo.weeks.get(week.key)
        if (now && (now.programmeId || now.optionIds.length)) return now
        return this.generateWeek(week, requestedNext)
      })
    })
  }

  /**
   * A week offered before its record kept what its three were made with: take
   * the settings as they are now as that, from here on. A change made before
   * this can't be seen, but every change after it can — so "three others" on
   * this week reworks the three for a later change instead of never.
   */
  private async noteMadeWithNow(week: WeekRecord): Promise<WeekRecord> {
    const { nextRequest: _, ...preferences } = await this.repo.preferences()
    return this.updateWeek(week.weekKey, (latest = week) => (latest.madeWith ? latest : { ...latest, madeWith: { preferences, ...(latest.mood?.length ? { mood: latest.mood } : {}) } }))
  }

  /**
   * The week's record without asking the curator for directions — for a path
   * taken from Threads before this week began, which needs a week to sit in
   * but no three directions to choose from (each would be paid for, unread).
   */
  weekWithoutDirections(): Promise<WeekRecord> {
    const week = this.currentWeek()
    return this.once(`week:${week.key}`, async () => {
      const existing = await this.repo.weeks.get(week.key)
      if (existing) return existing
      await this.repo.ensureMeta(this.stamp())
      await Promise.all([
        this.closeEndedExplorations().catch(() => {}),
        this.interpretPendingFeedback().catch(() => {}),
      ])
      const record: WeekRecord = {
        weekKey: week.key, startsOn: week.startsOn, endsOn: week.endsOn, createdAt: this.stamp(),
        optionIds: [], setAsideProgrammeIds: [], promptVersion: '',
      }
      await this.repo.weeks.put(record)
      return record
    })
  }

  /**
   * Three directions. `requestedNext` undefined means "the start of a week":
   * the listener's wish for next week is read, and cleared once it reached
   * the curator. Any string — even '' — is a request made now, and the wish
   * for next week is left for next week.
   */
  private async generateWeek(week: ListeningWeek, requestedNext?: string, alsoOfferedThisWeek: string[] = [], rework?: Rework): Promise<WeekRecord> {
    const generation = this.repo.generation
    const context = await this.contextFor(week, requestedNext)
    // Shaped beforehand (Shape next week): read at the start of the week only. Asked again
    // ("three others", a direction to follow) the listener is going elsewhere, and it is set down.
    const shape = requestedNext === undefined && !rework ? await this.shapeFor(week.key) : undefined
    const shaped = shapeSaysSomething(shape) ? shape : undefined
    // How it should feel becomes the week's mood, as if set on the day: the programme follows it too.
    if (shaped?.mood.length && !context.thisWeek?.length) context.thisWeek = shaped.mood
    const brief = shaped ? shapedBrief(shaped) : undefined
    const res = await this.curator.call<ThemesResponse>('themes', {
      today: this.today(),
      week: { key: week.key, label: week.label },
      context,
      alsoOfferedThisWeek,
      ...(rework ? { rework } : {}),
      ...(brief && (brief.sketches.length || brief.where !== 'either') ? { shaped: brief } : {}),
    })
    this.stillCurrent(generation)
    // A wish for next week is read once, at the start of a week. Clear it only
    // after it reached the curator — and only the wish that did: one written in
    // the Notebook while the curator thought was never sent, so it stays.
    const prefs = await this.repo.preferences()
    if (requestedNext === undefined && prefs.nextRequest && prefs.nextRequest.trim() === (context.requestedNext ?? '')) {
      await this.repo.savePreferences({ ...prefs, nextRequest: '' })
    }
    const options: ProgrammeOption[] = res.options.map((o, i) => ({
      id: newId('opt'),
      weekKey: week.key,
      position: (i + 1) as 1 | 2 | 3,
      mood: o.mood,
      title: o.title,
      pitch: o.pitch,
      character: o.character,
      why: o.why,
      angle: o.angle,
      returning: o.returning,
      form: o.form && o.form !== 'theme' ? o.form : undefined,
      ...(o.shapedFrom ? { shaped: { title: o.shapedFrom, ...(brief?.sketches.find((s) => s.title === o.shapedFrom)?.nudge ? { nudge: brief.sketches.find((s) => s.title === o.shapedFrom)!.nudge } : {}) } } : {}),
      status: 'offered',
    }))
    // What these three were made with, exactly as the curator was told it — so a
    // later "three others" can tell a change of settings from a wish to go elsewhere.
    const madeWith = { preferences: context.preferences, ...(context.thisWeek ? { mood: context.thisWeek } : {}) }
    // A week already stored (one begun without directions, or asked again) keeps
    // what it holds — its mood, its programme, what was set aside — and gains
    // only the new directions; callers that replace more say so themselves.
    await this.repo.options.putMany(options)
    // Shaped: said once on the week (how many from sketches, the slot left to the curator), and its feel kept as the week's mood.
    // Only sketches make a direction "yours": a shape that only set the mood leaves the three unmarked.
    const shapedNote = brief?.sketches.length ? { shaped: { sketches: options.filter((o) => o.shaped).length, leftToCurator: shaped!.leftToCurator } } : {}
    const shapedMood = shaped?.mood.length ? { mood: shaped.mood } : {}
    // New directions drop the old note: three others written from nothing shaped are not "shaped by you" (a rework carries it, below).
    return this.updateWeek(week.key, (stored) => (stored ? { ...stored, ...(stored.mood?.length ? {} : shapedMood), optionIds: options.map((o) => o.id), promptVersion: res.promptVersion, madeWith, shaped: undefined, ...shapedNote } : {
      weekKey: week.key,
      startsOn: week.startsOn,
      endsOn: week.endsOn,
      createdAt: this.stamp(),
      optionIds: options.map((o) => o.id),
      setAsideProgrammeIds: [],
      promptVersion: res.promptVersion,
      madeWith,
      ...shapedMood,
      ...shapedNote,
    }))
  }

  // ── Shape next week ─────────────────────────────────────────────────────

  /** The week "next week" means: the one after the current listening week. */
  nextWeek(): ListeningWeek {
    return weekAfter(this.currentWeek())
  }

  /** What the listener has shaped for a week, if anything. */
  async shapeFor(weekKey: WeekKey): Promise<WeekShape | undefined> {
    return (await this.repo.marks.get(shapeKey(weekKey)))?.value as WeekShape | undefined
  }

  private async saveShape(shape: WeekShape): Promise<WeekShape> {
    const next = { ...shape, updatedAt: this.stamp() }
    await this.repo.marks.put({ id: shapeKey(shape.weekKey), at: next.updatedAt, value: next })
    return next
  }

  /** Where to go, how it should feel, which slot is the curator's: said without asking the curator anything. */
  async setShape(patch: Partial<Pick<WeekShape, 'where' | 'mood' | 'leftToCurator'>>): Promise<WeekShape> {
    const key = this.nextWeek().key
    const shape = (await this.shapeFor(key)) ?? emptyShape(key, this.stamp())
    return this.saveShape({ ...shape, ...patch })
  }

  /** Back to nothing shaped: next week is written the usual way. */
  async clearShape(): Promise<void> {
    await this.repo.marks.delete(shapeKey(this.nextWeek().key))
  }

  /**
   * Sketch next week (Haiku): every shaped slot without a sketch — all of them
   * the first time, the one handed back by the curator when the listener takes
   * it on. Sketches already standing are kept and avoided.
   */
  sketchNextWeek(): Promise<WeekShape> {
    const next = this.nextWeek()
    return this.once(`shape:${next.key}:sketch`, async () => {
      const shape = (await this.shapeFor(next.key)) ?? emptyShape(next.key, this.stamp())
      const slots = shapedSlots(shape).filter((m) => !shape.sketches.some((s) => s.mood === m))
      if (!slots.length) return shape
      const res = await this.askSketches(next, shape, { slots })
      const latest = (await this.shapeFor(next.key)) ?? shape
      return this.saveShape({ ...latest, sketches: [...latest.sketches.filter((s) => !slots.includes(s.mood)), ...res.sketches] })
    })
  }

  /**
   * Sketch again the slots drawn before the check-in changed (where, how it
   * should feel, the wish). Not passed over — the listener didn't turn them
   * down, they changed the brief — so a title may come back if it still fits.
   * Nudged sketches stay: the listener moved those themselves.
   */
  resketchStale(): Promise<WeekShape> {
    const next = this.nextWeek()
    return this.once(`shape:${next.key}:sketch`, async () => {
      const shape = (await this.shapeFor(next.key)) ?? emptyShape(next.key, this.stamp())
      const slots = staleSlots(shape, (await this.repo.preferences()).nextRequest)
      if (!slots.length) return shape
      const res = await this.askSketches(next, { ...shape, sketches: shape.sketches.filter((s) => !slots.includes(s.mood)) }, { slots })
      const latest = (await this.shapeFor(next.key)) ?? shape
      return this.saveShape({ ...latest, sketches: [...latest.sketches.filter((s) => !slots.includes(s.mood)), ...res.sketches] })
    })
  }

  /** Another sketch for one slot: the one there is passed over, never offered again for this week. */
  swapSketch(mood: Sketch['mood']): Promise<WeekShape> {
    const next = this.nextWeek()
    return this.once(`shape:${next.key}:${mood}`, async () => {
      const shape = (await this.shapeFor(next.key)) ?? emptyShape(next.key, this.stamp())
      const gone = shape.sketches.find((s) => s.mood === mood)
      const passed = gone ? [...shape.passed, gone.title] : shape.passed
      const res = await this.askSketches(next, { ...shape, passed }, { slots: [mood] })
      const latest = (await this.shapeFor(next.key)) ?? shape
      return this.saveShape({ ...latest, passed, sketches: [...latest.sketches.filter((s) => s.mood !== mood), ...res.sketches] })
    })
  }

  /** One sketch moved the way the listener says ("less Germanic"): redrafted, and the words kept for the day. */
  nudgeSketch(mood: Sketch['mood'], words: string): Promise<WeekShape> {
    const next = this.nextWeek()
    const w = words.trim()
    return this.once(`shape:${next.key}:${mood}`, async () => {
      const shape = (await this.shapeFor(next.key)) ?? emptyShape(next.key, this.stamp())
      const sketch = shape.sketches.find((s) => s.mood === mood)
      if (!sketch || !w) return shape
      const res = await this.askSketches(next, shape, { nudge: { sketch, words: w } })
      const latest = (await this.shapeFor(next.key)) ?? shape
      // Where it grew from doesn't change because it was moved: kept when the redraft leaves it out.
      const moved = res.sketches[0] ? { ...res.sketches[0], from: res.sketches[0].from || sketch.from, nudge: w } : sketch
      return this.saveShape({ ...latest, sketches: [...latest.sketches.filter((s) => s.mood !== mood), moved] })
    })
  }

  private async askSketches(next: ListeningWeek, shape: WeekShape, ask: { slots?: Sketch['mood'][]; nudge?: { sketch: Sketch; words: string } }): Promise<{ sketches: Sketch[] }> {
    const generation = this.repo.generation
    // A sketch is a line, not a programme: the curator gets what decides a direction (taste, threads,
    // open paths and questions, recent weeks, concerts, the wish), not the work-by-work history — a
    // fraction of the tokens. The full context is still sent when the week's three are written.
    const { recentListening: _l, alreadyProgrammed: _p, alreadyKnown: _k, secondHearings: _s, stillWaiting: _w, lovedBefore: _b, ...context } = await this.contextFor(next, undefined)
    const basis = shapeBasis(shape.where, shape.mood, context.requestedNext)
    // Every title passed over, and the sketches standing in the other slots: a new one is something else.
    const others = shape.sketches.filter((s) => s.mood !== (ask.nudge?.sketch.mood ?? '') && !(ask.slots ?? []).includes(s.mood)).map((s) => s.title)
    const res = await this.curator.call<SketchResponse>('sketch', {
      today: this.today(),
      week: { key: next.key, label: next.label },
      context,
      where: shape.where,
      mood: shape.mood,
      avoid: [...shape.passed, ...others],
      ...(ask.nudge ? { nudge: { sketch: { mood: ask.nudge.sketch.mood, title: ask.nudge.sketch.title, line: ask.nudge.sketch.line }, words: ask.nudge.words } } : { slots: ask.slots ?? [] }),
    })
    this.stillCurrent(generation)
    return { sketches: res.sketches.map((k) => ({ ...k, basis })) }
  }

  /** "This week, differently": set this week's mood. Read by every curator job about the week from now on. */
  async setWeekMood(mood: WeekMood[]): Promise<WeekRecord> {
    const key = this.currentWeek().key
    // Read and written as one step against the other writers of the week's
    // record (see `updateWeek`), so a choice landing at the same moment neither
    // loses this mood nor has its programme undone by it.
    return this.updateWeek(key, (week) => {
      if (!week) throw new NotFound(`week ${key} not found`)
      return { ...week, mood: mood.length ? mood : undefined }
    })
  }

  /**
   * Read the week's record as it is now and write it back changed, as one step:
   * every such read-and-write of one week waits for the one before, so two that
   * land together (a mood chip and a choice finishing) can't each write back a
   * copy missing the other's change. Short — no curator call is ever made in
   * here; the minute-long jobs use `weekJob`, and only their final write comes here.
   */
  private updateWeek(key: WeekKey, change: (week: WeekRecord | undefined) => WeekRecord): Promise<WeekRecord> {
    return this.serial(`week-record:${key}`, async () => {
      const record = change(await this.repo.weeks.get(key))
      await this.repo.weeks.put(record)
      return record
    })
  }

  /**
   * Ask for three others, optionally saying what you're in the mood for. Only
   * before choosing — afterwards it's "change direction".
   *
   * What it means depends on what moved since the three were offered. Nothing:
   * none of them appeal, so three that differ clearly, and the three set aside
   * stay as open paths, not rejections. A setting, or the week's tuning: the
   * listener is adjusting, not leaving — the same three come back reworked for
   * it, each keeping its ground (its theme, its thread, its route in), and the
   * earlier versions are kept as offered but not as open paths, since their
   * reworked selves are on the page.
   */
  offerOtherDirections(request?: string): Promise<WeekRecord> {
    const lw = this.currentWeek()
    return this.once(`week:${lw.key}:again`, () => this.weekJob(lw.key, async () => {
      const week = await this.repo.weeks.require(lw.key)
      if (week.programmeId) throw new Error('This week already has a programme — change direction instead.')
      const current = await this.repo.options.many(week.optionIds)
      const changed = directionChanges(week.madeWith, await this.repo.preferences(), week.mood)
      const rework: Rework | undefined = changed.length && current.length ? {
        changed,
        directions: current.map((o) => ({ mood: o.mood, title: o.title, pitch: o.pitch, angle: o.angle, form: o.form ?? 'theme', returningThemeId: o.returning?.themeId ?? '' })),
      } : undefined
      const fresh = rework
        ? await this.generateWeek(lw, request ?? '', [], rework)
        : await this.generateWeek(lw, request ?? '', current.map((o) => o.title))
      // A rework is the same three made for new settings: one written from the listener's sketch still is.
      if (rework && week.shaped) {
        const reworked = await this.repo.options.many(fresh.optionIds)
        await this.repo.options.putMany(reworked.map((o) => {
          const was = current.find((c) => c.mood === o.mood)?.shaped
          return was ? { ...o, shaped: was } : o
        }))
        fresh.shaped = week.shaped
      }
      // Only now that the curator has answered do the three before stop being on
      // offer — read again, as they are now, so a failed call leaves them offered.
      const before = await this.repo.options.many(week.optionIds)
      await this.repo.options.putMany(before.filter((o) => o.status === 'offered').map((o) => ({ ...o, status: rework ? 'reworked' as const : 'open' as const })))
      // The week as it is now, not as it was a minute ago: a mood set meanwhile stays.
      return this.updateWeek(lw.key, (latest = fresh) => ({
        ...latest, optionIds: fresh.optionIds, promptVersion: fresh.promptVersion, createdAt: week.createdAt,
        earlierOptionIds: [...(week.earlierOptionIds ?? []), ...week.optionIds], shaped: fresh.shaped,
      }))
    }))
  }

  /**
   * Three new directions after a week's programme has been chosen — for a
   * listener who has run out of music and wants to go somewhere else. The
   * programme they have stays the week's programme until they take one of
   * the new directions (which sets it aside, as a change of direction does).
   * Directions offered before stay as open paths.
   */
  moreDirections(request?: string): Promise<WeekRecord> {
    const lw = this.currentWeek()
    return this.once(`week:${lw.key}:more`, () => this.weekJob(lw.key, async () => {
      const week = await this.repo.weeks.require(lw.key)
      const seen = (await this.repo.options.many([...(week.earlierOptionIds ?? []), ...week.optionIds])).map((o) => o.title)
      const fresh = await this.generateWeek(lw, request ?? '', seen)
      // Directions still on offer become open paths once the new ones exist, read as they are now.
      const current = await this.repo.options.many(week.optionIds)
      await this.repo.options.putMany(current.filter((o) => o.status === 'offered').map((o) => ({ ...o, status: 'open' as const })))
      // The week as it is now — its programme, mood and set-aside list — gaining only the new directions.
      return this.updateWeek(lw.key, (latest = week) => ({
        ...latest,
        optionIds: fresh.optionIds,
        earlierOptionIds: [...(week.earlierOptionIds ?? []), ...week.optionIds],
        promptVersion: fresh.promptVersion,
      }))
    }))
  }

  /**
   * "More of this theme": the listener has heard the week's programme and
   * wants more on the same thread. A companion programme, its own snapshot,
   * continuing the same exploration — the curator is told everything the
   * thread has covered, this week included, so nothing comes back. It counts
   * towards the thread like the week's programme does.
   */
  extendProgramme(programmeId: string, wish?: string, size: 'half' | 'full' = 'half'): Promise<Programme> {
    const w = wish?.trim() || undefined
    // Keyed by the wish and the size too: a second tap shares the call, a different ask is its own.
    return this.once(`extend:${programmeId}:${size}:${w ?? ''}`, () => this.companion_(programmeId, { extension: { wish: w, ...(size === 'full' ? { size } : {}) } }))
  }

  /**
   * "A sitting for tonight": one evening's music, asked for on the day in the
   * listener's words, for an hour or two. With a programme this week it is an
   * evening of its own by default (`own`): in the week's timeline, outside its
   * thread (domain/evenings.ts); made beside the theme, it joins the thread like
   * "More of this theme" — nothing it covered comes back. Without a programme
   * it becomes the week's programme and begins its thread. Either way it is
   * recorded where the rest of the listening is.
   */
  sitting(request: string, length: 1 | 2 | SittingMinutes, own = false, more: { shape?: SittingShape; chosen?: { title: string; line: string }; offRecord?: boolean } = {}): Promise<Programme> {
    const lw = this.currentWeek()
    // An hour or two, as sittings were first asked for; otherwise minutes (December 2026).
    const minutes: SittingMinutes = length === 1 ? 60 : length === 2 ? 120 : length
    // Said either way, so a sitting made beside the theme is never mistaken for one from before the choice existed.
    // Off the record is always an evening of its own: the week's thread would carry it to the curator (domain/offRecord.ts).
    if (more.offRecord) own = true
    const sitting: Sitting = strip({ request: request.trim(), hours: hoursOf(minutes), minutes, shape: more.shape && more.shape !== 'free' ? more.shape : undefined, chosen: more.chosen, own, offRecord: more.offRecord || undefined })
    // Keyed by what was asked: a double tap shares the call, another evening asked for meanwhile is its own.
    return this.once(`sitting:${lw.key}:${minutes}:${sitting.offRecord ? 'off' : own ? 'own' : 'thread'}:${sitting.shape ?? ''}:${sitting.chosen?.title ?? ''}:${sitting.request}`, async () => {
      // Outside the week's queue: it may be ensureWeek's call, which queues there itself.
      await this.weekWithoutDirections()
      return this.weekJob(lw.key, async () => {
        // Read in the queue: a direction chosen a moment ago is the programme this evening joins.
        const week = await this.repo.weeks.require(lw.key)
        if (week.programmeId) return this.companion_(week.programmeId, { sitting })
        // Without a programme the evening would become the week's, and begin its thread: that can't be off the record.
        if (sitting.offRecord) throw new Error('An evening off the record stands beside this week’s programme: choose this week’s direction first.')
        const now = this.stamp()
        // The evening's own direction, from the listener's words: the curator's title replaces it once written.
        // Not stored here: startProgramme stores it with the programme, so a failed call leaves no orphan "Tonight".
        const option: ProgrammeOption = {
          id: newId('opt'), weekKey: lw.key, position: 1, mood: 'immersive', title: sitting.chosen?.title ?? 'Tonight', pitch: sitting.chosen?.line ?? (sitting.request || 'An evening of music'),
          character: [], why: 'Asked for on the day.', angle: 'one evening, as asked', status: 'offered',
        }
        return this.startProgramme(week, option, sitting, now)
      })
    })
  }

  /**
   * Three evenings pitched for tonight (Haiku), before one is written: a title, a line and a shape
   * each, from the listener's words, the time they have and the shape asked for. Beside this week's
   * theme, the thread is given so nothing it covered comes back; on its own, the theme isn't.
   */
  eveningIdeas(request: string, minutes: SittingMinutes, own: boolean, shape: SittingShape = 'free'): Promise<EveningIdea[]> {
    const lw = this.currentWeek()
    const words = request.trim()
    return this.once(`evenings:${lw.key}:${minutes}:${own ? 'own' : 'thread'}:${shape}:${words}`, async () => {
      const generation = this.repo.generation
      const week = await this.repo.weeks.get(lw.key)
      const root = !own && week?.programmeId ? await this.repo.programmes.get(week.programmeId) : undefined
      const digest = root ? await threadDigest(this.repo, root.themeId, root.weekKey) : undefined
      // A pitch is a line, not a programme: what decides an evening (taste, what they know, their notes), not the work-by-work history.
      const { recentListening: _l, alreadyProgrammed: _p, secondHearings: _s, stillWaiting: _w, lovedBefore: _b, ...context } = await this.contextFor(lw, undefined)
      const res = await this.curator.call<EveningsResponse>('evenings', {
        today: this.today(),
        request: words,
        minutes,
        shape,
        own: !root,
        ...(digest ? { thread: digest } : {}),
        context,
      })
      this.stillCurrent(generation)
      return res.evenings
    })
  }

  /**
   * Starting points for tonight's sitting from the listener's own record (December 2026): the latest
   * work still waiting from an earlier week, a composer they loved in the last fortnight, and a
   * concert they're going to within the week. Each is a label for the chip and the words it adds.
   * Read from their own marks and reactions only, as everything sent to the curator is.
   */
  async sittingStarts(): Promise<{ label: string; words: string }[]> {
    const lw = this.currentWeek()
    const today = this.today()
    const [every, comparisons, weeks, explorations, feedback] = await Promise.all([
      this.repo.programmes.all(), this.repo.comparisons.all(), this.repo.weeks.all(), this.repo.explorations.all(), feedbackOnRecordOf(this.repo),
    ])
    // An evening off the record starts nothing: not a work still waiting, not a composer loved.
    const off = offRecordOf(every).programmes
    const programmes = every.filter((p) => !off.has(p.id))
    const events = await everyListeningOf(this.repo)
    const out: { label: string; words: string }[] = []
    const recordings = new Map((await this.repo.recordings.all()).map((r) => [r.id, r]))
    const waiting = stillWaiting(programmes, events, comparisons, setAsideProgrammes(weeks, explorations, programmes), lw.key, recordings)[0]
    if (waiting) out.push({ label: 'the work still waiting', words: `${waiting.composer}'s ${waiting.work}, still waiting from an earlier week` })
    const since = new Date(Date.parse(`${today}T00:00:00Z`) - 14 * 86_400_000).toISOString()
    const loved = feedback.filter((f) => f.reaction === 'loved' && f.at >= since && (f.target.type === 'work' || f.target.type === 'recording')).sort((a, b) => b.at.localeCompare(a.at))
    for (const f of loved) {
      const workId = f.target.type === 'work' ? f.target.id : (await this.repo.recordings.get(f.target.id))?.workId
      const work = workId ? await this.repo.works.get(workId) : undefined
      const composer = work ? (await this.repo.artists.get(work.composerId))?.name : undefined
      if (!composer) continue
      out.push({ label: `more ${composer}`, words: `more ${composer}, after the one I loved` })
      break
    }
    const soon = (await this.goings()).find((g) => !g.concertId && g.event.date >= today && daysBetween(today, g.event.date) <= PREPARE_DAYS)
    if (soon) out.push({ label: `before the concert ${whenWords(soon.event.date, today, soon.event.time)}`, words: `something to hear before ${soon.event.title} ${whenWords(soon.event.date, today, soon.event.time)}` })
    return out
  }

  /** A programme beside an existing one, on its thread: "More of this theme", or a sitting for tonight. */
  private async companion_(programmeId: string, ask: { extension?: { wish?: string; size?: 'full' }; sitting?: Sitting }): Promise<Programme> {
    const generation = this.repo.generation
    const base = await this.repo.programmes.require(programmeId)
    const root = base.extends ? await this.repo.programmes.require(base.extends) : base
    const option = await this.repo.options.require(root.optionId)
    const exploration = await this.repo.explorations.require(root.explorationId)
    const lw = weekFromKey(root.weekKey)
    // A sitting asked for on its own terms is given neither the week's direction nor its thread: the listener's words decide.
    const own = Boolean(ask.sitting?.own)
    const digest = own ? undefined : await threadDigest(this.repo, root.themeId, root.weekKey)
    const context = await this.contextFor(lw, undefined)
    const now = this.stamp()
    const res = await this.curator.call<ProgrammeResponse>('programme', {
      today: this.today(),
      week: { key: lw.key, label: lw.label },
      option: own && ask.sitting
        ? { title: ask.sitting.chosen?.title ?? 'Tonight', pitch: ask.sitting.chosen?.line ?? (ask.sitting.request || 'An evening of music'), angle: 'one evening, as asked', mood: 'immersive', character: [], why: 'Asked for on the day.' }
        : { title: option.title, pitch: option.pitch, angle: option.angle, mood: option.mood, character: option.character, why: option.why, form: option.form },
      ...(ask.extension ? { extension: { of: root.title, dek: root.dek, wish: ask.extension.wish, ...(ask.extension.size ? { size: ask.extension.size } : {}) } } : {}),
      ...(ask.sitting ? { sitting: ask.sitting } : {}),
      ...(digest ? { thread: { ...digest, stage: exploration.stage } } : {}),
      preferences: context.preferences,
      alreadyProgrammed: context.alreadyProgrammed,
      alreadyKnown: context.alreadyKnown,
      taste: context.taste,
      questions: context.questions,
      listenerNotes: context.listenerNotes,
      recentListening: context.recentListening,
      thisWeek: context.thisWeek,
    })
    this.stillCurrent(generation)
    const ingested = await ingestProgramme(this.repo, {
      weekKey: root.weekKey,
      optionId: root.optionId,
      themeId: root.themeId,
      explorationId: root.explorationId,
      stage: exploration.stage,
      extendsId: root.id,
      curated: res.programme,
      promptVersion: res.promptVersion,
      model: res.model,
      now,
    })
    const programme = forSitting(ingested.programme, ask.sitting)
    await this.repo.comparisons.putMany(ingested.comparisons)
    await this.repo.addProgramme(programme)
    // An evening of its own stays out of the thread: in the week's timeline, not in what the thread covered.
    if (own) return programme
    // Read again: while the curator wrote, another companion may have joined the
    // thread, or a change of direction set it aside — both are kept.
    const latest = (await this.repo.explorations.get(root.explorationId)) ?? exploration
    await this.repo.explorations.put({ ...latest, extraProgrammeIds: [...(latest.extraProgrammeIds ?? []), programme.id] })
    return programme
  }

  /**
   * Put an evening of its own off the record, or back on it (domain/offRecord.ts). Off, it leaves
   * the week's thread if it had joined it; back on, what was said of it is read into the taste then.
   * What the curator already read while it was on the record stays read.
   */
  async setOffRecord(programmeId: string, off: boolean): Promise<void> {
    const p = await this.repo.programmes.require(programmeId)
    if (!p.sitting || !p.extends || Boolean(p.sitting.offRecord) === off) return
    if (off) {
      const ex = await this.repo.explorations.get(p.explorationId)
      if (ex?.extraProgrammeIds?.includes(p.id)) await this.repo.explorations.put({ ...ex, extraProgrammeIds: ex.extraProgrammeIds.filter((id) => id !== p.id) })
    }
    await this.repo.programmes.put({ ...p, sitting: strip({ ...p.sitting, own: off ? true : p.sitting.own, offRecord: off || undefined }) })
  }

  /**
   * An evening off the record, moved into the other room (curation/moveEvening.ts; the side room, item 32):
   * taken out of this room whole and written into `to` on the record, as an evening of its own in its week.
   * Where `to` has no programme that week yet, the evening becomes it, and begins that room's first thread —
   * as an evening asked for there would. What was said of it is read there afresh, into that room's taste.
   */
  async moveEvening(programmeId: string, to: Journey): Promise<Programme> {
    const p = await this.repo.programmes.require(programmeId)
    if (!p.sitting?.offRecord) throw new Error('Only an evening off the record moves to the other room: what the curator has read of it here can’t be taken back.')
    const bundle = await bundleOf(this.repo, programmeId)
    const moved = await to.adoptEvening(bundle)
    await removeEvening(this.repo, bundle)
    return moved
  }

  /**
   * Take an evening away for good: one asked for beside a week (a sitting), never the week's own
   * programme. Its works, recordings, listening and words go with it, except what another programme
   * also holds (curation/moveEvening.ts). What the curator already read of an evening on the record
   * stays read; an evening off the record leaves nothing behind.
   */
  async removeSitting(programmeId: string): Promise<void> {
    const p = await this.repo.programmes.require(programmeId)
    if (!p.sitting || !p.extends) throw new Error('Only an evening asked for beside a week can be removed; the week’s programme stays in the journal.')
    const ex = await this.repo.explorations.get(p.explorationId)
    if (ex?.extraProgrammeIds?.includes(p.id)) await this.repo.explorations.put({ ...ex, extraProgrammeIds: ex.extraProgrammeIds.filter((id) => id !== p.id) })
    await removeEvening(this.repo, await bundleOf(this.repo, programmeId))
  }

  /** `moveEvening`'s arrival: the evening's records written here, joined to this room's week. */
  async adoptEvening(b: EveningBundle): Promise<Programme> {
    const p = b.programme
    const lw = weekFromKey(p.weekKey)
    const now = this.stamp()
    const sitting: Sitting = strip({ ...p.sitting!, own: true, offRecord: undefined })
    // Its week here, made if this room hasn't opened it: the evening keeps the week it was heard in.
    let week = await this.repo.weeks.get(lw.key)
    if (!week) {
      week = { weekKey: lw.key, startsOn: lw.startsOn, endsOn: lw.endsOn, createdAt: now, optionIds: [], setAsideProgrammeIds: [], promptVersion: '' }
      await this.repo.ensureMeta(now)
      await this.repo.weeks.put(week)
    }
    return this.weekJob(lw.key, async () => {
      const current = (await this.repo.weeks.require(lw.key))
      if (current.programmeId) {
        const root = await this.repo.programmes.require(current.programmeId)
        const programme: Programme = { ...p, sitting, extends: root.id, themeId: root.themeId, explorationId: root.explorationId, optionId: root.optionId }
        await writeEvening(this.repo, b, programme)
        return programme
      }
      // The week's programme, and the first of a thread: the records an evening asked for here would make.
      const theme: Theme = { id: newId('theme'), title: p.title, summary: p.dek || p.title, firstIntroduced: lw.key, explorationIds: [], openQuestions: [], adjacentTopics: [], nextDirections: [], updatedAt: now }
      const option: ProgrammeOption = {
        id: newId('opt'), weekKey: lw.key, position: 1, mood: 'immersive', title: p.title, pitch: sitting.request || p.dek || 'An evening of music',
        character: [], why: 'Asked for on the day.', angle: 'one evening, as asked', status: 'chosen',
      }
      const explorationId = newId('exp')
      const { extends: _e, ...rest } = p
      const programme: Programme = { ...rest, sitting, themeId: theme.id, explorationId, optionId: option.id }
      await writeEvening(this.repo, b, programme)
      await this.repo.options.put(option)
      await this.repo.explorations.put({ id: explorationId, themeId: theme.id, weekKey: lw.key, stage: 1, angle: option.angle, programmeId: programme.id })
      await this.repo.themes.put({ ...theme, explorationIds: [explorationId] })
      await this.repo.weeks.put({ ...current, programmeId: programme.id, chosenOptionId: option.id, optionIds: [...current.optionIds, option.id] })
      return programme
    })
  }

  /**
   * Put a sitting with its week's theme, or make it an evening of its own: in or
   * out of the thread (the exploration's `extraProgrammeIds`). What was heard and
   * said of it is untouched — it stays in the listening and the taste either way.
   */
  async placeEvening(programmeId: string, withTheme: boolean): Promise<void> {
    // With the theme means on the record: the thread is read by the curator.
    if (withTheme) await this.setOffRecord(programmeId, false)
    const p = await this.repo.programmes.require(programmeId)
    if (!p.sitting || !p.extends) return
    const ex = await this.repo.explorations.require(p.explorationId)
    const rest = (ex.extraProgrammeIds ?? []).filter((id) => id !== p.id)
    await this.repo.explorations.put({ ...ex, extraProgrammeIds: withTheme ? [...rest, p.id] : rest })
  }

  /**
   * This week's record, for a choice made on it. A page left open across
   * Monday midnight still shows last week's three: said in words, not as a
   * missing record, and the page loads the new week.
   */
  private async weekNow(key: WeekKey): Promise<WeekRecord> {
    const week = await this.repo.weeks.get(key)
    if (!week) throw new Error('A new week has begun since this page opened — here are its directions.')
    return week
  }

  /** Choose one of this week's three directions. */
  choose(optionId: string): Promise<Programme> {
    const key = this.currentWeek().key
    return this.once(`choose:${optionId}`, () => this.weekJob(key, async () => {
      const week = await this.weekNow(key)
      if (week.programmeId) throw new Error('This week already has a programme — change direction instead.')
      const option = await this.repo.options.require(optionId)
      return this.startProgramme(week, option)
    }))
  }

  /**
   * Choose a different direction this week. The programme already made is
   * kept as it was — set aside, not deleted — and only what was actually heard
   * of it counts towards its thread.
   */
  changeDirection(optionId: string): Promise<Programme> {
    const key = this.currentWeek().key
    return this.once(`choose:${optionId}`, () => this.weekJob(key, async () => {
      const week = await this.weekNow(key)
      const option = await this.repo.options.require(optionId)
      // Taken a moment ago by a job ahead in the queue: nothing to change to.
      if (week.chosenOptionId === optionId && week.programmeId) return this.repo.programmes.require(week.programmeId)
      return this.startProgramme(week, option)
    }))
  }

  /** Take a path offered in an earlier week and not chosen then. */
  takeOpenPath(optionId: string): Promise<Programme> {
    return this.changeDirection(optionId)
  }

  private async startProgramme(week: WeekRecord, option: ProgrammeOption, sitting?: Sitting, at?: string): Promise<Programme> {
    const generation = this.repo.generation
    const now = at ?? this.stamp()
    const lw = weekFromKey(week.weekKey)

    const returningTheme = option.returning ? await this.repo.themes.get(option.returning.themeId) : undefined
    const theme: Theme = returningTheme ?? {
      id: newId('theme'),
      title: option.title,
      summary: option.pitch,
      firstIntroduced: week.weekKey,
      explorationIds: [],
      openQuestions: [],
      adjacentTopics: [],
      nextDirections: [],
      updatedAt: now,
    }
    const digest = returningTheme ? await threadDigest(this.repo, returningTheme.id, week.weekKey) : null
    const stage = digest?.nextStage ?? 1
    const context = await this.contextFor(lw, undefined)

    const res = await this.curator.call<ProgrammeResponse>('programme', {
      today: this.today(),
      week: { key: lw.key, label: lw.label },
      option: { title: option.title, pitch: option.pitch, angle: option.angle, mood: option.mood, character: option.character, why: option.why, continuityNote: option.returning?.note, form: option.form },
      thread: digest ? { ...digest, stage } : null,
      preferences: context.preferences,
      alreadyProgrammed: context.alreadyProgrammed,
      alreadyKnown: context.alreadyKnown,
      taste: context.taste,
      questions: context.questions,
      listenerNotes: context.listenerNotes,
      recentListening: context.recentListening,
      // The work id is for matching the answer (below), not for the curator to read.
      secondHearings: context.secondHearings.length ? context.secondHearings.map(({ workId: _w, ...h }) => h) : undefined,
      // A sitting is one evening asked for on its own terms: works left from earlier weeks are the week's business.
      stillWaiting: !sitting && context.stillWaiting.length ? context.stillWaiting : undefined,
      thisWeek: context.thisWeek,
      ...(sitting ? { sitting } : {}),
    })
    this.stillCurrent(generation)

    // Nothing is written until the curator has answered: a failed call leaves
    // the week exactly as it was.
    const explorationId = newId('exp')
    const ingested = await ingestProgramme(this.repo, {
      weekKey: week.weekKey,
      optionId: option.id,
      themeId: theme.id,
      explorationId,
      stage,
      curated: res.programme,
      promptVersion: res.promptVersion,
      model: res.model,
      now,
    })
    const { comparisons } = ingested
    const programme = forSitting(ingested.programme, sitting)
    // A thread begun by a sitting is named by the evening the curator wrote, not by "Tonight".
    if (sitting && !returningTheme) Object.assign(theme, { title: programme.title, summary: programme.dek || theme.summary })
    const exploration: ThemeExploration = { id: explorationId, themeId: theme.id, weekKey: week.weekKey, stage, angle: option.angle, programmeId: programme.id }

    // The week as it is now, not as it was before the curator's minute: a
    // sitting, or another choice, may have given it a programme meanwhile, and
    // that is the one this replaces. (A mood set meanwhile stays too.)
    const current = (await this.repo.weeks.get(week.weekKey)) ?? week

    // Set aside the programme being replaced, if any.
    let setAsideProgrammeIds = current.setAsideProgrammeIds
    if (current.programmeId) {
      const previous = await this.repo.programmes.get(current.programmeId)
      if (previous) {
        const ex = await this.repo.explorations.get(previous.explorationId)
        if (ex) await this.repo.explorations.put({ ...ex, setAside: true })
        const prevOption = await this.repo.options.get(previous.optionId)
        if (prevOption) await this.repo.options.put({ ...prevOption, status: 'set-aside' })
      }
      setAsideProgrammeIds = [...setAsideProgrammeIds, current.programmeId]
    }

    await this.repo.comparisons.putMany(comparisons)
    await this.repo.addProgramme(programme)
    await this.repo.explorations.put(exploration)
    // A second hearing offered in this programme isn't offered again. Matched by
    // the work, not the curator's spelling: taken up as "Symphony No. 4, Op. 29
    // “The Inextinguishable”" it is still the "Symphony No. 4" offered, and with
    // no mark it came back as a second hearing every week.
    for (const i of programme.sections.flatMap((s) => s.items)) {
      const offered = context.secondHearings.some((h) => h.workId === i.workId
        || sameWork({ composer: h.composer, title: h.work }, { composer: i.proposed.composer, title: i.proposed.work, catalogue: i.proposed.catalogue }))
      if (offered) await this.repo.marks.put({ id: `again:${i.workId}`, at: now })
    }
    // A returning thread as it is now, not as it was before the curator's
    // minute: a visit closing meanwhile rewrote its open questions and next
    // directions, and writing the old copy back undid them.
    const themeNow = returningTheme ? ((await this.repo.themes.get(theme.id)) ?? theme) : theme
    await this.repo.themes.put({ ...themeNow, explorationIds: [...themeNow.explorationIds, explorationId], updatedAt: now })

    const fromThisWeek = option.weekKey === week.weekKey
    await this.repo.options.put({
      ...option,
      // A week begun by a sitting is listed under the evening the curator wrote, not "Tonight".
      ...(sitting ? { title: programme.title } : {}),
      status: fromThisWeek ? 'chosen' : 'taken-later',
      takenInWeek: fromThisWeek ? undefined : week.weekKey,
    })
    for (const id of current.optionIds) {
      if (id === option.id) continue
      const o = await this.repo.options.get(id)
      if (o && o.status === 'offered') await this.repo.options.put({ ...o, status: 'open' })
    }
    // The same direction offered again in other weeks and left open there is taken with it (21 December 2026),
    // so no copy of it comes back as a path to take.
    const key = pathKey(option.title)
    for (const o of await this.repo.options.all()) {
      if (o.id !== option.id && o.status === 'open' && pathKey(o.title) === key) await this.repo.options.put({ ...o, status: 'taken-later', takenInWeek: week.weekKey })
    }
    // Read once more for the write itself: a mood set during the writes above stays.
    await this.updateWeek(week.weekKey, (latest = current) => ({ ...latest, setAsideProgrammeIds, chosenOptionId: option.id, chosenAt: now, programmeId: programme.id }))
    return programme
  }

  // ── continuity ────────────────────────────────────────────────────────

  /** Close every exploration whose week has ended, so its thread knows how it landed. */
  async closeEndedExplorations(): Promise<number> {
    const current = this.currentWeek().key
    // A visit set aside (a direction changed away from) is closed too once something of it was heard or skipped:
    // otherwise a thread whose only visit was set aside part-way never learnt how it landed (26 October 2026).
    const events = await this.repo.events.all()
    const comparisons = await this.repo.comparisons.all()
    const standIns = standInsOf(comparisons)
    const begun = async (e: ThemeExploration) => (await this.repo.programmes.many([e.programmeId, ...(e.extraProgrammeIds ?? [])]))
      .some((p) => p.sections.flatMap((s) => s.items).some((i) => listeningState(events, heardAs(i, p.id, standIns)) !== 'not-started'))
    const candidates = (await this.repo.explorations.all()).filter((e) => e.weekKey < current && !e.closedAt)
    const open = (await Promise.all(candidates.map(async (e) => (!e.setAside || await begun(e) ? e : null)))).filter((e): e is ThemeExploration => e !== null)
    // Threads side by side, but one thread's visits in order, oldest first:
    // each closing rewrites the thread's open questions and next directions,
    // so the latest visit must have the last word — and each sees the one
    // before it closed. One failing doesn't stop the others; it is retried next time.
    const byTheme = new Map<string, ThemeExploration[]>()
    // Within a week, a visit set aside closes before the one that replaced it, so the one kept has the last word.
    const order = (a: ThemeExploration, b: ThemeExploration) => a.weekKey.localeCompare(b.weekKey) || Number(!a.setAside) - Number(!b.setAside)
    for (const ex of [...open].sort(order)) byTheme.set(ex.themeId, [...(byTheme.get(ex.themeId) ?? []), ex])
    const counts = await Promise.all([...byTheme.values()].map(async (visits) => {
      let closed = 0
      for (const ex of visits) {
        try {
          await this.once(`close:${ex.id}`, () => this.closeExploration(ex, current))
          closed++
        } catch {
          // Left open, retried next time; the visits after it still close.
        }
      }
      return closed
    }))
    return counts.reduce((a, b) => a + b, 0)
  }

  private async closeExploration(ex: ThemeExploration, current: WeekKey): Promise<void> {
    const generation = this.repo.generation
    const theme = await this.repo.themes.require(ex.themeId)
    const programme = await this.repo.programmes.require(ex.programmeId)
    // "More of this theme" belongs to the same week of the thread: its listening counts too.
    const extras = (await this.repo.programmes.many(ex.extraProgrammeIds ?? [])).filter(Boolean)
    const digest = await threadDigest(this.repo, theme.id, current)
    // The listener's own listening only: nothing from Spotify goes to the curator (curation/ownListening.ts).
    const events = await ownListeningOf(this.repo)
    const feedback = await feedbackOnRecordOf(this.repo)
    // A work heard through a stand-in was heard: its listening and reactions are filed under the stand-in.
    const comparisons = await this.repo.comparisons.all()
    const standIns = standInsOf(comparisons)
    const players = standInPlayersOf(comparisons)
    const { language } = await this.repo.preferences()
    const whyOf = (ids: string[], workId: string) => { const why = skipReason(events, feedback, ids, workId); return why ? { skipReason: skipWords(why) } : {} }
    const res = await this.curator.call<ContinuityResponse>('continuity', {
      language,
      thread: digest,
      exploration: { weekKey: ex.weekKey, stage: ex.stage, angle: ex.angle, ...(ex.setAside ? { setAside: true } : {}) },
      programme: {
        title: programme.title,
        items: [programme, ...extras].flatMap((x) => x.sections.flatMap((s) => s.items).map((i) => ({ i, x, ids: heardAs(i, x.id, standIns) }))).map(({ i, x, ids }) => ({
          composer: i.proposed.composer,
          work: i.proposed.work,
          // Credited to who played: heard through a stand-in, the stand-in's performers.
          recording: creditLine(playedProposed(i, x.id, players, events, feedback)),
          state: listeningState(events, ids),
          ...feedbackOnAny(feedback, ids),
          // "I knew it already" is said of the work, not the recording: without it a work passed over for that reason
          // read as one not yet reached, and the closing note said it was "still waiting for you" (26 October 2026).
          ...(latestFeedback(feedback, i.workId).known ? { knewIt: true } : {}),
          ...whyOf(ids, i.workId),
        })),
        programmeFeedback: latestFeedback(feedback, programme.id),
      },
    })
    this.stillCurrent(generation)
    const now = this.stamp()
    // Read again: the thread may have changed while the curator thought (a visit begun, a title written).
    const latest = (await this.repo.themes.get(ex.themeId)) ?? theme
    await this.repo.themes.put({
      ...latest,
      reaction: res.reaction || latest.reaction,
      openQuestions: res.openQuestions,
      adjacentTopics: res.adjacentTopics,
      nextDirections: res.nextDirections,
      updatedAt: now,
    })
    const exNow = (await this.repo.explorations.get(ex.id)) ?? ex
    await this.repo.explorations.put({ ...exNow, closedAt: now, closingNote: res.closingNote })
  }

  // ── taste ─────────────────────────────────────────────────────────────

  private tasteTimer: ReturnType<typeof setTimeout> | undefined

  /**
   * Feedback is read into taste in batches, not per save: each reading resends
   * the taste profile, so five saves in a sitting were five requests. This waits
   * until no feedback has been given for `quietMs` (default three minutes), then
   * reads everything pending in one request. Feedback left when the page closes
   * is read on the next open (services), at the start of a week (ensureWeek),
   * or at once from the Notebook.
   */
  scheduleTasteReading(onDone?: () => void, quietMs = 180_000): void {
    clearTimeout(this.tasteTimer)
    this.tasteTimer = setTimeout(() => {
      this.tasteTimer = undefined
      this.interpretPendingFeedback().then((n) => { if (n) onDone?.() }).catch(() => {})
    }, quietMs)
  }

  /**
   * Read any feedback not yet read into the taste profile, in one request.
   * A profile grown past TASTE_TIDY_ABOVE is also merged down in the same
   * request ("tidy"); `tidy` asks for that alone, with nothing new to read.
   */
  interpretPendingFeedback({ tidy = false }: { tidy?: boolean } = {}): Promise<number> {
    return this.once('taste', async () => {
      const generation = this.repo.generation
      // Nothing said of an evening off the record is read: left unread, it is read once that evening is put back on it.
      const feedback = await feedbackOnRecordOf(this.repo)
      const events = await ownListeningOf(this.repo)
      const recordings = await this.repo.recordings.all()
      const idsOf = (workId: string) => recordings.filter((r) => r.workId === workId).map((r) => r.id)
      const skipped = (f: Feedback) => f.target.type === 'work' && listeningState(events.filter((e) => e.at <= f.at), idsOf(f.target.id)) === 'skipped'
      // A reason since changed or taken back, or whose skip was undone, was never the listener's last word: read as nothing.
      const stale = (f: Feedback) => Boolean(f.skip) && skipReason(events, feedback, idsOf(f.target.id), f.target.id) !== f.skip
      const unread = pendingFeedback(feedback)
      const withdrawn = unread.filter(stale)
      if (withdrawn.length) await this.repo.feedback.putMany(withdrawn.map((f) => ({ ...f, interpretedAt: this.stamp() })))
      const pending = unread.filter((f) => !stale(f))
      const profile = await this.repo.taste()
      const long = profile.observations.filter((o) => !o.supersededBy).length > TASTE_TIDY_ABOVE
      if (pending.length === 0 && !(tidy && long)) return 0
      const describe = await this.describer()
      const { language } = await this.repo.preferences()
      const res = await this.curator.call<TasteResponse>('taste', {
        language,
        profile: {
          observations: profile.observations.filter((o) => !o.supersededBy).map(({ id, facet, subject, statement, stance, confidence }) => ({ id, facet, subject, statement, stance, confidence })),
          questions: profile.questions,
        },
        listenerNotes: profile.notesToCurator,
        tidy: long,
        feedback: pending.map((f) => ({ id: f.id, at: f.at, about: describe(f.target.type, f.target.id), reaction: f.reaction, more: f.more, note: f.note, ...(skipped(f) ? { skipped: true, ...(f.skip && f.skip !== 'none' ? { skipReason: skipWords(f.skip) } : {}) } : {}) })),
      })
      this.stillCurrent(generation)
      const now = this.stamp()
      // Every skip that came with no words, read before or now: the work it was of, and why.
      const skips = new Map(feedback.filter((f) => !f.note && skipped(f)).map((f) => [f.id, { workId: f.target.id, why: f.skip ?? f.reaction ?? f.more ?? '' }]))
      // The profile as it is now: a note to the curator saved in the Notebook while it answered stays.
      await this.repo.saveTaste(applyTasteUpdate(await this.repo.taste(), temperSkips(profile, res, skips), now))
      // Each record as it is now, marked read and nothing else: the copies read
      // before the call are stale (the stand-in repair may have moved one
      // meanwhile), and writing them back would undo that.
      const latest = await this.repo.feedback.many(pending.map((f) => f.id))
      await this.repo.feedback.putMany(latest.map((f) => ({ ...f, interpretedAt: now })))
      return pending.length
    })
  }

  /** Words for what a piece of feedback is about, for the taste reader. */
  private async describer(): Promise<(type: FeedbackTargetType, id: string) => string> {
    const programmes = await this.repo.programmes.all()
    const themes = new Map((await this.repo.themes.all()).map((t) => [t.id, t.title]))
    const items = programmes.flatMap((p) => p.sections.flatMap((s) => s.items))
    const comparisons = await this.repo.comparisons.all()
    const perspectives = comparisons.flatMap((c) => c.perspectives)
    const concerts = await this.repo.concerts.all()
    const observations = new Map((await this.repo.taste()).observations.map((o) => [o.id, o.statement]))
    return (type, id) => {
      if (type === 'theme') return `the theme "${themes.get(id) ?? id}"`
      if (type === 'observation') return `your own observation ${id}: "${observations.get(id) ?? ''}" — which the listener says isn't quite right`
      if (type === 'concert') {
        const c = concerts.find((x) => x.id === id)
        return c ? `a concert heard live at ${c.venue} on ${c.date}: ${c.works.map((w) => `${w.composer} — ${w.title}`).join('; ')}` : 'a concert heard live'
      }
      if (type === 'programme') return `the programme "${programmes.find((p) => p.id === id)?.title ?? id}"`
      if (type === 'work') {
        const i = items.find((x) => x.workId === id)
        return i ? `the work ${i.proposed.composer} — ${i.proposed.work}` : id
      }
      const i = items.find((x) => x.recordingId === id)
      const p = i?.proposed ?? perspectives.find((x) => x.recordingId === id)?.proposed
      if (!p) return id
      const what = `${p.composer} — ${p.work}, ${creditLine(p)}`
      return type === 'interpretation' ? `the interpretation in ${what}` : `the recording ${what}`
    }
  }

  // ── listening and feedback ────────────────────────────────────────────

  async markListening(item: Pick<ProgrammeItem, 'recordingId' | 'workId'>, kind: ListeningKind, programmeId?: string, source: ListeningEvent['source'] = 'manual'): Promise<ListeningEvent> {
    const e: ListeningEvent = { id: newId('ev'), at: this.stamp(), kind, recordingId: item.recordingId, workId: item.workId, programmeId, source }
    await this.repo.events.put(e)
    // Heard through: where it was left is no longer a place to resume (app/place.ts). Skipped: set aside, so a
    // work Spotify still holds paused is no longer shown as paused; anything else takes it back.
    const ids = (await this.repo.recordings.get(item.recordingId))?.spotify?.trackIds
    if (ids?.length) {
      if (kind === 'heard') forgetPlaceBefore(ids, Date.parse(e.at))
      if (kind === 'skipped') setAside(ids)
      else takeBack(ids)
    }
    return e
  }

  async giveFeedback(input: { target: { type: FeedbackTargetType; id: string }; programmeId?: string; reaction?: Reaction; more?: WantMore; note?: string }): Promise<Feedback> {
    const note = input.note?.trim() || undefined
    const f: Feedback = {
      id: newId('fb'),
      at: this.stamp(),
      target: input.target,
      programmeId: input.programmeId,
      ...(input.reaction ? { reaction: input.reaction } : {}),
      ...(input.more ? { more: input.more } : {}),
      ...(note ? { note } : {}),
    }
    await this.repo.feedback.put(f)
    return f
  }

  /**
   * What was said about `target`, edited as one (1 January 2027; a note alone since 29 December 2026). A note is
   * mended in place, its day and its reading into taste kept: a correction mends the words. Left empty, it goes. A new reaction or wish is
   * said anew, so the curator reads the change and the latest word wins; `null` takes it back, out of every
   * record, or an older one would show through. Left out, a part stays as it is. A record left with nothing in
   * it goes too. Returns what was said anew, if anything was.
   */
  async reviseFeedback(input: {
    target: { type: FeedbackTargetType; id: string }
    programmeId?: string
    reaction?: Reaction | null
    more?: WantMore | null
    /** Each note changed, by the records that hold it (domain/listening.ts, `notesOn`). */
    notes?: { ids: string[]; note: string }[]
  }): Promise<Feedback | undefined> {
    const words = new Map((input.notes ?? []).flatMap((n) => n.ids.map((id) => [id, n.note.trim()] as const)))
    const kept: Feedback[] = []
    const emptied: string[] = []
    for (const f of await this.repo.feedback.all()) {
      if (f.target.id !== input.target.id) continue
      const next = { ...f }
      if (input.reaction === null) delete next.reaction
      if (input.more === null) delete next.more
      const note = words.get(f.id)
      if (note) next.note = note
      else if (note === '') delete next.note
      if (next.reaction === f.reaction && next.more === f.more && next.note === f.note) continue
      if (says(next) || next.known !== undefined || next.skip) kept.push(next)
      else emptied.push(f.id)
    }
    const anew: Feedback | undefined = input.reaction || input.more
      ? {
          id: newId('fb'), at: this.stamp(), target: input.target, programmeId: input.programmeId,
          ...(input.reaction ? { reaction: input.reaction } : {}), ...(input.more ? { more: input.more } : {}),
        }
      : undefined
    if (kept.length || anew) await this.repo.feedback.putMany(anew ? [...kept, anew] : kept)
    for (const id of emptied) await this.repo.feedback.delete(id)
    return anew
  }

  /**
   * Every sitting made beside a week's programme before evenings of their own
   * existed was filed into the week's thread, however far the evening strayed
   * from it ("Pulse, Voices, Light" under Northern Light). Once per device —
   * and again after a restore, whose marks don't carry this one — each moves out
   * to the week's timeline; "Belongs with this week's theme" puts one back.
   * Returns how many moved.
   */
  /**
   * A thread's closing note written before skips and "knew it already" were
   * told apart from music not yet reached ("The Elgar is still waiting for
   * you", of a work skipped because it was known). Once per device, with the
   * curator: each thread's latest visit closed in the last four weeks with a
   * work skipped or known is closed again, so its note and next directions are
   * rewritten. The mark is set only when every one succeeded.
   */
  async rewriteClosingNotesForSkips(): Promise<number> {
    const done = 'repair:closing-notes-skips'
    if (await this.repo.marks.get(done)) return 0
    const current = this.currentWeek().key
    const events = await ownListeningOf(this.repo)
    const feedback = await feedbackOnRecordOf(this.repo)
    const comparisons = await this.repo.comparisons.all()
    const standIns = standInsOf(comparisons)
    const latestByTheme = new Map<string, ThemeExploration>()
    for (const ex of await this.repo.explorations.all()) {
      if (!ex.closedAt || ex.setAside || weeksBetween(ex.weekKey, current) > 4) continue
      const was = latestByTheme.get(ex.themeId)
      if (!was || ex.weekKey > was.weekKey) latestByTheme.set(ex.themeId, ex)
    }
    let rewritten = 0
    let failed = false
    for (const ex of latestByTheme.values()) {
      const programmes = (await this.repo.programmes.many([ex.programmeId, ...(ex.extraProgrammeIds ?? [])])).filter(Boolean)
      const passed = programmes.some((p) => p.sections.flatMap((s) => s.items).some((i) =>
        listeningState(events, heardAs(i, p.id, standIns)) === 'skipped' || latestFeedback(feedback, i.workId).known))
      if (!passed) continue
      try {
        await this.once(`close:${ex.id}`, () => this.closeExploration(ex, current))
        rewritten++
      } catch {
        failed = true
      }
    }
    if (!failed) await this.repo.marks.put({ id: done, at: this.stamp(), value: { rewritten } })
    return rewritten
  }

  /**
   * Directions still "offered" in a week that has ended were offered and not
   * taken: left open, like the others of their week. Taking a direction leaves
   * its week's other three open, but three asked for after that ("A different
   * direction", or three from an evening) had nothing to move them on, and sat
   * in the Journal unmarked and out of the curator's open paths for good
   * (week 43, 26 October 2026). Cheap and idempotent: run at startup and when a
   * week begins. Returns how many it left open.
   */
  async leaveOpenWhatWeeksLeft(): Promise<number> {
    const current = this.currentWeek().key
    const stale = (await this.repo.options.all()).filter((o) => o.status === 'offered' && o.weekKey < current)
    if (stale.length) await this.repo.options.putMany(stale.map((o) => ({ ...o, status: 'open' as const })))
    return stale.length
  }

  async settleEvenings(): Promise<number> {
    const done = 'repair:evenings-of-their-own'
    if (await this.repo.marks.get(done)) return 0
    // Every one but those made beside the theme since that choice was recorded (`own: false`): the oldest carry no
    // `own` at all, and those asked for on their own terms (`own: true`) were still filed into the thread until now.
    // So one made beside the theme is never swept out by this on a device that hasn't run it (after a fresh start).
    const evenings = new Set((await this.repo.programmes.all()).filter((p) => p.sitting && p.extends && p.sitting.own !== false).map((p) => p.id))
    let moved = 0
    for (const ex of await this.repo.explorations.all()) {
      const keep = (ex.extraProgrammeIds ?? []).filter((id) => !evenings.has(id))
      if (keep.length === (ex.extraProgrammeIds ?? []).length) continue
      moved += (ex.extraProgrammeIds ?? []).length - keep.length
      await this.repo.explorations.put({ ...ex, extraProgrammeIds: keep })
    }
    await this.repo.marks.put({ id: done, at: this.stamp(), value: { moved } })
    return moved
  }

  /**
   * Reactions and notes left on a curator's recording that Spotify never had,
   * where a stand-in played in its place: they were about the stand-in, which
   * is what was heard — so they move to it. (The programme page filed them
   * under the curator's recording until 2026-10-10.) Once per device; returns
   * how many moved.
   */
  async repairStandInFeedback(): Promise<number> {
    const done = 'repair:stand-in-feedback'
    if (await this.repo.marks.get(done)) return 0
    const standIns = (await this.repo.comparisons.all()).filter((c) => c.standIn && c.perspectives.length > 1)
    const recordings = new Map((await this.repo.recordings.many(standIns.map((c) => c.perspectives[0].recordingId))).map((r) => [r.id, r]))
    const moveTo = new Map<string, string>()
    for (const c of standIns) {
      const curator = c.perspectives[0].recordingId
      if (!isConfirmed(recordings.get(curator))) moveTo.set(curator, c.perspectives[1].recordingId)
    }
    const wrong = (await this.repo.feedback.all()).filter((f) => f.target.type === 'recording' && moveTo.has(f.target.id))
    await Promise.all(wrong.map((f) => this.repo.feedback.put({ ...f, target: { ...f.target, id: moveTo.get(f.target.id)! } })))
    await this.repo.marks.put({ id: done, at: this.stamp(), value: { moved: wrong.length } })
    return wrong.length
  }

  /**
   * "I knew this already" on a work — or taking it back. Familiarity, not a
   * reaction: it doesn't touch the listening state or the taste profile; it
   * tells the curator what isn't a discovery for this listener.
   */
  async markKnown(workId: string, known: boolean, programmeId?: string): Promise<Feedback> {
    const f: Feedback = { id: newId('fb'), at: this.stamp(), target: { type: 'work', id: workId }, programmeId, known }
    await this.repo.feedback.put(f)
    return f
  }

  /**
   * Why a skipped work was skipped, in one tap — or taking it back. Kept on the work: a word on a recording reads as
   * having heard it. "Not tonight" is no matter of taste; the other two are read into it with whatever else is said.
   */
  async saySkipped(workId: string, reason: SkipReason | undefined, programmeId?: string): Promise<Feedback> {
    const f: Feedback = { id: newId('fb'), at: this.stamp(), target: { type: 'work', id: workId }, programmeId, skip: reason ?? 'none' }
    await this.repo.feedback.put(f)
    return f
  }

  // ── seasons ───────────────────────────────────────────────────────────

  /** The first listening week with anything in it: where season one starts. */
  private async firstWeek(): Promise<WeekKey | undefined> {
    const keys = (await this.repo.weeks.all()).filter((w) => w.programmeId || w.optionIds.length).map((w) => w.weekKey).sort()
    return keys[0]
  }

  /** Whether any week of a season had a programme: twelve weeks of nothing have nothing to read back. */
  private async listenedIn(s: Season): Promise<boolean> {
    const keys = new Set(s.weekKeys)
    return (await this.repo.weeks.all()).some((w) => w.programmeId && keys.has(w.weekKey))
  }

  /** The seasons there are to read, newest first: every finished one that had music in it. */
  async seasons(): Promise<Season[]> {
    const first = await this.firstWeek()
    if (!first) return []
    const now = this.currentWeek().key
    const out: Season[] = []
    for (let n = 1; n <= seasonNumberAt(first, now); n++) {
      const s = seasonOf(first, n, now)
      if (s.complete && await this.listenedIn(s)) out.push(s)
    }
    return out.reverse()
  }

  /** A season, whether it had music in it, and its review if one was written. */
  async seasonReview(n: number): Promise<{ season: Season; listened: boolean; review?: SeasonResponse }> {
    const first = await this.firstWeek()
    if (!first) throw new NotFound('No seasons yet.')
    const s = seasonOf(first, n, this.currentWeek().key)
    const mark = await this.repo.marks.get(`season:${s.number}`)
    return { season: s, listened: await this.listenedIn(s), review: mark?.value as SeasonResponse | undefined }
  }

  /**
   * Write a season in review — once, when it is over, and only if it had
   * music in it: before then there is nothing whole to read back, and it costs.
   */
  writeSeasonReview(n: number): Promise<SeasonResponse> {
    return this.once(`season:${n}`, async () => {
      const { season: s, listened, review } = await this.seasonReview(n)
      if (review) return review
      if (!s.complete) throw new Error(s.begun ? 'A season is read back once it is over.' : 'This season hasn’t begun.')
      if (!listened) throw new Error('Nothing was listened to in this season.')
      const generation = this.repo.generation
      const res = await this.curator.call<SeasonResponse>('season', await seasonContext(this.repo, s, this.currentWeek().key, this.timeZone, this.today()))
      // A season of a journey started afresh meanwhile is not kept for the new one.
      this.stillCurrent(generation)
      await this.repo.marks.put({ id: `season:${s.number}`, at: this.stamp(), value: res })
      return res
    })
  }

  // ── concerts ──────────────────────────────────────────────────────────

  /** A hall's programme, read from a screenshot into a draft for the listener to check. */
  readConcert(image: { mediaType: string; data: string }): Promise<ConcertResponse> {
    // Today, not only its year: a programme without a year is dated on or before today (a concert is kept once
    // heard) — read in March, "12 martie" is this March, not next.
    return this.curator.call<ConcertResponse>('concert', { image, year: Number(this.today().slice(0, 4)), today: this.today() })
  }

  /**
   * Keep a concert, as checked or typed by the listener. Its works become
   * Works in the Library (one Work per piece, however it was met); a line on
   * how it was is kept as feedback on the concert, so it reaches taste with
   * everything else said. A new one is refused when that evening is already
   * kept (AlreadyKept, with its id), or when it hasn't happened yet.
   */
  async saveConcert(draft: ConcertDraft, id?: string): Promise<Concert> {
    const ingest = await new Ingest(this.repo).load()
    const soloistNames = new Set(draft.soloists.map((s) => s.name.trim()).filter(Boolean))
    const works = draft.works
      .filter((w) => w.composer.trim() && w.title.trim())
      .map((w) => {
        const work = ingest.work(w.composer.trim(), w.title.trim(), w.catalogue?.trim() ? { catalogue: w.catalogue.trim() } : {})
        return {
          workId: work.id, composer: w.composer.trim(), title: w.title.trim(), ...(w.catalogue?.trim() ? { catalogue: w.catalogue.trim() } : {}),
          // Who plays in it, among the soloists still named (a renamed or removed soloist drops out).
          ...(w.soloists ? { soloists: w.soloists.map((n) => n.trim()).filter((n) => soloistNames.has(n)) } : {}),
        }
      })
    if (!draft.venue.trim() || !/^\d{4}-\d{2}-\d{2}$/.test(draft.date) || !works.length) throw new ConcertRefused('A concert needs a venue, a date and at least one work.')
    if (draft.date > this.today()) throw new ConcertRefused('A concert is kept once you’ve heard it. For one still to come, use “I’m going” on Live in Bucharest.')
    if (!id) {
      const kept = (await this.repo.concerts.all()).find((c) => sameEvening(c, draft))
      if (kept) throw new AlreadyKept(kept.id)
    }
    await ingest.commit()
    const previous = id ? await this.repo.concerts.get(id) : undefined
    const concert: Concert = {
      id: id ?? newId('concert'),
      venue: draft.venue.trim(),
      ...(draft.hall?.trim() ? { hall: draft.hall.trim() } : {}),
      date: draft.date,
      ...(draft.time?.trim() ? { time: draft.time.trim() } : {}),
      ...(draft.orchestra?.trim() ? { orchestra: draft.orchestra.trim() } : {}),
      ...(draft.conductor?.trim() ? { conductor: draft.conductor.trim() } : {}),
      soloists: draft.soloists.filter((s) => s.name.trim()).map((s) => ({ name: s.name.trim(), ...(s.instrument?.trim() ? { instrument: s.instrument.trim() } : {}) })),
      works,
      ...(draft.note?.trim() ? { note: draft.note.trim() } : {}),
      source: draft.source,
      createdAt: previous?.createdAt ?? this.stamp(),
    }
    await this.repo.concerts.put(concert)
    // What was said about it, once per change of words: read into taste with the rest.
    if (concert.note && concert.note !== previous?.note) await this.giveFeedback({ target: { type: 'concert', id: concert.id }, note: concert.note })
    // Marked as going, that evening: kept now, however it was entered, so its "How was it?" card goes.
    if (!id) for (const g of await this.goings()) if (!g.concertId && sameEvening(g.event, concert)) await this.concertKept(g.key, concert.id)
    return concert
  }

  /**
   * A concert taken back: gone from the Library's "heard live" and the
   * curator's context, with what was said of it. A concert marked as going
   * that it closed is open again.
   */
  async deleteConcert(id: string): Promise<void> {
    await this.repo.concerts.delete(id)
    for (const g of await this.goings()) {
      if (g.concertId !== id) continue
      const { concertId: _gone, ...open } = g
      await this.repo.marks.put({ id: `going:${g.key}`, at: this.stamp(), value: open })
    }
    for (const f of await this.repo.feedback.all()) if (f.target.type === 'concert' && f.target.id === id) await this.repo.feedback.delete(f.id)
  }

  // ── on-request curation, cached ───────────────────────────────────────

  resources(programmeId: string, opts: { again?: boolean } = {}): Promise<Resource[]> {
    return this.once(`resources:${programmeId}`, async () => {
      const mine = (await this.repo.resources.all()).filter((r) => r.programmeId === programmeId)
      const searched = await this.repo.marks.get(`resources:${programmeId}`)
      if ((mine.length || searched) && !opts.again) return mine
      const generation = this.repo.generation
      const p = await this.repo.programmes.require(programmeId)
      const theme = await this.repo.themes.get(p.themeId)
      const { language } = await this.repo.preferences()
      const res = await this.curator.call<ResourcesResponse>('resources', {
        language,
        programme: {
          title: p.title,
          dek: p.dek,
          theme: theme?.title,
          // With its recording, so a review or note of a performance is matched to the one programmed, or said to differ.
          works: p.sections.flatMap((s) => s.items).map((i) => ({ composer: i.proposed.composer, title: i.proposed.work, recording: creditLine(i.proposed) })),
        },
      })
      // Like every curator job that writes: nothing kept for a journey cleared meanwhile.
      this.stillCurrent(generation)
      const now = this.stamp()
      const known = new Set(mine.map((r) => r.url))
      const fresh: Resource[] = res.resources
        .filter((r) => !known.has(r.url))
        .map((r) => ({ id: newId('res'), programmeId, foundAt: now, ...r }))
      await this.repo.resources.putMany(fresh)
      await this.repo.marks.put({ id: `resources:${programmeId}`, at: now })
      return [...mine, ...fresh]
    })
  }

  /**
   * "More context" on an item (cached, once), or an answer to the
   * listener's own question about it — asked from the listening view, with
   * the recording and the movement sounding as context. Answers are kept
   * under the item (`${programmeId}:${itemId}:q_…`) and read back by
   * `answers()`; each question is asked once.
   */
  /**
   * nowPlaying: what is sounding as the question is asked. Only `recording` (the curator's performers, absent
   * when Spotify credits others) and `numeral` go to the curator; `movement`, the name the listener sees, is
   * kept with the answer and never sent, since it is Spotify's track title (Developer Policy III.14).
   */
  explain(programmeId: string, itemId: string, question?: string, nowPlaying?: { recording?: string; numeral?: string; movement?: string }): Promise<Explanation> {
    const q = question?.trim()
    const id = `${programmeId}:${itemId}${q ? `:${newId('q')}` : ''}`
    return this.once(`explain:${programmeId}:${itemId}:${q ?? ''}`, async () => {
      const { nextRequest: _n, ...preferences } = await this.repo.preferences()
      // Kept, unless written in another language than the curator writes in now: then written afresh, in its place.
      if (!q) {
        const cached = await this.repo.explanations.get(id)
        if (cached && inLanguage(cached, preferences.language)) return cached
      }
      const generation = this.repo.generation
      const p = await this.repo.programmes.require(programmeId)
      const item = p.sections.flatMap((s) => s.items).find((i) => i.id === itemId)
      if (!item) throw new Error('No such item.')
      const profile = await this.repo.taste()
      const res = await this.curator.call<ExplainResponse>('explain', {
        preferences,
        programme: { title: p.title, dek: p.dek },
        item: { composer: item.proposed.composer, workTitle: item.proposed.work, catalogue: item.proposed.catalogue, recording: creditLine(item.proposed) },
        question: q,
        nowPlaying: q && nowPlaying ? { ...(nowPlaying.recording ? { recording: nowPlaying.recording } : {}), ...(nowPlaying.numeral ? { movement: nowPlaying.numeral } : {}) } : undefined,
        taste: profile.observations.filter((o) => !o.supersededBy).map((o) => o.statement).slice(0, 12),
      })
      this.stillCurrent(generation)
      const e: Explanation = {
        id, heading: res.heading, body: res.body, language: preferences.language, createdAt: this.stamp(), promptVersion: res.promptVersion,
        ...(q ? { question: q, ...(nowPlaying?.movement ? { movement: nowPlaying.movement } : {}) } : {}),
      }
      await this.repo.explanations.put(e)
      return e
    })
  }

  /**
   * The background (why now · where it sits · how they connect), written when the listener opens it, on the cheaper
   * model, and kept on the programme (25 December 2026: optional like More context, so not paid for when unread).
   * A programme written before then has it already, and is returned as it is.
   */
  background(programmeId: string): Promise<Programme> {
    return this.once(`background:${programmeId}`, async () => {
      const p = await this.repo.programmes.require(programmeId)
      if (p.whyNow || p.historicalPlace || p.howTheyRelate) return p
      const generation = this.repo.generation
      const { nextRequest: _n, ...preferences } = await this.repo.preferences()
      const profile = await this.repo.taste()
      const res = await this.curator.call<BackgroundResponse>('background', {
        preferences,
        programme: { title: p.title, dek: p.dek, introduction: p.introduction, continuityNote: p.continuityNote ?? '' },
        works: p.sections.flatMap((s) => s.items).map((i) => ({ composer: i.proposed.composer, workTitle: i.proposed.work })),
        taste: profile.observations.filter((o) => !o.supersededBy).map((o) => o.statement).slice(0, 12),
      })
      this.stillCurrent(generation)
      const fresh = await this.repo.programmes.require(programmeId)
      const next = { ...fresh, whyNow: res.whyNow, historicalPlace: res.historicalPlace, howTheyRelate: res.howTheyRelate }
      await this.repo.programmes.put(next)
      return next
    })
  }

  /** The listener's questions about an item and their answers, oldest first. */
  async answers(programmeId: string, itemId: string): Promise<Explanation[]> {
    const prefix = `${programmeId}:${itemId}:`
    return (await this.repo.explanations.all()).filter((e) => e.id.startsWith(prefix)).sort((a, b) => a.createdAt.localeCompare(b.createdAt))
  }

  /**
   * The listening companion: a note per movement for every confirmed
   * recording in a programme (stand-ins included) that hasn't one yet — in one
   * call, on the cheaper model, kept per recording (`companion:<recordingId>`)
   * so it's written once. Returns how many recordings got notes.
   */
  companion(programmeId: string): Promise<number> {
    return this.once(`companion:${programmeId}`, async () => {
      const generation = this.repo.generation
      const p = await this.repo.programmes.require(programmeId)
      const items = p.sections.flatMap((s) => s.items)
      // Each item's stand-in, read by the one rule every reader uses (domain/standIns.ts):
      // a comparison marked standIn with a second perspective.
      const comparisons = await this.repo.comparisons.many(items.map((i) => `cmp:${programmeId}:${i.id}`))
      const players = standInPlayersOf(comparisons)
      const perspectiveOf = new Map(comparisons.map((c) => [c.id, c.perspectives[1]]))
      const wanted = [
        ...items.map((i) => ({ rid: i.recordingId, proposed: i.proposed, listenFor: i.listenFor })),
        ...items.flatMap((i) => {
          const s = players.get(`cmp:${programmeId}:${i.id}`)
          const x = perspectiveOf.get(`cmp:${programmeId}:${i.id}`)
          return s && x ? [{ rid: s.recordingId, proposed: s.proposed, listenFor: x.listenFor ? [x.listenFor] : [] }] : []
        }),
      ]
      const recordings = new Map((await this.repo.recordings.many(wanted.map((w) => w.rid))).map((r) => [r.id, r]))
      // Notes are laid under one division of the work into tracks: a recording re-matched to another album is laid out afresh.
      // The track titles stay here, in code: nothing from Spotify goes to the curator (curation/companionNotes.ts).
      const tracksOf = (rid: string) => (recordings.get(rid)?.spotify?.trackNames ?? []).join('\u241e')
      const marks = new Map((await this.repo.marks.many(wanted.map((w) => `companion:${w.rid}`))).map((m) => [m.id.slice('companion:'.length), m.value as { tracks?: string; written?: WrittenMovement[]; language?: string; subject?: string }]))
      // Written about the curator's performers, or about the music alone when Spotify credits others.
      const subjectOf = (w: (typeof wanted)[number]) => noteSubject(w.proposed, recordings.get(w.rid))
      const { language } = await this.repo.preferences()
      // Kept as they are: in the language the curator writes in now, about the same subject, and either laid
      // under these tracks or kept with what was written (then laid out again in code, below, with no call).
      // Notes kept before December 2026 have no subject: they stand where Spotify credits the curator's
      // performers, and are written afresh, about the music, where it credits others.
      const done = (w: (typeof wanted)[number]) => {
        const m = marks.get(w.rid)
        return Boolean(m && inLanguage(m, language) && (m.subject ?? creditLine(w.proposed)) === subjectOf(w) && (m.written || m.tracks === undefined || m.tracks === tracksOf(w.rid)))
      }
      const hasTracks = (w: (typeof wanted)[number]) => (recordings.get(w.rid)?.spotify?.trackNames?.length ?? 0) > 0
      // Laid out again, with no call, when the tracks changed or the laying-out did (a one-track work's note, 26 December 2026).
      const laidNow = (w: (typeof wanted)[number]) => alignNotes(recordings.get(w.rid)!.spotify!.trackNames!, marks.get(w.rid)!.written!).join('\u241e')
      const relaid = wanted.filter((w) => done(w) && hasTracks(w) && marks.get(w.rid)?.written
        && (marks.get(w.rid)?.tracks !== tracksOf(w.rid) || laidNow(w) !== ((marks.get(w.rid) as { movements?: string[] }).movements ?? []).join('\u241e')))
      if (relaid.length) {
        await this.repo.marks.putMany(relaid.map((w) => {
          const m = marks.get(w.rid)!
          return { id: `companion:${w.rid}`, at: this.stamp(), value: { ...m, movements: alignNotes(recordings.get(w.rid)!.spotify!.trackNames!, m.written!), tracks: tracksOf(w.rid) } }
        }))
      }
      const todo = wanted.filter((w, i) => wanted.findIndex((x) => x.rid === w.rid) === i && !done(w) && hasTracks(w) && recordings.get(w.rid)?.verification === 'verified')
      if (!todo.length) return relaid.length
      // Short keys: a long recording id echoed back wrong would leave its notes unwritten and paid for again.
      // The curator's own names for work and performers; no recording named when the notes are about the music.
      const asked = todo.map((w, i) => ({
        key: `w${i + 1}`, composer: w.proposed.composer, work: w.proposed.work, ...(w.proposed.catalogue ? { catalogue: w.proposed.catalogue } : {}),
        ...(subjectOf(w) === 'music' ? {} : { recording: creditLine(w.proposed) }), listenFor: w.listenFor,
      }))
      const res = await this.curator.call<CompanionResponse>('companion', { language, programme: { title: p.title, dek: p.dek }, works: asked })
      this.stillCurrent(generation)
      const byKey = new Map(res.works.map((w) => [w.key, w.movements]))
      const now = this.stamp()
      // Every recording asked about is marked, notes or not, so none is asked about again until its subject changes.
      await this.repo.marks.putMany(todo.map((w, i) => {
        const written = byKey.get(`w${i + 1}`) ?? []
        return { id: `companion:${w.rid}`, at: now, value: { written, movements: alignNotes(recordings.get(w.rid)!.spotify!.trackNames!, written), tracks: tracksOf(w.rid), subject: subjectOf(w), language, promptVersion: res.promptVersion } }
      }))
      return relaid.length + res.works.length
    })
  }

  /**
   * "Listen for" tied to its movement, for a programme written before the
   * curator was asked to (programme@2026-10-14.1): one short call on the
   * cheaper model, for every work in it not yet tagged, saved into the
   * programme. Every work asked about keeps an answer, all "" if need be, so it
   * is never asked twice. Returns how many works were tagged.
   */
  tagListenFor(programmeId: string): Promise<number> {
    return this.once(`tags:${programmeId}`, async () => {
      const generation = this.repo.generation
      const p = await this.repo.programmes.require(programmeId)
      const todo = p.sections.flatMap((s) => s.items).filter((i) => i.listenFor.length > 0 && !i.listenForAt)
      if (!todo.length) return 0
      const { language } = await this.repo.preferences()
      const res = await this.curator.call<TagsResponse>('tags', {
        language,
        programme: { title: p.title },
        works: todo.map((i, k) => ({ key: `w${k + 1}`, composer: i.proposed.composer, work: i.proposed.work, listenFor: i.listenFor })),
      })
      this.stillCurrent(generation)
      const byKey = new Map(res.works.map((w) => [w.key, w.movements]))
      const tags = new Map(todo.map((i, k) => [i.id, i.listenFor.map((_, n) => byKey.get(`w${k + 1}`)?.[n] ?? '')]))
      // Read again and changed as one step: only the tags are written, onto the programme as it is now.
      const fresh = await this.repo.programmes.require(programmeId)
      await this.repo.programmes.put({
        ...fresh,
        sections: fresh.sections.map((s) => ({ ...s, items: s.items.map((i) => (tags.has(i.id) && !i.listenForAt ? { ...i, listenForAt: tags.get(i.id) } : i)) })),
      })
      return todo.length
    })
  }

  // ── release four: words on tap, before and after a concert, a composer ──

  /**
   * A term from the notes, defined in two lines (Haiku) — once per term and
   * language, kept (`term:<lang>:<term>`) and shown wherever it recurs.
   * `sentence` is where it was tapped, so the sense meant is chosen.
   */
  define(term: string, sentence: string): Promise<string> {
    const t = term.trim().toLowerCase()
    return this.once(`define:${t}`, async () => {
      const { language } = await this.repo.preferences()
      // The app's own definition first: the terms don't change, so they aren't asked for (9 November 2026).
      const baked = bakedDefinition(t, language, this.room)
      if (baked) return baked
      const id = termMark(t, language)
      const kept = (await this.repo.marks.get(id))?.value as { definition?: string } | undefined
      if (kept?.definition) return kept.definition
      const generation = this.repo.generation
      const res = await this.curator.call<DefineResponse>('define', { language, term: t, sentence })
      this.stillCurrent(generation)
      await this.repo.marks.put({ id, at: this.stamp(), value: { definition: res.definition, promptVersion: res.promptVersion } })
      return res.definition
    })
  }

  /** A term's definition if it was ever asked for: shown without a call. */
  async definition(term: string): Promise<string | undefined> {
    const { language } = await this.repo.preferences()
    const baked = bakedDefinition(term, language, this.room)
    if (baked) return baked
    return ((await this.repo.marks.get(termMark(term, language)))?.value as { definition?: string } | undefined)?.definition
  }

  /** Mark a concert from Live in Bucharest as one the listener is going to — or take the mark back. */
  async goingTo(event: LiveEvent, on: boolean): Promise<void> {
    const key = goingKey(event)
    if (!on) { await this.repo.marks.delete(`going:${key}`); return }
    const was = await this.repo.marks.get(`going:${key}`)
    const going: Going = { key, event, markedAt: (was?.value as Going | undefined)?.markedAt ?? this.stamp() }
    await this.repo.marks.put({ id: `going:${key}`, at: this.stamp(), value: going })
  }

  /** Every concert marked as one the listener is going to, soonest first. */
  async goings(): Promise<Going[]> {
    return (await this.repo.marks.all())
      .filter((m) => m.id.startsWith('going:'))
      .map((m) => m.value as Going)
      .filter((g) => g?.event?.date)
      .sort((a, b) => a.event.date.localeCompare(b.event.date))
  }

  /** The preparation for a marked concert, if it was ever written. */
  async preparation(key: string): Promise<PrepareResponse | undefined> {
    return (await this.repo.marks.get(`prepare:${key}`))?.value as PrepareResponse | undefined
  }

  /**
   * Before a concert: its programme read from the hall's listing, a few lines
   * on each work, a recording to hear first, and what to listen for in the
   * hall (Sonnet, once per concert, kept as `prepare:<key>`). The same reading
   * fills the concert entry afterwards.
   */
  prepare(key: string): Promise<PrepareResponse> {
    return this.once(`prepare:${key}`, async () => {
      const kept = await this.preparation(key)
      if (kept) return kept
      const going = (await this.repo.marks.get(`going:${key}`))?.value as Going | undefined
      if (!going) throw new NotFound(`no concert marked ${key}`)
      const generation = this.repo.generation
      const [programmes, events, profile, { language }] = await Promise.all([this.repo.programmes.all(), ownListeningOf(this.repo), this.repo.taste(), this.repo.preferences()])
      const heard = new Set(events.filter((e) => e.kind === 'heard').map((e) => e.workId))
      const met = new Map<string, { composer: string; work: string }>()
      for (const i of programmes.flatMap((p) => p.sections.flatMap((x) => x.items))) if (heard.has(i.workId)) met.set(i.workId, { composer: i.proposed.composer, work: i.proposed.work })
      const { venue, title, date, time, hall, description } = going.event
      const res = await this.curator.call<PrepareResponse>('prepare', {
        language,
        event: { venue, title, date, time, hall, description },
        heardBefore: [...met.values()].slice(-40),
        taste: profile.observations.filter((o) => !o.supersededBy).map((o) => o.statement).slice(0, 12),
      })
      this.stillCurrent(generation)
      await this.repo.marks.put({ id: `prepare:${key}`, at: this.stamp(), value: res })
      return res
    })
  }

  /** The concert kept from a marked one: the mark has done its work, and its card goes. */
  async concertKept(key: string, concertId: string): Promise<void> {
    const m = await this.repo.marks.get(`going:${key}`)
    if (m) await this.repo.marks.put({ ...m, value: { ...(m.value as Going), concertId } })
  }

  /** A composer's portrait, if it was ever written. */
  async portraitOf(composer: string): Promise<PortraitResponse | undefined> {
    const { language } = await this.repo.preferences()
    return (await this.repo.marks.get(`portrait:${language}:${fold(composer)}`))?.value as PortraitResponse | undefined
  }

  /** A composer's portrait for their page (Haiku), written once per composer and language and kept. */
  portrait(composer: string, met: string[]): Promise<PortraitResponse> {
    return this.once(`portrait:${fold(composer)}`, async () => {
      const kept = await this.portraitOf(composer)
      if (kept) return kept
      const { language } = await this.repo.preferences()
      const generation = this.repo.generation
      const res = await this.curator.call<PortraitResponse>('portrait', { language, composer, met: met.slice(0, 20) })
      this.stillCurrent(generation)
      await this.repo.marks.put({ id: `portrait:${language}:${fold(composer)}`, at: this.stamp(), value: res })
      return res
    })
  }

  /** A second interpretation of an item's work, set beside the one in the programme. */
  compare(programmeId: string, itemId: string, opts: { mustBeOnSpotify?: boolean; replace?: boolean; replaceOf?: string; fresh?: boolean } = {}): Promise<Comparison> {
    const id = `cmp:${programmeId}:${itemId}`
    return this.once(id, async () => {
      const cached = await this.repo.comparisons.get(id)
      // A perspective asked for earlier doesn't answer a recording Spotify turned out not to have: a stand-in
      // is still found and takes the pair's place (the item must stay playable). A stand-in Spotify couldn't
      // match either is replaced by the next on the curator's ranked list, with no call; once the list is used
      // up, by a fresh list (the ones tried are "already heard"), up to MAX_STAND_INS in all: settle for a
      // recording that plays rather than show one that doesn't (28 November 2026, ranked 10 December 2026).
      // With replaceOf, only while the stand-in is still the one the caller saw lost: one chosen since is never replaced unseen.
      // Asked again by the listener once every stand-in missed (21 December 2026): a fresh list, with every one
      // tried ruled out, and the count begun again, whatever the cap had reached.
      const fresh = Boolean(opts.fresh && opts.mustBeOnSpotify && cached?.standIn)
      const replacing = fresh || Boolean(opts.replace && cached?.standIn && (cached.standInTries ?? 1) < MAX_STAND_INS && (!opts.replaceOf || cached.perspectives[1]?.recordingId === opts.replaceOf))
      if (cached && !replacing && (!opts.mustBeOnSpotify || cached.standIn)) return cached
      const generation = this.repo.generation
      const p = await this.repo.programmes.require(programmeId)
      const item = p.sections.flatMap((s) => s.items).find((i) => i.id === itemId)
      if (!item) throw new Error('No such item.')
      // The stand-in Spotify lacked, kept so that no later list offers it again.
      const tried = replacing && cached?.perspectives[1] ? [...(cached.standInTried ?? []), cached.perspectives[1].proposed] : cached?.standInTried
      const next = replacing && !fresh ? cached?.standInQueue?.[0] : undefined
      if (replacing && cached && next) {
        const { framing, ...performers } = next
        const ingest = await new Ingest(this.repo).load()
        const cmp = await comparisonOf(ingest, {
          composer: item.proposed.composer,
          workTitle: item.proposed.work,
          catalogue: item.proposed.catalogue,
          framing,
          whyBoth: '',
          perspectives: [
            { ...item.proposed, character: cached.perspectives[0]?.character ?? '', listenFor: cached.perspectives[0]?.listenFor },
            performers,
          ],
        }, 'on-request', this.stamp())
        await ingest.commit()
        const stored: Comparison = {
          ...cmp, id, standIn: true, ...(framing ? { standInNote: framing } : {}), standInTries: (cached.standInTries ?? 1) + 1,
          standInQueue: cached.standInQueue!.slice(1), ...(tried?.length ? { standInTried: tried } : {}),
        }
        await this.repo.comparisons.put(stored)
        return stored
      }
      const recordingsOfWork = (await this.repo.recordings.all()).filter((r) => r.workId === item.workId && r.id !== item.recordingId)
      const allProposed = [
        ...(await this.repo.programmes.all()).flatMap((x) => x.sections.flatMap((s) => s.items)).map((i) => ({ rid: i.recordingId, p: i.proposed })),
        ...(await this.repo.comparisons.all()).flatMap((c) => c.perspectives.map((x) => ({ rid: x.recordingId, p: x.proposed }))),
      ]
      const alreadyHeard = [
        ...recordingsOfWork.map((r) => allProposed.find((x) => x.rid === r.id)?.p).filter((x): x is NonNullable<typeof x> => Boolean(x)),
        ...(tried ?? []),
      ]
      const profile = await this.repo.taste()
      const { nextRequest: _n, ...preferences } = await this.repo.preferences()
      const res = await this.curator.call<CompareResponse>('compare', {
        preferences,
        mustBeOnSpotify: Boolean(opts.mustBeOnSpotify),
        work: { composer: item.proposed.composer, title: item.proposed.work, catalogue: item.proposed.catalogue },
        current: { ...item.proposed, soloists: item.proposed.soloists },
        alreadyHeard,
        taste: profile.observations.filter((o) => !o.supersededBy && (o.facet === 'interpretation' || o.facet === 'conductor' || o.facet === 'recording-era')).map((o) => o.statement),
      })
      // A second perspective on a journey cleared meanwhile would bring its work and recordings back.
      this.stillCurrent(generation)
      const ingest = await new Ingest(this.repo).load()
      const cmp = await comparisonOf(ingest, {
        composer: item.proposed.composer,
        workTitle: item.proposed.work,
        catalogue: item.proposed.catalogue,
        framing: res.framing,
        whyBoth: res.whyBoth,
        perspectives: [
          { ...item.proposed, character: res.current.character, listenFor: res.current.listenFor },
          { ...res.other },
        ],
      }, 'on-request', this.stamp())
      await ingest.commit()
      // A stand-in plays alone: its line is about it, kept apart from a pair's framing.
      const stored: Comparison = {
        ...cmp, id,
        ...(opts.mustBeOnSpotify ? {
          standIn: true, ...(res.framing ? { standInNote: res.framing } : {}), ...(fresh ? { standInTries: 1 } : replacing ? { standInTries: (cached?.standInTries ?? 1) + 1 } : {}),
          ...(res.alternatives?.length ? { standInQueue: res.alternatives } : {}), ...(tried?.length ? { standInTried: tried } : {}),
        } : {}),
      }
      await this.repo.comparisons.put(stored)
      return stored
    })
  }
}
