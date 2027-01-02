import { describe, expect, it } from 'vitest'
import type { Title } from '../domain'
import { stateOf } from '../app/reminders'
import { aheadOf, announced, calendarHref, coming, howMany } from './coming'
import { learn, learnt } from './details'
import { itemsOf } from './view'

const today = '2026-04-01'
const ep = (episode: number, released: string, season = 2) => ({ season, episode, released: `${released}T08:00:00.000Z` })
const META = { name: 'Harbour; Lights', status: 'Continuing', videos: [ep(1, '2026-01-02', 1), ep(2, '2026-01-09', 1), ep(3, '2026-04-22'), ep(1, '2026-04-08'), ep(2, '2026-04-15'), ep(10, '2026-04-22'), ep(4, '2026-04-22')] }
const T: Title = { id: 'tt9000002', imdb: 'tt9000002', kind: 'series', title: 'Harbour; Lights', mine: {} }
const lib = (mine: Title['mine'] = {}) => learn({ titles: [{ ...T, mine }], viewings: [{ id: 'a', title: T.id, season: 1, episode: 2, at: '2026-01-10', by: 'hand' }] }, new Map([[T.id, learnt(META, 'series', today)]]), today)
const items = (mine?: Title['mine'], day = today) => itemsOf(lib(mine), day)
const file = (of: ReturnType<typeof announced>) => decodeURIComponent(calendarHref(of, new Date('2026-04-01T10:00:00Z')).split('charset=utf-8,')[1]).replace(/\r\n /g, '')

describe('what is upcoming', () => {
  it('is every episode with a day, and those of one day stand together', () => {
    expect(announced(items(), today).map((c) => [c.day, c.ep])).toEqual([['2026-04-08', 'S2 E1'], ['2026-04-15', 'S2 E2'], ['2026-04-22', 'S2 E3, S2 E4, S2 E10']])
    expect(howMany(announced(items(), today))).toBe(5)
    expect(aheadOf({ ...T, details: { on: today, next: { key: '3x1', day: '2026-05-01' }, later: [{ key: '3x2', day: '2026-05-01' }, { key: '3x3', day: '2026-05-01' }] } }, today)[0].ep).toBe('S3 E1 to E3')
  })
  it('moves on by itself when a day has gone by', () => {
    expect(coming(items(), today).map((c) => c.ep)).toEqual(['S2 E1'])
    expect(coming(items({}, '2026-04-09'), '2026-04-09').map((c) => c.ep)).toEqual(['S2 E2'])
    expect(coming(items({}, '2026-04-23'), '2026-04-23')).toEqual([])
  })
  it('leaves out what you dropped, in the calendar and in the reminders', () => {
    expect(announced(items({ says: 'dropped' }), today)).toEqual([])
    expect(stateOf(true, announced(items({ says: 'dropped' }), today))).toEqual({ on: true, soon: [] })
    expect(stateOf(false, announced(items(), today)).soon).toEqual([])
  })
  it('goes to a calendar as whole days, each under a name that stays when its day moves', () => {
    const ics = file(announced(items(), today))
    expect(ics.match(/BEGIN:VEVENT/g)).toHaveLength(3)
    expect(ics).toContain('SUMMARY:Harbour\\; Lights S2 E1\r\n')
    expect(ics).toContain('DTSTART;VALUE=DATE:20260408\r\nDTEND;VALUE=DATE:20260409\r\n')
    expect(ics).toContain('URL:https://web.stremio.com/#/detail/series/tt9000002/tt9000002%3A2%3A1')
    const moved = announced(items(), today).map((c) => ({ ...c, day: '2026-06-01' }))
    expect(file(moved).match(/UID:.*/g)).toEqual(ics.match(/UID:.*/g))
  })
})
