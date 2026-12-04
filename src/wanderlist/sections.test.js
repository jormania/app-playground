import { describe, test, expect } from 'vitest'
import { splitSource, paragraphs, splitPlace } from './sections.js'

describe('splitSource', () => {
  test('lifts the Radar-B footer out of the body', () => {
    const d = 'Trei ilustratori spanioli și trei români în dialog.\n\n📡 Via Radar-B — menționat de Radio București FM.'
    expect(splitSource(d)).toEqual({
      body: 'Trei ilustratori spanioli și trei români în dialog.',
      source: { via: 'Radar-B', detail: 'menționat de Radio București FM' },
    })
  })
  test('both kinds of mention, trailing whitespace', () => {
    const d = 'Body\n\n📡 Via Radar-B — recomandat de Curatorial; menționat de B365, Zile și Nopți.  \n'
    expect(splitSource(d).source.detail).toBe('recomandat de Curatorial; menționat de B365, Zile și Nopți')
  })
  test('a description with no footer, or only the footer', () => {
    expect(splitSource('Cheapest published ticket 80 lei.')).toEqual({ body: 'Cheapest published ticket 80 lei.', source: null })
    expect(splitSource('📡 Via Radar-B — menționat de X.')).toEqual({ body: '', source: { via: 'Radar-B', detail: 'menționat de X' } })
    expect(splitSource(undefined)).toEqual({ body: '', source: null })
  })
  test('the same words mid-text are left alone', () => {
    const d = '📡 Via Radar-B — menționat de X.\n\nMore notes after it.'
    expect(splitSource(d).source).toBeNull()
  })
})

describe('paragraphs', () => {
  test('splits on blank lines, keeps single breaks', () => {
    expect(paragraphs('a\nb\n\n\nc')).toEqual(['a\nb', 'c'])
    expect(paragraphs('')).toEqual([])
  })
})

describe('splitPlace', () => {
  test('venue, then address', () => {
    expect(splitPlace('Institutul Cervantes București, Bd. Regina Elisabeta 38, sector 5, București'))
      .toEqual({ name: 'Institutul Cervantes București', address: 'Bd. Regina Elisabeta 38, sector 5, București' })
  })
  test('a bare name', () => {
    expect(splitPlace('Hanul Gabroveni')).toEqual({ name: 'Hanul Gabroveni', address: '' })
  })
  test('an address with no venue stays whole', () => {
    expect(splitPlace('Strada Lipscani 5, București')).toEqual({ name: '', address: 'Strada Lipscani 5, București' })
    expect(splitPlace('Bd. Unirii 1, București')).toEqual({ name: '', address: 'Bd. Unirii 1, București' })
    expect(splitPlace('12 Calea Victoriei, București').name).toBe('')
  })
  test('empty', () => {
    expect(splitPlace('  ')).toBeNull()
    expect(splitPlace(null)).toBeNull()
  })
})
