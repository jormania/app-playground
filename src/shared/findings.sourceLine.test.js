import { describe, test, expect } from 'vitest'
import { withSourceLine, splitSourceLine, splitPlace } from './findings.js'

describe('source line', () => {
  test('what one app writes, another reads back', () => {
    const d = withSourceLine('A synopsis.\n\nCheapest published ticket 80 lei.', 'Marquee', 'listed by Club Control')
    expect(d).toBe('A synopsis.\n\nCheapest published ticket 80 lei.\n\n📡 Via Marquee — listed by Club Control.')
    expect(splitSourceLine(d)).toEqual({
      body: 'A synopsis.\n\nCheapest published ticket 80 lei.',
      source: { via: 'Marquee', detail: 'listed by Club Control' },
    })
  })
  test('Radar-B’s existing rows parse unchanged', () => {
    expect(splitSourceLine('Body\n\n📡 Via Radar-B — recomandat de Curatorial; menționat de B365.').source)
      .toEqual({ via: 'Radar-B', detail: 'recomandat de Curatorial; menționat de B365' })
  })
  test('no body, no source, mid-text', () => {
    expect(withSourceLine(null, 'Marquee', 'listed by X')).toBe('📡 Via Marquee — listed by X.')
    expect(withSourceLine('Body', null, 'x')).toBe('Body')
    expect(splitSourceLine('Plain.')).toEqual({ body: 'Plain.', source: null })
    expect(splitSourceLine('📡 Via A — b.\n\nA note after.').source).toBeNull()
    expect(splitSourceLine(null)).toEqual({ body: '', source: null })
  })
})

describe('splitPlace', () => {
  test('venue over address; a street or a number stays whole', () => {
    expect(splitPlace('Club Control, Strada Constantin Mille 4, sector 1, București'))
      .toEqual({ name: 'Club Control', address: 'Strada Constantin Mille 4, sector 1, București' })
    expect(splitPlace('Strada Lipscani 5, București')).toEqual({ name: '', address: 'Strada Lipscani 5, București' })
    expect(splitPlace('Hanul Gabroveni')).toEqual({ name: 'Hanul Gabroveni', address: '' })
    expect(splitPlace('')).toBeNull()
  })
})
