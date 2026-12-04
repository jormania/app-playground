import { describe, it, expect } from 'vitest'
import { terms, buildIndex, related, describeReason, echoes, echoesInSlices } from './connections.js'

const J = [
  { id: 'a', date: '2024-03-02', title: 'swifts over the courtyard', entry: 'The swifts came back screaming over the courtyard, circling the chimney.', tags: ['birds', 'spring'], people: [] },
  { id: 'b', date: '2025-03-04', title: 'the swifts again', entry: 'Swifts circling the chimney at dusk, the same screaming loops as last year.', tags: ['birds'], people: [] },
  { id: 'c', date: '2025-06-10', title: 'Mara laughing', entry: 'Mara laughed so hard at the tram stop that a stranger laughed too.', tags: ['laughter'], people: ['Mara'] },
  { id: 'd', date: '2026-01-15', title: 'snow on the bench', entry: 'Mara wrote her name in the snow on the park bench.', tags: ['snow'], people: ['Mara'] },
  { id: 'e', date: '2026-02-20', title: 'bread', entry: 'Warm bread from the bakery on the corner, the paper bag going translucent.', tags: ['food'], people: [] },
  { id: 'f', date: '2025-02-20', title: 'tea', entry: 'A glass of linden tea, steam fogging the window.', tags: ['food'], people: [] },
  { id: 'g', date: '2024-11-01', title: 'fog', entry: 'Fog swallowed the tram lines whole.', tags: ['weather'], people: [] },
]

describe('terms', () => {
  it('keeps content words, folded, without stopwords or a plural s', () => {
    expect(terms('The Swifts were circling ȘOSEAUA')).toEqual(['swift', 'circling', 'soseaua'])
  })
})

describe('related', () => {
  const index = buildIndex(J)
  it('finds the swifts a year apart, and says why in checkable words', () => {
    const [top] = related(index, 'b')
    expect(top.entry.id).toBe('a')
    const kinds = top.reasons.map(r => r.kind)
    expect(kinds).toContain('tags')
    expect(kinds).toContain('words')
    const words = top.reasons.find(r => r.kind === 'words').values
    expect(words).toEqual(expect.arrayContaining(['swift']))
    expect(describeReason(top.reasons.find(r => r.kind === 'tags'))).toBe('Both tagged birds')
  })
  it('links by person', () => {
    const r = related(index, 'd')
    expect(r[0].entry.id).toBe('c')
    expect(describeReason(r[0].reasons[0])).toBe('Also with Mara')
  })
  it('notes the same calendar day in another year', () => {
    const r = related(index, 'e')
    const f = r.find(x => x.entry.id === 'f')
    expect(f.reasons.map(describeReason)).toEqual(expect.arrayContaining(['The same day, 2025', 'Both tagged food']))
  })
  it('offers nothing rather than an arbitrary match', () => {
    expect(related(index, 'g')).toEqual([])
  })
  it('returns nothing for an unknown id', () => {
    expect(related(index, 'zzz')).toEqual([])
  })
})

describe('echoes', () => {
  it('pairs delights far apart that still connect strongly, older first', () => {
    const [first] = echoes(buildIndex(J))
    expect([first.older.id, first.newer.id]).toEqual(['a', 'b'])
  })
  it('gives the same answer in slices, yielding between them, and stops when aborted', async () => {
    const index = buildIndex(J)
    let yields = 0
    const sliced = await echoesInSlices(index, { chunk: 1, yieldFn: async () => { yields++ } })
    expect(sliced).toEqual(echoes(index))
    expect(yields).toBe(index.docs.length - 1)
    const ctl = { aborted: false }
    const stopped = await echoesInSlices(index, { chunk: 1, signal: ctl, yieldFn: async () => { ctl.aborted = true } })
    expect(stopped).toBeNull()
  })
})

describe('a long journal', () => {
  // ~600 distinct words, Zipf-ish: a few common, most rare, as in real writing.
  const vocab = Array.from({ length: 600 }, (_, k) => `w${k.toString(36)}x${'abcdefgh'[k % 8]}`)
  let seed = 7
  const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647)
  const word = () => vocab[Math.floor(vocab.length * rnd() ** 2.2)]
  const big = Array.from({ length: 2000 }, (_, i) => {
    const d = new Date(2021, 0, 1 + i)
    const key = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
    const text = Array.from({ length: 60 }, word).join(' ')
    return { id: `n${i}`, date: key, title: `${word()} ${word()}`, entry: text, tags: [vocab[i % 40]], people: i % 11 === 0 ? ['Mara'] : [] }
  })
  const index = buildIndex(big)

  it('indexes and relates 2,000 delights quickly (what opening a delight costs)', () => {
    const t0 = performance.now()
    const r = related(buildIndex(big), 'n1500')
    const t1 = performance.now()
    console.info(`2,000 delights: index + related ${Math.round(t1 - t0)} ms`)
    expect(r.length).toBeGreaterThan(0)
    expect(t1 - t0).toBeLessThan(2500)
  })

  // The echo search is the costly one: every delight against its candidates. The app runs
  // it in slices after first paint (echoesInSlices), so its total time is background work,
  // not a freeze; this guards it from growing without bound. About 3 s on a laptop and
  // twice that on a CI runner, hence its own timeout.
  it('finds echoes across 2,000 delights in bounded time', () => {
    const t0 = performance.now()
    const found = echoes(index)
    const ms = performance.now() - t0
    console.info(`2,000 delights: echoes ${Math.round(ms)} ms`)
    expect(found.length).toBeGreaterThan(0)
    expect(ms).toBeLessThan(25000)
  }, 40000)
})
