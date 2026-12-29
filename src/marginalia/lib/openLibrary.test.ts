import { describe, expect, it } from 'vitest'
import { askAbout, bareTitle, moreBy, Unreachable, type Asking } from './openLibrary'

const asking = (...answers: unknown[]): Asking & { urls: URL[] } => {
  const urls: URL[] = []
  return { urls, wait: async () => {}, fetch: (async (u: string) => { urls.push(new URL(u)); const a = answers.shift() ?? { docs: [] }; return typeof a === 'number' ? new Response('', { status: a }) : new Response(JSON.stringify(a)) }) as typeof fetch }
}
const walden = { key: '/works/OL1W', title: 'Walden, or, Life in the Woods', author_name: ['Henry David Thoreau'], first_publish_year: 1854, subject: ['Nature', 'nyt:x=1', 'In library'], edition_count: 900 }
const b = { title: 'Walden: with an introduction', author: 'Henry David Thoreau', isbn: undefined }

describe('Open Library', () => {
  it('is told a title and an author, and nothing else', async () => {
    const how = asking({ docs: [walden] })
    expect(await askAbout(b, '2026-12-29', how)).toEqual({ on: '2026-12-29', key: '/works/OL1W', year: 1854, subjects: ['Nature'] })
    expect([...how.urls[0].searchParams.keys()].sort()).toEqual(['author', 'fields', 'limit', 'title'])
    expect(how.urls[0].searchParams.get('title')).toBe('Walden')
  })
  it('doesn’t take another book of the same name for it', async () => {
    expect(await askAbout({ title: 'Meditations', author: 'Marcus Aurelius', isbn: undefined }, 'd', asking({ docs: [{ key: 'x', title: 'Meditations', author_name: ['René Descartes'], first_publish_year: 1641 }] }))).toEqual({ on: 'd' })
  })
  it('tries the title where the ISBN is of something else', async () => {
    const how = asking({ docs: [{ ...walden, author_name: ['Somebody Else'] }] }, { docs: [walden] })
    expect((await askAbout({ ...b, isbn: '9780691096124' }, 'd', how)).year).toBe(1854)
    expect(how.urls).toHaveLength(2)
  })
  it('waits when it is busy, and says so when it stays away', async () => {
    expect((await askAbout(b, 'd', asking(429, 503, { docs: [walden] }))).year).toBe(1854)
    await expect(askAbout(b, 'd', asking(500, 500, 500))).rejects.toThrow(Unreachable)
    await expect(askAbout(b, 'd', asking(403))).rejects.toThrow(Unreachable)
  })
  it('offers what you haven’t got by an author', async () => {
    const d = (title: string, n = 1) => ({ key: `/works/${title}`, title, author_name: ['Stanisław Lem'], first_publish_year: 1960 + n })
    const ideas = await moreBy('Stanisław Lem', ['Solaris'], asking({ docs: [d('Solaris'), d('The Cyberiad'), d('The Cyberiad: fables'), d('Collected Stories'), { ...d('Lem on Film'), author_name: ['A Critic'] }, d('Fiasco')] }))
    expect(ideas.map((i) => i.title)).toEqual(['The Cyberiad', 'Fiasco'])
  })
  it('takes off what a shop adds to a title', () => { expect(['Emma (Penguin Classics)', 'Sapiens: A Brief History', 'Moby-Dick'].map(bareTitle)).toEqual(['Emma', 'Sapiens', 'Moby-Dick']) })
})
