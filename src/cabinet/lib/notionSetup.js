// One Notion token for every app, set from the Cabinet's "All my apps" page.
//
// As with light and dark (appThemes.js), nothing is read from a shared place: each app keeps its
// token and databases where it always did, and this writes them there. An app follows the Cabinet
// while its token is the shared one. Changed in its own Settings, it is on its own, and nothing
// here touches it again unless it is ticked.
//
// Which database is which app's is kept on a page in the owner's Notion, "Cabinet setup", so a new
// phone needs only the token. The page holds links, never a token or a key.
//
// Two rules keep a change waiting offline from reaching the wrong place: an app's token is only
// replaced once the new one has opened that app's own databases, and a database an app already has
// on this device is only replaced when the token can't open it, another is known, nothing here waits
// to be sent to it, and the owner ticks it.
import { notionProxy } from '../../shared/notionClient'
import { parseNotionId } from '../../shared/notionId'
import { saveSharedNotionToken, sharedNotionToken } from '../../shared/notionShared'
import { copySettingsKey } from '../../shared/notionCopy'
import { createRequestQueue } from '../../shared/requestQueue'
import { readJson, readSessionJson, removeJson, writeJson, writeSessionJson } from '../../shared/storage'

export const SETUP_TITLE = 'Cabinet setup'
const SETUP_PAGE = 'notion:setup-page'
// Apps that would have been ticked but for a database the token couldn't open: ticked once it can.
const WAITING = 'notion:waiting'
const waitingNow = () => { const ids = readJson(WAITING, []); return Array.isArray(ids) ? ids : [] }

const raw = (key) => { try { return localStorage.getItem(key) || '' } catch { return '' } }
// Throws when the browser won't store it, so an app half written is reported rather than called done.
const setRaw = (key, value) => localStorage.setItem(key, value)
const must = (ok) => { if (!ok) throw new Error('not stored') }

/** Token and links each under a key of their own: bare words, or JSON strings. */
const separate = (token, keys, { json = false } = {}) => {
  const get = json ? (k) => String(readJson(k, '') || '') : raw
  const set = json ? (k, v) => must(writeJson(k, v)) : setRaw
  return {
    read: () => ({ token: get(token), ids: Object.fromEntries(Object.entries(keys).map(([k, at]) => [k, get(at)])) }),
    write: ({ token: t, ids = {} }) => {
      for (const [k, id] of Object.entries(ids)) set(keys[k], id)
      set(token, t)
    },
  }
}

/** Token and links as fields of the app's settings. */
const inside = (key, token, fields) => ({
  read: () => {
    const s = readJson(key, null) ?? {}
    return { token: s[token] || '', ids: Object.fromEntries(Object.entries(fields).map(([k, f]) => [k, s[f] || ''])) }
  },
  write: ({ token: t, ids = {} }) => must(writeJson(key, {
    ...(readJson(key, null) ?? {}),
    ...Object.fromEntries(Object.entries(ids).map(([k, id]) => [fields[k], id])),
    [token]: t,
  })),
})

/** InFlow also has to be told to use Notion, and a first start has to stay one: a half-filled store reads as an old user's. */
const inFlow = {
  ...inside('inflow:settings', 'notionToken', { income: 'incomeDbId' }),
  write: async ({ token, ids = {} }) => {
    const { loadSettings, saveSettings } = await import('../../inflow/store/settings.ts')
    const s = loadSettings()
    must(saveSettings({
      ...s, notionToken: token, ...(ids.income ? { incomeDbId: ids.income } : {}),
      ...(!token ? { mode: 'device' } : s.notionToken ? {} : { mode: 'notion', workspace: 'mine', demoSeeded: true }),
    }))
  },
}

