import { describe, it, expect } from 'vitest'
import { Repo, memoryStore } from '../store/repo'
import { NotebookHeld, syncToNotion, type Call, type NotionCall } from './mirror'
import type { Concert } from '../domain/types'

// A device that doesn't hold the journey behind a notebook must not write over it (the owner's ask, 23 December 2026).
const PAGE = 'PAGE'
const heading = (text: string) => ({ id: `h-${text}`, type: 'heading_2', heading_2: { rich_text: [{ plain_text: text }] } })
const TASTE = [{ id: 'intro', type: 'paragraph', paragraph: { rich_text: [] } }, heading('Drawn to')]

/** A notebook with its databases, `rows` in the Journal last edited at `edited`, and a taste page. */
function notebook({ rows = 0, taste = [] as unknown[], edited = '2026-12-20T10:00:00Z' } = {}) {
  const writes: Call[] = []
  let n = 0
  const call: NotionCall = async <T,>(c: Call) => {
    const answer = (): unknown => {
      if (c.path.startsWith(`blocks/${PAGE}/children`)) {
        return { results: [
          ...['Journal', 'Listening threads', 'Works & recordings', 'Composers', 'Concerts'].map((title) => ({ id: title, type: 'child_database', child_database: { title } })),
          { id: 'TP', type: 'child_page', child_page: { title: 'Musical taste' } },
        ] }
      }
      if (c.method === 'GET' && c.path.startsWith('blocks/TP/children')) return { results: taste }
      if (c.path === 'pages/TP' && c.method === 'GET') return { id: 'TP', last_edited_time: edited }
      if (c.path.endsWith('/query')) {
        const after = (c.body as any).filter?.last_edited_time?.after
        return { results: c.path.includes('/Journal/') && rows && (!after || edited > after) ? [{ id: 'row' }] : [] }
      }
      writes.push(c)
      return { id: `new${++n}` }
    }
    return answer() as T
  }
  return { call, writes }
}
const concert = { id: 'c1', venue: 'Ateneu', date: '2026-10-01', soloists: [], works: [{ workId: 'w', composer: 'Claude Debussy', title: 'La mer' }], source: 'typed', createdAt: '2026-10-01T00:00:00Z' } as unknown as Concert
const sync = (n: { call: NotionCall }, repo: Repo, opts = {}) => syncToNotion(n.call, repo, PAGE, '2026-W52', opts)
const why = (p: Promise<unknown>) => p.then(() => 'written', (e) => (e instanceof NotebookHeld ? e.why : String(e)))

/** The phone: a journey it has written to the notebook, and its backup. */
async function phone() {
  const repo = new Repo(memoryStore())
  await repo.concerts.put(concert)
  await sync(notebook(), repo)
  return { repo, backup: { ...(await repo.exportAll()), exportedAt: '2026-12-21T10:00:00Z' } }
}

describe('a notebook this device didn’t write', () => {
  it('is left untouched when it holds rows, or only a taste page, however often it is tried', async () => {
    for (const held of [notebook({ rows: 1 }), notebook({ taste: TASTE })]) {
      const repo = new Repo(memoryStore())
      expect(await why(sync(held, repo))).toBe('unknown')
      expect(await why(sync(held, repo))).toBe('unknown')
      expect(held.writes).toEqual([])
    }
  })

  it('is written to at once when it is a fresh copy of the template', async () => {
    const n = notebook({ taste: [TASTE[0], heading('What you’ve told the curator')] })
    expect(await why(sync(n, new Repo(memoryStore())))).toBe('written')
    expect(n.writes.length).toBeGreaterThan(0)
  })

  it('is written to once the listener says so, and not asked about again', async () => {
    const n = notebook({ rows: 1, taste: TASTE })
    const repo = new Repo(memoryStore())
    expect(await why(sync(n, repo, { takeOver: true }))).toBe('written')
    expect(await why(sync(n, repo))).toBe('written')
  })

  it('is asked about too when this device is pointed at it from another notebook, and its own state is kept', async () => {
    const { repo } = await phone()
    await repo.marks.put({ id: 'notion:setup', at: 'x', value: { pageId: 'OTHER', composers: 'C', concerts: 'K' } })
    const kept = (await repo.notion.all()).length
    const n = notebook({ rows: 1 })
    expect(await why(sync(n, repo))).toBe('unknown')
    expect([n.writes.length, (await repo.notion.all()).length]).toEqual([0, kept])
  })
})

describe('a backup restored on a new device', () => {
  it('carries on in the notebook when nothing changed there since', async () => {
    const { backup } = await phone()
    const laptop = new Repo(memoryStore())
    await laptop.importAll(backup)
    expect(await why(sync(notebook({ rows: 1, taste: TASTE, edited: '2026-12-20T10:00:00Z' }), laptop))).toBe('written')
    // From then on it is this device's own: later edits are not a question.
    expect(await why(sync(notebook({ rows: 1, edited: '2026-12-30T10:00:00Z' }), laptop))).toBe('written')
  })

  it('stops when the notebook has moved on, until a newer backup or the listener’s word', async () => {
    const { backup } = await phone()
    for (const n of [notebook({ rows: 1, edited: '2026-12-22T10:00:00Z' }), notebook({ taste: TASTE, edited: '2026-12-22T10:00:00Z' })]) {
      const laptop = new Repo(memoryStore())
      await laptop.importAll(backup)
      expect(await why(sync(n, laptop))).toBe('newer')
      expect(n.writes).toEqual([])
      await laptop.freshStart()
      expect(await why(sync(n, laptop))).toBe('newer')
      await laptop.importAll(backup)
      expect(await why(sync(n, laptop))).toBe('newer')
      await laptop.importAll({ ...backup, exportedAt: '2026-12-22T11:00:00Z' })
      expect(await why(sync(n, laptop))).toBe('written')
    }
  })

  it('is no question on the device that writes the notebook', async () => {
    const { repo, backup } = await phone()
    await repo.importAll(backup)
    expect(await why(sync(notebook({ rows: 1, taste: TASTE, edited: '2026-12-22T10:00:00Z' }), repo))).toBe('written')
  })
})

it('a database deleted in Notion is still mended on the device that writes the notebook', async () => {
  const { repo } = await phone()
  await repo.concerts.put({ ...concert, id: 'c2' })
  const n = notebook({ rows: 1, taste: TASTE })
  let gone = true
  const call: NotionCall = async <T,>(c: Call) => {
    if (gone && c.method === 'POST' && c.path === 'pages') { gone = false; throw new Error('Could not find database') }
    return n.call<T>(c)
  }
  expect(await why(sync({ call }, repo))).toBe('written')
})
