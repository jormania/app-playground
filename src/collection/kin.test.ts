import { describe, expect, it } from 'vitest'
import { kinKey, kinOf } from './kin'

const LIBS: Record<string, unknown> = {
  'liner-notes': { albums: [{ id: 'a1', title: 'Solaris (Original Motion Picture Soundtrack)', artist: 'Cliff Martinez' }, { id: 'a2', title: 'Solaris', artist: 'Gone', gone: '2026-01-01' }] },
  marginalia: { books: [{ id: 'file:///mnt/Solaris.epub', title: 'Solaris', author: 'Stanisław Lem' }, { id: 'b2', title: 'Solaris Rising', author: 'Ian Whates' }] },
  'end-credits': { titles: [{ id: 'tt1', kind: 'film', title: 'Solaris' }], viewings: [{ title: 'tt1', at: '2026-03-01' }, { title: 'tt1', at: '2026-04-01', out: true }] },
}
const read = async (db: string) => LIBS[db]
describe('what goes by the same name', () => {
  it('compares names without the trimmings', () => {
    expect(['The Leopard', 'Leopard', 'Amélie (Original Soundtrack)', 'Heat: Original Motion Picture Soundtrack', 'Tron OST'].map(kinKey)).toEqual(['leopard', 'leopard', 'amelie', 'heat', 'tron'])
  })
  it('is found in the other two, never in its own', async () => {
    const kin = await kinOf('Solaris', 'films', read)
    expect(kin.map((k) => [k.app, k.by, k.what])).toEqual([['music', 'Cliff Martinez', 'on your player'], ['books', 'Stanisław Lem', 'on your Kobo']])
    expect(kin[1].href).toBe('/marginalia-react.html#/book/file%3A%2F%2F%2Fmnt%2FSolaris.epub')
    expect((await kinOf('solaris', 'books', read)).map((k) => k.what)).toEqual(['on your player', 'watched on 1 March 2026'])
  })
  it('says nothing where a sister can’t be opened or holds something else', async () => {
    expect(await kinOf('Solaris', 'films', async () => { throw new Error('no') })).toEqual([])
    expect(await kinOf('Solaris', 'films', async () => ({ albums: [{}, { title: 3 }], books: null }))).toEqual([])
  })
})
