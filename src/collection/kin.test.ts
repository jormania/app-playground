import { describe, expect, it } from 'vitest'
import { bookHash } from '../marginalia/app/nav'
import { buildDemo as books } from '../marginalia/data/demo'
import * as inBooks from '../marginalia/store/backup'
import { titleHash } from '../end-credits/app/nav'
import { buildDemo as films } from '../end-credits/data/demo'
import * as inFilms from '../end-credits/store/backup'
import { albumHash } from '../liner-notes/app/nav'
import { buildDemo as music } from '../liner-notes/data/demo'
import * as inMusic from '../liner-notes/store/backup'
import { APPS, type AppId } from './apps'
import { kinFrom, kinIn, kinKey, sistersOf } from './kin'

const kinOf = async (title: string, me: AppId, read: (db: string) => Promise<unknown>) => (await Promise.all(sistersOf(me).map((a) => kinFrom(a, title, read)))).flat()
const LIBS: Record<string, unknown> = {
  'liner-notes': { albums: [{ id: 'a1', title: 'Solaris (Original Motion Picture Soundtrack)', artist: 'Cliff Martinez' }, { id: 'a2', title: 'Solaris', artist: 'Gone', gone: '2026-01-01' }] },
  marginalia: { books: [{ id: 'file:///mnt/Solaris.epub', title: 'Solaris', author: 'Stanisław Lem' }, { id: 'b2', title: 'Solaris Rising', author: 'Ian Whates' }] },
  'end-credits': { titles: [{ id: 'tt1', kind: 'film', title: 'Solaris' }], viewings: [{ title: 'tt1', at: '2026-03-01' }, { title: 'tt1', at: '2026-04-01', out: true }] },
}
const read = async (db: string) => LIBS[db]

