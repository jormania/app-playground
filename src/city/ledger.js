import { readJson, writeJson } from '../shared/storage'
import { foldText } from '../shared/text'

/**
 * What Radar-B and Marquee hold, in brief, for the other two to read: all three are on one origin.
 * Each writes only its own page of it (`city:radar`, `city:marquee`) whenever its list changes, and
 * nothing depends on it: without it the apps simply say less about each other. Wanderlist writes
 * none, since the other two read its Notion database themselves.
 *
 * `items`: `{ id, title, venue, dates: ['YYYY-MM-DD'], time, kind, good, kept, soldOut, by, image, byDay }`. `byDay`: its title names a
 * kind of evening and not a show ("Concert simfonic"), so only the day tells one from the next. `demo` keeps sample
 * data from being counted beside real data.
 */
const KEY = (app) => `city:${app}`
const DAYS_AHEAD = 60, MOST = 500

export function publish(app, items, { demo = false, now = new Date() } = {}) {
  const from = dayKeyOf(now), to = dayKeyOf(new Date(now.getFullYear(), now.getMonth(), now.getDate() + DAYS_AHEAD))
  const kept = []
  for (const item of items) {
    const dates = [...new Set(item.dates)].filter((d) => d >= from && d <= to).sort()
    if (dates.length || item.running) kept.push({ ...item, dates })
    if (kept.length >= MOST) break
  }
  writeJson(KEY(app), { v: 1, demo, at: now.toISOString(), items: kept })
}
export function readLedger(app, { demo = false } = {}) {
  const page = readJson(KEY(app), null)
  return page?.v === 1 && Boolean(page.demo) === demo && Array.isArray(page.items) ? page.items : []
}

export function dayKeyOf(d) {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
}
/** How many events each day holds that aren't in Wanderlist yet: `Map(date → n)`. */
export function countByDay(items) {
  const out = new Map()
  for (const { dates, kept } of items) if (!kept) for (const d of dates) out.set(d, (out.get(d) ?? 0) + 1)
  return out
}

const folded = new Map()
/** Remembered, since a list asks about the same few hundred names for every one of its rows. */
const plain = (s) => {
  const key = s ?? ''
  if (!folded.has(key)) {
    if (folded.size > 5000) folded.clear()
    folded.set(key, foldText(key).replace(/[^a-z0-9]+/g, ' ').trim())
  }
  return folded.get(key)
}
/** Events whose title or venue holds every word searched for. */
export function findIn(items, query) {
  const words = plain(query).split(' ').filter(Boolean)
  if (!words.length) return []
  return items.filter((i) => { const hay = plain(`${i.title} ${i.venue ?? ''}`); return words.every((w) => hay.includes(w)) })
}

const within = (a, b) => a === b || (Math.min(a.length, b.length) >= 8 && (` ${a} `.includes(` ${b} `) || ` ${b} `.includes(` ${a} `)))
/**
 * The same event in the other app, or null. Strict, since a wrong match is worse than none: the
 * titles agree (or one holds the other whole) and so do the venues; a missing venue on either side
 * needs the same title and a day in common. Of several alike, the one on that day; a `byDay` one only then.
 */
export function sameEvent(items, { title, venue, dates = [] }) {
  const t = plain(title), v = plain(venue)
  if (!t) return null
  const onDay = (i) => i.dates.some((d) => dates.includes(d))
  const alike = items.filter((i) => {
    const it = plain(i.title), iv = plain(i.venue)
    if (!within(t, it)) return false
    if (v && iv) return v.includes(iv) || iv.includes(v)
    return t === it && onDay(i)
  })
  return alike.find(onDay) ?? alike.find((i) => !i.byDay) ?? null
}
