import { describe, expect, it } from 'vitest'
import { openPathsOf, pathKey } from './openPaths'
import type { ProgrammeOption } from './types'

const opt = (id: string, title: string, weekKey: string, status: ProgrammeOption['status'] = 'open') =>
  ({ id, title, weekKey, status, mood: 'curious', pitch: '' }) as unknown as ProgrammeOption

describe('the paths left open', () => {
  it('lists a direction offered in several weeks once, its newest copy', () => {
    const paths = openPathsOf([
      opt('a', 'Vieru’s Country: Romanian Orchestral Voices', '2026-W48'),
      opt('b', "Vieru's Country — Romanian orchestral voices", '2026-W50'),
      opt('c', 'Two Cellos, Two Silences', '2026-W48'),
    ], '2026-W52')
    expect(paths.map((o) => o.id)).toEqual(['b', 'c'])
  })
  it('leaves out a direction this week already has, under any copy', () => {
    const paths = openPathsOf([opt('a', "Vieru's Country: Romanian Orchestral Voices", '2026-W51')], '2026-W52', ['Vieru’s Country: Romanian Orchestral Voices'])
    expect(paths).toEqual([])
  })
  it('keeps only open paths from earlier weeks', () => {
    expect(openPathsOf([opt('a', 'X', '2026-W52'), opt('b', 'Y', '2026-W50', 'taken-later')], '2026-W52')).toEqual([])
  })
  it('compares titles without case, accents or punctuation', () => {
    expect(pathKey('Enescu’s Ö-Rhapsody!')).toBe(pathKey('enescus o rhapsody'))
  })
})