describe('what goes by the same name', () => {
  it.each([
    ['The Leopard', 'Leopard'], ['Amélie (Original Soundtrack)', 'Amelie'], ['Heat: Original Motion Picture Soundtrack', 'HEAT'], ['Tron OST', 'Tron'], ['Carol: A Novel', 'Carol'], ['The Road (a novel)', 'Road'],
    ['Pride & Prejudice', 'Pride and Prejudice'], ['Dr. Strangelove', 'Dr Strangelove'], ['Léon', 'Leon'], ['Blade Runner (Deluxe Edition)', 'Blade Runner'], ['Solaris – Original Score', 'Solaris'],
  ])('%s is %s', (a, b) => expect(kinKey(a)).toBe(kinKey(b)))
  it.each([
    ['Alien: Covenant', 'Alien'], ['Dune: Part Two', 'Dune'], ['Dune Messiah', 'Dune'], ['Solaris Rising', 'Solaris'], ['Heat 2', 'Heat'], ['The Novel', 'The'], ['Score', 'Soundtrack'],
  ])('%s is not %s', (a, b) => expect(kinKey(a)).not.toBe(kinKey(b)))
  it('has nothing to say of a name that is all signs', () => { expect(kinIn('books', { books: [{ id: 'b', title: '…' }] }, '!!!')).toEqual([]) })

  it('is found in the other two, never in its own', async () => {
    const kin = await kinOf('Solaris', 'films', read)
    expect(kin.map((k) => [k.app, k.by, k.what])).toEqual([['music', 'Cliff Martinez', 'on your player'], ['books', 'Stanisław Lem', 'on your Kobo']])
    expect(kin[1].href).toBe('/marginalia-react.html#/book/file%3A%2F%2F%2Fmnt%2FSolaris.epub')
    expect((await kinOf('solaris', 'books', read)).map((k) => k.what)).toEqual(['on your player', 'watched on 1 March 2026'])
  })
  it('leaves out what left the device or is on its way out', () => {
    expect(kinIn('music', { albums: [{ id: 'a', title: 'Ran', gone: '2026-01-01' }, { id: 'b', title: 'Ran', dropped: true }] }, 'Ran')).toEqual([])
    expect(kinIn('books', { books: [{ id: 'a', title: 'Ran', gone: '2026-01-01' }, { id: 'b', title: 'Ran', dropped: true }] }, 'Ran')).toEqual([])
    expect(kinIn('films', { titles: [{ id: 'a', title: 'Ran', gone: true }] }, 'Ran')).toEqual([])
  })
  it('shows each of several, and no more than three', () => {
    const titles = [1, 2, 3, 4].map((n) => ({ id: `tt${n}`, title: 'Hamlet', kind: 'film' }))
    expect(kinIn('films', { titles }, 'Hamlet').map((k) => k.id)).toEqual(['tt1', 'tt2', 'tt3'])
  })
  it.each([
    ['a series', { kind: 'series' }, [{ at: '2026-03-01T20:00:00Z' }], 'last watched on 1 March 2026'],
    ['a day that is only about right', { kind: 'film' }, [{ at: '2026-03-01', about: true }], 'watched around 1 March 2026'],
    ['a mark without a day', { kind: 'film', stremio: { watched: true } }, [], 'watched'],
    ['one left half way', { kind: 'film', stremio: { percent: 40, resume: true } }, [], 'begun'],
    ['one given up', { kind: 'series', mine: { says: 'dropped' } }, [], 'dropped'],
    ['nothing at all', { kind: 'film' }, [], 'not watched yet'],
    ['a day that can’t be read', { kind: 'film' }, [{ at: 'some day' }], 'watched'],
  ])('says of %s what is known', (_, t, vs, said) => expect(kinIn('films', { titles: [{ id: 'x', title: 'Ran', ...t }], viewings: vs.map((v) => ({ title: 'x', ...v })) }, 'Ran')[0].what).toBe(said))

  it('says nothing where a sister can’t be opened or holds something else', async () => {
    expect(await kinOf('Solaris', 'films', async () => { throw new Error('no') })).toEqual([])
    for (const odd of [null, undefined, 3, 'x', [], {}, { albums: [{}, { title: 3 }], books: null, titles: 'x' }, { albums: {}, books: 3, titles: [null], viewings: {} }, { titles: [{ id: 'x', title: 'Solaris' }], viewings: 7 }]) expect(await kinOf('Solaris', 'films', async () => odd)).toEqual([])
    expect((await kinOf('Solaris', 'films', async (db) => (db === 'marginalia' ? Promise.reject(new Error('no')) : LIBS[db]))).map((k) => k.app)).toEqual(['music'])
  })
})

/** kin.ts knows by hand where each app keeps its things and what they are called there. This is what holds it to that. */
describe.each([
  { app: 'music' as const, at: inMusic, thing: () => { const l = music(new Date('2026-12-30')); return { l, one: l.albums[0] } }, hash: albumHash },
  { app: 'books' as const, at: inBooks, thing: () => { const l = books(new Date('2026-12-30')); return { l, one: l.books[0] } }, hash: bookHash },
  { app: 'films' as const, at: inFilms, thing: () => { const l = films(new Date('2026-12-30')); return { l, one: l.titles[0] } }, hash: titleHash },
])('$app, as it is really kept', ({ app, at, thing, hash }) => {
  it('is read from its own place, and the link opens that very thing there', async () => {
    const { l, one } = thing()
    const asked: string[] = []
    const found = await kinFrom(app, one.title, async (db) => { asked.push(db); return structuredClone(l) })
    expect(asked).toEqual([at.DB])
    expect(at.LIBRARY).toBe('library')
    const it_ = found.find((k) => k.id === one.id)!
    expect(it_.href).toBe(`${APPS[app].href}${hash(one.id)}`)
    expect(it_.by).not.toBe('')
  })
  it('opens an id with anything in it', () => {
    const id = 'file:///mnt/onboard/Élan #1/50% & more?.epub'
    const [k] = kinIn(app, { albums: [{ id, title: 'X1' }], books: [{ id, title: 'X1' }], titles: [{ id, title: 'X1' }] }, 'X1')
    expect(k.href).toBe(`${APPS[app].href}${hash(id)}`)
    expect(k.href.split('/').length).toBe(4)
    expect(decodeURIComponent(k.href.split('/')[3])).toBe(id)
  })
})
