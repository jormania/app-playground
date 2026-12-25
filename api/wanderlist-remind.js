// Wanderlist's reminders — BOTH halves, in one serverless function.
//
// This file used to be two: the cron that sends the email, and a sibling
// (`wanderlist-reminders.js`) that read and wrote the prefs the cron consults. They
// were merged because **Vercel Hobby caps this whole repo at 12 serverless
// functions** and it was sitting at exactly 12 — the next app could not deploy
// without a slot. These two were the obvious pair to fold together: same app, same
// KV key, same auth gate, and they already shared `_lib/reminders.js`.
//
// Two modes, chosen by `?mode=prefs`:
//
//   (no mode)      → send/cron path. Vercel Cron calls it; `?test=1` is Settings'
//                    "Send test reminder"; `?dryRun=1` renders without sending.
//   ?mode=prefs    → GET returns the stored prefs, POST writes them. This is what
//                    Wanderlist's Settings talks to (src/wanderlist/remindersConfig.js).
//
// The mode check happens FIRST, before any of the send path's env-var requirements —
// reading prefs must keep working on a setup that has KV but no Resend key.
//
// ── The send path ────────────────────────────────────────────────────────────
// Vercel invokes this once a day, but TWICE (see vercel.json) — once at 16:00 UTC and
// once at 17:00 UTC — because Hobby-plan cron can't run more than once a day, yet
// Bucharest's UTC offset flips with DST (+3 EEST / +2 EET), so hitting "7pm local"
// year-round needs one entry per offset. Each invocation checks the ACTUAL local hour
// (zonedHour) and no-ops unless it's genuinely evening there — so only one of the two
// ever really sends on any given day. (Hobby cron also has up to ~59min of jitter
// within its scheduled hour, so "7pm" here means "some time in the 7 o'clock hour", not
// the exact minute — a platform limit, not something this code can tighten further.)
//
// Emails the items on your Wanderlist that are unattended and, for tomorrow, either
// Expiring (a deadline closing), Planned (a date you've set but not confirmed), or
// Planned-and-Going (confirmed) — each one labelled with which it is. All server-side: it
// never touches your browser, so it works with the app closed.
//
// Once a week (IDEA_NUDGE_WEEKDAY, Sunday) it also appends a gentle nudge about "ideas" —
// unattended items with no Planned Date and no Date Expiring, added ≥30 days ago — the
// someday pile that never surfaces on the calendar and is easy to forget. Weekly, not
// daily, so it never becomes noise; it piggybacks on the same evening send.
//
// It also runs Marquee's scheduled venue check (api/_lib/marquee/serverScan.js) and
// appends what changed, for the same reason: one nightly email, not two. This is
// deliberately the ONLY place Marquee's scheduled check runs — no new cron entry, no new
// serverless function, just a second thing this one already-scheduled call now does.
// Requires its own MARQUEE_NOTION_TOKEN (see that file); absent, this section is simply
// skipped and everything above behaves exactly as it did before Marquee existed.
//
// Between the two sits one warning, at the top of the email: something planned, not marked
// Going, whose night the check just found nearly sold out (api/_lib/marquee/scarce.js).
// Said once per plan and date, and remembered only once a real evening email has gone.
//
// ── The morning ──────────────────────────────────────────────────────────────
// Two more entries (05:00 and 06:00 UTC, the same trick) reach MORNING_HOUR. That run
// checks no venue: it emails what you marked Going for today, with the hour, the place
// and the ticket files attached (a link to them dies within the hour), and sends nothing
// on any other day. `?morning=1` picks it for a dry run. Off with prefs.morning.
//
// `?test=1` skips the CRON_SECRET (browsers can't hold it) and the local-hour gate (a
// test press should always send now, not wait for evening) and is instead gated exactly
// like a prefs write: only a caller whose `x-notion-token` matches
// WANDERLIST_NOTION_TOKEN (i.e. you) can trigger it. A test send always actually sends —
// ignoring the enabled toggle — and, if nothing's really due tomorrow, emails one
// placeholder item so the button always produces a real message to check.
//
// Config (one-time, see WANDERLIST.md):
//   WANDERLIST_NOTION_TOKEN  — integration token, shared with the Findings DB
//   WANDERLIST_DB_ID         — the database id to query
//   RESEND_API_KEY, REMINDER_FROM — send the email via Resend
//   CRON_SECRET (optional)   — Vercel adds `Authorization: Bearer <secret>` to cron calls
//   KV store (optional)      — holds the {enabled,email,name} prefs from the app; if KV
//                              isn't set, we fall back to REMINDER_EMAIL / REMINDER_NAME.
//   MARQUEE_NOTION_TOKEN (optional) — enables the Marquee section; see serverScan.js.
//   MARQUEE_VENUES_DB_ID (optional) — defaults to the one real Watched Venues database.
import { selectDueTomorrow, selectStaleIdeas, zonedTomorrowKey, zonedTodayKey, zonedHour, zonedWeekday, splitPlannedStart, buildReminderEmail, selectGoing, buildMorningEmail, addDays } from './_lib/reminders.js'
import { kvConfigured, kvGet, kvSet } from './_lib/kv.js'
import { originAllowed, rateLimited, clientIp } from './_shared.js'
import { runScheduledCheck } from './_lib/marquee/serverScan.js'
import { selectScarce, scarceNights, rememberWarned, WARNED_KEY } from './_lib/marquee/scarce.js'
import { marqueeEmailSection, marqueeOnlySubject, returnedSubject } from './_lib/marquee/emailSection.js'

