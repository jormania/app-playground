const PREFIX = 'tempo:'

function read(key, fallback) {
  try {
    const raw = localStorage.getItem(PREFIX + key)
    return raw ? JSON.parse(raw) : fallback
  } catch {
    return fallback
  }
}

function write(key, value) {
  try {
    localStorage.setItem(PREFIX + key, JSON.stringify(value))
  } catch {
    // private browsing / quota exceeded — persistence is a nice-to-have, skip silently
  }
}

function remove(key) {
  try {
    localStorage.removeItem(PREFIX + key)
  } catch {
    /* ignore */
  }
}

// ── Per-mode last-used configuration ────────────────────────────────────────
export function loadModeConfig(mode, fallback) {
  return read(`config:${mode}`, fallback)
}

export function saveModeConfig(mode, config) {
  write(`config:${mode}`, config)
}

// ── User preferences (sound / wake-lock / haptics) ──────────────────────────
export function loadPreferences(fallback) {
  return read('preferences', fallback)
}

export function savePreferences(prefs) {
  write('preferences', prefs)
}

// ── Last-opened stats (keyed by mode id): { count, last } ───────────────────
// Mirrors Cabinet's open-stats shape (src/cabinet/lib/storage.js) — records a
// tap on a mode's card, not a completed session.
export function loadLastOpened() {
  return read('lastOpened', {})
}

export function recordOpened(modeId) {
  const map = loadLastOpened()
  const prevCount = Number(map[modeId]?.count) || 0
  map[modeId] = { count: prevCount + 1, last: Date.now() }
  write('lastOpened', map)
}

// ── Home-screen panel order (array of mode ids) ─────────────────────────────
export function loadOrder(fallback) {
  const saved = read('order', null)
  return Array.isArray(saved) ? saved : fallback
}

export function saveOrder(order) {
  write('order', order)
}

// ── In-progress session snapshot — lets a practice survive the app closing ──
export function loadActiveSession() {
  return read('active', null)
}

export function saveActiveSession(session) {
  write('active', session)
}

export function clearActiveSession() {
  remove('active')
}

// ── Custom routines: [{ id, name, steps, repeat }] and which one is open ─────
// `config:custom` (above) predates these and is still written with the open
// routine's steps, so anything reading it keeps working.
export function loadRoutinesRaw() {
  return read('routines', null)
}

export function saveRoutines(routines) {
  write('routines', routines)
}

export function loadActiveRoutineId() {
  return read('activeRoutine', null)
}

export function saveActiveRoutineId(id) {
  write('activeRoutine', id)
}
