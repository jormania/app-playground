import { describe, it, expect } from 'vitest'
import type { Thing } from './notion'
import type { LinkPreview } from './linkPreviewCache'
import {
  EMPTY_FILTER, collectionSentence, domainFacets, domainOf, duplicateIds, filterThings, fromFurtherBack,
  highlightRuns, kindGroupOf, matchReason, matchedFields, recurringDomains, sortThings, tagFacets, timeSections, titleOf,
  type LibraryContext,
} from './library'

function thing(id: string, over: Partial<Thing> = {}): Thing {
  return {
    id, handle: id, body: `body of ${id}`, kind: null, state: 'Kept', sourceId: null, locator: '',
    encountered: '2026-08-01', kept: '2026-08-01', note: '', lociIds: [], image: null, link: null,
    koboBookmarkId: null, arrived: null, ...over,
  }
}

const preview = (url: string, over: Partial<LinkPreview> = {}): LinkPreview => ({
  title: null, description: null, image: null, siteName: new URL(url).hostname, url, ...over,
})

function ctx(over: Partial<LibraryContext> = {}): LibraryContext {
  return { sources: new Map(), previews: new Map(), opened: {}, seen: {}, ...over }
}

// Shapes taken from the live collection (titles and hosts only).
const ness = thing('ness', { kind: 'Link', body: 'The power of personal experiments', link: 'https://nesslabs.com/personal-experiments', note: 'Discovery through experimentation', kept: '2026-08-20' })
const ness2 = thing('ness2', { kind: 'Link', body: 'Curiosity Attractors', link: 'https://nesslabs.com/curiosity-attractors', kept: '2026-08-20' })
const berger = thing('berger', { kind: 'Link', body: 'Where to start with: John Berger', link: 'https://share.google/oUkxvrYOnTq7YwBNs', kept: '2026-11-05' })
const cats = thing('cats', { kind: null, body: '“Just dropping a random paw…”', link: 'https://www.thisiscolossal.com/2026/08/minyoung-kim-cats-paintings-humor/', kept: '2026-09-03' })
const catsAgain = thing('cats2', { state: 'Understory', kind: null, body: 'Test', link: 'https://www.thisiscolossal.com/2026/08/minyoung-kim-cats-paintings-humor/?utm_source=x' })
const foote = thing('foote', { kind: 'Passage', body: 'I can’t begin to tell you the things I discovered…', locator: 'P. 147', sourceId: 'civil', kept: '2026-08-19' })
const crumbs = thing('crumbs', { kind: 'Fragment', body: 'People forget they deserve more.', kept: '2026-08-22' })

describe('kindGroupOf', () => {
  it('groups kinds for browsing, and reads a kindless thing with a link as a link', () => {
    expect(kindGroupOf(ness)).toBe('links')
    expect(kindGroupOf(cats)).toBe('links')
    expect(kindGroupOf(foote)).toBe('passages')
    expect(kindGroupOf(crumbs)).toBe('notes')
    expect(kindGroupOf(thing('m', { kind: 'Mine' }))).toBe('notes')
    expect(kindGroupOf(thing('q', { body: 'Why do we keep things?' }))).toBe('questions')
    expect(kindGroupOf(thing('i', { body: '', image: 'local-photo:1' }))).toBe('images')
  })
})

describe('domainOf', () => {
  it('drops www and reads the stored link', () => {
    expect(domainOf(cats)).toBe('thisiscolossal.com')
  })

  it('names the real site behind a shortener once a preview has followed it', () => {
    expect(domainOf(berger)).toBe('share.google')
    expect(domainOf(berger, preview(berger.link!, { finalUrl: 'https://www.theguardian.com/books/berger' }))).toBe('theguardian.com')
  })
})