const WIW = 'whereItWent_config'
const wiwFields = { categories: 'categoriesDb', accounts: 'accountsDb', transactions: 'transactionsDb', subscriptions: 'subscriptionsDb', trips: 'tripsDb', templates: 'templatesDb' }
/** WhereItWent may have been told to forget its connection with the tab: it is then in the session only. */
const whereItWent = {
  read: () => {
    const s = readJson(WIW, null) ?? readSessionJson(WIW, {})
    return { token: s.demoMode ? '' : s.token || '', ids: Object.fromEntries(Object.entries(wiwFields).map(([k, f]) => [k, s[f] || ''])) }
  },
  queued: () => ['whereItWent_outbox', 'whereItWent_outbox_failed'].some((k) => readJson(k, []).length > 0),
  write: ({ token, ids = {} }) => {
    const kept = readJson(WIW, null)
    const session = kept ? null : readSessionJson(WIW, null)
    const before = kept ?? session ?? {}
    // Its queue isn't kept by database, so it doesn't leave one with changes still to send.
    if (!token && readJson('whereItWent_outbox', []).length) throw new Error('waiting')
    const next = { ...before, ...Object.fromEntries(Object.entries(ids).map(([k, id]) => [wiwFields[k], id])), token, demoMode: !token }
    // Leaving the samples, or another ledger: the last one seen is not this one's.
    const moved = Object.entries(ids).some(([k, id]) => before[wiwFields[k]] && before[wiwFields[k]] !== id)
    if (moved) removeJson('whereItWent_outbox_idmap')
    if (token && (moved || before.demoMode || !before.token)) removeJson('whereItWent_snapshot')
    must(session ? writeSessionJson(WIW, next) : writeJson(WIW, next))
  },
}

/** Changes kept apart by database, under this prefix. One that can't be read counts as waiting. */
const queuedUnder = (prefix) => () => Object.keys(localStorage).some((k) => {
  if (!k.startsWith(prefix)) return false
  const ops = readJson(k, null)
  return !Array.isArray(ops) || ops.length > 0
})

const db = (key, label, more) => ({ key, label, ...more })
const optional = { optional: true }
/** An app that works from the device and keeps its copy on a page (src/shared/notionCopy.ts). It asks before writing over another device's, so it can be ticked for you. */
const copied = (id, title) => ({ id, title, links: [db('page', `${title} page`, { page: true })], ...inside(copySettingsKey(id), 'token', { page: 'page' }) })
const FINDINGS = '41c42bc4dfb543f49051810b3c5880fe'

/**
 * Every app with a Notion connection. `builtIn` is the database an app falls back to when none is
 * set. `queued`: does it have changes here not sent yet? An app that keeps such a queue says so.
 * `data`: it keeps a journey on the device and writes it to Notion, so it is never ticked for you.
 * notionSetup.test.js holds this to the registry and to each app's own code.
 */
