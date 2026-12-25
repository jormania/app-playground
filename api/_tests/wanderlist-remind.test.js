// The two halves of Wanderlist's reminders live in one function now, split by
// `?mode=prefs` (see the file header for why). The split itself is the only thing
// that can silently break — a prefs call falling through to the send path would look
// like "reminders aren't configured" rather than like a routing bug — so it is what
// these tests pin down.
//
// It lives under api/_tests/ rather than beside the handler because **every
// api/*.js file is a Vercel serverless function**, test files included — a test
// sitting in api/ would burn one of the twelve slots this merge just freed. Paths
// under api/_* are excluded from that count.

import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'

const kv = vi.hoisted(() => ({
  store: new Map(),
  configured: true,
}))

vi.mock('../_lib/kv.js', () => ({
  kvConfigured: () => kv.configured,
  kvGet: async (key) => kv.store.get(key) ?? null,
  kvSet: async (key, value) => { kv.store.set(key, value); return true },
}))

vi.mock('../_shared.js', async (importOriginal) => ({
  ...(await importOriginal()),
  originAllowed: () => true,
  rateLimited: () => false,
}))

vi.mock('../_lib/marquee/serverScan.js', () => ({
  runScheduledCheck: vi.fn(),
}))

const { default: handler, PREFS_KEY } = await import('../wanderlist-remind.js')
const { runScheduledCheck } = await import('../_lib/marquee/serverScan.js')

const TOKEN = 'secret-notion-token'

/** Minimal stand-in for Vercel's res — records what the handler answered. */
function makeRes() {
  const res = { statusCode: null, body: null }
  res.status = (code) => { res.statusCode = code; return res }
  res.json = (obj) => { res.body = obj; return res }
  res.send = (text) => { res.body = text; return res }
  return res
}

function call({ query = {}, method = 'GET', headers = {}, body } = {}) {
  const res = makeRes()
  return handler({ query, method, headers, body }, res).then(() => res)
}

let env
beforeEach(() => {
  env = { ...process.env }
  kv.store = new Map()
  kv.configured = true
  process.env.WANDERLIST_NOTION_TOKEN = TOKEN
  delete process.env.WANDERLIST_DB_ID
  delete process.env.RESEND_API_KEY
  delete process.env.REMINDER_FROM
})
afterEach(() => { process.env = env })

describe('?mode=prefs', () => {
  it('reads the stored prefs for the holder of the token', async () => {
    kv.store.set(PREFS_KEY, { enabled: true, email: 'a@b.c', name: 'Gabe', sendHour: 19 })
    const res = await call({ query: { mode: 'prefs' }, headers: { 'x-notion-token': TOKEN } })
    expect(res.statusCode).toBe(200)
    expect(res.body).toEqual({ configured: true, prefs: { enabled: true, email: 'a@b.c', name: 'Gabe', sendHour: 19, morning: true } })
  })

  it('fills in defaults when KV holds nothing yet', async () => {
    const res = await call({ query: { mode: 'prefs' }, headers: { 'x-notion-token': TOKEN } })
    expect(res.body.prefs).toEqual({ enabled: false, email: '', name: '', sendHour: 8, morning: true })
  })

  it('writes prefs, sanitizing what it is given', async () => {
    const res = await call({
      query: { mode: 'prefs' },
      method: 'POST',
      headers: { 'x-notion-token': TOKEN },
      body: JSON.stringify({ enabled: 'yes', email: ' a@b.c ', name: 'Gabe', sendHour: 99 }),
    })
    expect(res.statusCode).toBe(200)
    expect(res.body.prefs).toEqual({ enabled: true, email: 'a@b.c', name: 'Gabe', sendHour: 23, morning: true })
    expect(kv.store.get(PREFS_KEY).sendHour).toBe(23)
  })

  it('refuses a caller whose token does not match the server’s', async () => {
    const res = await call({ query: { mode: 'prefs' }, headers: { 'x-notion-token': 'wrong' } })
    expect(res.statusCode).toBe(401)
    expect(kv.store.size).toBe(0)
  })

  it('says the server is not set up when KV is missing', async () => {
    kv.configured = false
    const res = await call({ query: { mode: 'prefs' }, headers: { 'x-notion-token': TOKEN } })
    expect(res.statusCode).toBe(501)
    expect(res.body.configured).toBe(false)
  })

  // The point of the ordering in the handler: prefs are readable on a setup that has
  // KV but no Resend key. If the send path's env check ran first, this would 501 with
  // the wrong message and Settings would show "reminders aren't set up" forever.
  it('does not require the send path’s env vars', async () => {
    const res = await call({ query: { mode: 'prefs' }, headers: { 'x-notion-token': TOKEN } })
    expect(res.statusCode).toBe(200)
  })

  it('rejects a verb that is neither GET nor POST', async () => {
    const res = await call({ query: { mode: 'prefs' }, method: 'DELETE', headers: { 'x-notion-token': TOKEN } })
    expect(res.statusCode).toBe(405)
  })
})

