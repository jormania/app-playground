import { describe, expect, it } from 'vitest'
import type { Note } from '../domain'
import { chapterOf, chapterWords, lastMarked } from './where'

describe('chapterWords', () => {
  it('takes a number set apart for the chapter’s, and leaves a name alone', () => {
    expect(chapterWords('TEN Social Relations: On Dealing with Other People')).toBe('chapter ten, Social Relations')
    expect(chapterWords('Chapter 4: The Fog')).toBe('chapter 4, The Fog')
    expect(chapterWords('12. Winter')).toBe('chapter 12, Winter')
    expect(chapterWords('Chapter Twenty-One')).toBe('chapter twenty-one')
    for (const t of ['One Hundred Days', 'ONE HUNDRED DAYS', 'Ten', '1984', '39 Steps', 'Stubb’s Supper', 'PART THREE STOIC ADVICE']) expect(chapterWords(t)).toBe(t)
  })
})
describe('chapterOf', () => {
  const chapters = [{ title: 'PART THREE', at: 0.395 }, { title: 'NINE Duty', at: 0.395 }, { title: 'TEN Social Relations: On Others', at: 0.416 }, { title: 'ELEVEN Insults', at: 0.44 }]
  it('says what the Kobo says, else the one the percentage falls in, else nothing', () => {
    expect(chapterOf({ chapter: 'Two', chapters, percent: 42 })).toBe('Two')
    expect(chapterOf({ chapters, percent: 42 })).toBe('Around chapter ten, Social Relations')
    expect(chapterOf({ chapters, percent: 40 })).toBe('Around chapter nine, Duty')
    expect(chapterOf({ chapters, percent: 10 })).toBeUndefined()
    expect(chapterOf({ percent: 42 })).toBeUndefined()
  })
})
describe('lastMarked', () => {
  const n = (id: string, on: string, at?: number) => ({ id, on, at, text: id, said: '', book: 'b' }) as unknown as Note
  const ids = (xs: Note[]) => xs.map((x) => x.id)
  it('goes by the day and not by the place, which may be missing', () => {
    expect(ids(lastMarked([n('new', '2026-12-30', 0.1), n('nowhere', '2026-12-20'), n('far', '2026-12-10', 0.9)], 1))).toEqual(['new'])
    expect(ids(lastMarked([n('b', '2026-12-30', 0.4), n('a', '2026-12-30', 0.2), n('c', '2026-12-01', 0.9)], 2))).toEqual(['a', 'b'])
  })
})
