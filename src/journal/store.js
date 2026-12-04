// The store decides WHICH client the app talks to, and owns the two pieces of
// per-user config: the BYO token and which Notion database to use. Rule: a saved
// token means live Notion; no token means fixtures mode. That keeps the app
// usable as a demo until a token is set up, then flips to the real journal the
// moment a token is saved — no code change.
import { parseNotionId } from './notion.js'
import { createNotionClient, DEFAULT_DATABASE_ID } from './notionClient.js'
import { createFixtureClient } from './fixtureClient.js'
import { createOfflineClient } from './offlineClient.js'

const TOKEN_KEY = 'jod_token'
const DB_KEY = 'jod_database'

export function getToken() {
  try { return localStorage.getItem(TOKEN_KEY) || '' } catch { return '' }
}

export function setToken(token) {
  try { localStorage.setItem(TOKEN_KEY, (token || '').trim()) } catch { /* ignore */ }
}

export function clearToken() {
  try { localStorage.removeItem(TOKEN_KEY) } catch { /* ignore */ }
}

// The configured database id, defaulting to the built-in one when the user hasn't
// set their own. Stored as the compact 32-char id.
export function getDatabaseId() {
  try { return localStorage.getItem(DB_KEY) || DEFAULT_DATABASE_ID } catch { return DEFAULT_DATABASE_ID }
}

// Accepts a full Notion URL, a bare id, or a dashed UUID; stores the parsed id.
// Empty/unparseable input clears the override (back to the default database).
export function setDatabaseId(raw) {
  const id = parseNotionId(raw)
  try {
    if (id) localStorage.setItem(DB_KEY, id)
    else localStorage.removeItem(DB_KEY)
  } catch { /* ignore */ }
  return id
}

// True when the configured database is the user's own, not the built-in default.
export function hasCustomDatabase() {
  try { return Boolean(localStorage.getItem(DB_KEY)) } catch { return false }
}

export function isLive() {
  return Boolean(getToken())
}

// ── Theme ───────────────────────────────────────────────────────────────────
// The palette presets (six: three light + three dark) and the shared `jod_theme`
// key now live in theme.js — the header cycle button drives them. Kept here as a
// re-export so existing importers keep one home for app state.
export { loadPreset, savePreset, applyPreset, nextPreset, presetById, modeOf, PRESETS, THEME_KEY } from './theme.js'

// ── Gentle reminders ────────────────────────────────────────────────────────
// Opt-in local notifications (see reminders.js): a 9pm nudge to write today's
// delight, and a 7pm "on this day" note. Master toggle plus a per-type opt-out,
// same shape as the theme setting above.
const REMINDERS_KEY = 'jod_reminders_enabled'
const REMINDERS_NUDGE_KEY = 'jod_reminders_nudge'
const REMINDERS_ON_THIS_DAY_KEY = 'jod_reminders_on_this_day'

export function getRemindersEnabled() {
  try { return localStorage.getItem(REMINDERS_KEY) === '1' } catch { return false }
}
export function setRemindersEnabled(on) {
  try { localStorage.setItem(REMINDERS_KEY, on ? '1' : '0') } catch { /* ignore */ }
}
export function getRemindersNudge() {
  try { return localStorage.getItem(REMINDERS_NUDGE_KEY) !== '0' } catch { return true }
}
export function setRemindersNudge(on) {
  try { localStorage.setItem(REMINDERS_NUDGE_KEY, on ? '1' : '0') } catch { /* ignore */ }
}
export function getRemindersOnThisDay() {
  try { return localStorage.getItem(REMINDERS_ON_THIS_DAY_KEY) !== '0' } catch { return true }
}
export function setRemindersOnThisDay(on) {
  try { localStorage.setItem(REMINDERS_ON_THIS_DAY_KEY, on ? '1' : '0') } catch { /* ignore */ }
}

// Used by the settings "Test connection" button. Builds a live client from the
// values currently typed (not yet saved) and does a cheap reachability check.
export async function testConnection(token, dbRaw) {
  const databaseId = parseNotionId(dbRaw) || DEFAULT_DATABASE_ID
  const client = createNotionClient((token || '').trim(), { databaseId })
  return client.probe()
}

// ── Drafts ──────────────────────────────────────────────────────────────────
// Resilience: the editor auto-saves what you're writing, keyed by date, so a
// failed save, a closed tab, or a refresh never loses a delight. Cleared once the
// entry saves successfully.
const DRAFTS_KEY = 'jod_drafts'

function readDrafts() {
  try { return JSON.parse(localStorage.getItem(DRAFTS_KEY) || '{}') } catch { return {} }
}
function writeDrafts(map) {
  try { localStorage.setItem(DRAFTS_KEY, JSON.stringify(map)) } catch { /* ignore quota */ }
}

export function getDraft(dateKey) {
  return readDrafts()[dateKey] || null
}
export function saveDraft(dateKey, draft) {
  const map = readDrafts()
  map[dateKey] = draft
  writeDrafts(map)
}
export function clearDraft(dateKey) {
  const map = readDrafts()
  if (dateKey in map) { delete map[dateKey]; writeDrafts(map) }
}
export const discardDraft = clearDraft

// Drafts worth resuming, newest first. Skips empty drafts and — when the current
// entry list is passed — any draft whose date already has a saved (or queued)
// entry, so the strip self-heals instead of showing stale rows.
export function listDrafts(entries = null) {
  const map = readDrafts()
  const savedDates = entries ? new Set(entries.filter(e => e && e.date).map(e => e.date)) : null
  return Object.entries(map)
    .map(([date, d]) => ({ ...d, date: d?.date || date }))
    .filter(d =>
      ((d.title && d.title.trim()) || (d.entry && d.entry.trim()) || d.tags?.length || d.people?.length) &&
      !(savedDates && savedDates.has(d.date))
    )
    .sort((a, b) => (a.date < b.date ? 1 : a.date > b.date ? -1 : 0))
}

