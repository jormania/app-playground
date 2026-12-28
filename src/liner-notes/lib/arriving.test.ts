// @vitest-environment node
import { describe, expect, it } from 'vitest'
import { EMPTY, type Library, type Todo } from '../domain'
import { ANSWERS, answerKey, newsWords, parseAnswers, saidFrom, saidLine, takeAnswers, type Answer } from './answers'
import { readArrivals, takeUp, weigh, type Acted } from './arrivals'
import { album } from './audio/fixtures/make'
import { brief, toHandOver } from './brief'
import { mergeReading, settle, wasOf } from './merge'
import { scanPlayer } from './scan'
import type { SourceFile } from './source'
import { lookAt, stampAll, type Standing } from './watch'

const day = (d: string) => new Date(`${d}T12:00:00`)
const read = async (files: SourceFile[], lib: Library = EMPTY, on = '2026-12-28') => mergeReading(lib, await scanPlayer(files, {}), day(on)).library
const todo = (o: Partial<Todo>): Todo => ({ id: 't1', kind: 'add', state: 'looking', artist: 'Cy', title: 'Fresh', year: '2020', category: 'OST', folder: '', source: '', detail: 'The vinyl rip', was: '', added: '2026-12-01', doneOn: null, result: '', ...o })
const HARBOUR = 'Album/Ann Lee/1999 - Harbour'
const same = () => 'v1'
const mine = () => false

describe('files that arrive for a job', () => {
  const upFor = async (files: SourceFile[], lib: Library, acted: Acted | null = {}) => takeUp(weigh((await readArrivals(files)).arrivals, lib, 1e12).rows, same, acted, mine)
  it('go to the job that waited for them, with your own words and folder kept', async () => {
    // The tags lack the year: you gave it when you asked.
    const { join, add } = await upFor(album('dl/fresh', 'Cy', 'Fresh', '', 3), { ...EMPTY, todos: [todo({})] })
    expect(add).toEqual([])
    expect(join).toHaveLength(1)
    expect(join[0].job).toMatchObject({ id: 't1', state: 'ready', source: 'dl/fresh', year: '2020', category: 'OST', detail: 'The vinyl rip' })
  })
  it('go to a job even at the very first look, while other music already lying there is left alone', async () => {
    const files = [...album('fresh', 'Cy', 'Fresh', '2020', 3), ...album('old', 'Di', 'Been Here', '2001', 3)]
    const { join, add, seen } = await upFor(files, { ...EMPTY, todos: [todo({})] }, null)
    expect(join.map((x) => x.job.id)).toEqual(['t1'])
    expect(add).toEqual([])
    expect(seen).toHaveLength(1)
    // From then on, what comes is new.
    const next = await upFor([...files, ...album('newer', 'Ed', 'Just Now', '2002', 3)], EMPTY, Object.fromEntries(seen))
    expect(next.add.map((x) => x.job.title)).toContain('Just Now')
    expect(next.add.map((x) => x.job.title)).not.toContain('Been Here')
  })
  it('are not put back once you have undone it', async () => {
    const files = album('fresh', 'Cy', 'Fresh', '2020', 3)
    const lib = { ...EMPTY, todos: [todo({})] }
    const { join } = await upFor(files, lib)
    expect((await upFor(files, lib, { [join[0].key]: 't1' })).join).toEqual([])
    const { add } = await upFor(files, EMPTY)
    expect((await upFor(files, EMPTY, { [add[0].key]: 'x' })).add).toEqual([])
  })
  it('that are no better than the player’s copy don’t take the job', async () => {
    const lib = await read(album(HARBOUR, 'Ann Lee', 'Harbour', '1999', 4, { kbps: 128 }))
    const job = todo({ kind: 'replace', artist: 'Ann Lee', title: 'Harbour', year: '1999', category: 'Album', folder: HARBOUR, was: wasOf(lib.albums[0]) })
    const at = async (kbps: number) => upFor(album('h', 'Ann Lee', 'Harbour', '1999', 4, { kbps }), { ...lib, todos: [job] })
    expect((await at(128)).join).toEqual([])
    expect((await at(320)).join[0].job).toMatchObject({ kind: 'replace', source: 'h', folder: HARBOUR })
  })
  it('are taken by a job that the skill gave back for want of better ones', async () => {
    const lib = { ...EMPTY, todos: [todo({ state: 'ready', source: 'first try', said: { how: 'files', at: '2026-12-27T10:00:00.000Z', text: 'Cut off' } })] }
    const { join } = await upFor(album('second', 'Cy', 'Fresh', '2020', 3), lib)
    expect(join[0].job).toMatchObject({ source: 'second', said: undefined })
  })
  it('are left to the person who has begun to decide about them', async () => {
    const { arrivals } = await readArrivals(album('a', 'Ed', 'Mine', '2002', 3))
    expect(takeUp(weigh(arrivals, EMPTY, 1e12).rows, same, {}, () => true).add).toEqual([])
  })
})

describe('watching a folder', () => {
  const files = (n: number, extra: string[] = []): SourceFile[] => [...Array.from({ length: n }, (_, i) => `new/0${i + 1}.mp3`), ...extra].map((path) => ({ path, size: async () => path.length, open: async () => new File(['x'.repeat(path.length)], path, { lastModified: 5 }) }))
  it('waits until a release has stopped changing', async () => {
    const look = async (n: number, before: Map<string, Standing> | null, t: number, extra?: string[]) => lookAt(await stampAll(files(n, extra)), before, t)
    const one = await look(1, new Map(), 1_000_000)
    expect([one.arriving, one.settled.length]).toEqual([1, 0])
    const two = await look(3, one.standing, 1_004_000)
    const three = await look(3, two.standing, 1_008_000)
    expect([three.arriving, three.settled.length]).toEqual([3, 0])
    const four = await look(3, three.standing, 1_015_000)
    expect([four.arriving, four.settled.length]).toEqual([0, 3])
    // A download beside it is not finished yet.
    const five = await look(3, four.standing, 1_016_000, ['new/04.mp3.crdownload'])
    expect((await look(3, five.standing, 1_040_000, ['new/04.mp3.crdownload'])).settled).toEqual([])
  })
  it('takes what was there before the first look as it is', async () => {
    expect(lookAt(await stampAll(files(2)), null, 1_000_000).settled).toHaveLength(2)
  })
})

