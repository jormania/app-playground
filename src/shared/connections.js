// Connections between things somebody wrote down: the Journal's delights, and the passages
// marked in Marginalia's books. Local, deterministic, explainable. No model, no network,
// nothing stored — everything here is recomputed from the entries in memory, so it can
// never disagree with the journal or leak it anywhere.
//
// An entry is `{ id, date, title, entry, tags, people }`.
//
// Every connection carries its reasons, and a reason is a fact the reader can check on
// the page: the same person, the same tags, the same calendar day, words the two texts
// share. Shared words count only when they are rare enough in the journal to mean
// something (tf-idf), and the words themselves are shown, so "similar" is never a black
// box. A pairing with no reason strong enough is not offered: nothing is better than an
// arbitrary recommendation dressed up as meaning.
import { foldText } from './text'

const keyToDate = (key) => {
  const [y, m, d] = typeof key === 'string' ? key.split('-').map(Number) : []
  return y && m && d ? new Date(y, m - 1, d) : null
}

// Common words in English and Romanian, folded. Content words survive; these don't.
const STOP = new Set((
  'the a an and or but if then than so of to in on at by for with from into onto over under about after before ' +
  'is are was were be been being am do does did done have has had having it its it\'s this that these those there ' +
  'here i me my mine we us our you your he him his she her they them their what which who whom whose when where why ' +
  'how all any both each few more most other some such no nor not only own same too very can will just should now ' +
  'one two up down out off again once also still even back like as get got make made say said see saw come came go ' +
  'went way much many well really thing things something nothing everything day today little bit around through while ' +
  'would could might must shall may let lets because though although until upon yet ever never always every another ' +
  'si sa se de la in din pe cu care ce nu este sunt era au am ai a al ale ei lui o un una unui unei mai dar ca cum ' +
  'cand unde fost fi foarte acest aceasta acel acea asta asa doar iar sau tot toate toti ne le li mi ma te iti isi ' +
  'eu tu el ea noi voi ele lor meu mea mei mele tau ta sale sau sunt fie pentru prin spre catre dupa inainte'
).split(/\s+/))

/** Folded content words of a text, lightly normalised (a plural s, a possessive). */
export function terms(text) {
  const out = []
  for (let w of foldText(text).split(/[^a-z0-9]+/)) {
    if (w.length < 3 || STOP.has(w) || /^\d+$/.test(w)) continue
    if (w.length > 4 && w.endsWith('s') && !w.endsWith('ss') && !w.endsWith('us') && !w.endsWith('is')) w = w.slice(0, -1)
    out.push(w)
  }
  return out
}

/**
 * Everything the connection functions need, built once per entry list (App memoises it).
 * Per entry: a unit tf-idf vector over its title (counted twice) and text, plus folded tags
 * and people. Terms in one delight only, or in more than a third of them, carry no weight.
 */
export function buildIndex(entries, { days = true } = {}) {
  const list = (entries || []).filter(e => e && e.id && e.date)
  const docs = list.map(e => {
    const tf = new Map()
    for (const t of [...terms(e.title), ...terms(e.title), ...terms(e.entry)]) tf.set(t, (tf.get(t) || 0) + 1)
    return { entry: e, tf, tags: (e.tags || []).map(foldText), people: (e.people || []).map(foldText) }
  })
  const df = new Map()
  for (const d of docs) for (const t of d.tf.keys()) df.set(t, (df.get(t) || 0) + 1)
  const tagDf = new Map()
  for (const d of docs) for (const t of new Set(d.tags)) tagDf.set(t, (tagDf.get(t) || 0) + 1)
  const n = docs.length
  const maxDf = Math.max(2, Math.floor(n / 3))
  const postings = new Map() // term -> docs holding it (only weighted terms)
  for (const d of docs) {
    const vec = new Map()
    let norm = 0
    for (const [t, f] of d.tf) {
      const k = df.get(t)
      if (k < 2 || k > maxDf) continue
      const w = (1 + Math.log(f)) * Math.log(n / k)
      vec.set(t, w)
      norm += w * w
    }
    norm = Math.sqrt(norm) || 1
    for (const [t, w] of vec) vec.set(t, w / norm)
    d.vec = vec
    for (const t of vec.keys()) (postings.get(t) || postings.set(t, []).get(t)).push(d)
  }
  const byId = new Map(docs.map(d => [d.entry.id, d]))
  // The same for people, tags and calendar days, so finding candidates never scans the
  // whole journal.
  const post = (key) => { const m = new Map(); for (const d of docs) for (const k of key(d)) (m.get(k) || m.set(k, []).get(k)).push(d); return m }
  const peoplePost = post(d => new Set(d.people))
  const tagPost = post(d => new Set(d.tags))
  const dayPost = post(d => days ? [d.entry.date.slice(5, 10)] : [])
  for (const d of docs) d.top = [...d.vec].sort((x, y) => y[1] - x[1]).slice(0, 6).map(([t]) => t)
  return { days, docs, byId, df, tagDf, n, postings, peoplePost, tagPost, dayPost }
}