// Build the active client. Created fresh on demand so just-saved settings take
// effect without a reload.
export function getClient() {
  const token = getToken()
  if (!token) return createFixtureClient()
  const databaseId = getDatabaseId()
  // Wrap the live client so the journal reads from a local cache and queues writes
  // when offline, syncing to Notion on reconnect.
  return createOfflineClient(createNotionClient(token, { databaseId }), { databaseId })
}

// ── Last opened ─────────────────────────────────────────────────────────────
// When each delight was last opened on this device: { id: ISO time }. Feeds Rediscover's
// "not opened in a while" and "recently opened". Local only — it describes this device's
// reading, not the journal, so it never goes to Notion. Capped so it can't grow forever.
const SEEN_KEY = 'jod_seen'
const SEEN_CAP = 4000

export function getSeen() {
  try { return JSON.parse(localStorage.getItem(SEEN_KEY) || '{}') || {} } catch { return {} }
}
export function markSeen(id, when = new Date()) {
  if (!id || String(id).startsWith('pending-')) return
  const map = getSeen()
  map[id] = when.toISOString()
  let entries = Object.entries(map)
  if (entries.length > SEEN_CAP) {
    entries = entries.sort((a, b) => String(b[1]).localeCompare(String(a[1]))).slice(0, SEEN_CAP)
  }
  try { localStorage.setItem(SEEN_KEY, JSON.stringify(Object.fromEntries(entries))) } catch { /* ignore quota */ }
}

// ── Unsaved edits to a saved delight ────────────────────────────────────────
// New delights have always been drafted as you type; edits to a saved one were not, so a
// closed tab or a crashed browser lost them. Kept per page id until the edit is saved or
// discarded; the editor offers to restore one it finds.
const EDIT_DRAFTS_KEY = 'jod_edit_drafts'

function readEditDrafts() {
  try { return JSON.parse(localStorage.getItem(EDIT_DRAFTS_KEY) || '{}') || {} } catch { return {} }
}
export function getEditDraft(id) {
  return id ? readEditDrafts()[id] || null : null
}
export function saveEditDraft(id, draft) {
  if (!id) return
  const map = readEditDrafts()
  map[id] = { ...draft, savedAt: new Date().toISOString() }
  try { localStorage.setItem(EDIT_DRAFTS_KEY, JSON.stringify(map)) } catch { /* ignore quota */ }
}
export function clearEditDraft(id) {
  const map = readEditDrafts()
  if (id in map) {
    delete map[id]
    try { localStorage.setItem(EDIT_DRAFTS_KEY, JSON.stringify(map)) } catch { /* ignore */ }
  }
}

// ── Saved searches ──────────────────────────────────────────────────────────
// Searches worth coming back to ("@Mara #light", "fog -rain"), kept on this device as
// { query, scope, savedAt }, newest first. Local only, like the drafts: a search says
// how this device reads the journal, not what is in it, so it never goes to Notion.
const SAVED_KEY = 'jod_saved_searches'
const SAVED_CAP = 24
const sameSearch = (a, b) => a.query.trim().replace(/\s+/g, ' ').toLowerCase() === b.query.trim().replace(/\s+/g, ' ').toLowerCase() && (a.scope || 'all') === (b.scope || 'all')

export function getSavedSearches() {
  try {
    const list = JSON.parse(localStorage.getItem(SAVED_KEY) || '[]')
    return Array.isArray(list) ? list.filter(s => s && typeof s.query === 'string' && s.query.trim()) : []
  } catch { return [] }
}
function writeSaved(list) {
  try { localStorage.setItem(SAVED_KEY, JSON.stringify(list)) } catch { /* ignore quota */ }
}
export function isSavedSearch(query, scope = 'all') {
  return Boolean(query && query.trim()) && getSavedSearches().some(s => sameSearch(s, { query, scope }))
}
/** Save (or move to the front) a search. Returns the new list. */
export function saveSearch(query, scope = 'all', when = new Date()) {
  const q = String(query || '').trim()
  if (!q) return getSavedSearches()
  const entry = { query: q, scope: scope || 'all', savedAt: when.toISOString() }
  const list = [entry, ...getSavedSearches().filter(s => !sameSearch(s, entry))].slice(0, SAVED_CAP)
  writeSaved(list)
  return list
}
export function removeSavedSearch(query, scope = 'all') {
  const list = getSavedSearches().filter(s => !sameSearch(s, { query, scope }))
  writeSaved(list)
  return list
}

// ── Dictation ───────────────────────────────────────────────────────────────
// Off by default: the browser's speech service is online (voice.js). The language is ''
// to follow the device.
const DICTATION_KEY = 'jod_dictation'
const DICTATION_LANG_KEY = 'jod_dictation_lang'
export function getDictationEnabled() {
  try { return localStorage.getItem(DICTATION_KEY) === '1' } catch { return false }
}
export function setDictationEnabled(on) {
  try { localStorage.setItem(DICTATION_KEY, on ? '1' : '0') } catch { /* ignore */ }
}
export function getDictationLang() {
  try { return localStorage.getItem(DICTATION_LANG_KEY) || '' } catch { return '' }
}
export function setDictationLang(lang) {
  try { localStorage.setItem(DICTATION_LANG_KEY, lang || '') } catch { /* ignore */ }
}
