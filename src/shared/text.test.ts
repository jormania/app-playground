import { describe, it, expect } from 'vitest'
import { foldText, paragraphs } from './text'

describe('foldText', () => {
  it('drops Romanian diacritics and case', () => {
    expect(foldText('Cărturești ȘI Țară')).toBe('carturesti si tara')
  })
  it('treats null and undefined as empty', () => {
    expect(foldText(null)).toBe('')
    expect(foldText(undefined)).toBe('')
  })
})

describe('paragraphs', () => {
  it('splits on blank lines and keeps single breaks inside a paragraph', () => {
    expect(paragraphs('one\nstill one\n\n  \ntwo\n \n\nthree')).toEqual(['one\nstill one', 'two', 'three'])
  })
  it('returns nothing for an empty body', () => {
    expect(paragraphs('')).toEqual([])
    expect(paragraphs(null)).toEqual([])
  })
})
