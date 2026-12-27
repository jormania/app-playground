// The sums behind the Spending page: plain functions over rows, no storage and no React.
//
// A row is one request (`t` set) or, for what was spent before requests were logged one
// by one, a month's remainder for an app and a job (`t` null, `month` set, `requests`
// more than one). A remainder counts in a month or a year; a report by day or hour leaves
// it out, and says so.
import { PRICES, WEB_SEARCH_PRICE } from '../../shared/models.js'
import { monthKey, previousMonth } from '../../shared/apiUsage'

const DAY = 86_400_000
export const CHECKS_APP = 'github-checks'
export const UNSORTED = 'Not sorted'

export const dayStart = (t) => { const d = new Date(t); d.setHours(0, 0, 0, 0); return d.getTime() }
/** `n` days on, by the calendar: a day is 23 or 25 hours twice a year. */
export const addDays = (t, n) => { const d = new Date(t); d.setDate(d.getDate() + n); return d.getTime() }
const monthStart = (key) => { const [y, m] = key.split('-').map(Number); return new Date(y, m - 1, 1).getTime() }
export const nextMonth = (key) => { const [y, m] = key.split('-').map(Number); return m === 12 ? `${y + 1}-01` : `${y}-${String(m + 1).padStart(2, '0')}` }

/** What a ledger counted and the log doesn't have: one row per app, month and job. */
export function undatedRows(ledgers, records, device) {
  const logged = new Map()
  for (const r of records) {
    if (r.device !== device) continue
    const k = `${r.app}|${monthKey(new Date(r.t))}|${r.job ?? UNSORTED}`
    const was = logged.get(k) ?? { requests: 0, dollars: 0 }
    logged.set(k, { requests: was.requests + 1, dollars: was.dollars + (r.dollars ?? 0) })
  }
  const out = []
  for (const l of ledgers) {
    for (const month of l.usageMonths()) {
      const s = l.usageSummary(month)
      const parts = [...s.byCategory, ...(s.unsorted ? [{ label: UNSORTED, ...s.unsorted }] : [])]
      // One model that month: then the remainder is that model's. Otherwise nobody knows.
      const model = s.byModel.length === 1 ? s.byModel[0].model : null
      for (const p of parts) {
        const has = logged.get(`${l.app}|${month}|${p.label}`) ?? { requests: 0, dollars: 0 }
        const requests = p.requests - has.requests
        if (requests > 0) out.push({ t: null, month, app: l.app, job: p.label, model, requests, dollars: Math.max(0, p.dollars - has.dollars), device })
      }
    }
  }
  return out
}

/** The dates a period covers: `from` up to, not including, `to`. */
export function rangeOf(period, now = Date.now()) {
  const tomorrow = addDays(dayStart(now), 1)
  if (period.kind === 'week') return { from: addDays(tomorrow, -7), to: tomorrow }
  if (period.kind === 'days30') return { from: addDays(tomorrow, -30), to: tomorrow }
  if (period.kind === 'month') return { from: monthStart(period.month), to: monthStart(nextMonth(period.month)) }
  let first = monthKey(new Date(now))
  for (let i = 0; i < 11; i++) first = previousMonth(first)
  return { from: monthStart(first), to: tomorrow }
}

export function rowsIn(rows, period, now = Date.now()) {
  const { from, to } = rangeOf(period, now)
  const byMonth = period.kind === 'month' || period.kind === 'year'
  return rows.filter((r) => (r.t !== null ? r.t >= from && r.t < to : byMonth && monthStart(r.month) >= from && monthStart(r.month) < to))
}

const count = (r) => r.requests ?? 1
const money = (r) => r.dollars ?? 0

export function total(rows) {
  return rows.reduce((a, r) => ({ requests: a.requests + count(r), dollars: a.dollars + money(r) }), { requests: 0, dollars: 0 })
}

/** Rows grouped by `keyOf`, dearest first, each with its total and its own rows. */
export function groupBy(rows, keyOf) {
  const groups = new Map()
  for (const r of rows) {
    const k = keyOf(r)
    if (!groups.has(k)) groups.set(k, [])
    groups.get(k).push(r)
  }
  return [...groups].map(([key, own]) => ({ key, rows: own, ...total(own) })).sort((a, b) => b.dollars - a.dollars || b.requests - a.requests)
}

