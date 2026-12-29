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
    expect([...how.urls[0].searchParams.keys()].sort()).toEqual(['fields', 'limit', 'q'])
    expect(how.urls[0].searchParams.get('q')).toBe('walden henry david thoreau')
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
    const ideas = await moreBy('Stanisław Lem', [{ title: 'Solaris' }], 'en', asking({ docs: [d('Solaris'), d('The Cyberiad'), d('The Cyberiad: fables'), d('Collected Stories'), { ...d('Lem on Film'), author_name: ['A Critic'] }, d('Fiasco')] }))
    expect(ideas.map((i) => i.title)).toEqual(['The Cyberiad', 'Fiasco'])
  })
  // As the live site answered on 29 December 2026.
  const calvino = { key: '/works/OL15297W', title: 'Le città invisibili', author_name: ['Italo Calvino'], first_publish_year: 1972, edition_count: 47, editions: { docs: [{ title: 'Invisible cities', language: ['eng', 'ita'] }] } }
  const stray = { key: '/works/OL2W', title: 'Invisible Cities', author_name: ['Italo Calvino'], first_publish_year: 1997, edition_count: 2 }
  it('knows a translated book by its edition, and dates the work and not the copy', async () => {
    expect(await askAbout({ title: 'Invisible Cities', author: 'Italo Calvino' }, 'd', asking({ docs: [stray, calvino] }))).toMatchObject({ key: calvino.key, year: 1972 })
    const bare = await askAbout({ title: 'Invisible Cities', author: 'Italo Calvino' }, 'd', asking({ docs: [stray] }))
    expect(bare).toMatchObject({ key: stray.key })
    expect(bare.year).toBeUndefined()
  })
  it('knows an author by the name in your alphabet', async () => {
    const wood = { key: 'k', title: 'ノルウェイの森', author_name: ['村上春樹'], author_alternative_name: ['Haruki Murakami'], first_publish_year: 1987, edition_count: 57, editions: { docs: [{ title: 'Norwegian Wood' }] } }
    expect((await askAbout({ title: 'Norwegian Wood', author: 'Haruki Murakami' }, 'd', asking({ docs: [wood] }))).year).toBe(1987)
  })
  it('names ideas in your language, and knows what you have under another name', async () => {
    const baron = { ...calvino, key: 'b', title: 'Il barone rampante', editions: { docs: [{ title: 'The baron in the trees', language: ['eng'] }] } }
    const how = asking({ docs: [calvino, baron] }, { docs: [calvino, baron] })
    expect((await moreBy('Italo Calvino', [{ title: 'Invisible Cities' }], 'en', how)).map((i) => i.title)).toEqual(['The baron in the trees'])
    expect((await moreBy('Italo Calvino', [{ title: 'Orașele invizibile', key: calvino.key }], 'ro', how)).map((i) => i.title)).toEqual(['Il barone rampante'])
  })
  it('takes off what a shop adds to a title', () => { expect(['Emma (Penguin Classics)', 'Sapiens: A Brief History', 'Moby-Dick'].map(bareTitle)).toEqual(['Emma', 'Sapiens', 'Moby-Dick']) })
})
