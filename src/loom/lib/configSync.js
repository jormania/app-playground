// Synced settings (LOOM_AUDIT.md P1-3). Threads live in Notion, but rhythms,
// drafts, their cast logs and the skein order used to live only on the device
// that made them. In live mode, when a "settings page" is set in the Guild,
// they are also kept as one JSON code block on that Notion page: no database
// property changes, one more page to share with the integration.
//
// Rules: localStorage stays the working copy (so the app is instant and works
// offline). The page is read on load and wins if it was saved more recently than
// this device's copy. A local change is pushed a moment later, but only after
// reading the page again: if another device has written since this one last
// read it, the page wins and this device's change is dropped (and the person
// told), rather than an older copy overwriting newer rhythms or drafts. Nothing
// is pushed until a first read has succeeded.
import { parseNotionId } from './notion.js'

const PAGE_KEY = 'loom_config_page'
const SAVED_AT_KEY = 'loom_config_saved_at'
const EVENT = 'loom:config-changed'

// localStorage keys that make up the synced settings, by snapshot field.
const KEYS = {
  rhythms: 'loom_rhythm_skeins',
  rhythmCastLog: 'loom_rhythm_cast_log',
  drafts: 'loom_drafts',
  draftCastLog: 'loom_cast_log',
}
const VIEW_KEY = 'loom_view_prefs'

let applying = false

// Called by rhythm.js, drafts.js and store.js after they write a setting.
export function configChanged() {
  if (applying) return
  try { localStorage.setItem(SAVED_AT_KEY, new Date().toISOString()) } catch { /* ignore */ }
  try { window.dispatchEvent(new Event(EVENT)) } catch { /* no window (tests) */ }
}
export function onConfigChanged(fn) {
  window.addEventListener(EVENT, fn)
  return () => window.removeEventListener(EVENT, fn)
}

export function getConfigPage() {
  try { return localStorage.getItem(PAGE_KEY) || '' } catch { return '' }
}
export function setConfigPage(raw) {
  const id = parseNotionId(raw)
  try {
    if (id) localStorage.setItem(PAGE_KEY, id)
    else localStorage.removeItem(PAGE_KEY)
  } catch { /* ignore */ }
  return id
}

function readJson(key, fallback) {
  try {
    const raw = localStorage.getItem(key)
    return raw == null ? fallback : JSON.parse(raw)
  } catch { return fallback }
}

export function snapshot() {
  let savedAt = null
  try { savedAt = localStorage.getItem(SAVED_AT_KEY) } catch { /* ignore */ }
  const out = { app: 'loom', v: 1, savedAt }
  for (const [field, key] of Object.entries(KEYS)) out[field] = readJson(key, null)
  out.skeinOrder = readJson(VIEW_KEY, {})?.skeinOrder || []
  return out
}

// Write a snapshot into localStorage. Fields it lacks are left alone.
export function applySnapshot(snap) {
  if (!snap || snap.app !== 'loom') return false
  applying = true
  try {
    for (const [field, key] of Object.entries(KEYS)) {
      if (snap[field] === undefined) continue
      if (snap[field] === null) localStorage.removeItem(key)
      else localStorage.setItem(key, JSON.stringify(snap[field]))
    }
    if (Array.isArray(snap.skeinOrder)) {
      const prefs = readJson(VIEW_KEY, {}) || {}
      localStorage.setItem(VIEW_KEY, JSON.stringify({ ...prefs, skeinOrder: snap.skeinOrder }))
    }
    if (snap.savedAt) localStorage.setItem(SAVED_AT_KEY, snap.savedAt)
  } finally {
    applying = false
  }
  return true
}

export function parseSnapshot(text) {
  try {
    const snap = JSON.parse(text)
    return snap && snap.app === 'loom' ? snap : null
  } catch { return null }
}

// Is the remote snapshot newer than what this device holds?
export function remoteIsNewer(remote, local = snapshot()) {
  if (!remote?.savedAt) return false
  if (!local?.savedAt) return true
  return Date.parse(remote.savedAt) > Date.parse(local.savedAt)
}

// Pull: read the page; apply it if newer. Resolves { blockId, applied, seenAt },
// `seenAt` being the page's own savedAt, for pushIfCurrent.
export async function pullConfig(client, pageId) {
  const { blockId, text } = await client.readConfigBlock(pageId)
  const remote = parseSnapshot(text)
  const seenAt = remote?.savedAt || null
  if (remote && remoteIsNewer(remote)) {
    applySnapshot(remote)
    return { blockId, applied: true, seenAt }
  }
  return { blockId, applied: false, seenAt }
}

// Push this device's settings to the page. Resolves the block id written.
export async function pushConfig(client, pageId, blockId) {
  const snap = snapshot()
  if (!snap.savedAt) snap.savedAt = new Date().toISOString()
  return client.writeConfigBlock(pageId, blockId, JSON.stringify(snap))
}

// Push, unless the page changed since `seenAt` (another device wrote): then
// take the page's copy instead. Resolves { blockId, applied, seenAt }.
export async function pushIfCurrent(client, pageId, seenAt) {
  const { blockId, text } = await client.readConfigBlock(pageId)
  const remote = parseSnapshot(text)
  if (remote?.savedAt && remote.savedAt !== seenAt) {
    applySnapshot(remote)
    return { blockId, applied: true, seenAt: remote.savedAt }
  }
  const snap = snapshot()
  if (!snap.savedAt) snap.savedAt = new Date().toISOString()
  const id = await client.writeConfigBlock(pageId, blockId, JSON.stringify(snap))
  return { blockId: id, applied: false, seenAt: snap.savedAt }
}
