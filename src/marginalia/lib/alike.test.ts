import { describe, expect, it } from 'vitest'
import { EMPTY, type Book } from '../domain'
import { about, likeHere, likeThis } from './alike'

const b = (x: Partial<Book>): Book => ({ id: x.title, author: `Hand of ${x.title}`, tags: ['Fiction'], shelves: [], format: 'EPUB', status: 'unread', percent: 0, secsRead: 0, added: '2026-01-01', mine: {}, ...x }) as unknown as Book
const asked = (...subjects: string[]) => ({ on: '2026-01-01', subjects }) as Book['asked']

describe('what is like a book', () => {
  it('goes by the few words that say what it is about', () => expect(about(['Fiction', 'Life on other planets, fiction', 'American literature', 'Large type books', 'Oceans'])).toEqual(['life on other planets', 'oceans']))
  it('finds what waits on the Kobo, and says why', () => {
    const it_ = b({ title: 'Sea', tags: ['Fiction', 'Science fiction'], asked: asked('Oceans', 'Contact'), shelves: ['Mine'], status: 'finished', percent: 100, finished: '2026-01-01' })
    const lib = { ...EMPTY, books: [it_, b({ title: 'Deep', asked: asked('Oceans') }), b({ title: 'Kept', shelves: ['Mine'], tags: ['Poetry'] }), b({ title: 'Kin', tags: ['Fiction', 'Science fiction'] }), b({ title: 'Other', tags: ['Fiction', 'Romance'] }), b({ title: 'Done', asked: asked('Oceans'), status: 'finished', percent: 100, finished: '2025-01-01' })] }
    expect(Object.fromEntries(likeHere(lib, it_).map((x) => [x.book.title, x.why]))).toEqual({ Deep: 'Also about oceans', Kept: 'In your collection Mine too', Kin: 'Also science fiction' })
  })
  it('makes nothing of a collection that holds almost everything', () => {
    const all = Array.from({ length: 12 }, (_, i) => b({ title: `T${i}`, tags: ['Poetry'], shelves: ['To read'] }))
    expect(likeHere({ ...EMPTY, books: [b({ title: 'Mine', shelves: ['To read'], tags: ['Essays'] }), ...all] }, b({ title: 'Mine', shelves: ['To read'], tags: ['Essays'] }))).toEqual([])
  })
  it('asks Open Library, and leaves out what you have, the same hand and what shares too little', async () => {
    const doc = (title: string, author: string, subject: string[]) => ({ key: `/works/${title}`, title, author_name: [author], subject, first_publish_year: 1970, edition_count: 5, ratings_average: 4, ratings_count: 200, language: ['eng'] })
    const urls: string[] = []
    const fetchFn = (async (u: string) => { urls.push(String(u)); return new Response(JSON.stringify({ docs: urls.length > 1 ? [] : [doc('Good', 'New Hand', ['Fiction', 'Science fiction', 'Oceans', 'Contact']), doc('Have', 'Other Hand', ['Fiction', 'Oceans', 'Contact']), doc('Same', 'Hand of Sea', ['Fiction', 'Oceans', 'Contact']), doc('Chance', 'Third Hand', ['Fiction', 'Oceans']), doc('Good Two', 'New Hand', ['Fiction', 'Oceans', 'Contact'])] })) }) as unknown as typeof fetch
    const it_ = b({ title: 'Sea', tags: ['Fiction', 'Science fiction'], asked: asked('Oceans', 'Contact') })
    const got = await likeThis(it_, { ...EMPTY, books: [it_, b({ title: 'Have' })] }, 'en', { fetch: fetchFn, wait: async () => {} } as Parameters<typeof likeThis>[3])
    expect(got.map((x) => [x.title, x.why])).toEqual([['Good', 'About oceans and contact']])
    expect(decodeURIComponent(urls[0])).toContain('oceans')
  })
})
