// @vitest-environment jsdom
import { beforeEach, describe, expect, it } from 'vitest'
import { memoryStore } from '../../shared/kvStore'
import type { Library } from '../domain'
import { buildDemo } from '../data/demo'
import { backupSource, deviceBackup, LIBRARY, parseBackup, unsentHere } from './backup'

beforeEach(() => localStorage.clear())
describe('the backup', () => {
  it('goes round, for the app and for the Cabinet', async () => {
    const lib = buildDemo(new Date('2026-12-28T12:00:00'))
    const file = (await deviceBackup(memoryStore({ [LIBRARY]: lib })).build())!
    const r = backupSource(memoryStore(), () => {}).read(JSON.stringify(file))
    expect(r).toMatchObject({ ok: true, detail: 'It has 34 albums and 6 to-dos.' })
    const other = memoryStore()
    const b = deviceBackup(other)
    const checked = b.check(JSON.parse(JSON.stringify(file)))
    if (checked.ok) await b.put(checked.value)
    const back = (await other.get<Library>(LIBRARY))!
    expect(back.albums.map((a) => [a.title, a.note, a.fine])).toEqual(lib.albums.map((a) => [a.title, a.note, a.fine]))
    // It is newer than what Notion has, so all of it is to be sent.
    expect(await unsentHere(other)).toBe(true)
  })
  it('is nothing when there is nothing, and refuses what isn’t one', async () => {
    expect(await deviceBackup(memoryStore()).build()).toBeNull()
    expect(await unsentHere(memoryStore())).toBe(false)
    expect(parseBackup({ app: 'inflow' })).toMatchObject({ ok: false })
    expect(parseBackup({ app: 'liner-notes', version: 2, library: {} })).toMatchObject({ ok: false, error: expect.stringContaining('newer') })
    expect(parseBackup({ app: 'liner-notes', version: 1, exportedAt: '2026-12-28', library: { albums: [{ id: 'x' }], todos: [] } })).toMatchObject({ ok: false, error: expect.stringContaining('damaged') })
  })
})
