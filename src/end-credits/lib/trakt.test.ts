import { describe, expect, it } from 'vitest'
import { anExport, COAST, ep, exportOf, film, HARBOUR, HISTORY, LANTERN, paused } from './fixtures/trakt'
import { readExport } from './trakt'

describe('the export from Trakt', () => {
  it('gives the plays of every history file, and never opens the one about you', async () => {
    const x = await readExport(anExport())
    expect(x.plays.map((p) => p.id)).toEqual([1, 2, 3, 4, 5, 6, 7])
    expect(x.titles.map((t) => [t.id, t.kind, t.title])).toEqual([['tt200001', 'film', 'A Cold Coast'], ['tt100001', 'series', 'The Harbour'], ['trakt-film-802', 'film', 'Nobody’s Film']])
    expect(x.plays[1]).toEqual({ id: 2, title: 'tt100001', at: '2026-03-02T20:00:00.000Z', season: 1, episode: 1, name: 'Part 1' })
  })
  it('keeps no seconds, as Notion doesn’t', async () => { expect((await readExport(anExport())).plays[0].at).toBe('2026-03-01T19:30:00.000Z') })
  it('counts what has no day and what makes no sense, and goes on', async () => {
    const x = await readExport(anExport([...HISTORY, film(8, '1970-01-01T00:00:00.000Z', COAST), { id: 9, watched_at: '2026-01-01T00:00:00Z' }, null, ep(10, '2026-04-01T20:00:00Z', HARBOUR, NaN, 1)]))
    expect([x.plays.length, x.undated, x.odd]).toEqual([7, 1, 3])
  })
  it('knows where you stopped, and of what', async () => {
    const x = await readExport(anExport(HISTORY, { 'watched-playback.json': [paused('2026-03-09T20:00:00.000Z', 41.7, { type: 'episode', episode: { season: 2, number: 3 }, show: LANTERN })] }))
    expect(x.left).toEqual([{ title: 'tt100002', percent: 42, at: '2026-03-09T20:00:00.000Z', season: 2, episode: 3 }])
    expect(x.titles.some((t) => t.id === 'tt100002')).toBe(true)
  })
  it('says so when it is something else, or damaged', async () => {
    await expect(readExport(new Blob(['hello']))).rejects.toThrow(/isn’t a ZIP/)
    await expect(readExport(exportOf({ 'holiday.json': [] }))).rejects.toThrow(/no watching history/)
    await expect(readExport(exportOf({ 'watched-history-1.json': '{"cut off' }))).rejects.toThrow(/can’t be read/)
  })
})
