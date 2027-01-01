import { describe, expect, it } from 'vitest'
import type { Book } from '../domain'
import { around, checklist } from './checks'
import { knowingOf, worthKnowing } from './choose'
import { openingToShow } from './openings'
import { englishFirst, foreign, languageOf, tongueOf } from './tongue'

const SAID = {
  en: 'A woman leaves the town where she was born and walks to the sea. On the way she meets a man who has lost his name.',
  nl: 'Een vrouw verlaat de stad waar ze is geboren en loopt naar de zee. Onderweg komt ze een man tegen die zijn naam niet meer weet.',
  fr: 'Une femme quitte la ville où elle est née et marche vers la mer. Sur la route, elle rencontre un homme qui ne sait plus son nom.',
  ro: 'O femeie pleacă din orașul în care s-a născut și merge până la mare. Pe drum întâlnește un om care nu mai știe cum îl cheamă.',
  de: 'Eine Frau verlässt die Stadt, in der sie geboren ist, und geht zum Meer. Auf dem Weg trifft sie einen Mann, der nicht mehr weiß, wie er heißt.',
}
const b = (x: Partial<Book> = {}): Book => ({ id: x.title ?? 'b', kobo: 'k', title: 'The Long Walk', author: 'Ann Lee', tags: ['Fiction'], shelves: [], format: 'EPUB', status: 'unread', percent: 0, secsRead: 0, added: '2026-01-01', mine: {}, hasCover: true, ...x }) as Book

describe('which language a text is in', () => {
  it.each(Object.entries(SAID))('hears %s', (code, text) => { expect([tongueOf(text), foreign(text)]).toEqual([code, code !== 'en']) })
  it('says nothing where there is too little to go by', () => {
    for (const t of [undefined, '', 'Lisbon, 1974.', 'Tomie. Uzumaki. Gyo.']) expect([tongueOf(t), foreign(t)]).toEqual([undefined, false])
    expect(tongueOf('Она вышла из дома и пошла к морю.')).toBe('ru')
  })
  it('isn’t misled by foreign names and titles in an English text', () => {
    expect(foreign('The author of La Vie en rose and Le Monde de la mer writes about his years in the town, and what he lost.')).toBe(false)
  })
  it('takes the one in English, and any before none', () => {
    expect(englishFirst(SAID.fr, undefined, SAID.en)).toBe(SAID.en)
    expect(englishFirst(SAID.fr, SAID.nl)).toBe(SAID.fr)
    expect(englishFirst(SAID.en, 'Another in English, of the same book and with more in it.')).toBe(SAID.en)
    expect(englishFirst(undefined, ' ')).toBeUndefined()
  })
})
describe('a book in another language', () => {
  it('isn’t quoted, and its page says what it is in', () => {
    const [nl, en] = [b({ title: 'A', language: 'nl', begins: SAID.nl }), b({ title: 'B', language: 'en', begins: SAID.en })]
    expect([openingToShow(nl), openingToShow(en)]).toEqual([undefined, SAID.en])
    const lib = { books: [nl, en, b({ title: 'C', language: 'en' })], notes: [], wants: [], reading: null, past: [] } as never
    const said = (x: Book) => worthKnowing(x, lib, knowingOf(lib, '2027-01-01')).filter((w) => w.of === 'language').map((w) => w.words)
    expect([said(nl), said(en)]).toEqual([['This copy is in Dutch'], []])
  })
  it('is taken for what it is where the file says something else, or nothing', () => {
    expect(['ar', 'UND', undefined].map((language) => languageOf({ language, begins: SAID.en }))).toEqual(['en', 'en', 'en'])
    expect([languageOf({ language: 'UND' }), languageOf({ language: 'und', begins: SAID.ro }), languageOf({ language: 'en-GB' })]).toEqual([undefined, 'ro', 'en'])
  })
  it('needs a description in English', () => {
    const of = (about: string) => checklist(b({ about }), around([])).find((c) => c.id === 'about')!
    expect([of(SAID.fr).state, of(SAID.fr).detail, of(SAID.en).state, of('').detail]).toEqual(['look', 'The one it has is in French', 'ok', 'Not in the file'])
  })
})
