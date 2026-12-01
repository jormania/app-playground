import { WARMUP_ID } from '../../engine/starterPack'
import { PRACTICE_TYPES, type Door, type LogRecord } from '../log'

// Progress: the engagement log read back as answers to the taster's own
// questions (KEYPATH_TUTOR.md §6): which door does she open first, where does
// she stay longest, what does she finish and what does she abandon, and does
// she come back the next day. Pure: records in, numbers out.

const DOORS: Door[] = ['songs', 'journey', 'challenges', 'studio']

export interface SongStats {
  songId: string
  started: number
  finished: number
  abandoned: number
  /** Its parts played, and learnt, short of the whole song: most of the work on a long song. */
  partsPlayed: number
  partsLearnt: number
  /** Best stars from a finished run; null if never finished. */
  bestStars: number | null
}

export interface DoorStats {
  opens: number
  /** Sessions in which this was the first door opened. */
  firstOpens: number
  /**
   * How long she spent there: from opening the door until she's back on Home
   * (`door_left`), or else until the next door or the end of the session.
   * Logs from before `door_left` existed still count time on Home to the door.
   */
  minutes: number
}

export interface ProgressSummary {
  /** Local dates (YYYY-MM-DD) of the first and last event. */
  from: string | null
  to: string | null
  /** Sittings: KeyPath back on the screen within RESUME_MS of being hidden counts with the one before. */
  sessions: number
  minutes: number
  /** Local dates she practised on: a song, a step, a game or a take (PRACTICE_TYPES), not just KeyPath opened. */
  days: string[]
  /** Active days followed by another active day: "does she come back the next day?" */
  cameBackNextDay: number
  doors: Record<Door, DoorStats>
  songs: {
    started: number
    finished: number
    abandoned: number
    added: number
    listened: number
    bySong: SongStats[]
    bars: { practised: number; clean: number }
    parts: { played: number; learnt: number }
    /** "Tricky bit at bar 12?" after Stop: offered, practised, turned down (the rest she passed over). */
    barOffers: { shown: number; taken: number; declined: number }
  }
  journey: { practices: number; checksPassed: number; checksFailed: number; testOuts: number; left: number }
  /** Games finished, by game; `started` all games begun, so one stopped by the phone going dark still shows. */
  challenges: { race: number; staff: number; echo: number; chord: number; ear: number; read: number; left: number; started: number }
  /** Today's warm-up, played through: counted here, not among the songs. */
  warmUps: number
  studio: { opened: number; recorded: number; kept: number; played: number }
  suggestions: { accepted: number; declined: number }
  settingsChanged: { key: string; from: unknown; to: unknown; at: string; songId?: string }[]
  /**
   * `leftAt`: the step each unfinished setup was left on, counted, so a step that stops people shows;
   * `leftAfterS`: how long the wizard was open before it was left there, the middle one in seconds.
   */
  keyboard: { setupsDone: number; setupsLeft: number; leftAt: Record<string, number>; leftAfterS: Record<string, number>; lostMidSong: number }
}

/** A local calendar date, the phone's own time zone. */
export const localDate = (iso: string) => {
  const d = new Date(iso)
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
}

const nextDay = (date: string) => {
  const [y, m, d] = date.split('-').map(Number)
  return localDate(new Date(y, m - 1, d + 1, 12).toISOString())
}

const minutes = (ms: number) => Math.round((ms / 60000) * 10) / 10

/** Back within this long after KeyPath was hidden, it is the same sitting (ms). */
export const RESUME_MS = 10 * 60_000