export const CONNECTIONS = [
  { id: 'click-deck', title: 'Click Deck', links: [db('games', 'Games'), db('studios', 'Followed Studios', optional)], ...separate('cd_notion_token', { games: 'cd_notion_db', studios: 'cd_studios_db_id' }) },
  { id: 'daily-stoic', title: 'Daily Stoic', links: [db('reflections', 'Reflections'), db('page', 'Daily Stoic page', { optional: true, page: true, fill: true })], ...separate('daily-stoic:notion-token', { reflections: 'daily-stoic:notion-db', page: 'daily-stoic:copy-page' }), data: 'Its journal is on this device until it is connected.' },
  { id: 'end-credits', title: 'End Credits', links: [db('page', 'End Credits page', { page: true })], ...inside('end-credits:settings', 'notionToken', { page: 'notionPage' }), queued: async () => (await import('../../end-credits/store/backup.ts')).unsentHere() },
  { id: 'fit-check', title: 'Fit Check', links: [db('garments', 'Garments'), db('wardrobes', 'Wardrobes', optional), db('outfits', 'Outfits', optional)], ...inside('fitCheck_config', 'notionToken', { garments: 'garmentsDbId', wardrobes: 'wardrobesDbId', outfits: 'outfitsDbId' }) },
  { id: 'inflow', title: 'InFlow', links: [db('income', 'Income')], ...inFlow, data: 'It would show what is in Notion instead of what is on this device.' },
  { id: 'journal', title: 'Journal of Delights', links: [db('journal', 'Journal', { builtIn: 'cf04e03098294448a206d9a4e66f7187' })], ...separate('jod_token', { journal: 'jod_database' }), queued: queuedUnder('jod_outbox:') },
  { id: 'loom', title: 'Loom', links: [db('threads', 'Threads', { builtIn: '0798789cc792422b9cac6206bee0ff1d' }), db('settings', 'Settings page', { optional: true, page: true })], ...separate('loom_token', { threads: 'loom_database', settings: 'loom_config_page' }), queued: queuedUnder('loom_outbox:') },
  copied('law-of-the-day', 'Law of the Day'),
  copied('lexi5', 'Lexi5'),
  // It joins what is here with what is there, so it can be ticked for you.
  { id: 'liner-notes', title: 'Liner Notes', links: [db('page', 'Liner Notes page', { page: true })], ...inside('liner-notes:settings', 'notionToken', { page: 'notionPage' }), queued: async () => (await import('../../liner-notes/store/backup.ts')).unsentHere() },
  { id: 'long-listen', title: 'The Long Listen', links: [db('notebook', 'Notebook page', { page: true })], ...inside('long-listen:settings', 'notionToken', { notebook: 'notionPage' }), data: 'On a new device, connect it, then open it: its Settings offer to restore each room’s copy from Notion. Until then it writes nothing there.' },
  { id: 'marginalia', title: 'Marginalia', links: [db('page', 'Marginalia page', { page: true })], ...inside('marginalia:settings', 'notionToken', { page: 'notionPage' }), queued: async () => (await import('../../marginalia/store/backup.ts')).unsentHere() },
  { id: 'marquee', title: 'Marquee', links: [db('venues', 'Watched Venues', { builtIn: '7c2ed57e41b74660868f014e9965ff19' }), db('findings', 'Findings', { builtIn: FINDINGS })], ...separate('marquee_token', { venues: 'marquee_venues_db', findings: 'marquee_findings_db' }, { json: true }) },
  copied('mat-days', 'Mat Days'),
  { id: 'radar-b', title: 'Radar-B', links: [db('radar', 'Radar', { builtIn: 'fbe904166c9e40fcbf723417e15a17bf' }), db('findings', 'Findings', { builtIn: FINDINGS }), db('suggested', 'Suggested events page', { optional: true, page: true, builtIn: '377d3e6d60db81a688e1c81e0604a9a0' })], ...separate('radarb_token', { radar: 'radarb_radar_db', findings: 'radarb_findings_db', suggested: 'radarb_suggested_page' }, { json: true }) },
  { id: 'silva', title: 'Silva', links: [db('things', 'Things', { builtIn: 'cf9d0865e4254928ae8ba7896e31dac1' }), db('sources', 'Sources', { builtIn: '9b78aa55b2164565b9242bc68b2b083b' }), db('loci', 'Loci', { builtIn: '8483aa21cf084203b32d8cc2ab8a87f3' }), db('paths', 'Paths', { builtIn: '4cda34538ca0407baa70f08410b4b79b' })], ...inside('silva_config', 'notionToken', { things: 'thingsDb', sources: 'sourcesDb', loci: 'lociDb', paths: 'pathsDb' }), queued: async () => (await (await import('../../silva/lib/outbox.ts')).queuedCaptures()).length > 0 },
  { id: 'sol-odyssey', title: 'Sol Odyssey', links: [db('odysseys', 'Odysseys'), db('checkins', 'Check-ins'), db('reflections', 'Weekly Reflections')], ...inside('sol-odyssey:settings', 'token', { odysseys: 'dsOdysseys', checkins: 'dsCheckins', reflections: 'dsReflections' }), queued: async () => (await (await import('../../sol-odyssey/lib/queue.ts')).queueSize()) > 0 },
  { id: 'wanderlist', title: 'Wanderlist', links: [db('findings', 'Findings', { builtIn: FINDINGS })], ...separate('wanderlist_token', { findings: 'wanderlist_database' }), queued: queuedUnder('wanderlist_outbox') },
  { id: 'where-it-went', title: 'WhereItWent', links: [db('categories', 'Categories'), db('accounts', 'Accounts'), db('transactions', 'Transactions'), db('subscriptions', 'Subscriptions', optional), db('trips', 'Trips', optional), db('templates', 'Quick Templates', optional)], ...whereItWent },
]