/**
 * The ceiling this function's own work is budgeted against.
 *
 * Declared rather than inherited, because Marquee's scheduled check below runs a
 * clock against it (`START_BUDGET_MS`/`HARD_BUDGET_MS` in
 * api/_lib/marquee/serverScan.js) and a budget derived from a platform default
 * nobody wrote down is a budget nobody can reason about. Until §9.89 this was
 * the one long-running function in the repo without it — `marquee-scan.js`,
 * `clickdeck-pricing.js` and `clickdeck-studio-search.js` all already declare
 * the same 300 — and the scheduled check was being killed somewhere inside its
 * venue loop, which is exactly what a venue looking un-scanned turned out to be.
 */
export const maxDuration = 300

const NOTION_VERSION = '2022-06-28'
const TIMEZONE = 'Europe/Bucharest'
const SEND_HOUR = 19       // local hour this reminder should go out
const MORNING_HOUR = 8
const ORIGIN = 'https://coneofcold.vercel.app'
const IDEA_NUDGE_WEEKDAY = 0 // Sunday — the one day a week stale ideas are nudged (0 = Sun)
const IDEA_MIN_AGE_DAYS = 30 // an idea must be at least this old to be nudged about

export const PREFS_KEY = 'wanderlist:reminder-prefs'
const PREFS_DEFAULTS = { enabled: false, email: '', name: '', sendHour: 8, morning: true }

function safeParse(str) {
  try { return JSON.parse(str) } catch { return {} }
}

function sanitizePrefs(body) {
  const b = body && typeof body === 'object' ? body : {}
  const hour = Number(b.sendHour)
  return {
    enabled: Boolean(b.enabled),
    email: String(b.email || '').trim().slice(0, 200),
    name: String(b.name || '').trim().slice(0, 100),
    sendHour: Number.isFinite(hour) ? Math.min(23, Math.max(0, Math.round(hour))) : 8,
    morning: b.morning !== false,
  }
}

