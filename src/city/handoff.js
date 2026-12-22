import { isKind } from './kinds.js'
import { CITY_APPS } from './apps.js'

/**
 * What goes along from one app to the next: the day in front of you, the kind you chose, words you
 * searched for, or one event. In the address after `#/at?`, read once and cleared (`takeHandoff`),
 * so a reload is an ordinary visit. Wanderlist's older `#/entry/<id>` is its own (deeplink.js).
 */
const DAY = /^\d{4}-\d{2}-\d{2}$/

export function handoffHash({ day, kind, find, event } = {}) {
  const p = new URLSearchParams()
  if (DAY.test(day ?? '')) p.set('day', day)
  if (isKind(kind)) p.set('kind', kind)
  if (find?.trim()) p.set('find', find.trim())
  if (event) p.set('event', event)
  const q = p.toString()
  return q ? `#/at?${q}` : ''
}
export function readHandoff(hash) {
  const m = /^#\/at\?(.+)$/.exec(String(hash ?? ''))
  if (!m) return null
  const p = new URLSearchParams(m[1])
  const day = p.get('day'), kind = p.get('kind')
  const out = { day: DAY.test(day ?? '') ? day : null, kind: isKind(kind) ? kind : null, find: (p.get('find') ?? '').slice(0, 120), event: p.get('event') || null }
  return out.day || out.kind || out.find || out.event ? out : null
}
/** The hand-off this page was opened with, or null. Leaves the address as it is, for `clearHandoff`. */
export function takeHandoff() {
  try { return readHandoff(window.location.hash) } catch { return null }
}
export function clearHandoff() {
  try { if (/^#\/at\?/.test(window.location.hash)) window.history.replaceState(window.history.state, '', window.location.pathname + window.location.search) } catch { /* ignore */ }
}
export const appOf = (id) => CITY_APPS.find((a) => a.id === id)
export const hrefTo = (id, context) => `${appOf(id).href}${handoffHash(context)}`
export const entryHref = (findingsId) => {
  const id = String(findingsId ?? '').replace(/-/g, '')
  return /^[0-9a-f]{32}$/i.test(id) ? `${appOf('wanderlist').href}#/entry/${id}` : null
}