/** Apps, dearest first, each with its jobs. */
export const byApp = (rows) => groupBy(rows, (r) => r.app).map((a) => ({ ...a, jobs: groupBy(a.rows, (r) => r.job ?? UNSORTED) }))

/**
 * What each app took of the sum, for the bar under it: `{ keys, dollars, part }`, parts adding up to 1.
 * Apps too small to make out (under 4%) are one piece at the end, unless there is only one of them.
 */
export function pieces(apps, least = 0.04) {
  const paid = apps.filter((a) => a.dollars > 0)
  const all = paid.reduce((d, a) => d + a.dollars, 0)
  const piece = (group) => { const dollars = group.reduce((d, a) => d + a.dollars, 0); return { keys: group.map((a) => a.key), dollars, part: dollars / all } }
  const small = paid.filter((a) => a.dollars / all < least)
  if (small.length < 2) return paid.map((a) => piece([a]))
  return [...paid.filter((a) => !small.includes(a)).map((a) => piece([a])), piece(small)]
}
/** Jobs across every app, dearest first. */
export const byJob = (rows) => groupBy(rows, (r) => `${r.app}|${r.job ?? UNSORTED}`).map((j) => ({ ...j, app: j.rows[0].app, job: j.rows[0].job ?? UNSORTED }))

/** One bar a day, or a month for a year: `{ t, label rows… }` with nothing left out, so a quiet day shows as one. */
export function timeline(rows, period, now = Date.now()) {
  const { from, to } = rangeOf(period, now)
  if (period.kind === 'year') {
    const out = []
    for (let m = monthKey(new Date(from)); monthStart(m) < to; m = nextMonth(m)) {
      const own = rows.filter((r) => (r.t !== null ? monthKey(new Date(r.t)) : r.month) === m)
      out.push({ t: monthStart(m), month: m, rows: own, ...total(own) })
    }
    return out
  }
  const days = new Map()
  for (const r of rows) {
    if (r.t === null) continue
    const d = dayStart(r.t)
    if (!days.has(d)) days.set(d, [])
    days.get(d).push(r)
  }
  const out = []
  for (let t = from; t < to; t = addDays(t, 1)) out.push({ t, rows: days.get(t) ?? [], ...total(days.get(t) ?? []) })
  return out
}

const dated = (rows) => rows.filter((r) => r.t !== null)
export const byHour = (rows) => Array.from({ length: 24 }, (_, h) => { const own = dated(rows).filter((r) => new Date(r.t).getHours() === h); return { hour: h, rows: own, ...total(own) } })
/** Monday first. */
export const byWeekday = (rows) => Array.from({ length: 7 }, (_, i) => { const own = dated(rows).filter((r) => (new Date(r.t).getDay() + 6) % 7 === i); return { weekday: i, rows: own, ...total(own) } })

/** Where the money went inside the requests, and what the cache saved. Logged requests only. */
export function anatomy(rows) {
  const out = { read: 0, written: 0, cached: 0, searches: 0, saved: 0, tokens: { read: 0, written: 0, cached: 0, searches: 0 } }
  for (const r of dated(rows)) {
    const p = PRICES[r.model]
    if (!p) continue
    out.read += (r.input * p.input) / 1e6
    out.written += (r.output * p.output) / 1e6
    out.cached += (r.cacheRead * p.cacheRead + r.cacheWrite * p.cacheWrite) / 1e6
    out.searches += r.searches * WEB_SEARCH_PRICE
    out.saved += (r.cacheRead * (p.input - p.cacheRead) - r.cacheWrite * (p.cacheWrite - p.input)) / 1e6
    out.tokens.read += r.input
    out.tokens.written += r.output
    out.tokens.cached += r.cacheRead + r.cacheWrite
    out.tokens.searches += r.searches
  }
  return out
}

/**
 * Where this month is heading: what is spent, plus the last week's daily pace for the
 * days left. Null until three whole days are logged; before that it would be a guess.
 */
