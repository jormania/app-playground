// What Touch Grass keeps that a backup carries: the finds and the Chorus. Apart from App.jsx
// so the Cabinet can back it up, and put it back, without opening the app.
import { DEFAULT_MIX, MIX_VERSION, MAX_CUSTOM_MIXES } from './mix.js'
import { writeJson } from '../shared/storage'
import { buildBackup, mergeHistory, mergeMixes } from './backup.js'

export const HISTORY_STORAGE = 'tg-react-history'
export const MIX_STORAGE = 'tg-react-mix'
export const MIXES_STORAGE = 'tg-react-mixes'
export const LAST_BACKUP = 'backup:last:touch-grass'
// Raised from 300 (2026-12): a find is ~300 bytes, so a thousand is ~300 KB, far
// inside localStorage's budget. The format is unchanged.
export const HISTORY_CAP = 1000

// The stored mix carries a version stamp; a mix saved under an older engine
// (whose numbers meant something else) is dropped rather than misread.
export function loadMix() {
  try {
    const raw = localStorage.getItem(MIX_STORAGE)
    if (raw) {
      const s = JSON.parse(raw)
      if (s && s._v === MIX_VERSION) return { ...DEFAULT_MIX, ...s }
    }
  } catch (_) {}
  return { ...DEFAULT_MIX }
}

// user-saved Chorus blends: { _v, list: [{ id, name, mix }] } — versioned the
// same way, so pre-rewrite saves are cleared rather than played at wrong levels
export function loadCustomMixes() {
  try {
    const raw = localStorage.getItem(MIXES_STORAGE)
    if (raw) {
      const s = JSON.parse(raw)
      if (s && s._v === MIX_VERSION && Array.isArray(s.list)) return s.list
    }
  } catch (_) {}
  return []
}

export function loadHistory() {
  try {
    const raw = localStorage.getItem(HISTORY_STORAGE)
    if (raw) {
      const h = JSON.parse(raw)
      if (Array.isArray(h)) return h
    }
  } catch (_) {}
  return []
}

/** The backup file, or null when there is nothing in it yet. */
export function backupFromStorage() {
  const history = loadHistory(), customMixes = loadCustomMixes()
  return history.length || customMixes.length ? buildBackup({ history, customMixes, mix: loadMix() }) : null
}

/** Adds a parsed backup to what is stored. Says what was added, or throws when it doesn't fit. */
export function addToStorage(parsed) {
  const h = mergeHistory(loadHistory(), parsed.history, HISTORY_CAP)
  const m = mergeMixes(loadCustomMixes(), parsed.mixes, MAX_CUSTOM_MIXES)
  if (!writeJson(HISTORY_STORAGE, h.history)) throw new Error('storage full')
  if (m.added) writeJson(MIXES_STORAGE, { _v: MIX_VERSION, list: m.list })
  return { finds: h.added, mixes: m.added }
}