/** Each app now: on the shared token, on one of its own, or on none. */
export function connectionsNow(apps = CONNECTIONS, shared = sharedNotionToken()) {
  return apps.map((app) => {
    const { token } = app.read()
    return { app, state: !token ? 'none' : token === shared ? 'shared' : 'own' }
  })
}

// ── Notion ──────────────────────────────────────────────────────────────────
// Paced as the relay asks: a first look opens about two dozen databases.
export const paced = (call = notionProxy) => {
  const queue = createRequestQueue()
  return (token, path, method, body) => queue(() => call(token, path, method, body))
}
const textOf = (rich) => (Array.isArray(rich) ? rich.map((t) => t?.plain_text ?? t?.text?.content ?? '').join('') : '')
const titleOf = (page) => textOf(Object.values(page?.properties ?? {}).find((p) => p?.type === 'title' || p?.title)?.title)
const refused = (e) => e?.status === 401
const absent = (e) => e?.status === 400 || e?.status === 403 || e?.status === 404

function readLinks(text) {
  try {
    const { apps } = JSON.parse(text)
    const out = {}
    for (const app of CONNECTIONS) {
      for (const { key } of app.links) {
        const id = parseNotionId(apps?.[app.id]?.[key])
        if (id) (out[app.id] ??= {})[key] = id
      }
    }
    return apps && typeof apps === 'object' ? out : null
  } catch { return null }
}

async function openSetup(call, token, id) {
  const { results = [] } = await call(token, `blocks/${id}/children?page_size=100`, 'GET')
  for (const b of results) {
    const links = b.type === 'code' ? readLinks(textOf(b.code?.rich_text)) : null
    if (links) return { id, block: b.id, links }
  }
  return null
}

/** The setup page, found by its title. Two of them is a question for the owner, not a guess. */
async function findSetup(call, token) {
  const known = parseNotionId(readJson(SETUP_PAGE, ''))
  if (known) {
    try {
      const page = await openSetup(call, token, known)
      if (page) return page
    } catch (e) { if (!absent(e)) throw e }
  }
  const { results = [] } = await call(token, 'search', 'POST', { query: SETUP_TITLE, filter: { property: 'object', value: 'page' }, page_size: 50 })
  return onlyOne(call, token, results.filter((r) => titleOf(r).trim() === SETUP_TITLE && !r.archived && !r.in_trash))
}

/** Beside the databases, for when Notion's search doesn't know the page yet: without this a second one would be made. */
async function findBeside(call, token, parents) {
  const pages = []
  for (const parent of parents) {
    let cursor = ''
    do {
      const r = await call(token, `blocks/${parent}/children?page_size=100${cursor ? `&start_cursor=${cursor}` : ''}`, 'GET')
      pages.push(...(r.results ?? []).filter((b) => b.type === 'child_page' && b.child_page?.title?.trim() === SETUP_TITLE))
      cursor = r.has_more ? r.next_cursor : ''
    } while (cursor)
  }
  return onlyOne(call, token, pages)
}

async function onlyOne(call, token, candidates) {
  const pages = []
  for (const p of candidates) {
    const page = await openSetup(call, token, parseNotionId(p.id))
    if (page) pages.push(page)
  }
  if (pages.length > 1) throw new Error(`There are ${pages.length} pages called “${SETUP_TITLE}” in your Notion. Keep one, then try again.`)
  if (pages[0]) writeJson(SETUP_PAGE, pages[0].id)
  return pages[0] ?? null
}

