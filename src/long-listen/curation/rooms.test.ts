import { describe, it, expect, beforeEach } from 'vitest'
import { Journey } from './journey'
import { Repo, memoryStore } from '../store/repo'
import type { CuratorClient, CuratedItem, ProgrammeResponse, ThemesResponse } from './api'
import { curatorIn, otherRoomContext } from './otherRoom'
import { firstWeekKey, journeyWeekNumber } from '../domain/week'

// The two rooms in parallel (app/room.ts): each a store of its own, run side by side in the same weeks.

function fakeCurator(script: Partial<Record<string, (payload: any, n: number) => unknown>>, delayMs = 0) {
  const calls: { op: string; payload: any }[] = []
  const client: CuratorClient = {
    async call<T>(op: string, payload: unknown): Promise<T> {
      calls.push({ op, payload })
      if (delayMs) await new Promise((r) => setTimeout(r, delayMs))
      const fn = script[op]
      if (!fn) throw new Error(`unexpected curator call: ${op}`)
      return fn(payload, calls.filter((c) => c.op === op).length) as T
    },
  }
  return { client, calls }
}

const item = (composer: string, workTitle: string, conductor: string, orchestra: string): CuratedItem => ({
  composer, workTitle, conductor, orchestra, soloists: [], character: ['clear'], why: 'Because.', whyThisRecording: 'This one.', listenFor: ['the opening'],
})
const themes = (titles: [string, string, string]): ThemesResponse => ({
  options: (['immersive', 'curious', 'adventurous'] as const).map((mood, i) => ({ mood, title: titles[i], pitch: `${titles[i]} pitch`, character: ['x'], why: 'why', angle: `${titles[i]} angle` })),
  promptVersion: 'themes@test', model: 'm',
})
const programme = (title: string, items: CuratedItem[]): ProgrammeResponse => ({
  programme: { title, dek: 'dek', introduction: 'intro', whyNow: 'now', historicalPlace: 'h', howTheyRelate: 'r', sections: [{ role: 'start', heading: 'Start here', items }], comparisons: [] },
  removedRepeats: 0, promptVersion: 'programme@test', model: 'm',
})

const ORCHESTRAL = [item('Claude Debussy', 'La mer', 'Pierre Boulez', 'Cleveland Orchestra'), item('Maurice Ravel', 'Daphnis et Chloé', 'Pierre Monteux', 'London Symphony Orchestra'), item('Lili Boulanger', "D'un matin de printemps", 'Yan Pascal Tortelier', 'BBC Philharmonic')]
const SIDE: CuratedItem[] = [
  { ...item('Jóhann Jóhannsson', 'Arrival', '', ''), album: 'Arrival (Original Motion Picture Soundtrack)', ensemble: 'Jóhann Jóhannsson' },
  { ...item('Hildur Guðnadóttir', 'Chernobyl', '', ''), album: 'Chernobyl (Music from the Original TV Series)', ensemble: 'Hildur Guðnadóttir' },
  { ...item('Kali Malone', 'The Sacrificial Code', '', ''), album: 'The Sacrificial Code', ensemble: 'Kali Malone' },
]

let clock: Date
let journal: Repo
let side: Repo
const at = (iso: string) => { clock = new Date(iso) }
/** Both rooms' journeys, each told of the other as the app tells them (app/services.tsx). */
function rooms(j: CuratorClient, s: CuratorClient) {
  return {
    journal: new Journey(journal, curatorIn('journal', j), { now: () => clock, otherRoom: () => otherRoomContext(side, 'side') }),
    side: new Journey(side, curatorIn('side', s), { now: () => clock, otherRoom: () => otherRoomContext(journal, 'journal') }),
  }
}

beforeEach(() => {
  journal = new Repo(memoryStore())
  side = new Repo(memoryStore())
  at('2026-10-08T09:00:00Z')
})

