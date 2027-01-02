import { describe, expect, it } from 'vitest'
import { fakeTables } from '../../shared/fakeNotionTables'
import { EMPTY, type Library } from '../domain'
import { anExport, HISTORY, LANTERN, paused } from '../lib/fixtures/trakt'
import { settle } from '../lib/infer'
import { takeExport } from '../lib/merge'
import { readExport } from '../lib/trakt'
import { parseBackup, restored, fileOf } from './backup'
import { absorb, countUnsent, discard, elsewhere, importSaid, markTitle, markViewing, pull, push, sayImport, setUp, type Link } from './notion'

/** A device: a library, and a sync as the app does it. */
function device(link: Link, lib: Library = EMPTY) {
  const d = { lib, sync: async () => {
    const { ids } = await setUp(link)
    const got = await pull(link, ids, d.lib)
    d.lib = absorb(d.lib, got)
    await discard(link, got.twins)
    return push(link, ids, {
      library: () => d.lib,
      titleSent: (id, nid, sent) => { d.lib = { ...d.lib, titles: nid ? d.lib.titles.map((t) => (t.id === id ? markTitle(t, nid, sent) : t)) : d.lib.titles.filter((t) => t.id !== id) } },
      viewingSent: (id, nid, sent) => { d.lib = { ...d.lib, viewings: nid ? d.lib.viewings.map((v) => (v.id === id ? markViewing(v, nid, sent) : v)) : d.lib.viewings.filter((v) => v.id !== id) } },
    }, '2026-04-01')
  } }
  return d
}
const filled = async () => takeExport(EMPTY, await readExport(anExport(HISTORY, { 'watched-playback.json': [paused('2026-03-09T20:00:00.000Z', 12, { type: 'episode', episode: { season: 1, number: 1 }, show: LANTERN })] }))).library
const sorted = (l: Library) => ({ titles: [...l.titles].sort((a, b) => a.id.localeCompare(b.id)), viewings: [...l.viewings].sort((a, b) => a.id.localeCompare(b.id)) })
const tidy = (x: unknown) => JSON.parse(JSON.stringify(x))

