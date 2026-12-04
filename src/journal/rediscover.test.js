import { describe, it, expect } from 'vitest'
import { seeded, randomDelight, thisMonthBefore, forgotten, recentlyOpened, motifs, observations, thread, span } from './rediscover.js'

const J = [
  { id: '1', date: '2024-12-02', title: 'frost', entry: 'Frost ferns on the tram window.', tags: ['winter', 'tram'], people: ['Mara'] },
  { id: '2', date: '2025-04-11', title: 'blossom', entry: 'Blossom on the tram rails.', tags: ['spring', 'tram'], people: ['Mara'] },
  { id: '3', date: '2025-07-20', title: 'swim', entry: 'Cold lake, warm stones, the tram home.', tags: ['summer'], people: ['Mara', 'Ion'] },
  { id: '4', date: '2025-12-24', title: 'bells', entry: 'Bells from three churches at once.', tags: ['winter', 'sound'], people: ['Ion'] },
  { id: '5', date: '2026-10-03', title: 'chestnuts', entry: 'Chestnuts on the pavement, tram bell.', tags: ['autumn', 'tram'], people: ['Mara'] },
  { id: '6', date: '2026-11-30', title: 'tram light', entry: 'The tram windows lit gold.', tags: ['tram'], people: [] },
  { id: '7', date: '2026-12-01', title: 'first snow', entry: 'First snow, the tram slower.', tags: ['winter'], people: [] },
  { id: '8', date: '2026-12-03', title: 'kettle', entry: 'The kettle, the window, the snow.', tags: ['home'], people: [] },
]
const TODAY = '2026-12-04'

describe('seeded picks', () => {
  it('are stable for a seed and differ across seeds', () => {
    const a = seeded('x'), b = seeded('x'), c = seeded('y')
    const sa = [a(), a(), a()], sb = [b(), b(), b()], sc = [c(), c(), c()]
    expect(sa).toEqual(sb)
    expect(sa).not.toEqual(sc)
  })
  it('randomDelight avoids the one already shown', () => {
    expect(randomDelight(J, () => 0, '1').id).toBe('2')
    expect(randomDelight([], Math.random)).toBeNull()
  })
})

describe('ways back', () => {
  it('this month in earlier years, newest first', () => {
    expect(thisMonthBefore(J, TODAY).map(e => e.id)).toEqual(['4', '1'])
  })
  it('forgotten: old enough and not opened in a year (or ever); stable through the day', () => {
    const seen = { '2': '2026-11-01T10:00:00Z' }
    const a = forgotten(J, seen, { today: TODAY, n: 5 }).map(e => e.id).sort()
    expect(a).toEqual(['1', '3', '4']) // 2 was opened last month; 5–8 are too recent
    expect(forgotten(J, seen, { today: TODAY, n: 2 })).toEqual(forgotten(J, seen, { today: TODAY, n: 2 }))
  })
  it('recently opened, newest first, skipping ones no longer in the journal', () => {
    const seen = { '3': '2026-12-01T09:00:00Z', '7': '2026-12-03T09:00:00Z', gone: '2026-12-04T09:00:00Z' }
    expect(recentlyOpened(J, seen).map(e => e.id)).toEqual(['7', '3'])
  })
})

describe('motifs', () => {
  it('surfaces your tags and recurring words, ranked by how often', () => {
    const m = motifs(J, { minCount: 3 })
    expect(m[0]).toEqual(expect.objectContaining({ kind: 'tag', label: 'tram', count: 4 }))
    expect(m.find(x => x.label === 'winter')).toEqual(expect.objectContaining({ kind: 'tag', count: 3 }))
    // "tram" is also a tag, so the word folds into it rather than appearing twice
    expect(m.filter(x => x.label === 'tram')).toHaveLength(1)
  })
  it('span reads as months', () => {
    expect(span('2024-12-02', '2026-12-01')).toBe('December 2024 – December 2026')
  })
})

describe('thread', () => {
  it('describes a person: count, stretch, and who/what comes with them', () => {
    const t = thread(J, { person: 'mara' })
    expect(t).toEqual(expect.objectContaining({ count: 4, first: '2024-12-02', last: '2026-10-03', years: 3 }))
    expect(t.tags[0]).toEqual({ name: 'tram', count: 3 })
    expect(t.people).toEqual([]) // Ion appears with Mara once: not a pattern yet
  })
  it('is null for nothing', () => {
    expect(thread(J, { tag: 'nope' })).toBeNull()
  })
})

describe('observations', () => {
  it('are descriptive sentences with a filter for their evidence, and never grade a period', () => {
    const obs = observations(J, { today: TODAY })
    expect(obs.length).toBeGreaterThan(0)
    for (const o of obs) {
      expect(typeof o.query).toBe('string')
      expect(o.text).not.toMatch(/\b(better|worse|best|worst|more productive|less productive|streak|missed)\b/i)
    }
    expect(obs.find(o => o.kind === 'person').text).toBe('Mara appears in 4 delights, across spring, summer, autumn and winter.')
  })
  it('stays quiet on a small journal', () => {
    expect(observations(J.slice(0, 5), { today: TODAY })).toEqual([])
  })
})