describe('the two rooms, in parallel', () => {
  it('keep weeks, threads and programmes apart, and count their weeks from their own first', async () => {
    const jc = fakeCurator({ themes: () => themes(['French colour', 'B', 'C']), programme: () => programme('French colour', ORCHESTRAL) })
    const sc = fakeCurator({ themes: () => themes(['Scores that stand alone', 'E', 'F']), programme: () => programme('Scores that stand alone', SIDE) })
    // The journal ten weeks in…
    at('2026-08-06T09:00:00Z')
    const r0 = rooms(jc.client, sc.client)
    const first = await r0.journal.ensureWeek()
    await r0.journal.choose(first.optionIds[0])
    at('2026-10-08T09:00:00Z')
    const r = rooms(jc.client, sc.client)
    // …and the side room opened for the first time, the same week: both asked at once.
    const [jw, sw] = await Promise.all([r.journal.ensureWeek(), r.side.ensureWeek()])
    expect(jw.weekKey).toBe(sw.weekKey)
    await Promise.all([r.journal.choose(jw.optionIds[0]), r.side.choose(sw.optionIds[0])])

    const count = async (repo: Repo, key: string) => journeyWeekNumber(firstWeekKey((await repo.weeks.all()).map((w) => w.weekKey), key) ?? key, key)
    expect(await count(journal, jw.weekKey)).toBe(10)
    expect(await count(side, sw.weekKey)).toBe(1)
    // Each room has its own week's programme, its own thread, its own options: none of the other's.
    const jp = await journal.programmes.require((await journal.weeks.require(jw.weekKey)).programmeId!)
    const sp = await side.programmes.require((await side.weeks.require(sw.weekKey)).programmeId!)
    expect(jp.title).toBe('French colour')
    expect(sp.title).toBe('Scores that stand alone')
    expect(await side.programmes.get(jp.id)).toBeUndefined()
    expect(await journal.programmes.get(sp.id)).toBeUndefined()
    expect((await side.themes.all()).map((t) => t.title)).toEqual(['Scores that stand alone'])
    expect((await journal.options.all()).some((o) => o.title === 'Scores that stand alone')).toBe(false)
    // The side room's works are albums: the album is carried to the matcher.
    expect(sp.sections[0].items[0].proposed.album).toBe('Arrival (Original Motion Picture Soundtrack)')
  })

  it('never share an answer asked under the same key at the same moment', async () => {
    const jc = fakeCurator({ themes: () => themes(['Journal A', 'B', 'C']) }, 20)
    const sc = fakeCurator({ themes: () => themes(['Side A', 'E', 'F']) }, 20)
    const r = rooms(jc.client, sc.client)
    const [jw, sw] = await Promise.all([r.journal.ensureWeek(), r.side.ensureWeek()])
    expect(jc.calls.filter((c) => c.op === 'themes')).toHaveLength(1)
    expect(sc.calls.filter((c) => c.op === 'themes')).toHaveLength(1)
    expect((await journal.options.many(jw.optionIds))[0].title).toBe('Journal A')
    expect((await side.options.many(sw.optionIds))[0].title).toBe('Side A')
  })

  it('tell the side room the journal’s works and taste, and the journal only the side room’s works', async () => {
    const jc = fakeCurator({ themes: () => themes(['French colour', 'B', 'C']), programme: () => programme('French colour', ORCHESTRAL) })
    const sc = fakeCurator({ themes: () => themes(['Scores', 'E', 'F']), programme: () => programme('Scores', SIDE) })
    await journal.saveTaste({ ...(await journal.taste()), observations: [{ id: 'o1', facet: 'orchestral-sound', subject: 'slow builds', statement: 'Drawn to music that takes its time.', stance: 'drawn-to', confidence: 'emerging', evidence: [], firstSeen: '2026-10-01T00:00:00Z', lastSeen: '2026-10-01T00:00:00Z' }] })
    await side.saveTaste({ ...(await side.taste()), observations: [{ id: 's1', facet: 'electronics', subject: 'organ drones', statement: 'Loves a held organ chord.', stance: 'drawn-to', confidence: 'tentative', evidence: [], firstSeen: '2026-10-01T00:00:00Z', lastSeen: '2026-10-01T00:00:00Z' }] })
    const r = rooms(jc.client, sc.client)
    const jw = await r.journal.ensureWeek()
    await r.journal.choose(jw.optionIds[0])
    const sw = await r.side.ensureWeek()
    await r.side.choose(sw.optionIds[0])

    // The side room's calls carry its line, and are told the journal's works and taste.
    const sideTold = sc.calls.find((c) => c.op === 'themes')!.payload
    expect(sideTold.line).toBe('side')
    expect(sideTold.context.otherRoom.room).toBe('journal')
    expect(sideTold.context.otherRoom.programmed.map((w: { work: string }) => w.work)).toContain('La mer')
    expect(sideTold.context.otherRoom.taste[0].statement).toBe('Drawn to music that takes its time.')
    // Its own taste is its own.
    expect(sideTold.context.taste.map((t: { statement: string }) => t.statement)).toEqual(['Loves a held organ chord.'])

    // The journal hears of the side room's works only: never its taste, never its line.
    await r.journal.ensureWeek()
    const again = await r.journal.sitting('something quiet', 60)
    expect(again).toBeTruthy()
    const journalTold = jc.calls.filter((c) => c.op === 'programme').pop()!.payload
    expect(journalTold.line).toBeUndefined()
    const json = JSON.stringify(jc.calls.map((c) => c.payload))
    expect(json).not.toContain('Loves a held organ chord.')
    const jThemes = jc.calls.find((c) => c.op === 'themes')!.payload
    expect(jThemes.context.otherRoom).toBeUndefined() // nothing programmed in the side room yet when asked
    const ctx = await otherRoomContext(side, 'side')
    expect(ctx?.programmed.map((w) => w.work)).toContain('Arrival')
    expect(ctx?.taste).toBeUndefined()
  })

  it('moves an evening off the record into the side room, whole, where it teaches the side room', async () => {
    const jc = fakeCurator({
      themes: () => themes(['French colour', 'B', 'C']),
      programme: (_p, n) => (n === 1 ? programme('French colour', ORCHESTRAL) : programme('Jóhannsson tonight', SIDE.slice(0, 2))),
      taste: () => ({ observations: [], questions: [], promptVersion: 'x', model: 'm' }),
    })
    const sc = fakeCurator({ taste: () => ({ observations: [], questions: [], promptVersion: 'x', model: 'm' }) })
    const r = rooms(jc.client, sc.client)
    const w = await r.journal.ensureWeek()
    await r.journal.choose(w.optionIds[0])
    const tonight = await r.journal.sitting('Jóhann Jóhannsson', 60, false, { offRecord: true })
    const it0 = tonight.sections[0].items[0]
    await r.journal.markListening({ recordingId: it0.recordingId, workId: it0.workId }, 'heard', tonight.id)
    await r.journal.giveFeedback({ target: { type: 'recording', id: it0.recordingId }, programmeId: tonight.id, reaction: 'loved', note: 'the choir as breath' })

    const moved = await r.journal.moveEvening(tonight.id, r.side)
    // Gone from the journal, with what was heard and said of it…
    expect(await journal.programmes.get(tonight.id)).toBeUndefined()
    expect((await journal.feedback.all()).some((f) => f.programmeId === tonight.id)).toBe(false)
    expect((await journal.events.all()).some((e) => e.programmeId === tonight.id)).toBe(false)
    expect(await journal.recordings.get(it0.recordingId)).toBeUndefined()
    // …the journal's own week untouched…
    expect((await journal.weeks.require(w.weekKey)).programmeId).toBeTruthy()
    // …and in the side room, on the record, as the week's programme there (its first).
    expect(moved.sitting).toMatchObject({ own: true })
    expect(moved.sitting?.offRecord).toBeUndefined()
    expect((await side.weeks.require(w.weekKey)).programmeId).toBe(moved.id)
    expect((await side.themes.all()).map((t) => t.title)).toEqual(['Jóhannsson tonight'])
    expect((await side.feedback.all()).map((f) => f.note)).toEqual(['the choir as breath'])
    expect((await side.events.all()).some((e) => e.recordingId === it0.recordingId && e.kind === 'heard')).toBe(true)
    // What was said is read there, into the side room's taste.
    expect(await r.side.interpretPendingFeedback()).toBeGreaterThan(0)
    expect(sc.calls.find((c) => c.op === 'taste')!.payload.line).toBe('side')
  })

  it('moves only an evening off the record', async () => {
    const jc = fakeCurator({ themes: () => themes(['A', 'B', 'C']), programme: () => programme('A', ORCHESTRAL) })
    const r = rooms(jc.client, fakeCurator({}).client)
    const w = await r.journal.ensureWeek()
    const p = await r.journal.choose(w.optionIds[0])
    await expect(r.journal.moveEvening(p.id, r.side)).rejects.toThrow(/off the record/)
  })

  it('removes an evening for good, and never the week’s own programme', async () => {
    const jc = fakeCurator({
      themes: () => themes(['French colour', 'B', 'C']),
      programme: (_p, n) => (n === 1 ? programme('French colour', ORCHESTRAL) : programme('Jóhannsson tonight', SIDE.slice(0, 2))),
    })
    const r = rooms(jc.client, fakeCurator({}).client)
    const w = await r.journal.ensureWeek()
    const week = await r.journal.choose(w.optionIds[0])
    const tonight = await r.journal.sitting('Jóhann Jóhannsson', 60, false, { offRecord: true })
    const it0 = tonight.sections[0].items[0]
    await r.journal.markListening({ recordingId: it0.recordingId, workId: it0.workId }, 'heard', tonight.id)
    await r.journal.removeSitting(tonight.id)
    expect(await journal.programmes.get(tonight.id)).toBeUndefined()
    expect(await journal.recordings.get(it0.recordingId)).toBeUndefined()
    expect((await journal.events.all()).some((e) => e.programmeId === tonight.id)).toBe(false)
    expect(await journal.programmes.get(week.id)).toBeTruthy()
    await expect(r.journal.removeSitting(week.id)).rejects.toThrow(/beside a week/)
  })
})
