import { describe, expect, it } from 'vitest'
import { askAbout, bareTitle, moreBy, Refused, sameName, Unreachable, type Asking } from './openLibrary'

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
    expect(await askAbout({ title: 'Meditations', author: 'Marcus Aurelius', isbn: undefined }, 'd', asking({ docs: [{ key: 'x', title: 'Meditations', author_name: ['René Descartes'], first_publish_year: 1641 }] }))).toEqual({ on: 'd', unknown: true })
  })
  it('knows a title that is filed without its article, but still by the same author', async () => {
    const doc = (who: string) => ({ docs: [{ key: '/works/OL3W', title: 'Good Enough Parent', author_name: ['The School of Life', who] }] })
    const mine = { title: 'The Good Enough Parent', author: 'Alain de Botton', isbn: undefined }
    expect((await askAbout(mine, 'd', asking(doc('Alain De Botton')))).key).toBe('/works/OL3W')
    expect((await askAbout(mine, 'd', asking(doc('Bruno Bettelheim')))).unknown).toBe(true)
  })
  it('asks in the words a catalogue would know', async () => {
    const asked = async (title: string, author: string) => { const how = asking({ docs: [] }); await askAbout({ title, author, isbn: undefined }, 'd', how); return how.urls[0].searchParams.get('q') }
    expect(await asked('The Baker’s Year', 'Dr. Ann Lee')).toBe('bakers year ann lee')
    expect(await asked('Owls, The Complete Deluxe Edition', 'M.D. Ion Pop')).toBe('owls ion pop')
  })
  it('forgives a catalogue its slip where the author agrees, and only there', async () => {
    const doc = (who: string[]) => ({ docs: [{ key: '/works/OL4W', title: 'Rivers and Others Roads', author_name: who }] })
    const mine = { title: 'River and Other Roads', author: 'Ann Lee', isbn: undefined }
    expect((await askAbout(mine, 'd', asking(doc(['Ann Lee'])))).key).toBe('/works/OL4W')
    expect((await askAbout(mine, 'd', asking(doc(['Ion Pop'])))).unknown).toBe(true)
  })
  it('tries the title where the ISBN is of something else', async () => {
    const how = asking({ docs: [{ ...walden, author_name: ['Somebody Else'] }] }, { docs: [walden] })
    expect((await askAbout({ ...b, isbn: '9780691096124' }, 'd', how)).year).toBe(1854)
    expect(how.urls).toHaveLength(2)
  })
  it('doesn’t believe an ISBN of another book by the same hand, unless nothing answers to the title', async () => {
    const civil = { key: '/works/OL2W', title: 'Civil Disobedience', author_name: ['Henry David Thoreau'], first_publish_year: 1849, edition_count: 90 }
    expect((await askAbout({ ...b, isbn: '9780691096124' }, 'd', asking({ docs: [civil] }, { docs: [walden] }))).year).toBe(1854)
    expect((await askAbout({ ...b, isbn: '9780691096124' }, 'd', asking({ docs: [civil] }, { docs: [] }))).year).toBe(1849)
  })
  it('tells a sequel from a longer name of the same work', async () => {
    const doc = (title: string, first_publish_year: number, edition_count: number, author = 'Isaac Asimov') => ({ key: title, title, author_name: [author], first_publish_year, edition_count })
    expect((await askAbout({ title: 'Foundation', author: 'Isaac Asimov', isbn: undefined }, 'd', asking({ docs: [doc('Foundation and Empire', 1945, 60), doc('Foundation', 1951, 120)] }))).year).toBe(1951)
    expect((await askAbout({ title: 'Don Quixote', author: 'Miguel de Cervantes', isbn: undefined }, 'd', asking({ docs: [doc('Don Quixote de la Mancha', 1605, 900, 'Miguel de Cervantes')] }))).year).toBe(1605)
  })
  it('waits when it is busy, and says so when it stays away', async () => {
    expect((await askAbout(b, 'd', asking(429, 503, { docs: [walden] }))).year).toBe(1854)
    await expect(askAbout(b, 'd', asking(500, 500, 500))).rejects.toThrow(Unreachable)
    await expect(askAbout(b, 'd', asking(403))).rejects.toThrow(Unreachable)
  })
  it('tells a question it won’t take from a library that is down, and never takes half an answer for "unknown"', async () => {
    await expect(askAbout(b, 'd', asking(422))).rejects.toThrow(Refused)
    await expect(askAbout(b, 'd', asking({}, { error: 'x' }, {}))).rejects.toThrow(Unreachable)
  })
  it('waits as long as it is asked to, within reason', async () => {
    const waited: number[] = []
    const answers = [new Response('', { status: 429, headers: { 'Retry-After': '9' } }), new Response('', { status: 429, headers: { 'Retry-After': '9999' } }), new Response(JSON.stringify({ docs: [walden] }))]
    await askAbout(b, 'd', { fetch: (async () => answers.shift()!) as typeof fetch, wait: async (ms) => { waited.push(ms) } })
    expect(waited).toEqual([9000, 60000])
  })
  it('stops at once, even in the middle of a wait', async () => {
    const stop = new AbortController()
    const run = askAbout(b, 'd', { ...asking(503), wait: () => new Promise(() => {}), signal: stop.signal })
    setTimeout(() => stop.abort(), 5)
    await expect(run).rejects.toThrow()
  })
  it('offers what you haven’t got by an author', async () => {
    const d = (title: string, n = 1) => ({ key: `/works/${title}`, title, author_name: ['Stanisław Lem'], first_publish_year: 1960 + n })
    const ideas = await moreBy('Stanisław Lem', [{ title: 'Solaris' }], 'en', asking({ docs: [d('Solaris'), d('The Cyberiad'), d('The Cyberiad: fables'), d('Collected Stories'), { ...d('Lem on Film'), author_name: ['A Critic'] }, d('Fiasco')] }))
    expect(ideas.map((i) => i.title)).toEqual(['The Cyberiad', 'Fiasco'])
  })
  // As the live site answered on 30 December 2026, asked for Edward Ashton.
  it('takes nobody else’s books for an author’s, no anthologies and no strays', async () => {
    const d = (title: string, author_name: string[], more = {}) => ({ key: title, title, author_name, first_publish_year: 2020, edition_count: 3, language: ['eng'], ...more })
    const ideas = await moreBy('Edward Ashton', [{ title: 'Mickey7: A Novel' }], 'en', asking({ docs: [
      d('Mickey7', ['Edward Ashton']), d('Antimatter Blues', ['Edward Ashton'], { cover_i: 13187407 }), d('Strategic leadership', ['Edward Ashton Merritt']), d('Averoigne Archives', ['Clark Ashton Smith', 'Edward Stasheff']),
      d('Giants', ['Isaac Asimov', 'Edward Ashton', 'David Drake', 'Damon Knight']), d('Mickey7, 2 Books Set', ['Edward Ashton']), d('Fourth Consort', ['Ashton, Edward (Science fiction writer)']), d('Mal va in guerra', ['Edward Ashton'], { language: ['ita'] }), d('Of bells and clocks', ['Edward Ashton'], { edition_count: 1 }),
    ] }))
    expect(ideas.map((i) => i.title)).toEqual(['Antimatter Blues', 'Fourth Consort'])
    expect(ideas[0].cover).toBe(13187407)
    expect([sameName('Ursula K. Le Guin', 'Ursula Le Guin'), sameName('J.R.R. Tolkien', 'J. R. R. Tolkien'), sameName('J.R.R. Tolkien', 'Christopher Tolkien'), sameName('C. Smith', 'A. Smith')]).toEqual([true, true, false, false])
  })
  // As the live site answered on 29 December 2026.
  const calvino = { key: '/works/OL15297W', title: 'Le città invisibili', author_name: ['Italo Calvino'], first_publish_year: 1972, edition_count: 47, editions: { docs: [{ title: 'Invisible cities', language: ['eng', 'ita'] }] } }
  const stray = { key: '/works/OL2W', title: 'Invisible Cities', author_name: ['Italo Calvino'], first_publish_year: 1997, edition_count: 2 }
  it('knows a translated book by its edition, and dates the work and not the copy', async () => {
    expect(await askAbout({ title: 'Invisible Cities', author: 'Italo Calvino' }, 'd', asking({ docs: [calvino] }))).toMatchObject({ title: 'Le città invisibili' })
    expect((await askAbout({ title: 'Invisible Cities', author: 'Italo Calvino' }, 'd', asking({ docs: [stray] }))).title).toBeUndefined()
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