// ── Prefs mode ───────────────────────────────────────────────────────────────
// Prefs live in Vercel KV so the cron can read them while the app is closed; the app
// talks to this mode from Settings (see src/wanderlist/remindersConfig.js).
//
// Writes are gated by the Notion token: we only accept a change when the caller's
// x-notion-token matches the server's WANDERLIST_NOTION_TOKEN — so only the holder of
// the token (i.e. you) can set where reminders go. If KV or that token env var isn't set
// up, we answer 501 so the app can show a "finish server setup" hint instead of failing.
async function handlePrefs(req, res) {
  if (!originAllowed(req.headers.origin)) {
    res.status(403).json({ message: 'Origin not allowed.' })
    return
  }
  if (rateLimited(clientIp(req))) {
    res.status(429).json({ message: 'Too many requests — try again shortly.' })
    return
  }

  const serverToken = process.env.WANDERLIST_NOTION_TOKEN
  if (!kvConfigured() || !serverToken) {
    res.status(501).json({ configured: false, message: 'Reminders aren’t set up on the server yet (KV store + WANDERLIST_NOTION_TOKEN).' })
    return
  }

  const token = req.headers['x-notion-token']
  if (!token || token !== serverToken) {
    res.status(401).json({ message: 'Not authorised to change reminder settings.' })
    return
  }

  if (req.method === 'GET') {
    const prefs = { ...PREFS_DEFAULTS, ...((await kvGet(PREFS_KEY)) || {}) }
    res.status(200).json({ configured: true, prefs })
    return
  }

  if (req.method === 'POST') {
    const payload = typeof req.body === 'string' ? safeParse(req.body) : (req.body || {})
    const prefs = sanitizePrefs(payload)
    const ok = await kvSet(PREFS_KEY, prefs)
    if (!ok) { res.status(502).json({ message: 'Could not save to the KV store.' }); return }
    res.status(200).json({ ok: true, prefs })
    return
  }

  res.status(405).json({ message: 'Use GET or POST.' })
}

// ── Send path ────────────────────────────────────────────────────────────────

// Minimal row → item mapping (only the fields the email needs). Kept local so the cron
// bundle doesn't reach into the Vite src tree.
function mapRow(page) {
  const p = page?.properties || {}
  const plain = (rt) => Array.isArray(rt) ? rt.map(x => x?.plain_text ?? x?.text?.content ?? '').join('') : ''
  const files = p.Tickets?.files || []
  const planned = splitPlannedStart(p['Planned Date']?.date?.start ?? null)
  return {
    id: page?.id,
    name: plain((p.Name || p.Title)?.title) || 'Untitled',
    place: plain(p.Place?.rich_text),
    placeUrl: p.Map?.url || '',
    link: p.Link?.url || '',
    // A file Notion holds can be attached; an outside link can only be linked to.
    ticketFiles: files.filter((f) => f.file?.url).map((f) => ({ filename: f.name || 'ticket', path: f.file.url })),
    ticketLinks: files.map((f) => f.external?.url).filter(Boolean),
    dateExpiring: p['Date Expiring']?.date?.start?.slice(0, 10) || null,
    dateAdded: p['Date Added']?.date?.start?.slice(0, 10) || null,
    plannedDate: planned.date,
    plannedTime: planned.time,
    going: Boolean(p.Going?.checkbox),
    attended: Boolean(p.Attended?.checkbox),
    // Left out in code, not in the queries: Notion refuses a query that names a column a copy doesn't have.
    skipped: Boolean(p.Skipped?.checkbox),
    paid: p.Paid?.number ?? null,
  }
}