/** Write down which databases the apps use, beside the databases themselves. Returns false when there is nowhere to. */
export async function keepSetup(call, token, found, parent) {
  const links = structuredClone(found?.links ?? {})
  for (const app of CONNECTIONS) {
    const now = app.read()
    if (now.token !== token) continue
    for (const l of app.links) {
      const id = parseNotionId(now.ids[l.key]) || l.builtIn
      if (id) (links[app.id] ??= {})[l.key] = id
    }
  }
  const text = JSON.stringify({ apps: links }, null, 1)
  // Notion takes 2000 characters in one piece of text.
  const code = { language: 'json', rich_text: (text.match(/[\s\S]{1,1900}/g) ?? []).map((content) => ({ type: 'text', text: { content } })) }
  if (found) {
    await call(token, `blocks/${found.block}`, 'PATCH', { code })
    return true
  }
  if (!parent) return false
  const say = 'Which database each app uses. The Cabinet reads this on a new device and writes it when you connect the apps there. It holds links only: never put a token or a key here.'
  const page = await call(token, 'pages', 'POST', {
    parent: { page_id: parent },
    properties: { title: { title: [{ type: 'text', text: { content: SETUP_TITLE } }] } },
    children: [
      { object: 'block', type: 'paragraph', paragraph: { rich_text: [{ type: 'text', text: { content: say } }] } },
      { object: 'block', type: 'code', code },
    ],
  })
  writeJson(SETUP_PAGE, parseNotionId(page.id))
  return true
}

/**
 * What a token can open, app by app, before anything is changed. Throws when Notion refuses the
 * token or can't be reached: neither says anything about the apps. `step` hears each app's name.
 */
export async function lookAround(token, { call = paced(), apps = CONNECTIONS, step = () => {} } = {}) {
  try {
    await call(token, 'users/me', 'GET')
  } catch (e) {
    throw refused(e) ? new Error('Notion doesn’t accept this token. Check that it was copied whole.') : e
  }
  const before = sharedNotionToken()
  const seen = new Map()
  const parents = new Map()
  const opens = (id, page) => {
    if (!seen.has(id)) {
      seen.set(id, call(token, `${page ? 'pages' : 'databases'}/${id}`, 'GET').then((r) => {
        const parent = parseNotionId(r?.parent?.page_id)
        if (parent && !page) parents.set(parent, (parents.get(parent) ?? 0) + 1)
        return true
      }, (e) => { if (absent(e)) return false; throw e }))
    }
    return seen.get(id)
  }
  const waited = waitingNow()
  /**
   * An app whose saved link won't open, when the setup page names others: those, if every one of them opens. All of them or none, since an app's databases point into each other.
   */
  const others = async (app, now, setup) => {
    if (!setup?.links[app.id]) return null
    const ids = {}
    const labels = []
    for (const l of app.links) {
      const here = parseNotionId(now.ids[l.key])
      const id = setup.links[app.id][l.key] || l.builtIn
      if (!id) { if (here || !l.optional) return null; continue }
      if (!(await opens(id, l.page))) { if (here || !l.optional) return null; continue }
      if (here && here !== id) labels.push(l.label)
      if (here !== id && (here || id !== l.builtIn)) ids[l.key] = id
    }
    return labels.length ? { ids, labels } : null
  }
  const survey = async (setup) => {
    const found = []
    for (const app of apps) {
      step(app.title)
      const now = app.read()
      const state = !now.token ? 'none' : now.token === before ? 'shared' : 'own'
      const ids = {}
      const closed = []
      const unset = []
      for (const l of app.links) {
        const here = parseNotionId(now.ids[l.key])
        // An app that is connected and names no database is on its built-in one, whatever the page says.
        // `fill`: a link the app gained later, and doesn't have yet: the page's.
        const id = here || (now.token && !l.fill ? l.builtIn : setup?.links[app.id]?.[l.key] || l.builtIn)
        if (!id) { if (!l.optional) unset.push(l.label); continue }
        // Something optional the app is using now still has to open, or moving it would take that away.
        if (!(await opens(id, l.page))) { closed.push({ label: l.label, optional: !!l.optional && !(here && now.token) }); continue }
        if (!here && id !== l.builtIn) ids[l.key] = id
      }
      let ok = !unset.length && closed.every((c) => c.optional)
      // `old`: the links here are not the ones on the setup page. 'offer' can be ticked, 'queued' has changes to send
      // first, and 'own' is an app with a journey on the device, whose link is changed in its own Settings.
      const known = !ok && closed.length ? await others(app, now, setup) : null
      let old = null
      if (known) {
        old = { labels: known.labels, how: app.data ? 'own' : (await unsent(app)) ? 'queued' : 'offer' }
        if (old.how === 'offer') { ok = true; Object.assign(ids, known.ids) }
      }
      // Ticked for you: what follows the Cabinet already, what has nothing yet, and, the first time, the apps being moved over.
      // And what only waited for access the last time.
      const wanted = state === 'shared' || (state === 'none' ? !app.data : !before) || waited.includes(app.id)
      found.push({ app, state, ids, closed: closed.map((c) => c.label), unset, ok, old, chosen: ok && !old && wanted, waiting: wanted && (!ok || !!old) && closed.some((c) => !c.optional) })
    }
    return found
  }
  let setup = await findSetup(call, token)
  let found = await survey(setup)
  let near = [...parents].sort((a, b) => b[1] - a[1]).map(([id]) => id)
  // One page per app, its databases inside (the owner's App Databases): the setup page is with those pages, not in one of them.
  if (!setup && near.length > 1) {
    const above = new Map()
    for (const id of near) {
      const up = parseNotionId((await call(token, `pages/${id}`, 'GET').catch((e) => { if (absent(e)) return null; throw e }))?.parent?.page_id)
      if (up) above.set(up, (above.get(up) ?? 0) + 1)
    }
    const shared = [...above].filter(([, n]) => n > 1).sort((a, b) => b[1] - a[1]).map(([id]) => id)
    near = [...new Set([...shared, ...near])]
  }
  if (!setup && near.length) {
    setup = await findBeside(call, token, near)
    if (setup) found = await survey(setup)
  }
  // One that opens now stays on the list until it is connected or left out: a cancelled check decides nothing.
  writeJson(WAITING, found.filter((a) => a.waiting || (a.ok && !a.old && waited.includes(a.app.id))).map((a) => a.app.id))
  return { token, setup, parent: near[0] ?? null, apps: found }
}

