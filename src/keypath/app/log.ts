import type { ChallengeGame } from './challenges/records'
import type { KeyValueStore } from './store'
import { K } from './store'

/**
 * The engagement log: what the taster exists to learn (KEYPATH_TUTOR.md §6).
 * Local only. Each record carries its profile and time, so the whole log can
 * be uploaded as-is when a family account exists.
 */
export type LogEvent =
  | { type: 'session_start' }
  | { type: 'session_end'; durationMs: number }
  | { type: 'door_opened'; door: Door }
  /** Back on Home from a door: where the door's time stops (Progress). */
  | { type: 'door_left'; door: Door }
  /** `songId` when it was changed for one song only (play in time, KEYPATH_TUTOR.md "In time, song by song"). */
  | { type: 'setting_changed'; key: string; from: unknown; to: unknown; songId?: string }
  | { type: 'profile_created' }
  /** `part` when a part of it was started (learning in parts; 'whole' is the whole song as the last part). */
  | { type: 'song_started'; songId: string; practice: string; tempo: number; mode: string; part?: string; view?: 'written' }
  /** Home's Today card, all of it done (logged once a day, the first time Home sees it). */
  | { type: 'today_done' }
  /** A part played to its end: learnt (passed) or not, with its wrong keys. */
  | { type: 'song_part'; songId: string; practice: string; part: string; passed: boolean; wrong: number }
  /** After Stop part-way, the bar she stopped in offered on its own: shown, practised (taken) or turned down. */
  | { type: 'bar_offer'; songId: string; bar: number; answer: 'shown' | 'taken' | 'declined' }
  /** `level` as it was then (since 2026-12-21), so a song removed later still counts for its stickers. */
  | { type: 'song_finished'; songId: string; practice: string; stars: number; score: number; hit: number; total: number; wrong: number; level?: number }
  | { type: 'song_abandoned'; songId: string; practice: string; hit: number; total: number }
  | { type: 'song_added' }
  | { type: 'song_renamed'; songId: string }
  | { type: 'song_removed'; songId: string }
  /**
   * A bar, or a stretch of bars, practised on its own until clean (done) or left; bar as she saw
   * it (from 1), `to` the last bar of a stretch (absent for one bar), tempo where it ended.
   */
  | { type: 'song_loop'; songId: string; practice: string; bar: number; to?: number; passes: number; done: boolean; tempo: number }
  /** "Listen first": the song played for her before she tries it. */
  | { type: 'song_listened'; songId: string; practice: string; tempo: number }
  /** A step up offered: after a song (songId) or at a Journey milestone (step). */
  | { type: 'suggestion'; setting: string; to: string; accepted: boolean; songId?: string; step?: string }
  /** The connection wizard: finished, or left at a step (where people get stuck). */
  | { type: 'keyboard_setup'; outcome: 'done' | 'left'; step: string; ms: number }
  /** The keyboard vanished mid-song; on the Poco F3, suspect Xiaomi's OTG timeout (KEYPATH.md §2). */
  | { type: 'keyboard_lost'; songId: string }
  /** Journey: a practice or check begun; `testOut` when the step was still locked. */
  | { type: 'journey_started'; step: string; mode: 'practice' | 'check'; testOut: boolean }
  | { type: 'journey_finished'; step: string; mode: 'practice' | 'check'; passed: boolean; wrong: number; ms: number }
  | { type: 'journey_left'; step: string; mode: 'practice' | 'check'; ms: number }
  /** Studio: opened from its door or from a song's "Make it yours". */
  | { type: 'studio_opened'; from: 'door' | 'song'; songId?: string }
  | { type: 'studio_recorded'; ms: number; notes: number; style: boolean; songId?: string; countIn?: number; click?: boolean }
  | { type: 'studio_kept'; takeId: string }
  | { type: 'studio_played'; takeId: string; via: 'keyboard' | 'phone' }
  | { type: 'studio_favourite'; takeId: string; on: boolean }
  | { type: 'studio_deleted'; takeId: string }
  | { type: 'studio_renamed'; takeId: string }
  | { type: 'studio_exported'; takeId: string; outcome: 'shared' | 'cancelled' | 'saved' | 'error' }
  /** Her playing sent as a sound file: a kept take, or her try at a song straight from its report. */
  | { type: 'audio_sent'; takeId?: string; songId?: string; outcome: 'shared' | 'cancelled' | 'saved' | 'error' }
  /** Claude answered a take with a phrase of its own (ok), or no usable answer came back. */
  | { type: 'studio_answer'; takeId: string; ok: boolean }
  /** She took Claude's answer into Songs, to learn it. */
  | { type: 'studio_answer_learnt'; takeId: string; songId: string }
  /** Challenges: a game begun, finished (score, whether it beat the best) or left part-way. */
  | { type: 'challenge_started'; game: ChallengeGame; level: number }
  | { type: 'challenge_finished'; game: ChallengeGame; level: number; score: number; best: boolean; wrong?: number; ms: number }
  | { type: 'challenge_left'; game: ChallengeGame; level: number; ms: number }

