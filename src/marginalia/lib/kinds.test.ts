import { describe, expect, it } from 'vitest'
import { authorTimes } from '../data/authors'
import { kindFrom, kindFromBlurb, kindOf, whenOf, whenWords } from './kinds'

const of = (tags: string, format = 'EPUB') => { const k = kindFrom(tags.split('; ').filter(Boolean), format); return `${k.type}: ${k.genres.join(', ')}` }
const when = (author: string, editionYear?: number, asked?: number, year?: number) => whenOf({ author, editionYear, asked: asked ? { on: '2026-01-01', year: asked } : undefined, mine: year !== undefined ? { year } : {} })

describe('sorting a book by what it is filed under', () => {
  it.each([
    ['Fiction; Science fiction', 'Fiction: Science fiction'],
    ['FICTION / Science Fiction / General', 'Fiction: Science fiction'],
    ['Essays; Nature; Philosophy', 'Essays: Philosophy, Nature'],
    ['Historical fiction', 'Fiction: Historical'],
    ['History', 'Non-fiction: History'],
    ['Popular science; Physics', 'Non-fiction: Science'],
    ['Autobiography; Japan', 'Memoir & letters: '],
    ['Poetry', 'Poetry: '],
    ['Roman; Literatură română', 'Fiction: Literary'],
    ['Eseuri; Filosofie', 'Essays: Philosophy'],
    ['Nonfiction; Psychology', 'Non-fiction: Psychology'],
    ['Detective and mystery stories', 'Fiction: Crime & mystery'],
    ['Short stories; Ghost stories', 'Short stories: Horror & gothic'],
    ['Sea stories', 'Fiction: Adventure'],
    ['Drama; Fiction; Humorous stories', 'Fiction: Humour'],
    ['Drama; English drama; Tragedies; Fiction', 'Drama: '],
    ['', 'null: '],
    ['Kindle; to-read', 'null: '],
  ])('%s', (tags, want) => { expect(of(tags)).toBe(want) })
  it('doesn’t take what a novel is about for its genre, whoever says which', () => {
    const k = (tags: string[], subjects: string[]) => kindOf({ tags, asked: { on: '2026-01-01', subjects }, format: 'EPUB', mine: {} }).genres
    expect(k(['Psychology', 'Politics'], ['Fiction', 'Irish fiction'])).toEqual(['Literary'])
    expect(k(['Psychology'], ['Nonfiction'])).toEqual(['Psychology'])
  })
  it('knows a comic by its file', () => { expect(of('', 'Comic')).toBe('Manga & comics: ') })
  it('lets your own word stand over all of it', () => {
    expect(kindOf({ tags: ['Fiction', 'Horror'], format: 'EPUB', mine: { type: 'Essays' } })).toMatchObject({ type: 'Essays', genres: ['Horror & gothic'], mine: { type: true, genres: false } })
  })
})
describe('a book that nobody has filed', () => {
  const blurb = (about: string) => { const k = kindFromBlurb(about); return `${k.type}: ${k.genres.join(', ')}` }
  it.each([
    ['A lighthouse keeper finds a door in the sea. A haunting debut novel.', 'Fiction: Literary'],
    ['A detective retires, and a second detective takes the case. In this taut novel nobody sleeps.', 'Fiction: Crime & mystery'],
    ['The first collection of short stories from a baker in Ghent.', 'Short stories: Literary'],
    ['This anthology of speculative fiction brings together nine writers.', 'Short stories: Literary'],
    ['In these quiet essays a gardener thinks about nature, and about the nature of work.', 'Essays: Nature'],
    ['A tender memoir of a house by the railway.', 'Memoir & letters: '],
    ['Un roman despre o familie din Sulina.', 'Fiction: Literary'],
    ['Why we forget. Drawing on psychology and thirty years of research, it explains how the mind sheds what it learns. The mind is tidier than we think.', 'Non-fiction: Psychology'],
  ])('is named by its blurb: %s', (about, want) => { expect(blurb(about)).toBe(want) })
  it.each([
    'From the author of a much loved novel comes the story of a river.',
    'How a clerk wrote her novel at night, and what it cost her.',
    'A novel approach to pruning.',
    'War comes to the village, and the history of the family is the history of the war.',
    '',
  ])('stays unsorted rather than wrong: %s', (about) => { expect(kindOf({ tags: [], format: 'EPUB', mine: {}, about })).toMatchObject({ type: null, genres: [] }) })
  it('asks the blurb last', () => {
    const k = (tags: string[], subjects: string[], about: string) => { const x = kindOf({ tags, asked: { on: '2026-01-01', subjects }, format: 'EPUB', mine: {}, about }); return `${x.type}: ${x.genres.join(', ')}` }
    expect(k([], ['Horror tales'], 'A tender memoir.')).toBe('Fiction: Horror & gothic')
    expect(k(['to-read'], [], 'A tender memoir.')).toBe('Memoir & letters: ')
    expect(k(['Nonfiction'], [], 'It argues that sleep is a skill, and that sleep can be learnt.')).toBe('Non-fiction: Body & health')
    expect(k(['Fiction'], [], 'About money, and more money.')).toBe('Fiction: Literary')
  })
})
describe('when a book was written', () => {
  it('goes by the author before the edition', () => {
    expect(when('Homer', 1996)).toMatchObject({ period: 'Antiquity', how: 'author' })
    expect(when('Marcus Aurelius', 2002, 1558)).toMatchObject({ period: 'Antiquity' })
    expect(when('Dostoevsky, Fyodor', 2003)).toMatchObject({ period: '19th century' })
    expect(when('Virginia Woolf', 2005, 1927)).toMatchObject({ period: '1900–1945', year: 1927 })
  })
  it('says when it only knows the edition', () => {
    expect(when('Somebody New', 2019)).toEqual({ period: '2000 on', year: 2019, how: 'edition' })
    // So a list says nothing, and a book's own page says it is this edition's.
    expect(whenWords(when('Somebody New', 2019))).toBe('')
    expect(when('Somebody New')).toBeNull()
  })
  it('doesn’t believe the year Open Library has for books it knows no year of', () => {
    expect(when('Somebody New', 2003, 1900)).toEqual({ period: '2000 on', year: 2003, how: 'edition' })
    expect(when('Somebody New', undefined, 1901)).toBeNull()
    expect(when('Joseph Conrad', 1996, 1900)).toMatchObject({ year: 1900 })
  })
  it('takes your year', () => { expect(whenWords(when('Homer', 1996, 1488, -720))).toBe('720 BC') })
  it('knows the period of a writer whose book has no year of its own', () => expect(when('Kenji Miyazawa', 2018)?.period).toBe('1900–1945'))
  it('doesn’t mix up people who share a name', () => {
    expect(authorTimes('Zadie Smith')).toBeNull()
    expect(authorTimes('Peter Swift')).toBeNull()
    expect(authorTimes('Joe Dickens')).toBeNull()
    expect(authorTimes('Philip Roth')).toBeNull()
    expect(authorTimes('Charles Dickens')).toEqual([1836, 1870])
    expect(authorTimes('Voltaire')).toEqual([1718, 1778])
    expect(authorTimes('Flannery O\'Connor')).toEqual([1952, 1964])
    expect(authorTimes('Sei Shōnagon')).toEqual([990, 1005])
  })
})
