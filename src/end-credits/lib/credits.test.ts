import { afterEach, describe, expect, it, vi } from 'vitest'
import { askCredits, creditsFrom, together } from './credits'

const row = (imdb: string, as: string, known: number, en?: string, any?: string) => ({ imdb: { value: imdb }, as: { value: as }, known: { value: String(known) }, ...(en && { en: { value: en } }), ...(any && { any: { value: any } }) })

describe('the cast, from Wikidata', () => {
  afterEach(() => { vi.unstubAllGlobals() })
  it('has the best known first, each once, by the name there is', () => {
    const got = creditsFrom({ results: { bindings: [row('tt1', 'cast', 3, 'Ann Nobody'), row('tt1', 'cast', 40, 'Bo Nobody, Jr.'), row('tt1', 'cast', 3, 'Ann Nobody'), row('tt1', 'cast', 9, undefined, 'C. Y. Nobody'), row('tt1', 'cast', 8), row('tt1', 'by', 2, 'Di Nobody'), row('tt2', 'by', 1, 'Di Nobody')] } })
    expect(got.get('tt1')).toEqual({ cast: ['Bo Nobody Jr.', 'C.Y. Nobody', 'Ann Nobody'], by: ['Di Nobody'] })
    expect(got.get('tt2')).toEqual({ cast: [], by: ['Di Nobody'] })
    expect(creditsFrom({ error: 'x' }).size).toBe(0)
  })
  it('keeps the leads first, one name a person, and not more than there is room for', () => {
    expect(together(['Siân Nobody', 'Ann Nobody'], ['Bo Nobody', 'Sian Nobody'])).toEqual(['Siân Nobody', 'Ann Nobody', 'Bo Nobody'])
    expect(together(['No Bo Dy'], ['Dy No Bo', 'Bo Nobody'])).toEqual(['No Bo Dy', 'Bo Nobody'])
    expect(together(undefined, [])).toBeUndefined()
    expect(together(['a'], ['b', 'c'], 2)).toEqual(['a', 'b'])
  })
  it('is sent numbers from IMDb and nothing else', async () => {
    const fetched = vi.fn(async (_url: string) => new Response('{"results":{"bindings":[]}}'))
    vi.stubGlobal('fetch', fetched)
    await askCredits(['tt100001', 'own-1'])
    const url = decodeURIComponent(fetched.mock.calls[0][0])
    expect(url).toContain('"tt100001"')
    expect(url).not.toContain('own-1')
    await askCredits(['own-1'])
    expect(fetched).toHaveBeenCalledTimes(1)
  })
})