describe('titleOf', () => {
  it('prefers a headline body, then the page title, then the address', () => {
    expect(titleOf(ness)).toBe('The power of personal experiments')
    const bare = thing('bare', { kind: 'Link', body: 'https://nesslabs.com/jomo', link: 'https://nesslabs.com/jomo' })
    expect(titleOf(bare, preview(bare.link!, { title: 'The joy of missing out' }))).toBe('The joy of missing out')
    expect(titleOf(bare)).toBe('nesslabs.com/jomo')
  })
})

describe('filterThings', () => {
  const all = [ness, ness2, berger, cats, foote, crumbs]

  it('narrows by group', () => {
    expect(filterThings(all, { ...EMPTY_FILTER, group: 'links' }, ctx()).map((t) => t.id)).toEqual(['ness', 'ness2', 'berger', 'cats'])
  })

  it('finds a link by its site, though no word of it is in the body', () => {
    expect(filterThings(all, { ...EMPTY_FILTER, query: 'nesslabs' }, ctx()).map((t) => t.id)).toEqual(['ness', 'ness2'])
  })

  it('finds a link by its note and by the page description', () => {
    expect(filterThings(all, { ...EMPTY_FILTER, query: 'experimentation' }, ctx()).map((t) => t.id)).toEqual(['ness'])
    const previews = new Map([[berger.link!, preview(berger.link!, { description: 'Ways of Seeing and after' })]])
    expect(filterThings(all, { ...EMPTY_FILTER, query: 'ways of seeing' }, ctx({ previews })).map((t) => t.id)).toEqual(['berger'])
  })

  it('narrows by domain, tag, favourite and source', () => {
    const tagged = { ...crumbs, tags: ['Romanian'], favourite: true }
    const list = [...all.filter((t) => t.id !== 'crumbs'), tagged]
    expect(filterThings(list, { ...EMPTY_FILTER, domain: 'nesslabs.com' }, ctx()).map((t) => t.id)).toEqual(['ness', 'ness2'])
    expect(filterThings(list, { ...EMPTY_FILTER, tag: 'romanian' }, ctx()).map((t) => t.id)).toEqual(['crumbs'])
    expect(filterThings(list, { ...EMPTY_FILTER, favourites: true }, ctx()).map((t) => t.id)).toEqual(['crumbs'])
    expect(filterThings(list, { ...EMPTY_FILTER, sourceId: 'civil' }, ctx()).map((t) => t.id)).toEqual(['foote'])
  })

  it('finds links never opened, and links with nothing to show', () => {
    const opened = { ness: '2026-09-01' }
    const previews = new Map([[ness2.link!, preview(ness2.link!, { title: 'Curiosity Attractors' })]])
    expect(filterThings(all, { ...EMPTY_FILTER, unopened: true }, ctx({ opened })).map((t) => t.id)).toEqual(['ness2', 'berger', 'cats'])
    expect(filterThings(all, { ...EMPTY_FILTER, missingPreview: true }, ctx({ previews })).map((t) => t.id)).toEqual(['ness', 'berger', 'cats'])
  })

  it('finds the same page kept twice, ignoring tracking tags', () => {
    expect([...duplicateIds([cats, catsAgain, ness])].sort()).toEqual(['cats', 'cats2'])
    expect(filterThings([cats, catsAgain, ness], { ...EMPTY_FILTER, duplicates: true }, ctx()).map((t) => t.id)).toEqual(['cats', 'cats2'])
  })
})

describe('matchedFields and matchReason', () => {
  it('says where a match was found', () => {
    expect(matchedFields('experimentation', ness, ctx())).toEqual(['note'])
    expect(matchReason(['note', 'site'])).toBe('Found in your note and its site or address')
    expect(matchedFields('nothing-like-this', ness, ctx())).toEqual([])
  })

  it('requires every term, each anywhere', () => {
    expect(matchedFields('personal nesslabs', ness, ctx())).toEqual(['words', 'site'])
    expect(matchedFields('personal guardian', ness, ctx())).toEqual([])
  })
})

