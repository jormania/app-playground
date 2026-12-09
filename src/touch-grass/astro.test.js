import { test, expect, describe } from 'vitest'
import { nextSunLongitude, earthApsis, nextMoonPhase, signAt, sunLongitude } from './astro.js'
import { getZodiac, daysToNextSign } from './zodiac.js'

// Bucharest calendar day of an instant (npm test sets TZ=Europe/Bucharest)
const day = (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`

describe('solar year', () => {
  test('equinoxes and solstices match published dates', () => {
    const from = (y) => new Date(y, 0, 1)
    expect(day(nextSunLongitude(0, from(2026)))).toBe('2026-03-20')
    expect(day(nextSunLongitude(90, from(2026)))).toBe('2026-06-21')
    expect(day(nextSunLongitude(180, from(2026)))).toBe('2026-09-23')
    expect(day(nextSunLongitude(270, from(2026)))).toBe('2026-12-21')
    expect(day(nextSunLongitude(270, from(2027)))).toBe('2027-12-22')
    expect(day(nextSunLongitude(90, from(2028)))).toBe('2028-06-20')
    expect(day(nextSunLongitude(180, from(2028)))).toBe('2028-09-22')
  })
  test('the 2026 winter solstice instant is within minutes of 22:49', () => {
    const t = nextSunLongitude(270, new Date(2026, 0, 1))
    expect(Math.abs(t - new Date(2026, 11, 21, 22, 49))).toBeLessThan(10 * 60000)
  })
  test('longitude stays in 0..360', () => {
    const l = sunLongitude(new Date(2026, 2, 20, 12))
    expect(l).toBeGreaterThanOrEqual(0)
    expect(l).toBeLessThan(360)
  })
})

describe('signs', () => {
  test('sign follows the true crossing', () => {
    expect(signAt(new Date(2026, 11, 21, 12))).toBe('sagittarius')
    expect(signAt(new Date(2026, 11, 21, 23, 30))).toBe('capricorn')
    expect(getZodiac(new Date(2026, 6, 15))).toBe('cancer')
  })
  test('days to the next sign counts calendar days', () => {
    expect(daysToNextSign(new Date(2026, 11, 9, 10))).toBe(12)
    expect(daysToNextSign(new Date(2026, 11, 21, 10))).toBe(0)
  })
})

describe('apsides', () => {
  test('perihelion', () => {
    expect(day(earthApsis(2026))).toBe('2026-01-03')
    expect(day(earthApsis(2027))).toBe('2027-01-03')
    expect(day(earthApsis(2028))).toBe('2028-01-05')
  })
  test('aphelion', () => {
    expect(day(earthApsis(2026, true))).toBe('2026-07-06')
    expect(day(earthApsis(2027, true))).toBe('2027-07-05')
    expect(day(earthApsis(2028, true))).toBe('2028-07-04')
  })
})

describe('moon', () => {
  test('next new and full moon from early December 2026', () => {
    const from = new Date(2026, 11, 1)
    expect(day(nextMoonPhase(0, from))).toBe('2026-12-09')
    expect(day(nextMoonPhase(0.5, from))).toBe('2026-12-24')
  })
})