function cosine(a, b) {
  let sum = 0
  const shared = []
  const [small, big] = a.vec.size < b.vec.size ? [a.vec, b.vec] : [b.vec, a.vec]
  for (const [t, w] of small) {
    const v = big.get(t)
    if (v) { sum += w * v; shared.push([t, w * v]) }
  }
  shared.sort((x, y) => y[1] - x[1])
  return { sum, shared: shared.map(([t]) => t) }
}

const DAY = 86400000
function daysApart(a, b) {
  const da = keyToDate(a), db = keyToDate(b)
  return da && db ? Math.round(Math.abs(da - db) / DAY) : Infinity
}
const sameCalendarDay = (a, b) => a && b && a.slice(5, 10) === b.slice(5, 10) && a.slice(0, 4) !== b.slice(0, 4)

// The original spelling of a folded value, for showing it back.
function display(list, folded) {
  return (list || []).find(x => foldText(x) === folded) || folded
}

/**
 * Score one pair and say why. Returns null when no reason is strong enough.
 * Weights are plain and fixed: a shared person 0.45 (people are the rarest, most
 * deliberate thing written down), a shared tag 0.12–0.3 by rarity, shared words up to
 * 1.0 by tf-idf cosine (only counted from 0.12 up), the same calendar day another year
 * 0.25. A pair needs 0.3 to be offered.
 */
export function relate(index, a, b) {
  const reasons = []
  let score = 0
  const people = a.people.filter(p => b.people.includes(p))
  if (people.length) {
    score += 0.45 * Math.min(people.length, 2)
    reasons.push({ kind: 'people', values: people.map(p => display(b.entry.people, p)) })
  }
  const tags = a.tags.filter(t => b.tags.includes(t))
  if (tags.length) {
    for (const t of tags) score += 0.12 + 0.18 * Math.log(index.n / (index.tagDf.get(t) || 1)) / Math.log(Math.max(index.n, 2))
    reasons.push({ kind: 'tags', values: tags.map(t => display(b.entry.tags, t)) })
  }
  // Shared words, minus the names already counted as people. One word in common is too
  // thin to stand alone as a connection ("tram" in two unrelated delights); it counts
  // only beside a person, a tag or the day.
  const names = new Set([...a.people, ...b.people].flatMap(p => terms(p)))
  const cos = cosine(a, b)
  const shared = cos.shared.filter(t => !names.has(t))
  const sum = shared.length === cos.shared.length ? cos.sum : cos.sum * (shared.length / Math.max(cos.shared.length, 1))
  if (sum >= 0.12 && (shared.length >= 2 || (shared.length === 1 && reasons.length))) {
    score += Math.min(sum, 1)
    reasons.push({ kind: 'words', values: shared.slice(0, 3) })
  }
  if (index.days && sameCalendarDay(a.entry.date, b.entry.date)) {
    score += 0.25
    reasons.push({ kind: 'day', values: [b.entry.date.slice(0, 4)] })
  }
  if (score < 0.3 || !reasons.length) return null
  return { entry: b.entry, score, reasons, gapDays: daysApart(a.entry.date, b.entry.date) }
}