describe('Notion as the record', () => {
  it('gives an empty device everything, exactly', async () => {
    const n = fakeTables()
    const a = device(n.link, await filled())
    a.lib = { ...a.lib, titles: a.lib.titles.map((t, i) => (i ? t : { ...t, mine: { says: 'watching', note: 'With Ana', marks: { '1x3': 'skipped' } }, minutes: 47, poster: 'https://p/1', stremio: { on: '2026-04-01', library: false, resume: true, through: true, last: '2026-03-01T19:30:00.000Z', percent: 12, at: '2x3', watched: true, ticked: 4, ticks: '2x1-2,4 at 11', plays: 6, added: '2026-01-02' } })) }
    const ahead = { latest: { key: '2x4', day: '2026-04-01' }, next: { key: '2x5', day: '2026-04-08' }, later: [{ key: '2x6', day: '2026-04-15' }, { key: '3x1', day: '2027-01-08' }] }
    a.lib.titles[0] = { ...a.lib.titles[0], details: { ...a.lib.titles[0].details, on: '2026-04-01', ...ahead } }
    a.lib.viewings.push({ id: 's-tt100001-2x4', title: 'tt100001', at: '2026-03-20', season: 2, episode: 4, by: 'stremio', about: true, unsent: true })
    expect(await a.sync()).toEqual([])
    expect(countUnsent(a.lib)).toBe(0)
    const b = device(n.link)
    await b.sync()
    expect(tidy(sorted(b.lib))).toEqual(tidy(sorted(a.lib)))
    expect(b.lib.titles.find((t) => t.id === a.lib.titles[0].id)?.details).toMatchObject(ahead)
  })
  it('has rows a person can read', async () => {
    const n = fakeTables()
    await device(n.link, settle(await filled())).sync()
    const t = n.rows(/titles/i).find((r) => r.properties.Name.title[0].text.content === 'The Harbour').properties
    expect([t.Status.select.name, t['Episodes seen'].number, t['Filled in'].rich_text[0].text.content]).toEqual(['Begun', 5, 'S1 E3'])
    const v = n.rows(/diary/i).find((r) => r.properties.Episode.number === 4).properties
    expect([v.Name.title[0].text.content, v.Title.relation.length, v.Counts.checkbox]).toEqual(['The Harbour, S1 E4', 1, true])
  })
  it('renames a column that had another name, with what is in it', async () => {
    const n = fakeTables()
    const a = device(n.link, settle(await filled()))
    await a.sync()
    const titles = [...n.dbs.values()].find((d) => /titles/i.test(d.title))!
    titles.properties['Missing episodes'] = titles.properties['Filled in']
    delete titles.properties['Filled in']; delete titles.properties.Cover
    const asked: any[] = []
    n.refuseWhen((path, body) => { if (path.startsWith('databases/') && body?.properties) asked.push(body.properties); return null })
    await setUp(n.link)
    n.refuseWhen(null)
    expect(asked).toHaveLength(1)
    expect(asked[0]['Missing episodes']).toEqual({ name: 'Filled in' })
    expect(Object.keys(asked[0]).sort()).toEqual(['Cover', 'Missing episodes'])
    expect(n.rows(/titles/i).some((r) => r.properties['Filled in']?.rich_text[0]?.text.content === 'S1 E3')).toBe(true)
  })
  it('puts a filled-in episode on the day of the next, and leaves the day you gave it in Notion', async () => {
    const n = fakeTables()
    const a = device(n.link, settle(await filled()))
    await a.sync()
    const row = n.rows(/diary/i).find((r) => r.properties.Episode.number === 3)
    expect([row.properties.Watched.date.start, row.properties['Noted by'].select.name]).toEqual(['2026-03-04', 'Filled in'])
    row.properties.Watched = { date: { start: '2026-03-03' } }
    await a.sync()
    a.lib = settle(a.lib)
    expect(a.lib.viewings.find((v) => v.episode === 3)).toMatchObject({ at: '2026-03-03', by: 'hand' })
  })
  it('takes a filled-in episode whose row was deleted in Notion as skipped', async () => {
    const n = fakeTables()
    const a = device(n.link, settle(await filled()))
    await a.sync()
    const rows = n.rows(/diary/i)
    rows.splice(rows.findIndex((r) => r.properties.Episode.number === 3), 1)
    await a.sync()
    a.lib = settle(a.lib)
    expect(a.lib.viewings.some((v) => v.episode === 3)).toBe(false)
    expect(a.lib.titles.find((t) => t.title === 'The Harbour')!.mine.marks).toEqual({ '1x3': 'skipped' })
  })
  it('goes on where it stopped, and writes nothing twice', async () => {
    const n = fakeTables()
    const a = device(n.link, await filled())
    let left = 5
    n.refuseWhen((path, body) => (path === 'pages' && body.parent && left-- <= 0 ? 500 : null))
    await expect(a.sync()).rejects.toThrow()
    expect(countUnsent(a.lib)).toBe(5)
    n.refuseWhen(null)
    await a.sync()
    expect([n.rows(/titles/i).length, n.rows(/diary/i).length, countUnsent(a.lib)]).toEqual([4, 6, 0])
    const before = n.calls.length
    await a.sync()
    expect(n.calls.slice(before).filter((c) => c.startsWith('PATCH') || c === 'POST pages')).toEqual([])
  })
  it('makes one of the same export brought in on two devices', async () => {
    const n = fakeTables()
    const [a, b] = [device(n.link, await filled()), device(n.link, await filled())]
    await a.sync(); await b.sync(); await a.sync()
    expect([n.rows(/titles/i).length, n.rows(/diary/i).length]).toEqual([4, 6])
    expect(b.lib.viewings).toHaveLength(6)
  })
  it('throws out the second of two rows for the same thing, and its evenings stay', async () => {
    const n = fakeTables()
    const a = device(n.link, await filled())
    await a.sync()
    const rows = n.rows(/titles/i)
    const row = rows.find((r) => r.properties.Name.title[0].text.content === 'The Harbour')
    rows.push({ ...structuredClone(row), id: 'aaa' })
    await a.sync()
    expect(rows).toHaveLength(4)
    const kept = rows.find((r) => r.properties.Name.title[0].text.content === 'The Harbour').id
    expect(n.rows(/diary/i).filter((r) => r.properties.Season.number === 1).every((r) => r.properties.Title.relation[0].id === kept)).toBe(true)
  })
  it('takes what you deleted in Notion for deleted, and keeps a title whose evenings are still there', async () => {
    const n = fakeTables()
    const a = device(n.link, await filled())
    await a.sync()
    const diary = n.rows(/diary/i)
    diary.splice(diary.findIndex((r) => r.properties['App ID'].rich_text[0].text.content === 't1'), 1)
    const titles = n.rows(/titles/i)
    titles.splice(titles.findIndex((r) => r.properties.Name.title[0].text.content === 'The Harbour'), 1)
    await a.sync()
    expect(a.lib.viewings.some((v) => v.id === 't1')).toBe(false)
    expect(titles.some((r) => r.properties.Name.title[0].text.content === 'The Harbour')).toBe(true)
  })
  it('brings your word from one device to the other, and takes a viewing out everywhere', async () => {
    const n = fakeTables()
    const a = device(n.link, await filled())
    await a.sync()
    const b = device(n.link)
    await b.sync()
    b.lib = { titles: b.lib.titles.map((t) => (t.id === 'tt200001' ? { ...t, mine: { note: 'Again in winter' }, unsent: { mine: true } } : t)), viewings: b.lib.viewings.map((v) => (v.id === 't7' ? { ...v, gone: true } : v)) }
    await b.sync(); await a.sync()
    expect(a.lib.titles.find((t) => t.id === 'tt200001')?.mine.note).toBe('Again in winter')
    expect([a.lib.viewings.length, b.lib.viewings.length, n.rows(/diary/i).length]).toEqual([5, 5, 5])
  })
  it('counts a row you typed into Notion yourself', async () => {
    const n = fakeTables()
    const a = device(n.link, await filled())
    await a.sync()
    const film = n.rows(/titles/i).find((r) => r.properties.Name.title[0].text.content === 'A Cold Coast').id
    n.rows(/diary/i).push({ id: 'typed', properties: { Name: { title: [] }, Title: { relation: [{ id: film }] }, Watched: { date: { start: '2026-03-30' } }, Where: { rich_text: [{ text: { content: 'Cinema Aurora' } }] }, Counts: { checkbox: false } } })
    await a.sync()
    expect(a.lib.viewings.find((v) => v.notionId === 'typed')).toMatchObject({ title: 'tt200001', at: '2026-03-30', where: 'Cinema Aurora', by: 'hand' })
    expect(n.rows(/diary/i).find((r) => r.id === 'typed').properties.Counts.checkbox).toBe(true)
  })
  it('sends everything to another page', async () => {
    const [n, m] = [fakeTables(), fakeTables('other')]
    const a = device(n.link, await filled())
    await a.sync()
    const b = device(m.link, elsewhere(a.lib))
    await b.sync()
    expect([m.rows(/titles/i).length, m.rows(/diary/i).length]).toEqual([4, 6])
  })
  it('tells every device when an export was last added', () => { expect(importSaid(sayImport('2026-04-01T10:20:30.000Z', '2026-03-31'))).toEqual({ at: '2026-04-01T10:20:00.000Z', upTo: '2026-03-31' }) })
})
describe('a backup', () => {
  it('comes back whole, and is sent again', async () => {
    const lib = await filled()
    const r = parseBackup(tidy(fileOf(lib)))
    expect(r.ok && restored(r.value).viewings.length).toBe(6)
    expect(parseBackup({ app: 'marginalia' }).ok).toBe(false)
    expect(parseBackup({ app: 'end-credits', version: 1, exportedAt: '2026-01-01', library: { titles: [{}], viewings: [] } }).ok).toBe(false)
  })
})