export function summarise(records: readonly LogRecord[]): ProgressSummary {
  const doors = Object.fromEntries(DOORS.map((d) => [d, { opens: 0, firstOpens: 0, minutes: 0 }])) as Record<Door, DoorStats>
  const songs = new Map<string, SongStats>()
  const song = (id: string) => {
    if (!songs.has(id)) songs.set(id, { songId: id, started: 0, finished: 0, abandoned: 0, partsPlayed: 0, partsLearnt: 0, bestStars: null })
    return songs.get(id)!
  }
  const s: ProgressSummary = {
    from: records.length ? localDate(records[0].at) : null,
    to: records.length ? localDate(records[records.length - 1].at) : null,
    sessions: 0,
    minutes: 0,
    days: [],
    cameBackNextDay: 0,
    doors,
    songs: { started: 0, finished: 0, abandoned: 0, added: 0, listened: 0, bySong: [], bars: { practised: 0, clean: 0 }, parts: { played: 0, learnt: 0 }, barOffers: { shown: 0, taken: 0, declined: 0 } },
    journey: { practices: 0, checksPassed: 0, checksFailed: 0, testOuts: 0, left: 0 },
    challenges: { race: 0, staff: 0, echo: 0, chord: 0, ear: 0, read: 0, left: 0, started: 0 },
    warmUps: 0,
    studio: { opened: 0, recorded: 0, kept: 0, played: 0 },
    suggestions: { accepted: 0, declined: 0 },
    settingsChanged: [],
    keyboard: { setupsDone: 0, setupsLeft: 0, leftAt: {}, leftAfterS: {}, lostMidSong: 0 },
  }
  const days = new Set<string>()
  let sessionMs = 0
  let firstDoorTaken = true
  let open: { door: Door; since: number } | null = null
  /** When the last session ended, and the door she was in then: KeyPath comes back to the same screen. */
  let lastEnd: { at: number; door: Door | null } | null = null
  /**
   * When the session on screen began, until its end is logged. The phone can close KeyPath in the
   * background before that end is saved: then the session, and the door she was in, end at the
   * last thing she did, not at the next time KeyPath opens (which made a door's time outrun the
   * sessions'). `lastAt` is that last thing.
   */
  let openSince: number | null = null
  let lastAt = 0
  const leftMs: Record<string, number[]> = {}
  const closeDoor = (at: number) => {
    if (open) doors[open.door].minutes += (at - open.since) / 60000
    open = null
  }

  for (const r of records) {
    const t = Date.parse(r.at)
    const before = lastAt
    lastAt = t
    // The five-finger warm-up is a song only in name: a daily one would read as a song finished every day.
    // Any practice makes the day one she played, the warm-up included; opening KeyPath doesn't.
    if (PRACTICE_TYPES.has(r.type)) days.add(localDate(r.at))
    if ('songId' in r && r.songId === WARMUP_ID) {
      if (r.type === 'song_finished') s.warmUps++
      continue
    }
    switch (r.type) {
      case 'session_start': {
        if (openSince !== null) {
          // The last one never logged its end: it ended with its last record.
          closeDoor(before)
          sessionMs += Math.max(0, before - openSince)
          lastEnd = null
        }
        closeDoor(t)
        openSince = t
        // KeyPath hidden for a moment (the phone's file picker when adding a song, a glance at
        // another app, the screen going dark) is the same sitting, not a new one: back within
        // RESUME_MS, it carries on. A session is still logged as ended whenever KeyPath is hidden,
        // since the phone may close it unseen; it is only read back here as one.
        const resumed = lastEnd !== null && t - lastEnd.at <= RESUME_MS
        if (!resumed) {
          s.sessions++
          firstDoorTaken = false
        }
        // Back from a moment away, she is on the screen she left: that door's time goes on. After
        // a real break KeyPath may open afresh on Home, so the door waits to be opened again.
        else if (lastEnd?.door) open = { door: lastEnd.door, since: t }
        lastEnd = null
        break
      }
      case 'session_end':
        openSince = null
        lastEnd = { at: t, door: open?.door ?? null }
        closeDoor(t)
        sessionMs += r.durationMs
        break
      case 'door_left':
        // Back on Home: the door's time stops, rather than running on until the next door.
        if (open?.door === r.door) closeDoor(t)
        break
      case 'door_opened':
        closeDoor(t)
        doors[r.door].opens++
        if (!firstDoorTaken) doors[r.door].firstOpens++
        firstDoorTaken = true
        open = { door: r.door, since: t }
        break
      case 'song_started':
        s.songs.started++
        song(r.songId).started++
        break
      case 'song_finished': {
        s.songs.finished++
        const x = song(r.songId)
        x.finished++
        x.bestStars = Math.max(x.bestStars ?? 0, r.stars)
        break
      }
      case 'song_abandoned':
        s.songs.abandoned++
        song(r.songId).abandoned++
        break
      case 'song_added':
        s.songs.added++
        break
      case 'song_listened':
        s.songs.listened++
        break
      case 'song_part':
        // The whole song is the last step of the way, not a part: it counts as finished, above.
        if (r.part === 'whole') break
        s.songs.parts.played++
        song(r.songId).partsPlayed++
        if (r.passed) {
          s.songs.parts.learnt++
          song(r.songId).partsLearnt++
        }
        break
      case 'bar_offer':
        s.songs.barOffers[r.answer]++
        break
      case 'song_loop':
        s.songs.bars.practised++
        if (r.done) s.songs.bars.clean++
        break
      case 'journey_started':
        if (r.mode === 'practice') s.journey.practices++
        if (r.testOut) s.journey.testOuts++
        break
      case 'journey_finished':
        if (r.mode === 'check') {
          if (r.passed) s.journey.checksPassed++
          else s.journey.checksFailed++
        }
        break
      case 'journey_left':
        s.journey.left++
        break
      case 'challenge_started':
        s.challenges.started++
        break
      case 'challenge_finished':
        s.challenges[r.game]++
        break
      case 'challenge_left':
        s.challenges.left++
        break
      case 'studio_opened':
        s.studio.opened++
        break
      case 'studio_recorded':
        s.studio.recorded++
        break
      case 'studio_kept':
        s.studio.kept++
        break
      case 'studio_played':
        s.studio.played++
        break
      case 'suggestion':
        if (r.accepted) s.suggestions.accepted++
        else s.suggestions.declined++
        break
      case 'setting_changed':
        s.settingsChanged.push({ key: r.key, from: r.from, to: r.to, at: r.at, ...(r.songId ? { songId: r.songId } : {}) })
        break
      case 'keyboard_setup':
        if (r.outcome === 'done') s.keyboard.setupsDone++
        else {
          s.keyboard.setupsLeft++
          s.keyboard.leftAt[r.step] = (s.keyboard.leftAt[r.step] ?? 0) + 1
          ;(leftMs[r.step] ??= []).push(r.ms)
        }
        break
      case 'keyboard_lost':
        s.keyboard.lostMidSong++
        break
    }
  }
  // A session still open (the app is on screen now, or closed without its end) counts up to its last event.
  if (records.length) closeDoor(lastAt)
  if (openSince !== null) sessionMs += Math.max(0, lastAt - openSince)
  for (const [step, ms] of Object.entries(leftMs)) {
    const sorted = [...ms].sort((a, b) => a - b)
    s.keyboard.leftAfterS[step] = Math.round(sorted[Math.floor((sorted.length - 1) / 2)] / 1000)
  }

  for (const d of DOORS) doors[d].minutes = Math.round(doors[d].minutes * 10) / 10
  s.minutes = minutes(sessionMs)
  s.days = [...days].sort()
  s.cameBackNextDay = s.days.filter((d) => days.has(nextDay(d))).length
  s.songs.bySong = [...songs.values()].sort((a, b) => b.started + b.finished - (a.started + a.finished) || a.songId.localeCompare(b.songId))
  return s
}