export function forecast(rows, now = Date.now()) {
  const month = monthKey(new Date(now))
  const today = dayStart(now)
  const first = Math.min(...dated(rows).map((r) => r.t))
  if (!Number.isFinite(first)) return null
  const whole = Math.min(7, Math.round((today - dayStart(first)) / DAY))
  if (whole < 3) return null
  const from = addDays(today, -whole)
  const pace = total(rows.filter((r) => r.t !== null && r.t >= from && r.t < today)).dollars / whole
  const daysLeft = Math.round((monthStart(nextMonth(month)) - addDays(today, 1)) / DAY)
  // Today isn't over: it counts as a day at the pace, or as what it has cost already if that is more.
  const spent = total(rowsIn(rows, { kind: 'month', month }, now)).dollars
  const todaySoFar = total(rows.filter((r) => r.t !== null && r.t >= today && r.t < addDays(today, 1))).dollars
  return { dollars: spent + Math.max(0, pace - todaySoFar) + pace * daysLeft, pace, end: addDays(monthStart(nextMonth(month)), -1), days: whole }
}

/** The same stretch before this one, for a week or 30 days; null unless the log covers all of it. */
export function before(rows, period, now = Date.now()) {
  if (period.kind !== 'week' && period.kind !== 'days30') return null
  const { from } = rangeOf(period, now)
  const start = addDays(from, period.kind === 'week' ? -7 : -30)
  const first = Math.min(...dated(rows).map((r) => r.t))
  if (!(first < addDays(start, 1))) return null
  return total(rows.filter((r) => r.t !== null && r.t >= start && r.t < from))
}

/**
 * Up to two days that cost at least three times a usual one, and more than a cent. Needs a week of days
 * with spending; and when one day in six is like that, it is how the month goes and nothing to point at.
 */
export function unusualDays(points) {
  const spent = points.filter((p) => p.dollars > 0).map((p) => p.dollars).sort((a, b) => a - b)
  if (spent.length < 7) return []
  const usual = spent[Math.floor(spent.length / 2)]
  const odd = points.filter((p) => p.dollars >= usual * 3 && p.dollars > 0.01)
  if (odd.length > spent.length / 6) return []
  return odd.map((p) => ({ ...p, times: p.dollars / usual })).sort((a, b) => b.dollars - a.dollars).slice(0, 2)
}

export const dearest = (rows, n = 5) => dated(rows).filter((r) => r.dollars).sort((a, b) => b.dollars - a.dollars).slice(0, n)

/** A price a person can read however small: $1.05, 4.2¢, 0.03¢. */
export function price(d) {
  if (d === null || d === undefined) return 'not priced'
  if (d === 0) return '$0'
  if (d >= 0.995) return `$${d.toFixed(2)}`
  const cents = d * 100
  if (cents >= 10) return `${Math.round(cents)}¢`
  if (cents >= 0.95) return `${cents.toFixed(1).replace(/\.0$/, '')}¢`
  return cents < 0.01 ? 'under 0.01¢' : `${cents.toFixed(2).replace(/0$/, '')}¢`
}

const cell = (v) => {
  // A leading =, +, - or @ is a formula to a spreadsheet; the quote keeps it text.
  const s = String(v ?? '').replace(/^[=+\-@]/, "'$&")
  return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s
}
export function toCsv(rows, nameOf, deviceOf) {
  const head = ['When', 'App', 'Job', 'Model', 'Requests', 'Tokens in', 'Tokens out', 'Cache read', 'Cache written', 'Searches', 'USD (list price)', 'Device']
  const pad = (n) => String(n).padStart(2, '0')
  const when = (r) => { if (r.t === null) return r.month; const d = new Date(r.t); return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())} ${pad(d.getHours())}:${pad(d.getMinutes())}` }
  return [head, ...rows.map((r) => [when(r), nameOf(r.app), r.job ?? '', r.model ?? '', count(r), r.input, r.output, r.cacheRead, r.cacheWrite, r.searches, r.dollars === null ? '' : money(r).toFixed(6), deviceOf(r.device)])]
    .map((line) => line.map(cell).join(',')).join('\r\n')
}