describe('the send path', () => {
  it('is what an unmoded call still reaches', async () => {
    const res = await call()
    expect(res.statusCode).toBe(501)
    expect(res.body.message).toMatch(/Reminder cron not fully configured/)
  })

  it('is not entered by a prefs call — the two answers stay distinguishable', async () => {
    const prefs = await call({ query: { mode: 'prefs' }, headers: { 'x-notion-token': TOKEN } })
    expect(prefs.body.message ?? '').not.toMatch(/Reminder cron/)
  })

  it('ignores an unknown mode rather than treating it as prefs', async () => {
    const res = await call({ query: { mode: 'something-else' } })
    expect(res.body.message).toMatch(/Reminder cron not fully configured/)
  })
})

describe('the morning of a day you are going', () => {
  const row = (name, start, { going = true, attended = false, skipped, files = [] } = {}) => ({
    id: 'a41f7c02-b8d4-471e-9c63-f5ad20e18b77',
    properties: {
      Name: { title: [{ plain_text: name }] }, Place: { rich_text: [{ plain_text: 'Expirat, Str. C. Istrati 1' }] },
      'Planned Date': { date: { start } }, Going: { checkbox: going }, Attended: { checkbox: attended }, ...(skipped ? { Skipped: { checkbox: true } } : {}), Tickets: { files },
    },
  })
  const file = { name: 'bilet.pdf', type: 'file', file: { url: 'https://files.example/bilet.pdf' } }
  let sent
  const morning = (rows, answers = [true]) => {
    sent = []
    vi.stubGlobal('fetch', vi.fn(async (url, init) => {
      if (String(url).includes('api.resend.com')) { sent.push(JSON.parse(init.body)); return { ok: answers[sent.length - 1] ?? true, status: 422, text: async () => 'bad file' } }
      return { ok: true, json: async () => ({ results: rows, has_more: false }) }
    }))
  }
  beforeEach(() => {
    process.env.WANDERLIST_DB_ID = 'db1'
    process.env.RESEND_API_KEY = 'resend-key'
    process.env.REMINDER_FROM = 'reminders@example.com'
    kv.store.set(PREFS_KEY, { enabled: true, email: 'me@example.com', name: 'Gabe' })
    // 06:20 UTC in December is 08:20 in Bucharest.
    vi.useFakeTimers({ now: new Date('2026-12-29T06:20:00Z'), toFake: ['Date'] })
  })
  afterEach(() => { vi.useRealTimers(); vi.unstubAllGlobals(); runScheduledCheck.mockReset() })

  it('sends the hour, the place and the tickets, and checks no venue', async () => {
    morning([
      row('Late', '2026-12-29T21:30:00+02:00', { files: [file, { name: 'x', type: 'external', external: { url: 'https://tix.example/1' } }] }),
      row('Tomorrow', '2026-12-30T10:00:00+02:00'), row('Undecided', '2026-12-29', { going: false }), row('Been', '2026-12-29', { attended: true }), row('Not going after all', '2026-12-29', { skipped: true }),
    ])
    const res = await call()
    expect(res.body).toMatchObject({ sent: 1, today: '2026-12-29', attachments: 1 })
    expect(sent[0]).toMatchObject({ subject: 'Today at 21:30: Late', attachments: [{ filename: 'bilet.pdf', path: 'https://files.example/bilet.pdf' }] })
    expect(sent[0].text).toContain('• 21:30 Late\n  Expirat, Str. C. Istrati 1\n  Your ticket is attached.\n  Open in Wanderlist: https://coneofcold.vercel.app/wanderlist-react.html#/entry/a41f7c02-b8d4-471e-9c63-f5ad20e18b77')
    expect(sent[0].text).toContain('Ticket: https://tix.example/1')
    expect(runScheduledCheck).not.toHaveBeenCalled()
  })

  it('goes without the file if it can’t be attached, and says where it is', async () => {
    morning([row('Late', '2026-12-29T21:30:00+02:00', { files: [file] })], [false, true])
    expect((await call()).body).toMatchObject({ sent: 1, attachments: 0 })
    expect(sent[1].attachments).toBeUndefined()
    expect(sent[1].text).toContain('Your ticket is in Wanderlist.')
  })

  it('sends nothing on a day you are going nowhere, when switched off, or at another hour', async () => {
    morning([row('Tomorrow', '2026-12-30')])
    expect((await call()).body.reason).toBe('not-going-today')
    morning([row('Late', '2026-12-29')])
    kv.store.set(PREFS_KEY, { enabled: true, email: 'me@example.com', morning: false })
    expect((await call()).body.reason).toBe('morning-off')
    kv.store.set(PREFS_KEY, { enabled: true, email: 'me@example.com' })
    vi.setSystemTime(new Date('2026-12-29T05:20:00Z'))
    expect((await call()).body.reason).toBe('not-the-scheduled-hour-here')
    expect(sent).toEqual([])
  })
})

