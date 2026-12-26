import { beforeEach, describe, expect, it } from 'vitest'
import { Repo, memoryStore } from '../store/repo'
import { CopyElsewhere, copyState, forgetOpened, journeyKey, keepCopy, readCopy, setDeviceFor } from './copy'
import { fakeNotion } from '../../shared/fakeNotion'
import { sideRoomPage, syncToNotion } from './mirror'

let N: ReturnType<typeof fakeNotion>
beforeEach(() => { N = fakeNotion(); forgetOpened() })
let devices = 0
const device = () => { const r = new Repo(memoryStore()); setDeviceFor(r, `dev${++devices}`); return r }
const week = (repo: Repo, weekKey: string) => repo.weeks.put({ weekKey, startsOn: '', endsOn: '', createdAt: '2026-12-01T00:00:00Z', optionIds: [], setAsideProgrammeIds: [], promptVersion: '1' } as never)
const theme = (repo: Repo, id: string) => repo.themes.put({ id, title: id, summary: '', firstIntroduced: '2026-W50', explorationIds: [], openQuestions: [], adjacentTopics: [], nextDirections: [], updatedAt: '2026-12-01T00:00:00Z' } as never)
const save = (repo: Repo, takeOver = false) => { N.tick(); return keepCopy(N.call, N.files, repo, 'NB', 'journal', { takeOver }) }
const kind = async (repo: Repo) => (await copyState(N.call, repo, 'NB')).kind
async function bring(repo: Repo) {
  const r = await readCopy(N.call, N.files, repo, 'NB', 'journal')
  await repo.importAll(r.data)
  await r.accept()
  return r
}

describe('the journey kept in Notion', () => {
  it('is saved when it changes, and not again until it does', async () => {
    const phone = device()
    expect(await save(phone)).toBe(false) // empty
    await week(phone, '2026-W51')
    expect(await save(phone)).toBe(true)
    expect(await save(phone)).toBe(false)
    expect(N.copies()).toHaveLength(1)
  })

  it('what the app does by itself is no change', async () => {
    const phone = device()
    await week(phone, '2026-W51')
    await phone.notion.put({ key: 'theme:a', pageId: 'p', hash: '1', syncedAt: 'x' } as never)
    const key = journeyKey((await phone.exportAll()).records)
    await phone.notion.put({ key: 'theme:a', pageId: 'p', hash: '', syncedAt: 'y' } as never)
    await phone.marks.put({ id: 'notion:last-sync', at: 'y' })
    expect(journeyKey((await phone.exportAll()).records)).toBe(key)
  })

  it('comes back whole on a new device, which writes no row twice and is not asked again', async () => {
    const phone = device()
    await week(phone, '2026-W51'); await theme(phone, 'a'); await theme(phone, 'b')
    await syncToNotion(N.call, phone, 'NB', '2026-W51')
    await save(phone)
    const rows = N.rowCount()

    const laptop = device()
    expect(await kind(laptop)).toBe('elsewhere')
    await expect(save(laptop, false)).resolves.toBe(false) // empty: nothing to save, nothing written
    await bring(laptop)
    expect(await kind(laptop)).toBe('ours')
    expect((await laptop.themes.all()).map((t) => t.id).sort()).toEqual(['a', 'b'])
    N.tick()
    await syncToNotion(N.call, laptop, 'NB', '2026-W51')
    expect(N.rowCount()).toBe(rows)
    // Setting the laptop up changed nothing, so the phone isn't held.
    expect(await save(laptop)).toBe(false)
    expect(await kind(phone)).toBe('ours')
  })

  it('a device left behind waits, writes nothing, and can catch up', async () => {
    const phone = device(); const laptop = device()
    await week(phone, '2026-W50'); await save(phone); await bring(laptop)
    await week(laptop, '2026-W51'); await save(laptop)
    await week(phone, '2026-W52')
    N.writes.length = 0
    await expect(save(phone)).rejects.toBeInstanceOf(CopyElsewhere)
    expect(N.writes).toEqual([]); expect(N.copies()).toHaveLength(2)
    await bring(phone)
    expect((await phone.weeks.all()).map((w) => w.weekKey).sort()).toEqual(['2026-W50', '2026-W51'])
    await week(phone, '2026-W52')
    expect(await save(phone)).toBe(true)
  })

  it('keeps three, and never lets a longer journey go for a shorter one', async () => {
    const phone = device()
    await week(phone, '2026-W50'); await week(phone, '2026-W51'); await save(phone)
    const long = N.copies()[0]!.id
    await phone.freshStart()
    expect(await kind(phone)).toBe('ours') // starting again here is this device's own doing
    await week(phone, '2026-W52')
    for (const t of ['a', 'b', 'c', 'd', 'e']) { await theme(phone, t); await save(phone) }
    const ids = N.copies().map((c) => c.id)
    expect(ids).toContain(long)
    expect(ids).toHaveLength(4)
  })

  it('a spoiled file is passed over for the one before; a file of the other room is never restored', async () => {
    const phone = device()
    await week(phone, '2026-W50'); await save(phone)
    await week(phone, '2026-W51'); await save(phone)
    const last = [...N.uploads.keys()].at(-1)!
    N.uploads.set(last, new TextEncoder().encode('{"app":').buffer as ArrayBuffer)
    const laptop = device()
    expect((await readCopy(N.call, N.files, laptop, 'NB', 'journal')).copy.weeks).toBe(1)
    await expect(readCopy(N.call, N.files, laptop, 'NB', 'side')).rejects.toThrow(/No copy in Notion could be read/)
  })

  it('a copy deleted by hand in Notion holds nobody up', async () => {
    const phone = device()
    await week(phone, '2026-W50'); await save(phone)
    await week(phone, '2026-W51'); await save(phone)
    N.drop(N.copies().at(-1)!.id)
    expect(await kind(phone)).toBe('ours')
  })

  it('a failed upload leaves the copies there were', async () => {
    const phone = device()
    await week(phone, '2026-W50'); await save(phone)
    await week(phone, '2026-W51')
    await expect(keepCopy(N.call, { ...N.files, send: async () => { throw new Error('offline') } }, phone, 'NB', 'journal')).rejects.toThrow('offline')
    expect(N.copies()).toHaveLength(1)
    expect(await save(phone)).toBe(true)
  })

  it('a backup file never brings another device’s place in the line', async () => {
    const phone = device()
    await week(phone, '2026-W50'); await save(phone)
    const file = await phone.exportAll()
    await week(phone, '2026-W51'); await save(phone)
    const laptop = device()
    await laptop.importAll(file)
    expect(await kind(laptop)).toBe('elsewhere')
  })

  it('each room keeps its own, on its own page', async () => {
    const main = device(); const side = device()
    await week(main, '2026-W50'); await save(main)
    const page = await sideRoomPage(N.call, 'NB', side)
    await week(side, '2026-W51')
    await keepCopy(N.call, N.files, side, page, 'side')
    expect(N.copies()).toHaveLength(1); expect(N.copies(page)).toHaveLength(1)
    const fresh = device()
    const got = await readCopy(N.call, N.files, fresh, await sideRoomPage(N.call, 'NB', fresh), 'side')
    expect((got.data as { room?: string }).room).toBe('side')
  })
})

