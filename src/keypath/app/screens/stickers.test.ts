import { describe, expect, it } from 'vitest'
import type { LogEvent, LogRecord } from '../log'
import { memoryStore } from '../store'
import { earnedStickers, markSeen, monthsAfter, seenStickers, stickerState, STICKERS } from './stickers'

const at = (day: string, e: LogEvent): LogRecord => ({ ...e, at: new Date(`${day}T10:00:00`).toISOString(), profileId: 'p' }) as LogRecord

describe('stickers', () => {
  it('none for a new player, and each earned by its first', () => {
    expect(earnedStickers([]).size).toBe(0)
    const r = [
      at('2026-09-20', { type: 'song_finished', songId: 'x', practice: 'right', stars: 2, score: 0.8, hit: 8, total: 10, wrong: 1 }),
      at('2026-09-21', { type: 'song_finished', songId: 'x', practice: 'right', stars: 3, score: 1, hit: 10, total: 10, wrong: 0 }),
      at('2026-09-21', { type: 'journey_finished', step: 'fingers', mode: 'check', passed: true, wrong: 1, ms: 1 }),
      at('2026-09-22', { type: 'song_loop', songId: 'x', practice: 'right', bar: 2, passes: 3, done: true, tempo: 1 }),
    ]
    const earned = earnedStickers(r)
    expect(earned.get('firstSong')).toBe('2026-09-20')
    expect(earned.get('threeStars')).toBe('2026-09-21')
    expect(earned.get('fingers')).toBe('2026-09-21')
    expect(earned.get('cleanBar')).toBe('2026-09-22')
    // One wrong key: passed, but not the clean-step sticker.
    expect(earned.has('cleanStep')).toBe(false)
  })

  it('the warm-up is a day of practice and nothing about songs', () => {
    const warm = (day: string, three = false) => [
      at(day, { type: 'song_started', songId: 'starter:warmup', practice: 'both', tempo: 1, mode: 'wait' }),
      at(day, { type: 'song_finished', songId: 'starter:warmup', practice: 'both', stars: three ? 3 : 2, score: 1, hit: 10, total: 10, wrong: 0 }),
    ]
    // Three stars, both hands, a first song finished: none of it counts for the warm-up.
    expect(earnedStickers(warm('2026-09-20', true)).size).toBe(0)
    // But seven days of it are seven days.
    const week = ['2026-09-01', '2026-09-02', '2026-09-03', '2026-09-04', '2026-09-05', '2026-09-06', '2026-09-07'].flatMap((d) => warm(d))
    expect([...earnedStickers(week).keys()]).toEqual(['week'])
  })

  it('a week of practice days: seven days she played, not necessarily in a row', () => {
    const days = ['2026-09-01', '2026-09-03', '2026-09-04', '2026-09-08', '2026-09-10', '2026-09-11']
    const r = days.map((d) => at(d, { type: 'song_started', songId: 'x', practice: 'right', tempo: 1, mode: 'wait' }))
    expect(earnedStickers(r).has('week')).toBe(false)
    r.push(at('2026-09-11', { type: 'journey_started', step: 'cde', mode: 'check', testOut: false }))
    expect(earnedStickers(r).has('week')).toBe(false)
    r.push(at('2026-09-15', { type: 'challenge_started', game: 'echo', level: 1 }))
    expect(earnedStickers(r).get('week')).toBe('2026-09-15')
  })

  it('three months, six months and a year: kept at it that long since the first practice day', () => {
    const played = (day: string) => at(day, { type: 'song_started', songId: 'x', practice: 'right', tempo: 1, mode: 'wait' })
    const r = [played('2026-01-15'), played('2026-04-14')]
    expect(earnedStickers(r).has('threeMonths')).toBe(false)
    r.push(played('2026-04-20'))
    expect(earnedStickers(r).get('threeMonths')).toBe('2026-04-20')
    expect(earnedStickers(r).has('sixMonths')).toBe(false)
    r.push(played('2026-07-15'), played('2027-01-14'))
    expect(earnedStickers(r).get('sixMonths')).toBe('2026-07-15')
    expect(earnedStickers(r).has('year')).toBe(false)
    r.push(played('2027-01-15'))
    expect(earnedStickers(r).get('year')).toBe('2027-01-15')
    // Only practice counts: opening the app on the day isn't enough.
    const idle = [played('2026-01-15'), at('2026-05-01', { type: 'door_opened', door: 'songs' })]
    expect(earnedStickers(idle).has('threeMonths')).toBe(false)
  })

  it('counts months on the calendar, kept inside short months', () => {
    expect(monthsAfter('2026-01-15', 3)).toBe('2026-04-15')
    expect(monthsAfter('2026-01-31', 3)).toBe('2026-04-30')
    expect(monthsAfter('2026-11-30', 3)).toBe('2027-02-28')
    expect(monthsAfter('2027-11-29', 3)).toBe('2028-02-29')
    expect(monthsAfter('2026-09-25', 12)).toBe('2027-09-25')
  })

  it('every sticker has its own id', () => {
    expect(new Set(STICKERS.map((s) => s.id)).size).toBe(STICKERS.length)
    expect(STICKERS.length).toBe(35)
  })

  it('the milestones that depend on what came before', () => {
    const fin = (day: string, songId: string, practice = 'right') => at(day, { type: 'song_finished', songId, practice, stars: 2, score: 0.8, hit: 8, total: 10, wrong: 1 })
    const start = (day: string, songId: string, mode: string) => at(day, { type: 'song_started', songId, practice: 'right', tempo: 1, mode })
    const r = [
      start('2026-09-20', 'a', 'wait'),
      fin('2026-09-20', 'a'),
      start('2026-09-21', 'b', 'running'),
      fin('2026-09-21', 'b'),
      fin('2026-09-22', 'c', 'both'),
      fin('2026-09-22', 'a'),
      fin('2026-09-23', 'd'),
      fin('2026-09-24', 'e'),
      at('2026-09-24', { type: 'song_part', songId: 'e', practice: 'right', part: 'whole', passed: true, wrong: 0 }),
      at('2026-09-25', { type: 'song_part', songId: 'f', practice: 'right', part: 'p1', passed: true, wrong: 0 }),
      at('2026-09-25', { type: 'song_part', songId: 'f', practice: 'right', part: 'whole', passed: true, wrong: 1 }),
      at('2026-09-25', { type: 'challenge_finished', game: 'echo', level: 2, score: 5, best: true, ms: 1 }),
      at('2026-09-25', { type: 'today_done' }),
    ]
    const earned = earnedStickers(r, (id) => (id === 'd' ? 3 : 1))
    // Finished after a start with a clock, not the first one (Wait for it).
    expect(earned.get('inTime')).toBe('2026-09-21')
    expect(earned.get('bothHands')).toBe('2026-09-22')
    // Five different songs: a, b, c, d, e (a twice counts once).
    expect(earned.get('fiveSongs')).toBe('2026-09-24')
    expect(earned.get('harder')).toBe('2026-09-23')
    // The whole song of e without parts learnt first doesn't count; f's does.
    expect(earned.get('wholeInParts')).toBe('2026-09-25')
    expect(earned.get('echoAll')).toBe('2026-09-25')
    expect(earned.get('today')).toBe('2026-09-25')
    expect(earned.has('journeyDone')).toBe(false)
  })

  it('every Journey step passed, in any order, is the Journey sticker', () => {
    const steps = ['middleC', 'fingers', 'cde', 'fiveFinger', 'chord', 'twoHands', 'notation', 'leftHand', 'blackKeys', 'readingHigher']
    const r = steps.map((step) => at('2026-09-25', { type: 'journey_finished', step, mode: 'check', passed: true, wrong: 1, ms: 1 }))
    expect(earnedStickers(r.slice(0, -1)).has('journeyDone')).toBe(false)
    expect(earnedStickers(r).get('journeyDone')).toBe('2026-09-25')
    expect(earnedStickers(r).get('reading')).toBe('2026-09-25')
  })

  it('remembers which have been shown, per player', async () => {
    const store = memoryStore()
    await markSeen(store, 'nora', ['firstSong'])
    await markSeen(store, 'nora', ['threeStars', 'firstSong'])
    expect(await seenStickers(store, 'nora')).toEqual(new Set(['firstSong', 'threeStars']))
    expect(await seenStickers(store, 'gabriel')).toEqual(new Set())
  })

  describe('the platinum ones', () => {
    const fin = (songId: string, more: Partial<LogRecord> = {}) => at('2026-09-22', { type: 'song_finished', songId, practice: 'both', stars: 3, score: 1, hit: 10, total: 10, wrong: 0, ...more } as LogEvent)
    const many = (n: number) => Array.from({ length: n }, (_, i) => `s${i}`)

    it('are all counted from nothing, and have a goal well past the first try', () => {
      const { earned, progress } = stickerState([])
      const far = STICKERS.filter((s) => s.platinum)
      expect(far.length).toBe(12)
      expect([...progress.values()].every((n) => n === 0)).toBe(true)
      expect(far.every((s) => s.platinum!.goal >= 3)).toBe(true)
      expect(earned.size).toBe(0)
    })

    it('songs: different ones, three stars, both hands, Harder at the time, read from the staff', () => {
      const r = many(9).flatMap((id) => [at('2026-09-22', { type: 'song_started', songId: id, practice: 'both', tempo: 1, mode: 'wait', view: 'written' }), fin(id, { level: 3 } as Partial<LogRecord>), fin(id)])
      expect(Object.fromEntries(stickerState(r).progress)).toMatchObject({ p25Songs: 9, pBothHands: 9, pWritten: 9, pHarder: 5 })
      expect(earnedStickers(r).has('pBothHands')).toBe(false)
      // Two stars, or one hand, or falling notes don't add to it.
      const extra = [fin('t', { stars: 2 } as Partial<LogRecord>), fin('u', { practice: 'right' } as Partial<LogRecord>), at('2026-09-22', { type: 'song_started', songId: 'v', practice: 'both', tempo: 1, mode: 'wait' })]
      expect(stickerState([...r, ...extra]).progress.get('pBothHands')).toBe(9)
      const ten = earnedStickers([...r, ...extra, fin('v')])
      expect(ten.has('pBothHands')).toBe(true)
      expect(ten.has('pWritten')).toBe(false)
      expect(earnedStickers(many(25).map((id) => fin(id))).has('p25Songs')).toBe(true)
    })

    it('a perfect round of each game, only at the hardest level', () => {
      const game = (g: 'echo' | 'ear' | 'read' | 'race', level: number, score: number) => at('2026-09-22', { type: 'challenge_finished', game: g, level, score, best: false, ms: 1 })
      const r = [game('echo', 3, 5), game('ear', 3, 5), game('read', 2, 5), game('read', 3, 4), game('race', 3, 30)]
      expect(stickerState(r).progress.get('pGames')).toBe(2)
      expect(earnedStickers([...r, game('read', 3, 5)]).has('pGames')).toBe(true)
    })

    it('all four doors in one week: Monday to Sunday, ten of them', () => {
      const four = (monday: string, sunday: string) => [
        at(monday, { type: 'song_started', songId: 'x', practice: 'right', tempo: 1, mode: 'wait' }),
        at(monday, { type: 'journey_started', step: 'cde', mode: 'practice', testOut: false }),
        at(monday, { type: 'challenge_started', game: 'echo', level: 1 }),
        at(sunday, { type: 'studio_recorded', ms: 1, notes: 1, style: false }),
      ]
      // 21 September 2026 is a Monday.
      expect(stickerState(four('2026-09-21', '2026-09-27')).progress.get('pDoors')).toBe(1)
      expect(stickerState(four('2026-09-21', '2026-09-28')).progress.get('pDoors')).toBe(0)
    })

    it('days and years, which the warm-up counts for too', () => {
      const warm = (day: string) => at(day, { type: 'song_started', songId: 'starter:warmup', practice: 'both', tempo: 1, mode: 'wait' })
      const { earned, progress } = stickerState([warm('2026-01-31'), warm('2027-12-30')])
      expect(progress.get('pTwoYears')).toBe(22)
      expect(progress.get('pHundredDays')).toBe(2)
      expect(earned.has('pTwoYears')).toBe(false)
      expect(earnedStickers([warm('2026-01-31'), warm('2028-01-31')]).get('pTwoYears')).toBe('2028-01-31')
    })

    it('the last asks for every other, and stays last', () => {
      const all = STICKERS[STICKERS.length - 1]
      expect(all.id).toBe('pAll')
      expect(all.platinum!.goal).toBe(STICKERS.length - 1)
      expect(stickerState([fin('x')]).progress.get('pAll')).toBe(earnedStickers([fin('x')]).size)
    })
  })
})