/** Changes on this device that would be left behind with the database they were for. Not known counts as yes. */
const unsent = async (app) => { try { return !!(await app.queued?.()) } catch { return true } }

/** Put the token in the chosen apps, then write the list down in Notion. An app left out keeps what it has. */
export async function connectApps(look, chosen, call = paced()) {
  if (!saveSharedNotionToken(look.token)) throw new Error('This browser wouldn’t store the token, so nothing was changed.')
  const done = []
  const failed = []
  for (const { app, ids, ok, old } of look.apps) {
    if (!ok || !chosen.includes(app.id)) continue
    // Asked again: the app may have been used in another tab since the look.
    if (old && await unsent(app)) { failed.push(app.title); continue }
    try { await app.write({ token: look.token, ids }); done.push(app.title) } catch { failed.push(app.title) }
  }
  writeJson(WAITING, look.apps.filter((a) => (a.waiting && !done.includes(a.app.title)) || failed.includes(a.app.title)).map((a) => a.app.id))
  let listed = false
  try { listed = await keepSetup(call, look.token, look.setup, look.parent) } catch { /* said on screen: the apps are connected all the same */ }
  return { done, failed, listed }
}

/** Forget the token here and in the apps that use it. Their databases stay noted, and Notion is not touched. */
export async function disconnectApps(apps = CONNECTIONS) {
  const shared = sharedNotionToken()
  const failed = []
  for (const { app, state } of connectionsNow(apps, shared)) {
    if (state !== 'shared') continue
    try { await app.write({ token: '' }) } catch { failed.push(app.title) }
  }
  if (!failed.length) { saveSharedNotionToken(''); removeJson(WAITING) }
  return failed
}
