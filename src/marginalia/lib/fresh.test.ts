import { describe, expect, it } from 'vitest'
import { isNew, newBy, sortOut } from './fresh'
import type { Asking, Doc } from './openLibrary'

/** Entries as Open Library answers, about an invented author. */
const by = (title: string, year: number, p: Partial<Doc> = {}): Doc => ({ key: `/works/${title}`, title, author_name: ['Ana Weir'], author_key: ['A1'], first_publish_year: year, edition_count: 3, language: ['eng'], ...p }) as Doc
const older = [by('The Long Pier', 2017, { edition_count: 20 }), by('Tin Weather', 2013, { edition_count: 9 })]
const sort = (...latest: Doc[]) => sortOut('Ana Weir', [{ title: 'The Long Pier' }], 'en', 2026, latest, older).map((i) => i.title)

describe('what an author brought out lately', () => {
  it('goes from last year to what is announced', () => {
    expect([2024, 2025, 2026, 2027, 2028, undefined].map((y) => isNew(y, 2026))).toEqual([false, true, true, true, false, false])
  })
  it('has the new ones, the newest first, and none that is an old book again', () => {
    expect(sort(by('Vesper', 2025), by('Harbour Lights', 2026), by('The Long Pier', 2026), by('Tin Weather: a novel', 2025), by('Collected Stories', 2026), by('Ana Weir Box Set', 2025))).toEqual(['Harbour Lights', 'Vesper'])
  })
  it('leaves out who only has the same name, a foreword, and another language', () => {
    expect(sort(by('Cooking for One', 2026, { author_key: ['A9'] }), by('Somebody’s Letters', 2026, { author_name: ['B. Else', 'Ana Weir'], author_key: ['B1', 'A1'] }), by('Vesper', 2025, { language: ['spa'] }), by('Noctis', 2025, { language: undefined, isbn: ['9788423300000'] }))).toEqual([])
    expect(sort(by('Vesper', 2025, { language: undefined, isbn: ['9780525500000'] }))).toEqual(['Vesper'])
  })
  it('doesn’t lose a book to a stray entry with a date a little earlier, and shows one book once', () => {
    const stray = by('Vesper', 2021, { edition_count: 1, author_key: ['A7'] })
    expect(sortOut('Ana Weir', [{ title: 'The Long Pier' }], 'en', 2026, [by('Vesper', 2025, { edition_count: 5 }), by('Vesper', 2025, { edition_count: 1, cover_i: 7, key: '/works/pic' })], [...older, stray]).map((i) => i.key)).toEqual(['/works/pic'])
  })
  it('asks no further about somebody who has died, whichever of their entries says so', async () => {
    const asked: string[] = []
    const how = (...answers: unknown[]): Asking => ({ wait: async () => {}, fetch: (async (u: string) => { asked.push(String(u)); return new Response(JSON.stringify(answers.shift() ?? { docs: [] })) }) as typeof fetch })
    expect(await newBy('Ana Weir', [], 'en', 2026, how({ docs: [{ name: 'Ana Weir', work_count: 80 }, { name: 'Ana Weir', work_count: 2, death_date: '1948' }] }))).toEqual([])
    expect(asked).toHaveLength(1)
    // Somebody else of that name died: this one has a life of their own.
    expect((await newBy('Ana Weir', [{ title: 'The Long Pier' }], 'en', 2026, how({ docs: [{ name: 'Ana Weir', work_count: 80, birth_date: '1970' }, { name: 'Ana Weir', work_count: 2, death_date: '1948' }] }, { docs: [by('Vesper', 2025)] }, { docs: older }))).map((i) => i.title)).toEqual(['Vesper'])
  })
})