describe('what the skill says back', () => {
  const now = Date.parse('2026-12-28T21:20:00Z')
  const x = (o: Partial<Answer>): Answer => ({ ref: 't1', how: 'aside', at: '2026-12-28T21:14:00.000Z', text: 'No better: both are MP3 128.', ...o })
  const ready = todo({ state: 'ready', source: 'fresh' })
  it('is read from its file, and a file half written is not', () => {
    expect(ANSWERS).toBe('liner-notes.json')
    const f = { answers: [{ ref: 't1', how: 'files', at: '2026-12-28T21:14:00Z', text: 'Cut off' }, { ref: '', how: 'done', at: 'x' }, { ref: 'q', how: 'nonsense', at: '2026-12-28T21:14:00Z' }], work: { at: '2026-12-28T21:19:00Z', done: 3, total: 8 } }
    expect(parseAnswers(JSON.stringify(f), now)).toEqual({ answers: [x({ how: 'files', text: 'Cut off' })], work: { at: '2026-12-28T21:19:00.000Z', done: 3, total: 8 } })
    expect(parseAnswers(JSON.stringify(f).slice(0, 80), now)).toBeNull()
    // Silent for an hour: it was cut short.
    expect(parseAnswers(JSON.stringify(f), now + 3_600_000)!.work).toBeNull()
  })
  it('stands on the job, once, and keeps it out of what is copied until you decide', () => {
    const lib = { ...EMPTY, todos: [ready] }
    const first = takeAnswers(lib, [x({})], [], '2026-12-28')
    expect(first.library.todos[0]).toMatchObject({ state: 'ready', said: { how: 'aside', text: 'No better: both are MP3 128.' }, unsent: true })
    expect(newsWords(first.news)).toBe('The skill couldn’t do Fresh: the to-do list says why.')
    expect(toHandOver(first.library.todos[0])).toBe(false)
    expect(brief(first.library.todos)).not.toContain('Fresh')
    // Tried again by you: the old answer is not heard twice.
    const again = { ...EMPTY, todos: [ready] }
    expect(takeAnswers(again, [x({})], first.heard, '2026-12-28').library).toBe(again)
    expect(brief(again.todos)).toContain('ref: t1')
  })
  it('is no news when it was said already, and finds a job by its Notion row too', () => {
    const lib = { ...EMPTY, todos: [{ ...ready, notionId: '12-ab' }] }
    const first = takeAnswers(lib, [x({ ref: '12ab' })], [], '2026-12-28')
    expect(first.news).toHaveLength(1)
    const later = takeAnswers(first.library, [x({ ref: '12ab', at: '2026-12-28T21:20:00Z' })], first.heard, '2026-12-28')
    expect(later.news).toEqual([])
    expect(later.library).toBe(first.library)
  })
  it('answers a question, and undo opens a job again', () => {
    const ask = todo({ kind: 'ask', state: 'ready', title: '', artist: '', detail: 'Which are FLAC?' })
    expect(takeAnswers({ ...EMPTY, todos: [ask] }, [x({ how: 'answer', text: 'Eleven of them.' })], [], '2026-12-28').library.todos[0]).toMatchObject({ state: 'done', result: 'Eleven of them.', doneOn: '2026-12-28' })
    const done = todo({ state: 'done', doneOn: '2026-12-28', result: 'On the player: MP3 320' })
    expect(takeAnswers({ ...EMPTY, todos: [done] }, [x({ how: 'open' })], [], '2026-12-28').library.todos[0]).toMatchObject({ state: 'ready', doneOn: null, result: '' })
  })
  it('that it is done is believed once the player has been read after it, and not when it isn’t there', async () => {
    const lib = await read(album('OST/2020 - Fresh', 'Cy', 'Fresh', '2020', 3))
    const at = '2026-12-28T21:14:00.000Z'
    const tags = todo({ kind: 'tags', state: 'ready', folder: 'OST/2020 - Fresh', artist: '', was: wasOf(lib.albums[0]), said: { how: 'done', at, text: 'Cover put on all 3' } })
    const by = (when: string, t: Todo) => settle([t], lib.albums, '2026-12-28', lib.albums, when)[0]
    expect(by('2026-12-28T21:00:00.000Z', tags).state).toBe('ready')
    expect(by('2026-12-28T21:30:00.000Z', tags)).toMatchObject({ state: 'done', result: 'Cover put on all 3' })
    expect(by('2026-12-28T21:30:00.000Z', { ...ready, title: 'Never Came', said: tags.said })).toMatchObject({ state: 'ready', said: undefined })
  })
  it('goes through Notion as one line and comes back whole', () => {
    for (const how of ['aside', 'files', 'done'] as const) { const s = { how, at: '2026-12-28T21:14:05.000Z', text: 'Two lines\nof it (really): yes' }; expect(saidFrom(saidLine(s))).toEqual(s) }
    expect(saidLine(undefined)).toBe('')
    expect(saidFrom('  ')).toBeUndefined()
    expect(saidFrom('Ask me first')).toMatchObject({ how: 'aside', text: 'Ask me first' })
    expect(answerKey(x({}))).toBe('t1 aside 2026-12-28T21:14:00.000Z')
  })
})