describe('a matcher re-checking recordings by itself (26 December 2026: Under the Skin, Ligeti)', () => {
  const rec = (repo: Repo, verification: string, albumId?: string) => repo.recordings.put({ id: 'r1', workId: 'w1', soloistIds: [], character: [], verification, ...(albumId ? { albumId, spotify: { albumId } } : {}) } as never)

  it('is no change to the journey', async () => {
    const phone = device()
    await week(phone, '2026-W51'); await rec(phone, 'verified', 'a1')
    const key = journeyKey((await phone.exportAll()).records)
    await rec(phone, 'not-found')
    await phone.marks.put({ id: 'standin:none:r1:15', at: 'now' })
    expect(journeyKey((await phone.exportAll()).records)).toBe(key)
  })

  it('never holds one device because another re-checked first', async () => {
    const phone = device()
    await week(phone, '2026-W51'); await rec(phone, 'verified', 'a1')
    await save(phone)
    const laptop = device()
    await bring(laptop)
    // The laptop's matcher finds the album gone and saves; the phone's never did.
    await rec(laptop, 'not-found')
    await theme(laptop, 'x'); await save(laptop); await laptop.themes.delete('x'); await save(laptop)
    expect(await kind(phone)).toBe('ours')
    await expect(save(phone)).resolves.toBe(false)
  })

  it('reads a copy saved under the old fingerprint as this journey when only the matcher differs', async () => {
    const phone = device()
    await week(phone, '2026-W51'); await rec(phone, 'verified', 'a1')
    await save(phone)
    // Saved before the change: its caption carries the old fingerprint.
    const last = N.copies().at(-1) as { file: { caption: { plain_text?: string; text?: { content: string } }[] } }
    last.file.caption = last.file.caption.map((r) => ({ ...r, plain_text: undefined, text: { content: (r.plain_text ?? r.text?.content ?? '').replace(/ · j2-\S+$/, ' · 0-old') } }))
    const other = device()
    await other.importAll((await phone.exportAll()))
    await rec(other, 'not-found')
    expect((await copyState(N.call, other, 'NB', N.files)).kind).toBe('ours')
  })
})

describe('one device alone is never held (26 December 2026: the warning on the owner’s only phone)', () => {
  const untag = () => {
    const last = N.copies().at(-1) as { file: { caption: { plain_text?: string; text?: { content: string } }[] } }
    last.file.caption = last.file.caption.map((r) => ({ ...r, plain_text: undefined, text: { content: (r.plain_text ?? r.text?.content ?? '').replace(/ · from \S+$/, '').replace(/ · j2-\S+$/, ' · 9-old') } }))
  }

  it('a copy this device saved is its own, whatever changed since and whatever it remembers', async () => {
    const phone = device()
    await week(phone, '2026-W51')
    await save(phone)
    await theme(phone, 'listened-since')
    await phone.marks.delete('notion:copy')
    expect(await kind(phone)).toBe('ours')
    await expect(save(phone)).resolves.toBe(true)
  })

  it('a copy saved before copies named their device is this one’s when it holds as many weeks', async () => {
    const phone = device()
    await week(phone, '2026-W51')
    await save(phone)
    untag()
    await theme(phone, 'listened-since')
    await phone.marks.delete('notion:copy')
    expect(await kind(phone)).toBe('ours')
  })

  it('still holds a new device that has nothing yet', async () => {
    const phone = device()
    await week(phone, '2026-W51')
    await save(phone)
    untag()
    expect(await kind(device())).toBe('elsewhere')
  })
})