// Candidates for `a`: only delights that share at least one person, tag or weighted
// word, or its calendar day — read off the postings, so a long journal stays fast.
// `topOnly` seeds the words from a's six most distinctive ones (the echo search, which
// runs this for every delight); a pair that shares none of them could not score well.
function candidates(index, a, { topOnly = false } = {}) {
  const out = new Set()
  for (const t of topOnly ? a.top : a.vec.keys()) for (const d of index.postings.get(t) || []) out.add(d)
  for (const p of a.people) for (const d of index.peoplePost.get(p) || []) out.add(d)
  for (const t of a.tags) for (const d of index.tagPost.get(t) || []) out.add(d)
  for (const d of index.dayPost.get(a.entry.date.slice(5, 10)) || []) out.add(d)
  out.delete(a)
  return out
}

/** The delights most related to `id`, strongest first, each with its reasons. */
export function related(index, id, { limit = 4 } = {}) {
  const a = index.byId.get(id)
  if (!a) return []
  const found = []
  for (const b of candidates(index, a)) {
    const r = relate(index, a, b)
    if (r) found.push(r)
  }
  return found.sort((x, y) => y.score - x.score || String(y.entry.date).localeCompare(String(x.entry.date))).slice(0, limit)
}

/** A reason as words: "Also with Mara", "Both tagged light, morning", … */
export function describeReason(r) {
  const list = (xs) => xs.length <= 2 ? xs.join(' and ') : `${xs.slice(0, -1).join(', ')} and ${xs.at(-1)}`
  switch (r.kind) {
    case 'people': return `Also with ${list(r.values)}`
    case 'tags': return `Both tagged ${list(r.values)}`
    case 'words': return `Both mention ${list(r.values.map(v => `“${v}”`))}`
    case 'day': return `The same day, ${r.values[0]}`
    default: return ''
  }
}

/**
 * Echoes: pairs written far apart (at least `minGapDays`) that still connect strongly —
 * the "something noticed today and something recorded a year ago" kind. Strongest first,
 * each delight in at most one echo.
 */
export function echoes(index, { minGapDays = 120, limit = 6 } = {}) {
  const pairs = []
  for (const a of index.docs) echoPairsOf(index, a, minGapDays, pairs)
  return pickEchoes(pairs, limit)
}

/**
 * The same, in slices of `chunk` delights with a yield to the browser between them, so a
 * journal of thousands never freezes the page (about 1.5 ms a delight on a laptop).
 * `signal.aborted` stops it early and resolves null.
 */
export async function echoesInSlices(index, { minGapDays = 120, limit = 6, chunk = 120, least = 0.5, may = () => true, signal, yieldFn = () => new Promise(r => setTimeout(r, 0)) } = {}) {
  const pairs = []
  for (let i = 0; i < index.docs.length; i++) {
    if (i && i % chunk === 0) { await yieldFn(); if (signal?.aborted) return null }
    echoPairsOf(index, index.docs[i], minGapDays, pairs, least, may)
  }
  return pickEchoes(pairs, limit)
}

function echoPairsOf(index, a, minGapDays, pairs, least = 0.5, may = () => true) {
  for (const b of candidates(index, a, { topOnly: true })) {
    if (b.entry.id <= a.entry.id) continue // each pair once
    if (daysApart(a.entry.date, b.entry.date) < minGapDays || !may(a.entry, b.entry)) continue
    const r = relate(index, a, b)
    if (r && r.score >= least) pairs.push({ a: a.entry, b: b.entry, score: r.score, reasons: r.reasons })
  }
}

function pickEchoes(pairs, limit) {
  pairs.sort((x, y) => y.score - x.score)
  const used = new Set()
  const out = []
  for (const p of pairs) {
    if (used.has(p.a.id) || used.has(p.b.id)) continue
    used.add(p.a.id); used.add(p.b.id)
    const [older, newer] = p.a.date <= p.b.date ? [p.a, p.b] : [p.b, p.a]
    out.push({ older, newer, score: p.score, reasons: p.reasons })
    if (out.length >= limit) break
  }
  return out
}
