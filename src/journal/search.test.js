import { test, expect, describe } from 'vitest'
import { filterEntries, parseQuery, snippet, chipToken, addToken } from './search.js'

const entries = [
  { id: '1', title: 'the espresso foam', entry: 'it held its shape', tags: ['light', 'morning'], people: ['Mara'] },
  { id: '2', title: 'rain on the awning', entry: 'a tiny drum', tags: ['rain', 'sound'], people: [] },
  { id: '3', title: 'a stranger', entry: 'held the lift door', tags: ['kindness'], people: ['the courier'] },
]

describe('filterEntries', () => {
  test('empty query returns everything', () => {
    expect(filterEntries(entries, '', 'all')).toHaveLength(3)
    expect(filterEntries(entries, '   ', 'all')).toHaveLength(3)
  })
  test('text scope searches title and entry, not tags/people', () => {
    expect(filterEntries(entries, 'foam', 'text').map(e => e.id)).toEqual(['1'])
    expect(filterEntries(entries, 'Mara', 'text')).toHaveLength(0)
  })
  test('tags scope searches only tags', () => {
    expect(filterEntries(entries, 'rain', 'tags').map(e => e.id)).toEqual(['2'])
    expect(filterEntries(entries, 'awning', 'tags')).toHaveLength(0) // "awning" is in the title
  })
  test('people scope searches only people', () => {
    expect(filterEntries(entries, 'courier', 'people').map(e => e.id)).toEqual(['3'])
  })
  test('all scope spans every field', () => {
    expect(filterEntries(entries, 'Mara', 'all').map(e => e.id)).toEqual(['1'])
    expect(filterEntries(entries, 'kindness', 'all').map(e => e.id)).toEqual(['3'])
  })
  test('is case-insensitive', () => {
    expect(filterEntries(entries, 'ESPRESSO', 'all')).toHaveLength(1)
  })
  test('multiple tokens must all match (AND)', () => {
    expect(filterEntries(entries, 'held shape', 'all').map(e => e.id)).toEqual(['1'])
    expect(filterEntries(entries, 'held foam', 'text')).toHaveLength(1) // both in entry 1
  })
  test('a token must not span two separate fields', () => {
    // "morning Mara" — tag + person on the same entry, but no single token bridges them
    expect(filterEntries(entries, 'morningmara', 'all')).toHaveLength(0)
  })
  test('ignores diacritics on either side', () => {
    const ro = [{ id: 'r', title: 'Pe Șoseaua Kiseleff', entry: 'castanii înfloriți', tags: [], people: ['Ioana'] }]
    expect(filterEntries(ro, 'soseaua', 'all')).toHaveLength(1)
    expect(filterEntries(ro, 'înfloriti', 'text')).toHaveLength(1)
  })
})

describe('operators', () => {
  const dated = [
    { id: 'a', date: '2024-12-30', title: 'first snow', entry: 'the courier held the door, laughing', tags: ['weather', 'first snow'], people: ['the courier'] },
    { id: 'b', date: '2025-03-14', title: 'rain', entry: 'Mara held the umbrella', tags: ['rain', 'kindness'], people: ['Mara'] },
    { id: 'c', date: '2025-09-02', title: 'light', entry: 'Light on the tram window', tags: ['light'], people: ['Mara', 'Ion'] },
  ]
  const ids = (q, scope) => filterEntries(dated, q, scope).map(e => e.id)

  test('#tag and @person combine (AND), exact and folded, quoted when they have spaces', () => {
    expect(ids('@mara')).toEqual(['b', 'c'])
    expect(ids('@Mara #light')).toEqual(['c'])
    expect(ids('#"first snow"')).toEqual(['a'])
    expect(ids('@"the courier"')).toEqual(['a'])
    expect(ids('#ligh')).toEqual([]) // a tag filter is exact, not a prefix
  })
  test('phrases, negation and plain words together', () => {
    expect(ids('"held the door"')).toEqual(['a'])
    expect(ids('"held the"')).toEqual(['a', 'b'])
    expect(ids('held -umbrella')).toEqual(['a'])
    expect(ids('held @Mara')).toEqual(['b'])
  })
  test('year:, after: and before: narrow by date, a month or a year being enough', () => {
    expect(ids('year:2025')).toEqual(['b', 'c'])
    expect(ids('after:2025-03')).toEqual(['b', 'c'])
    expect(ids('after:2025-03-15')).toEqual(['c'])
    expect(ids('before:2025-03')).toEqual(['a', 'b'])
    expect(ids('after:2025 before:2025-06 @Mara')).toEqual(['b'])
  })
  test('an unknown key:value is just a word', () => {
    expect(parseQuery('mood:calm').words).toEqual(['mood:calm'])
  })
  test('chipToken quotes values with spaces; addToken does not repeat a filter', () => {
    expect(chipToken('tags', 'first snow')).toBe('#"first snow"')
    expect(chipToken('people', 'Mara')).toBe('@Mara')
    expect(addToken('#light', '@Mara')).toBe('#light @Mara')
    expect(addToken('#light @Mara', '@mara')).toBe('#light @Mara')
  })
})

describe('snippet', () => {
  const long = 'It was an ordinary morning on Șoseaua Kiseleff until the chestnuts dropped all at once, a soft clatter like applause, and everyone looked up from their phones at the same moment.'
  test('marks the matched words, diacritics and all, with ellipses where it trims', () => {
    const parts = snippet(long, 'soseaua applause', { radius: 20 })
    expect(parts.filter(p => p.hit).map(p => p.text)).toEqual(['Șoseaua'])
    expect(parts.at(-1).text.endsWith('…')).toBe(true)
    expect(parts.map(p => p.text).join('')).toContain('Kiseleff')
  })
  test('is null when nothing textual was searched', () => {
    expect(snippet(long, '#light')).toBeNull()
    expect(snippet(long, 'zebra')).toBeNull()
  })
})