describe('the Marquee section (piggybacking on this same send)', () => {
  const marqueeChange = (over = {}) => ({
    kind: 'tickets-opened', key: 'k', title: 'Solaris', venue: 'Teatrul Excelsior', date: '2026-09-12', time: '19:00', ...over,
  })

  /** Notion returns nothing due for Wanderlist itself, on either query the
   *  handler might make (due-tomorrow, or the weekly stale-ideas nudge). */
  function stubEmptyWanderlist() {
    vi.stubGlobal('fetch', vi.fn(async () => ({ ok: true, json: async () => ({ results: [], has_more: false }) })))
  }

  beforeEach(() => {
    process.env.WANDERLIST_DB_ID = 'db1'
    process.env.RESEND_API_KEY = 'resend-key'
    process.env.REMINDER_FROM = 'reminders@example.com'
    kv.store.set(PREFS_KEY, { enabled: true, email: 'me@example.com', name: 'Gabe', sendHour: 8 })
  })
  afterEach(() => { vi.unstubAllGlobals(); runScheduledCheck.mockReset() })

  it('still bails out on "nothing-due" when Marquee is unconfigured — unchanged from before it existed', async () => {
    runScheduledCheck.mockResolvedValue({ configured: false, changes: [], venues: [] })
    stubEmptyWanderlist()
    const res = await call({ query: { dryRun: '1' } })
    expect(res.body.reason).toBe('nothing-due')
  })

  it('sends on Marquee news alone, with a Marquee-flavoured subject, even though nothing is due', async () => {
    runScheduledCheck.mockResolvedValue({ configured: true, changes: [marqueeChange()], venues: [] })
    stubEmptyWanderlist()
    const res = await call({ query: { dryRun: '1' } })
    expect(res.body.dryRun).toBe(true)
    expect(res.body.marquee).toBe(1)
    expect(res.body.email.subject).toMatch(/Marquee/)
    expect(res.body.email.subject).toMatch(/Solaris/)
    expect(res.body.email.html).toContain('Solaris')
    expect(res.body.email.text).toContain('Solaris')
  })

  it('a show you were watching leads the subject, with the way to its tickets', async () => {
    runScheduledCheck.mockResolvedValue({ configured: true, venues: [], changes: [marqueeChange({ kind: 'returned', link: 'https://x.ro/b?a=1' }), marqueeChange({ key: 'j', title: 'Other' })] })
    stubEmptyWanderlist()
    const { email } = (await call({ query: { dryRun: '1' } })).body
    expect(email.subject).toBe('Tickets are back: “Solaris”, Teatrul Excelsior')
    expect(email.text).toContain('https://x.ro/b?a=1')
    expect(email.html).toContain('<a href="https://x.ro/b?a=1">Solaris</a>')
    // One signature, after everything it signs.
    expect(email.text.trim().endsWith('— Wanderlist')).toBe(true)
    expect(email.html.indexOf('Solaris')).toBeLessThan(email.html.indexOf('— Wanderlist'))
  })

  it('a Marquee failure never cancels the Wanderlist reminder it rides along with', async () => {
    runScheduledCheck.mockRejectedValue(new Error('Notion is down'))
    stubEmptyWanderlist()
    const res = await call({ query: { dryRun: '1' } })
    // Nothing due on Wanderlist and Marquee threw — still the same honest
    // "nothing-due" rather than a 502 for a section that failed silently.
    expect(res.body.reason).toBe('nothing-due')
  })

  it('appends to, rather than replaces, an email Wanderlist already had something to send', async () => {
    // A test send always carries at least one placeholder item, which is what
    // makes items.length > 0 deterministic here without faking "tomorrow"
    // against the real wall clock.
    runScheduledCheck.mockResolvedValue({ configured: true, changes: [marqueeChange({ kind: 'sold-out', title: 'Tomcat' })], venues: [] })
    vi.stubGlobal('fetch', vi.fn(async (url) => {
      if (String(url).includes('api.resend.com')) return { ok: true }
      return { ok: true, json: async () => ({ results: [], has_more: false }) }
    }))
    const res = await call({ query: { test: '1' }, headers: { 'x-notion-token': TOKEN } })
    // Marquee's section rides along fine even when Wanderlist ALSO has
    // something to send (the placeholder item guaranteed by test mode) —
    // it's a guest appended to the email, never a reason the real send fails.
    expect(res.body.marquee).toBe(1)
    expect(res.body.test).toBe(true)
    expect(res.statusCode).toBe(200)
  })

  // §9.89 — until this, an evening on which the check reached 16 of 17 venues
  // produced the same "nothing-due" silence as an evening on which it reached all
  // 17 and found nothing. The skipped venue's row kept an older verdict and there
  // was no signal anywhere that it was older.
  describe('a run that did not finish', () => {
    const truncated = { checked: 16, total: 17, skipped: ['Sala Radio'] }

    it('is reason enough to send, with nothing else to report', async () => {
      runScheduledCheck.mockResolvedValue({ configured: true, changes: [], venues: [], truncated, writeFailures: [] })
      stubEmptyWanderlist()
      const res = await call({ query: { dryRun: '1' } })
      expect(res.body.reason).not.toBe('nothing-due')
      expect(res.body.truncated).toEqual(truncated)
      expect(res.body.email.subject).toMatch(/ran out of time/)
      expect(res.body.email.text).toMatch(/Sala Radio/)
      expect(res.body.email.html).toMatch(/Sala Radio/)
    })

    it('reports a refused bookkeeping write the same way', async () => {
      runScheduledCheck.mockResolvedValue({ configured: true, changes: [], venues: [], truncated: null, writeFailures: ['Sala Radio'] })
      stubEmptyWanderlist()
      const res = await call({ query: { dryRun: '1' } })
      expect(res.body.reason).not.toBe('nothing-due')
      expect(res.body.writeFailures).toEqual(['Sala Radio'])
      expect(res.body.email.text).toMatch(/Notion refused/)
    })

    it('still goes quiet on a run that completed and found nothing', async () => {
      runScheduledCheck.mockResolvedValue({ configured: true, changes: [], venues: [], truncated: null, writeFailures: [] })
      stubEmptyWanderlist()
      const res = await call({ query: { dryRun: '1' } })
      expect(res.body.reason).toBe('nothing-due')
    })
  })

  describe('a plan that is nearly sold out', () => {
    const night = (over = {}) => ({ venue: 'Teatrul ACT', title: 'O scrisoare pierdută', date: '2099-01-14', time: '19:00', ticketState: 'open', seatsLeft: 6, link: 'https://x.ro/a', ...over })
    const row = ({ id = 'p1', name = 'O SCRISOARE PIERDUTA', place = 'Teatrul Act, Calea Victoriei 126, București', start = '2099-01-14T19:00:00+02:00', going = false } = {}) => ({
      id,
      properties: {
        Name: { title: [{ plain_text: name }] }, Place: { rich_text: [{ plain_text: place }] },
        'Planned Date': { date: { start } }, Going: { checkbox: going }, Attended: { checkbox: false },
      },
    })
    let sent
    const evening = (events, rows, { resendOk = true } = {}) => {
      sent = []
      runScheduledCheck.mockResolvedValue({ configured: true, changes: [], venues: [{ venue: 'Teatrul ACT', status: 'ok', events }] })
      vi.stubGlobal('fetch', vi.fn(async (url, init) => {
        if (String(url).includes('api.resend.com')) { sent.push(JSON.parse(init.body)); return { ok: resendOk, status: 500, text: async () => '' } }
        // Only the plans query asks for everything from tomorrow on.
        return { ok: true, json: async () => ({ results: String(init.body).includes('on_or_after') ? rows : [], has_more: false }) }
      }))
    }
    // The hour gate: 17:30 UTC in December is 19:30 in Bucharest.
    beforeEach(() => { vi.useFakeTimers({ now: new Date('2026-12-23T17:30:00Z'), toFake: ['Date'] }) })
    afterEach(() => { vi.useRealTimers() })

    it('leads the email and its subject, on a night with no other news', async () => {
      evening([night()], [row()])
      const res = await call()
      expect(res.body.scarce).toBe(1)
      expect(sent[0].subject).toBe('“O SCRISOARE PIERDUTA”: only 6 seats left')
      expect(sent[0].text).toMatch(/^Hi Gabe,\n\nYou planned this, and it’s nearly sold out\n/)
      expect(sent[0].text).toMatch(/Wed 14 January 2099, 19:00 \(in \d+ months\)\n {2}Teatrul ACT\n {2}only 6 seats left/)
      expect(sent[0].html).toContain('https://x.ro/a')
    })

    it('is said once, and again only if the plan moves to another scarce night', async () => {
      const events = [night(), night({ date: '2099-01-15' })]
      evening(events, [row()])
      await call()
      expect((await call()).body.reason).toBe('nothing-due')
      evening(events, [row({ start: '2099-01-15' })])
      expect((await call()).body.scarce).toBe(1)
    })

    it('is not used up by a dry run, a test, or an email that failed to go', async () => {
      evening([night()], [row()], { resendOk: false })
      expect((await call({ query: { dryRun: '1' } })).body.scarce).toBe(1)
      expect((await call()).statusCode).toBe(502)
      evening([night()], [row()])
      expect((await call({ query: { test: '1' }, headers: { 'x-notion-token': TOKEN } })).body.scarce).toBe(1)
      expect((await call()).body.scarce).toBe(1)
    })

    it.each([
      ['you are going', [night()], row({ going: true })],
      ['there are seats enough', [night({ seatsLeft: 11 })], row()],
      ['the venue gives no count', [night({ seatsLeft: null })], row()],
      ['it is the other sitting that is scarce', [night(), night({ time: '16:00', seatsLeft: 60 })], row({ start: '2099-01-14T16:00:00+02:00' })],
      ['it is planned for another night', [night()], row({ start: '2099-01-20' })],
      ['it is another theatre’s', [night()], row({ place: 'Teatrul Odeon, București' })],
    ])('stays quiet when %s', async (_, events, plan) => {
      evening(events, [plan])
      expect((await call()).body.reason).toBe('nothing-due')
    })

    it('a plan with no time gets the sitting with fewest seats', async () => {
      evening([night({ seatsLeft: 9 }), night({ time: '16:00', seatsLeft: 1 })], [row({ start: '2099-01-14' })])
      await call()
      expect(sent[0].subject).toMatch(/only 1 seat left/)
    })

    it('goes by the theatre a touring company is in', async () => {
      evening([night({ venue: 'Teatrul Stela Popescu', place: { name: 'Teatrul Metropolis' } })], [row({ place: 'Teatrul Metropolis, Str. Mihai Eminescu 89, București' })])
      expect((await call()).body.scarce).toBe(1)
    })
  })
})
