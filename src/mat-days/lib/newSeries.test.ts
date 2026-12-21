// Would the app have noticed each past January series, had it not been written
// in? Replayed on the channel's real titles, one year at a time.
import { describe, expect, it } from 'vitest'
import { BUILT_IN_SERIES } from '../data/series'
import fixture from './__fixtures__/ywa-titles.json'
import { videoToRecord } from './channel'
import { rereadChannelSeries } from './migrations'
import { findNewSeries, readSeriesTitle } from './newSeries'
import { customSeries } from './series'
import type { Session } from '../domain/types'

const uploads = (fixture as unknown as { titles: [string, string][] }).titles.map(([title, publishedAt]) => ({ title, publishedAt }))
const upTo = (iso: string) => uploads.filter((u) => u.publishedAt <= iso)
const without = (id: string) => BUILT_IN_SERIES.filter((d) => d.id !== id)

describe('noticing a series the app doesn’t know', () => {
  // What had been uploaded by the 10th of each January.
  it.each([
    ['yoga-camp-2016', '2016-01-10', 'Yoga Camp'], ['revolution-2017', '2017-01-10', 'Revolution'], ['true-2018', '2018-01-10', 'TRUE'],
    ['dedicate-2019', '2019-01-10', 'Dedicate'], ['home-2020', '2020-01-10', 'Home'], ['breath-2021', '2021-01-10', 'BREATH'],
    ['move-2022', '2022-01-10', 'MOVE'], ['center-2023', '2023-01-10', 'CENTER'], ['flow-2024', '2024-01-10', 'Flow'],
    ['prana-2025', '2025-01-10', 'Prana'], ['return-2026', '2026-01-10', 'Return'],
  ])('%s, on %s', (id, today, name) => {
    const known = without(id).filter((d) => d.year! < Number(today.slice(0, 4)))
    const offers = findNewSeries(upTo(today), known, new Date(`${today}T12:00:00Z`))
    expect(offers.map((o) => o.name.toLowerCase())).toEqual([name.toLowerCase()])
    expect(offers[0].days[0]).toBe(1)
  })

  it('takes the length only from a title that states it, and sees a weekly rhythm', () => {
    const at = (id: string, today: string) => findNewSeries(upTo(today), without(id), new Date(`${today}T12:00:00Z`))[0]
    expect(at('center-2023', '2022-12-20')).toMatchObject({ length: 30, unit: 'Day', days: [] })
    expect(at('prana-2025', '2025-01-03')).toMatchObject({ length: 7, unit: 'Day', days: [1, 2, 3] })
    expect(at('return-2026', '2026-01-18')).toMatchObject({ length: 4, unit: 'Week', days: [1, 2, 3] })
    expect(findNewSeries([{ title: 'Rise - Day 1 - Open', publishedAt: '2027-01-01' }], BUILT_IN_SERIES, new Date('2027-01-02'))[0])
      .toEqual({ name: 'Rise', length: null, unit: 'Day', days: [1] })
  })

  it('offers nothing, at any time in the channel’s history, once every series is known', () => {
    const wrong = new Set<string>()
    for (let y = 2013; y <= 2026; y++) for (let m = 1; m <= 12; m++) {
      const today = `${y}-${String(m).padStart(2, '0')}-28`
      for (const o of findNewSeries(upTo(today), BUILT_IN_SERIES, new Date(`${today}T12:00:00Z`))) wrong.add(`${today} ${o.name}`)
    }
    expect([...wrong]).toEqual([])
  })

  it('ignores old uploads, undated ones, and a lone later day', () => {
    const now = new Date('2027-01-10')
    expect(findNewSeries([
      { title: 'Rise - Day 1 - Open', publishedAt: '2026-01-01' }, { title: 'Glow - Day 1', publishedAt: null }, { title: 'Calm - Day 9', publishedAt: '2027-01-09' },
    ], BUILT_IN_SERIES, now)).toEqual([])
  })

  it('reads each title format the channel has used', () => {
    expect(readSeriesTitle('Day 8 - Snuggle  |  RISE - A 30 Day Yoga Journey')).toMatchObject({ name: 'RISE', day: 8, length: 30 })
    expect(readSeriesTitle('Unwind  -  Rise - Day 25')).toMatchObject({ name: 'Rise', day: 25 })
    expect(readSeriesTitle('Rise – 2 – Ground')).toMatchObject({ name: 'Rise', day: 2 })
    expect(readSeriesTitle('Yoga for Your Core | Hands Free')).toBeNull()
  })
})

describe('your own series take their days from titles', () => {
  const rise = customSeries('Rise', 30, 'Day', 'Yoga With Adriene')
  const defs = [...BUILT_IN_SERIES, rise]
  const video = (title: string) => ({ videoId: 'aaaaaaaaaaa', title, description: '', publishedAt: '2027-01-03', durationSeconds: 1200 })
  const session = (id: string, title: string): Session => ({ id, title, tags: ['from-channel'] }) as unknown as Session

  it('on import, and for sessions already in the library', () => {
    expect(videoToRecord(video('Rise - Day 3 - Open'), undefined, defs)).toMatchObject({ series: 'Rise', seriesDay: 3 })
    expect(videoToRecord(video('Rise - Day 3 - Open')).series).toBeUndefined()
    expect(rereadChannelSeries([session('a', 'Rise - Day 3 - Open')], defs)[0]).toMatchObject({ series: 'Rise', seriesDay: 3 })
  })

  it('never takes a day from a built-in series', () => {
    const flow = customSeries('Flow', 30, 'Day', 'Me')
    const curious = customSeries('Curious', 30, 'Day', 'Me')
    expect(videoToRecord(video('Flow - Day 21 - Curious'), undefined, [...BUILT_IN_SERIES, flow, curious])).toMatchObject({ series: 'FLOW', seriesDay: 21 })
  })
})
