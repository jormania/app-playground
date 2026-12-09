import { test, expect, describe } from 'vitest'
import { getActiveMoments, getMomentByKey } from './moments.js'

// Dates are Bucharest calendar days (npm test sets TZ=Europe/Bucharest).
const keys = (date) => getActiveMoments(date).map(m => m.key)

describe('getActiveMoments', () => {
  test('solstices and equinoxes fall on the computed day, not a fixed one', () => {
    expect(keys(new Date(2026, 8, 23))).toContain('autumn-equinox')
    expect(keys(new Date(2026, 8, 22))).not.toContain('autumn-equinox')
    expect(keys(new Date(2028, 5, 20))).toContain('summer-solstice')
    expect(keys(new Date(2028, 5, 21))).not.toContain('summer-solstice')
    expect(keys(new Date(2027, 11, 22))).toContain('winter-solstice')
  })
  test('the winter solstice and the Sun entering Capricorn share a day', () => {
    const k = keys(new Date(2026, 11, 21))
    expect(k).toContain('winter-solstice')
    expect(k).toContain('ingress-capricorn')
  })
  test('perihelion and aphelion on their computed days', () => {
    expect(keys(new Date(2026, 0, 3))).toContain('perihelion')
    expect(keys(new Date(2028, 0, 5))).toContain('perihelion')
    expect(keys(new Date(2026, 6, 6))).toContain('aphelion')
    expect(keys(new Date(2026, 6, 4))).not.toContain('aphelion')
  })
  test('new and full moon only on the day of the exact instant', () => {
    expect(keys(new Date(2026, 11, 9))).toContain('new-moon')
    expect(keys(new Date(2026, 11, 8))).not.toContain('new-moon')
    expect(keys(new Date(2026, 11, 24))).toContain('full-moon')
    expect(keys(new Date(2026, 11, 23))).not.toContain('full-moon')
    expect(keys(new Date(2026, 11, 25))).not.toContain('full-moon')
  })
  test('eclipses on their local day', () => {
    expect(keys(new Date(2026, 7, 12))).toContain('eclipse-solar-total')
    expect(keys(new Date(2026, 7, 28))).toContain('eclipse-lunar-partial')
    expect(keys(new Date(2028, 11, 31))).toContain('eclipse-lunar-total')
    expect(keys(new Date(2030, 5, 1))).toContain('eclipse-solar-annular')
  })
  test('a late-evening UTC eclipse lands on the next Bucharest day', () => {
    expect(keys(new Date(2029, 11, 21))).toContain('eclipse-lunar-total')
    expect(keys(new Date(2029, 11, 20))).not.toContain('eclipse-lunar-total')
  })
  test('penumbral lunar eclipses are left out', () => {
    expect(keys(new Date(2027, 1, 20)).some(k => k.startsWith('eclipse-'))).toBe(false)
  })
  test('Perseids around Aug 12 (with window)', () => {
    expect(keys(new Date(2024, 7, 11))).toContain('perseids')
    expect(keys(new Date(2024, 7, 13))).toContain('perseids')
  })
  test('Samhain on Oct 31 and Nov 1', () => {
    expect(keys(new Date(2024, 9, 31))).toContain('samhain')
    expect(keys(new Date(2024, 10, 1))).toContain('samhain')
  })
  test('an ordinary day with no events is empty', () => {
    expect(keys(new Date(2024, 5, 10))).toHaveLength(0)
  })
  test('meteor moments carry the meteor flag', () => {
    const perseids = getActiveMoments(new Date(2024, 7, 12)).find(m => m.key === 'perseids')
    expect(perseids.meteor).toBe(true)
  })
})

describe('getMomentByKey', () => {
  test('known fixed key', () => expect(getMomentByKey('geminids').name).toBe('the Geminids'))
  test('solar key', () => expect(getMomentByKey('winter-solstice').name).toBe('the Winter Solstice'))
  test('apsis key', () => expect(getMomentByKey('perihelion').name).toBe('Perihelion'))
  test('full-moon', () => expect(getMomentByKey('full-moon').key).toBe('full-moon'))
  test('eclipse key', () => expect(getMomentByKey('eclipse-solar-total').name).toBe('a total eclipse of the Sun'))
  test('unknown returns null', () => expect(getMomentByKey('nope')).toBe(null))
})
