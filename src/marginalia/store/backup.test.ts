import { describe, expect, it } from 'vitest'
import { memoryStore } from '../../shared/kvStore'
import { buildDemo } from '../data/demo'
import { deviceBackup, fileOf, LIBRARY, parseBackup, restored, unsentHere } from './backup'

const lib = buildDemo(new Date(2026, 11, 29, 12))
describe('the backup', () => {
  it('comes back as it was, and is sent to Notion again', async () => {
    const store = memoryStore()
    await store.set(LIBRARY, lib)
    expect(await unsentHere(store)).toBe(false)
    const b = deviceBackup(store)
    const file = JSON.parse(JSON.stringify(await b.build()))
    const r = b.check(file)
    expect(r.ok).toBe(true)
    if (r.ok) { const back = restored(r.value); expect(back.books.map((x) => x.title)).toEqual(lib.books.map((x) => x.title)); expect(back.notes).toHaveLength(lib.notes.length); expect(back.wants.map((w) => w.title)).toEqual(lib.wants.map((w) => w.title)); expect(back.past).toHaveLength(lib.past.length) }
    await b.put(file)
    expect(await unsentHere(store)).toBe(true)
  })
  it('refuses what isn’t one', () => {
    const f = fileOf(lib)!
    expect(parseBackup(null).ok).toBe(false)
    expect(parseBackup({ ...f, version: 2 })).toMatchObject({ ok: false, error: expect.stringContaining('newer') })
    expect(parseBackup({ ...f, library: { ...lib, books: [{ id: 1 }] } })).toMatchObject({ ok: false, error: expect.stringContaining('damaged') })
    expect(fileOf({ ...lib, books: [], wants: [] })).toBeNull()
  })
})