// One Notion query helper — POSTs a filter, follows has_more/next_cursor until the whole
// match set is retrieved (a single page_size:100 request was silently truncating the
// weekly stale-ideas nudge once the someday-pile grew past 100), returns mapped rows (or
// throws with a message). MAX_PAGES is a defensive cap, not an expected ceiling — a
// personal backlog database won't realistically hit it.
const MAX_PAGES = 20
async function queryNotion(dbId, token, filter) {
  const results = []
  let cursor
  let pagesFetched = 0
  do {
    const body = { page_size: 100, filter }
    if (cursor) body.start_cursor = cursor
    const nres = await fetch(`https://api.notion.com/v1/databases/${dbId}/query`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${token}`, 'Notion-Version': NOTION_VERSION, 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
    })
    if (!nres.ok) {
      const text = await nres.text()
      const err = new Error(`Notion query failed (${nres.status})`)
      err.detail = text.slice(0, 300)
      throw err
    }
    const data = await nres.json()
    results.push(...(data.results || []))
    pagesFetched++
    cursor = data.has_more ? data.next_cursor ?? undefined : undefined
  } while (cursor && pagesFetched < MAX_PAGES)
  return results.map(mapRow)
}

const sendEmail = (resendKey, message) => fetch('https://api.resend.com/emails', {
  method: 'POST',
  headers: { Authorization: `Bearer ${resendKey}`, 'Content-Type': 'application/json' },
  body: JSON.stringify(message),
})

/** The morning email (see the file header). */
async function sendMorning(res, { token, dbId, resendKey, from, prefs, dryRun }) {
  if (!prefs.morning) { res.status(200).json({ sent: 0, reason: 'morning-off' }); return }
  const today = zonedTodayKey(new Date(), TIMEZONE)
  let items
  try {
    // A day either side, and the exact one picked here: Notion compares an hour after midnight by UTC's day.
    items = selectGoing(await queryNotion(dbId, token, {
      and: [
        { property: 'Attended', checkbox: { equals: false } },
        { property: 'Going', checkbox: { equals: true } },
        { property: 'Planned Date', date: { on_or_after: addDays(today, -1) } },
        { property: 'Planned Date', date: { on_or_before: addDays(today, 1) } },
      ],
    }), today)
  } catch (err) {
    res.status(502).json({ message: `Could not reach Notion: ${err.message}`, detail: err.detail })
    return
  }
  if (items.length === 0) { res.status(200).json({ sent: 0, today, reason: 'not-going-today' }); return }

  const attachments = items.flatMap((it) => it.ticketFiles)
  const compose = (attached) => buildMorningEmail(items, { name: prefs.name, origin: ORIGIN, attached })
  if (dryRun) { res.status(200).json({ dryRun: true, today, count: items.length, attachments: attachments.length, to: prefs.email, email: compose(true) }); return }
  try {
    let withFiles = attachments.length > 0
    let sent = await sendEmail(resendKey, { from, to: prefs.email, ...compose(true), ...(withFiles ? { attachments } : {}) })
    // A file that can't be attached must not cost you the email: it goes without, and says where the ticket is.
    if (!sent.ok && withFiles) {
      withFiles = false
      sent = await sendEmail(resendKey, { from, to: prefs.email, ...compose(false) })
    }
    if (!sent.ok) {
      res.status(502).json({ message: `Resend send failed (${sent.status})`, detail: (await sent.text()).slice(0, 300) })
      return
    }
    res.status(200).json({ sent: items.length, today, attachments: withFiles ? attachments.length : 0 })
  } catch (err) {
    res.status(502).json({ message: `Could not reach Resend: ${err.message}` })
  }
}

export default async function handler(req, res) {
  // When the platform started this invocation, so Marquee's scheduled check can
  // budget against `maxDuration` above rather than against its own start.
  const invokedAt = Date.now()

  // Prefs first: reading or writing them must not require the send path's env vars.
  if (req.query && req.query.mode === 'prefs') {
    await handlePrefs(req, res)
    return
  }

  const token = process.env.WANDERLIST_NOTION_TOKEN
  const dbId = process.env.WANDERLIST_DB_ID
  const resendKey = process.env.RESEND_API_KEY
  const from = process.env.REMINDER_FROM
  if (!token || !dbId || !resendKey || !from) {
    res.status(501).json({ message: 'Reminder cron not fully configured (need WANDERLIST_NOTION_TOKEN, WANDERLIST_DB_ID, RESEND_API_KEY, REMINDER_FROM).' })
    return
  }

  const isTest = Boolean(req.query && (req.query.test || req.query.testSend))

  if (isTest) {
    // Browser-triggered test send: same gate as a prefs write — only whoever already
    // holds the matching Notion token can fire it.
    if (!originAllowed(req.headers.origin)) { res.status(403).json({ message: 'Origin not allowed.' }); return }
    if (rateLimited(clientIp(req))) { res.status(429).json({ message: 'Too many requests — try again shortly.' }); return }
    const callerToken = req.headers['x-notion-token']
    if (!callerToken || callerToken !== token) { res.status(401).json({ message: 'Not authorised to send a test reminder.' }); return }
  } else {
    // Cron path: only accept the call Vercel Cron makes (or a manual run carrying the
    // same secret), when CRON_SECRET is set.
    const secret = process.env.CRON_SECRET
    if (secret) {
      const auth = req.headers.authorization || ''
      const q = (req.query && (req.query.secret || req.query.key)) || ''
      if (auth !== `Bearer ${secret}` && q !== secret) {
        res.status(401).json({ message: 'Unauthorised.' })
        return
      }
    }
  }

  const dryRun = !isTest && Boolean(req.query && (req.query.dryRun || req.query.dry))

  // Two cron entries fire daily (one per DST offset — see the file header); only the one
  // where it's actually evening in Bucharest right now should send. A test press or a
  // manual dry run bypasses this — both are deliberate, on-demand triggers.
  const hour = zonedHour(new Date(), TIMEZONE)
  const isMorning = !isTest && (dryRun ? Boolean(req.query?.morning) : hour === MORNING_HOUR)
  if (!isTest && !dryRun && !isMorning && hour !== SEND_HOUR) {
    res.status(200).json({ sent: 0, reason: 'not-the-scheduled-hour-here' })
    return
  }

  // Prefs from KV, falling back to env for a KV-less setup.
  const stored = (await kvGet(PREFS_KEY)) || {}
  const prefs = {
    morning: stored.morning !== false,
    enabled: stored.enabled != null ? Boolean(stored.enabled) : true,
    email: stored.email || process.env.REMINDER_EMAIL || '',
    name: stored.name || process.env.REMINDER_NAME || '',
  }

  if (!isTest && !prefs.enabled) { res.status(200).json({ sent: 0, reason: 'disabled' }); return }
  if (!prefs.email) { res.status(200).json({ sent: 0, reason: 'no-email' }); return }

  if (isMorning) {
    await sendMorning(res, { token, dbId, resendKey, from, prefs, dryRun })
    return
  }

  const now = new Date()
  const tomorrow = zonedTomorrowKey(now, TIMEZONE)
  const todayK = zonedTodayKey(now, TIMEZONE)
  // The stale-idea nudge is weekly (see IDEA_NUDGE_WEEKDAY) so it never becomes daily noise;
  // a test send always includes it so you can see the whole email.
  const nudgeIdeas = isTest || zonedWeekday(now, TIMEZONE) === IDEA_NUDGE_WEEKDAY

  let items = []
  let ideas = []
  try {
    const dueRows = await queryNotion(dbId, token, {
      and: [
        { property: 'Attended', checkbox: { equals: false } },
        {
          or: [
            { property: 'Date Expiring', date: { equals: tomorrow } },
            { property: 'Planned Date', date: { equals: tomorrow } },
          ],
        },
      ],
    })
    // selectDueTomorrow re-checks the rule in case the DB filter and our mapping ever
    // drift (e.g. a Planned Date's `equals` matching a day it merely overlaps in time).
    items = selectDueTomorrow(dueRows, tomorrow)

    if (nudgeIdeas) {
      const cutoff = zonedTomorrowKey(new Date(now.getTime() - (IDEA_MIN_AGE_DAYS + 1) * 86400000), TIMEZONE)
      const ideaRows = await queryNotion(dbId, token, {
        and: [
          { property: 'Attended', checkbox: { equals: false } },
          { property: 'Planned Date', date: { is_empty: true } },
          { property: 'Date Expiring', date: { is_empty: true } },
          { property: 'Date Added', date: { on_or_before: cutoff } },
        ],
      })
      ideas = selectStaleIdeas(ideaRows, todayK, IDEA_MIN_AGE_DAYS)
    }
  } catch (err) {
    res.status(502).json({ message: `Could not reach Notion: ${err.message}`, detail: err.detail })
    return
  }

  // A test send with nothing genuinely due tomorrow still emails one placeholder item, so
  // the button always produces a real message to check.
  if (isTest && items.length === 0 && ideas.length === 0) {
    items = [{ id: 'test', name: 'Test reminder — Wanderlist', place: '', link: '', dateExpiring: tomorrow, attended: false, statuses: ['expiring'] }]
  }

  // Best-effort and independent of everything above: a Marquee misconfiguration or a
  // single bad venue must never cancel the Wanderlist reminder it's riding along with.
  //
  // `marqueeTrouble` is the §9.89 half: a run that did not get through its venue
  // list, or could not write a result back, is news in its own right and is
  // carried separately from the changes so that it can carry the email on a night
  // the changes are empty. Silence is the failure mode this app is built against,
  // and "we checked 14 of 17" is the report that stops a stale row being read as a
  // fresh verdict.
  let marqueeChanges = []
  let marqueeTrouble = {}
  let marqueeResults = []
  let marqueeSince = null
  try {
    const marquee = await runScheduledCheck(now, { startedAt: invokedAt })
    marqueeChanges = marquee.changes
    marqueeResults = marquee.venues ?? []
    marqueeSince = marquee.since ?? null
    marqueeTrouble = { truncated: marquee.truncated, writeFailures: marquee.writeFailures }
  } catch { /* the reminder still sends without it */ }

  let scarce = []
  let warned = {}
  try {
    // Asked only when some night is nearly gone, which most evenings none is.
    if (scarceNights(marqueeResults).length > 0) {
      warned = (await kvGet(WARNED_KEY)) || {}
      const plans = await queryNotion(dbId, token, {
        and: [
          { property: 'Attended', checkbox: { equals: false } },
          { property: 'Planned Date', date: { on_or_after: tomorrow } },
        ],
      })
      scarce = selectScarce(plans, marqueeResults, { today: todayK, warned })
    }
  } catch { /* as above: the reminder still sends without it */ }

  const marqueeSection = marqueeEmailSection(marqueeChanges, marqueeTrouble, { today: todayK, since: marqueeSince, origin: ORIGIN })
  const marqueeHasSomethingToSay = marqueeSection.text !== ''

  if (items.length === 0 && ideas.length === 0 && scarce.length === 0 && !marqueeHasSomethingToSay) {
    res.status(200).json({ sent: 0, tomorrow, reason: 'nothing-due' })
    return
  }

  const email = buildReminderEmail(items, { name: prefs.name, ideas, scarce, today: todayK, marquee: marqueeSection, origin: ORIGIN })
  if (marqueeHasSomethingToSay) {
    // Wanderlist's own subject only makes sense when Wanderlist has something due;
    // otherwise this email is really a Marquee email that happens to share the pipe.
    if (items.length === 0 && ideas.length === 0 && scarce.length === 0) email.subject = marqueeOnlySubject(marqueeChanges, marqueeTrouble)
    email.subject = returnedSubject(marqueeChanges) ?? email.subject
  }
  if (isTest) email.subject = `[Test] ${email.subject}`

  if (dryRun) {
    res.status(200).json({ dryRun: true, tomorrow, count: items.length, ideas: ideas.length, scarce: scarce.length, marquee: marqueeChanges.length, ...marqueeTrouble, to: prefs.email, email })
    return
  }

  try {
    const rres = await sendEmail(resendKey, { from, to: prefs.email, subject: email.subject, html: email.html, text: email.text })
    if (!rres.ok) {
      const text = await rres.text()
      res.status(502).json({ message: `Resend send failed (${rres.status})`, detail: text.slice(0, 300) })
      return
    }
  } catch (err) {
    res.status(502).json({ message: `Could not reach Resend: ${err.message}` })
    return
  }

  // After the send, so a warning that never left is tried again tomorrow, and not on a test,
  // which must not use up the real one.
  if (scarce.length > 0 && !isTest) {
    try { await kvSet(WARNED_KEY, rememberWarned(warned, scarce, todayK)) } catch { /* said twice beats not said */ }
  }

  // The truncation is reported in the RESPONSE as well as the email: a manual run
  // (`?dryRun=1`, or a `curl` with the cron secret) is the other place anyone asks
  // this function what it managed to do, and it should not have to read an inbox
  // to find out.
  res.status(200).json({ sent: items.length + ideas.length, due: items.length, ideas: ideas.length, scarce: scarce.length, marquee: marqueeChanges.length, ...marqueeTrouble, tomorrow, test: isTest })
}