export type Door = 'songs' | 'journey' | 'challenges' | 'studio'

export type LogRecord = LogEvent & { at: string; profileId: string }

/**
 * How many records the open part of a log holds before it is put away. Every
 * append rewrites the open part, so without this a year of daily practice
 * (tens of thousands of records) would be rewritten whole on every tap.
 * Nothing is ever dropped: stickers and Progress count from the first day.
 */
/**
 * A day she practised is a day with one of these in it: a song, a Journey
 * step or a game begun, or a take recorded. Opening KeyPath is not practice:
 * a grown-up looking at Progress, or Settings, plays nothing. Progress's days,
 * the weekly note, the reminder and the stickers all count by this.
 */
export const PRACTICE_TYPES: ReadonlySet<LogEvent['type']> = new Set(['song_started', 'journey_started', 'challenge_started', 'studio_recorded'])

export const LOG_CHUNK = 2000

export class EngagementLog {
  private queue: Promise<void> = Promise.resolve()

  constructor(
    private readonly store: KeyValueStore,
    private readonly chunk = LOG_CHUNK,
  ) {}

  add(profileId: string, event: LogEvent, now = new Date()): Promise<void> {
    const write = this.queue.then(async () => {
      const records = (await this.store.get<LogRecord[]>(K.log(profileId))) ?? []
      records.push({ ...event, at: now.toISOString(), profileId })
      if (records.length < this.chunk) return this.store.set(K.log(profileId), records)
      // Full: put it away under the next archive number, then start afresh.
      // (A log from before chunking is put away whole the first time.)
      let n = 0
      while ((await this.store.get(K.logArchive(profileId, n))) !== undefined) n++
      await this.store.set(K.logArchive(profileId, n), records)
      await this.store.set(K.log(profileId), [])
    })
    this.queue = write.catch(() => {})
    return write
  }

  /** Resolves once every append so far has been tried. Never rejects. */
  settled(): Promise<void> {
    return this.queue
  }

  /** A read under way, per player, with the writes it waited for. */
  private reading = new Map<string, { queue: Promise<void>; read: Promise<LogRecord[]> }>()

  /**
   * The whole log, oldest first: the chunks put away, then the open one. Two
   * screens asking at once (Home's Today and its stickers) share one read,
   * as long as nothing was written since it began; each gets its own copy.
   */
  read(profileId: string): Promise<LogRecord[]> {
    const under = this.reading.get(profileId)
    if (under && under.queue === this.queue) return under.read.then((all) => [...all])
    const entry = { queue: this.queue, read: this.readAll(profileId) }
    this.reading.set(profileId, entry)
    const done = () => {
      if (this.reading.get(profileId) === entry) this.reading.delete(profileId)
    }
    entry.read.then(done, done)
    return entry.read.then((all) => [...all])
  }

  private async readAll(profileId: string): Promise<LogRecord[]> {
    await this.queue
    const all: LogRecord[] = []
    for (let n = 0; ; n++) {
      const old = await this.store.get<LogRecord[]>(K.logArchive(profileId, n))
      if (old === undefined) break
      all.push(...old)
    }
    all.push(...((await this.store.get<LogRecord[]>(K.log(profileId))) ?? []))
    return all
  }
}
