import { describe, it, expect } from 'vitest'
import { settingKey } from './engine.js'

const base = {
  timeOfDay: 'day', season: 'winter', weather: { condition: 'clear', temp: 3.2 },
  moon: { phase: 0.31, fraction: 0.7 }, coords: { lat: 44.4301, lon: 26.1003 }, biome: 'city',
  moments: [{ key: 'new-moon' }],
}

describe('settingKey — when the Threshold asks the oracle again', () => {
  it('ignores what the minute clock changes (fresh objects, a drifting moon, a degree of temperature)', () => {
    const later = { ...base, weather: { condition: 'clear', temp: 4.1 }, moon: { phase: 0.3107, fraction: 0.71 }, moments: [{ key: 'new-moon' }], coords: { lat: 44.4312, lon: 26.1011 } }
    expect(settingKey(later)).toBe(settingKey(base))
  })
  it('changes with the hour band, the weather condition, the moon phase name, or the moments', () => {
    expect(settingKey({ ...base, timeOfDay: 'dusk' })).not.toBe(settingKey(base))
    expect(settingKey({ ...base, weather: { condition: 'rain' } })).not.toBe(settingKey(base))
    expect(settingKey({ ...base, moon: { phase: 0.5 } })).not.toBe(settingKey(base))
    expect(settingKey({ ...base, moments: [] })).not.toBe(settingKey(base))
  })
  it('copes with an empty world', () => {
    expect(typeof settingKey({})).toBe('string')
  })
})
