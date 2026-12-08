import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { classify, resolveBiome } from './place.js'

describe('classify (coarse biome)', () => {
  it('calls anything very high alpine, even over a town', () => {
    expect(classify({ city: 'Cuzco' }, 'place', 'city', 3400)).toBe('mountain')
  })

  it('reads coastal natural features as coast', () => {
    expect(classify({}, 'natural', 'beach', 5)).toBe('coast')
    expect(classify({}, 'natural', 'bay', 2)).toBe('coast')
  })

  it('reads woodland as forest', () => {
    expect(classify({}, 'natural', 'wood', 300)).toBe('forest')
    expect(classify({}, 'landuse', 'forest', 300)).toBe('forest')
  })

  it('reads peaks and ridges as mountain', () => {
    expect(classify({}, 'natural', 'peak', 700)).toBe('mountain')
  })

  it('reads a named city as city', () => {
    expect(classify({ city: 'Porto' }, 'place', 'city', 90)).toBe('city')
  })

  it('treats upland with no city as mountain', () => {
    expect(classify({ town: 'Davos' }, 'place', 'town', 1100)).toBe('mountain')
  })

  it('falls back to open ground', () => {
    expect(classify({ village: 'Somewhere' }, 'place', 'village', 120)).toBe('plain')
    expect(classify({}, undefined, undefined, null)).toBe('plain')
  })

  it('does not over-label a lowland town as city', () => {
    expect(classify({ town: 'Market Town' }, 'place', 'town', 50)).toBe('plain')
  })
})

describe('resolveBiome when the lookups fail', () => {
  let store
  beforeEach(() => {
    store = new Map()
    vi.stubGlobal('localStorage', {
      getItem: (k) => (store.has(k) ? store.get(k) : null),
      setItem: (k, v) => store.set(k, String(v)),
    })
  })
  afterEach(() => vi.unstubAllGlobals())

  it('says nothing and caches nothing when both sources are down', async () => {
    vi.stubGlobal('fetch', vi.fn(() => Promise.reject(new Error('offline'))))
    expect(await resolveBiome({ lat: 44.43, lon: 26.1 })).toBeNull()
    expect(store.size).toBe(0)
  })

  it('uses but does not keep a guess from elevation alone', async () => {
    vi.stubGlobal('fetch', vi.fn((url) => url.includes('elevation')
      ? Promise.resolve({ ok: true, json: () => Promise.resolve({ elevation: [80] }) })
      : Promise.resolve({ ok: false })))
    expect(await resolveBiome({ lat: 44.43, lon: 26.1 })).toBe('plain')
    expect(store.size).toBe(0)
  })

  it('keeps an answer once the place lookup has spoken', async () => {
    vi.stubGlobal('fetch', vi.fn((url) => url.includes('elevation')
      ? Promise.resolve({ ok: true, json: () => Promise.resolve({ elevation: [80] }) })
      : Promise.resolve({ ok: true, json: () => Promise.resolve({ address: { city: 'Bucharest' } }) })))
    expect(await resolveBiome({ lat: 44.43, lon: 26.1 })).toBe('city')
    expect(JSON.parse(store.get('tg-react-place')).biome).toBe('city')
  })
})
