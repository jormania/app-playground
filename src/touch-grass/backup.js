// A portable copy of what Touch Grass keeps in this browser: the Reliquary and
// the Chorus (your saved mixes and the current blend). Settings stay behind,
// and the API key is never written out.
//
// The file is plain JSON so it can be read, kept in a notes app or mailed to
// yourself. Importing only ever ADDS: finds already present are skipped,
// nothing is replaced or removed.

import { MIX_VERSION } from './mix.js'

export const BACKUP_KIND = 'touch-grass-backup'
export const BACKUP_VERSION = 1

const TIERS = ['common', 'uncommon', 'rare', 'legendary']

// a kept walk, as App writes it: { ts, durationMinutes, tier, discovery: { name,
// description }, isStatic, apiAttempted, sky? }
export function isWalk(w) {
  return !!w && typeof w === 'object'
    && Number.isFinite(w.ts)
    && typeof w.durationMinutes === 'number' && Number.isFinite(w.durationMinutes)
    && TIERS.includes(w.tier)
    && !!w.discovery && typeof w.discovery.name === 'string' && typeof w.discovery.description === 'string'
}

function walkId(w) {
  return `${w.ts}|${w.discovery.name}`
}

export function buildBackup({ history = [], customMixes = [], mix = null }, now = Date.now()) {
  return {
    kind: BACKUP_KIND,
    version: BACKUP_VERSION,
    exportedAt: new Date(now).toISOString(),
    history: history.filter(isWalk),
    mixes: { _v: MIX_VERSION, list: customMixes },
    mix: mix ? { ...mix, _v: MIX_VERSION } : null,
  }
}

export function backupFileName(now = new Date()) {
  const p = (n) => String(n).padStart(2, '0')
  return `touch-grass-${now.getFullYear()}-${p(now.getMonth() + 1)}-${p(now.getDate())}.json`
}

// → { ok: true, history, mixes } or { ok: false, error }
export function parseBackup(text) {
  let data
  try { data = JSON.parse(text) } catch (_) { return { ok: false, error: 'That file isn’t a Touch Grass backup (it isn’t valid JSON).' } }
  if (!data || data.kind !== BACKUP_KIND) return { ok: false, error: 'That file isn’t a Touch Grass backup.' }
  if (typeof data.version !== 'number' || data.version > BACKUP_VERSION) {
    return { ok: false, error: 'That backup was made by a newer Touch Grass; it can’t be read here.' }
  }
  const history = Array.isArray(data.history) ? data.history.filter(isWalk) : []
  // saved mixes are only meaningful under the same engine version
  const mixes = data.mixes && data.mixes._v === MIX_VERSION && Array.isArray(data.mixes.list)
    ? data.mixes.list.filter(m => m && typeof m.name === 'string' && m.mix && typeof m.mix === 'object')
    : []
  return { ok: true, history, mixes }
}

// Merge imported finds into the current list: union by (time, name), newest
// first, trimmed to `cap`. Returns the new list and how many were added.
export function mergeHistory(current, incoming, cap) {
  const seen = new Set(current.filter(isWalk).map(walkId))
  const fresh = []
  for (const w of incoming) {
    const id = walkId(w)
    if (seen.has(id)) continue
    seen.add(id)
    fresh.push(w)
  }
  const merged = [...current, ...fresh].sort((a, b) => b.ts - a.ts)
  return { history: cap ? merged.slice(0, cap) : merged, added: fresh.length, skipped: incoming.length - fresh.length }
}

// Saved mixes: add those whose name isn't taken, up to `max` in total.
export function mergeMixes(current, incoming, max) {
  const names = new Set(current.map(m => m.name.toLowerCase()))
  const out = [...current]
  let added = 0
  for (const m of incoming) {
    if (out.length >= max) break
    if (names.has(m.name.toLowerCase())) continue
    names.add(m.name.toLowerCase())
    out.push({ id: m.id || `${Date.now().toString(36)}${added}`, name: m.name, mix: { ...m.mix } })
    added++
  }
  return { list: out, added }
}

// Totals for the Reliquary's one quiet summary line.
export function collectionSummary(history) {
  const walks = (history || []).filter(isWalk)
  const minutes = walks.reduce((sum, w) => sum + Math.max(0, w.durationMinutes), 0)
  const first = walks.length ? Math.min(...walks.map(w => w.ts)) : null
  return { count: walks.length, minutes, first }
}