describe('sortThings', () => {
  it('orders by kept date either way, by title, and by longest unvisited', () => {
    const list = [ness, foote, berger]
    expect(sortThings(list, 'recent', ctx()).map((t) => t.id)).toEqual(['berger', 'ness', 'foote'])
    expect(sortThings(list, 'oldest', ctx()).map((t) => t.id)).toEqual(['foote', 'ness', 'berger'])
    expect(sortThings(list, 'title', ctx()).map((t) => t.id)).toEqual(['foote', 'ness', 'berger'])
    const seen = { foote: '2026-12-01', berger: '2026-12-02' }
    expect(sortThings(list, 'unvisited', ctx({ seen })).map((t) => t.id)).toEqual(['ness', 'foote', 'berger'])
  })
})

describe('facets', () => {
  it('counts sites, most-represented first', () => {
    expect(domainFacets([ness, ness2, cats], new Map()).map((f) => [f.value, f.count])).toEqual([['nesslabs.com', 2], ['thisiscolossal.com', 1]])
    expect(recurringDomains([ness, ness2, cats], new Map()).map((f) => f.value)).toEqual(['nesslabs.com'])
  })

  it('folds tags that differ only in case', () => {
    expect(tagFacets([thing('a', { tags: ['Food'] }), thing('b', { tags: ['food', 'RO'] })])).toEqual([
      { value: 'Food', label: 'Food', count: 2 },
      { value: 'RO', label: 'RO', count: 1 },
    ])
  })
})

describe('highlightRuns', () => {
  it('marks each term, case-insensitively', () => {
    expect(highlightRuns('A dog at the Tram stop', 'tram dog')).toEqual([
      { text: 'A ', match: false }, { text: 'dog', match: true }, { text: ' at the ', match: false },
      { text: 'Tram', match: true }, { text: ' stop', match: false },
    ])
  })

  it('leaves text alone with no query, and escapes regex characters', () => {
    expect(highlightRuns('a (b)', '')).toEqual([{ text: 'a (b)', match: false }])
    expect(highlightRuns('a (b)', '(b)')).toEqual([{ text: 'a ', match: false }, { text: '(b)', match: true }])
  })
})

describe('fromFurtherBack', () => {
  it('chooses among the least-visited, stably for the day', () => {
    const kept = [ness, foote, berger, crumbs]
    const first = fromFurtherBack(kept, ctx(), '2026-12-05')
    expect(first).not.toBeNull()
    expect(fromFurtherBack(kept, ctx(), '2026-12-05')?.id).toBe(first?.id)
  })

  it('offers nothing when everything was visited recently', () => {
    const seen = { ness: '2026-12-04', foote: '2026-12-04' }
    expect(fromFurtherBack([ness, foote], ctx({ seen }), '2026-12-05')).toBeNull()
  })
})

describe('collectionSentence', () => {
  it('describes, never scores', () => {
    expect(collectionSentence([ness, ness2, foote, crumbs])).toBe('4 kept — 2 links, 1 passage, 1 note')
    expect(collectionSentence([])).toBe('Nothing kept yet.')
  })
})

describe('timeSections', () => {
  const t = (id: string, kept: string | null) => thing(id, { kept, encountered: '' })
  it('cuts a date order into months, in the order given', () => {
    const sections = timeSections([t('a', '2026-12-02'), t('b', '2026-12-01'), t('c', '2026-11-20'), t('d', null)], 'recent')
    expect(sections.map((s) => [s.label, s.things.map((x) => x.id)])).toEqual([
      ['December 2026', ['a', 'b']],
      ['November 2026', ['c']],
      ['Undated', ['d']],
    ])
  })

  it('gives one unheaded section for an order that is not by date', () => {
    const sections = timeSections([t('a', '2026-12-02'), t('b', '2025-01-01')], 'title')
    expect(sections).toHaveLength(1)
    expect(sections[0].label).toBe('')
  })
})
