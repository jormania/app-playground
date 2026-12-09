import {
  loadModeConfig,
  saveModeConfig,
  loadRoutinesRaw,
  saveRoutines,
  loadActiveRoutineId,
  saveActiveRoutineId,
} from './storage'
import { sanitizeCustomRows } from './validate'

// Custom's named routines. A routine is { id, name, steps, repeat }: `steps`
// are the editor's rows ({ id, label, seconds, kind, unit? }), `repeat` how
// many times the whole list plays (1–20).

export const MAX_REPEAT = 20
export const MAX_NAME = 40

export function newId() {
  if (typeof crypto !== 'undefined' && crypto.randomUUID) return crypto.randomUUID()
  return `id-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`
}

export function blankStep() {
  return { id: newId(), label: '', seconds: 30, kind: 'active' }
}

export function newRoutine(name) {
  return { id: newId(), name, steps: [blankStep()], repeat: 1 }
}

function sanitizeRoutine(r) {
  if (r == null || typeof r !== 'object') return null
  const repeat = Number.isInteger(r.repeat) ? Math.min(MAX_REPEAT, Math.max(1, r.repeat)) : 1
  return {
    id: typeof r.id === 'string' && r.id ? r.id : newId(),
    name: (typeof r.name === 'string' && r.name.trim() ? r.name : 'Untitled').slice(0, MAX_NAME),
    steps: sanitizeCustomRows(r.steps, newId),
    repeat,
  }
}

export function sanitizeRoutines(list) {
  if (!Array.isArray(list)) return []
  return list.map(sanitizeRoutine).filter(Boolean)
}

// The stored routines. On first run after routines existed, the single Custom
// sequence saved by earlier builds becomes "My routine", so nothing is lost.
export function loadRoutines() {
  const raw = loadRoutinesRaw()
  if (Array.isArray(raw)) return sanitizeRoutines(raw)
  const legacy = sanitizeCustomRows(loadModeConfig('custom', null), newId)
  return legacy.length ? [{ id: newId(), name: 'My routine', steps: legacy, repeat: 1 }] : []
}

export function activeRoutineOf(routines, id) {
  return routines.find((r) => r.id === id) ?? routines[0] ?? null
}

export function loadActiveRoutine() {
  return activeRoutineOf(loadRoutines(), loadActiveRoutineId())
}

export function persistRoutines(routines, activeId) {
  saveRoutines(routines)
  saveActiveRoutineId(activeId)
  const active = activeRoutineOf(routines, activeId)
  saveModeConfig('custom', active ? active.steps : [])
}

// The steps as the Player plays them: every step named, every length valid.
export function playableSteps(routine) {
  return routine.steps.map((row, index) => ({
    id: row.id,
    label: row.label.trim() || `Step ${index + 1}`,
    seconds: Math.max(1, Number(row.seconds) || 0),
    kind: row.kind,
  }))
}

// ── Share / backup links ────────────────────────────────────────────────────
// Routines travel in the URL's hash (#import=…), which never reaches a
// server: a backup, a way to move to a new phone, or to send a routine to a
// friend, with no account. Compact form: { v: 1, r: [{ n, x, s: [[label,
// seconds, kind, unit?]] }] }, as base64url of UTF-8 JSON.

function toBase64Url(text) {
  const bytes = new TextEncoder().encode(text)
  let bin = ''
  for (const b of bytes) bin += String.fromCharCode(b)
  return btoa(bin).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '')
}

function fromBase64Url(code) {
  const b64 = code.replace(/-/g, '+').replace(/_/g, '/')
  const bin = atob(b64 + '='.repeat((4 - (b64.length % 4)) % 4))
  return new TextDecoder().decode(Uint8Array.from(bin, (c) => c.charCodeAt(0)))
}

export function encodeRoutines(routines) {
  const compact = {
    v: 1,
    r: routines.map((r) => ({
      n: r.name,
      x: r.repeat,
      s: r.steps.map((s) => (s.unit === 'min' ? [s.label, s.seconds, s.kind, 'min'] : [s.label, s.seconds, s.kind])),
    })),
  }
  return toBase64Url(JSON.stringify(compact))
}

// Routines from a link's code, with fresh ids, or null if it can't be read.
export function decodeRoutines(code) {
  try {
    const data = JSON.parse(fromBase64Url(code))
    if (data?.v !== 1 || !Array.isArray(data.r)) return null
    const routines = sanitizeRoutines(
      data.r.map((r) => ({
        name: r?.n,
        repeat: r?.x,
        steps: Array.isArray(r?.s)
          ? r.s.map((s) => (Array.isArray(s) ? { label: s[0], seconds: s[1], kind: s[2], unit: s[3] } : null))
          : [],
      })),
    ).filter((r) => r.steps.length > 0)
    return routines.length ? routines : null
  } catch {
    return null
  }
}

export const IMPORT_PREFIX = '#import='

export function routinesLink(routines, origin = window.location.origin) {
  return `${origin}/tempo-react.html${IMPORT_PREFIX}${encodeRoutines(routines)}`
}

// Imported routines join the list; a name already taken gets " (2)", " (3)"…
export function mergeImported(existing, imported) {
  const names = new Set(existing.map((r) => r.name))
  const added = imported.map((r) => {
    let name = r.name
    for (let i = 2; names.has(name); i += 1) name = `${r.name} (${i})`
    names.add(name)
    return { ...r, id: newId(), name }
  })
  return [...existing, ...added]
}
