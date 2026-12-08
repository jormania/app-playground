import { describe, it, expect } from 'vitest'
import { buildBackup, parseBackup, mergeHistory, mergeMixes, collectionSummary, backupFileName, isWalk } from './backup.js'
import { MIX_VERSION, DEFAULT_MIX } from './mix.js'

const walk = (ts, name = `Find ${ts}`, extra = {}) => ({
  ts, durationMinutes: 25, tier: 'uncommon', discovery: { name, description: 'A thing.' }, isStatic: true, apiAttempted: false, ...extra,
})

describe('backup round trip', () => {
  it('writes history and mixes, and reads them back unchanged', () => {
    const history = [walk(3, 'C', { sky: { biome: 'city' } }), walk(2), walk(1)]
    const mixes = [{ id: 'a', name: 'Dusk', mix: { ...DEFAULT_MIX } }]
    const text = JSON.stringify(buildBackup({ history, customMixes: mixes, mix: DEFAULT_MIX }, 0))
    const back = parseBackup(text)
    expect(back.ok).toBe(true)
    expect(back.history).toEqual(history)
    expect(back.mixes).toEqual(mixes)
  })
  it('never carries the API key or settings', () => {
    const text = JSON.stringify(buildBackup({ history: [walk(1)] }))
    expect(text).not.toMatch(/apikey|sk-ant/i)
  })
  it('names the file by local date', () => {
    expect(backupFileName(new Date(2026, 11, 8))).toBe('touch-grass-2026-12-08.json')
  })
})

describe('parseBackup refuses what it cannot trust', () => {
  it('rejects non-JSON and foreign JSON', () => {
    expect(parseBackup('not json').ok).toBe(false)
    expect(parseBackup('{"history":[]}').ok).toBe(false)
  })
  it('rejects a backup from a newer version', () => {
    expect(parseBackup(JSON.stringify({ kind: 'touch-grass-backup', version: 99 })).ok).toBe(false)
  })
  it('drops malformed walks and mixes from another engine version', () => {
    const data = { kind: 'touch-grass-backup', version: 1, history: [walk(1), { ts: 'x' }, null], mixes: { _v: MIX_VERSION - 1, list: [{ name: 'Old', mix: {} }] } }
    const r = parseBackup(JSON.stringify(data))
    expect(r.history).toHaveLength(1)
    expect(r.mixes).toHaveLength(0)
  })
})

describe('import only ever adds', () => {
  it('merges by time and name, newest first, skipping what is already here', () => {
    const current = [walk(5), walk(3)]
    const { history, added, skipped } = mergeHistory(current, [walk(4), walk(3), walk(1)], 1000)
    expect(history.map(w => w.ts)).toEqual([5, 4, 3, 1])
    expect(added).toBe(2)
    expect(skipped).toBe(1)
  })
  it('keeps every current find even when the import is empty', () => {
    const current = [walk(2), walk(1)]
    expect(mergeHistory(current, [], 1000).history).toEqual(current)
  })
  it('adds saved mixes by new name, up to the limit', () => {
    const cur = [{ id: '1', name: 'Dusk', mix: {} }]
    const inc = [{ name: 'dusk', mix: {} }, { name: 'Rainy', mix: {} }, { name: 'A', mix: {} }, { name: 'B', mix: {} }, { name: 'C', mix: {} }]
    const { list, added } = mergeMixes(cur, inc, 4)
    expect(list.map(m => m.name)).toEqual(['Dusk', 'Rainy', 'A', 'B'])
    expect(added).toBe(3)
  })
})

describe('collectionSummary', () => {
  it('counts finds and minutes outside', () => {
    expect(collectionSummary([walk(2), walk(1)])).toEqual({ count: 2, minutes: 50, first: 1 })
    expect(collectionSummary([])).toEqual({ count: 0, minutes: 0, first: null })
  })
  it('recognises the stored walk shape', () => {
    expect(isWalk(walk(1))).toBe(true)
    expect(isWalk({ ...walk(1), tier: 'mythic' })).toBe(false)
  })
})
