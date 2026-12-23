// @vitest-environment happy-dom
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { APPS } from '../../apps-registry.js'
import { loadConfig as loadFit } from '../../fit-check/lib/config'
import { SETTINGS_KEY, loadSettings as loadInFlow, notionReady } from '../../inflow/store/settings'
import { loadSettings as loadListen } from '../../long-listen/app/settings'
import { saveSharedNotionToken, sharedNotionToken } from '../../shared/notionShared'
import { loadSilvaConfig } from '../../silva/lib/settingsConfig'
import * as silva from '../../silva/lib/store'
import { loadSettings as loadSol } from '../../sol-odyssey/lib/settings'
import { readFileSync, globSync } from 'node:fs'
import { CONNECTIONS, SETUP_TITLE, connectApps, connectionsNow, disconnectApps, lookAround } from './notionSetup'

const hex = (n) => n.toString(16).padStart(32, '0')
const HOME = hex(0xa11)
const PAGE = hex(0x5e7)
const app = (id) => CONNECTIONS.find((a) => a.id === id)
const err = (status) => Object.assign(new Error(`Notion ${status}`), { status })

/** A Notion where `token` opens everything but `closed`, with the setup page if it has `links`. */
function notion({ token = 'ntn_all', closed = [], links = null, inSearch = true, offline = false, inPages = false } = {}) {
  const calls = []
  let page = links && { text: JSON.stringify({ apps: links }) }
  const call = vi.fn(async (t, path, method, body) => {
    calls.push(`${method} ${path}`)
    if (offline) throw new Error('Notion could not be reached')
    if (t !== token) throw err(401)
    if (path === 'users/me') return {}
    if (path === 'search') return { results: page && inSearch ? [{ id: PAGE, properties: { title: { type: 'title', title: [{ plain_text: SETUP_TITLE }] } } }] : [] }
    if (path.startsWith(`blocks/${PAGE}/children`)) return { results: [{ id: 'code', type: 'code', code: { rich_text: [{ plain_text: page.text }] } }] }
    if (path.startsWith(`blocks/${HOME}/children`)) return { results: page ? [{ id: PAGE, type: 'child_page', child_page: { title: SETUP_TITLE } }] : [] }
    if (path === 'blocks/code' || path === 'pages') {
      const code = path === 'pages' ? body.children[1].code : body.code
      page = { text: code.rich_text.map((r) => r.text.content).join(''), parent: body.parent?.page_id }
      return { id: PAGE }
    }
    const id = path.split('/')[1]
    if (closed.includes(id)) throw err(404)
    // One page per app under HOME, its databases inside: the page of database 0x1010 is 0xf01.
    if (path.startsWith('blocks/')) return { results: [] }
    if (inPages && path.startsWith('databases/')) return { id, parent: { page_id: hex(0xf00 + ((parseInt(id.slice(-8), 16) >> 4) & 0xff)) } }
    return { id, parent: { page_id: HOME } }
  })
  return { call, calls, written: () => page && JSON.parse(page.text).apps, page: () => page }
}
const everyLink = Object.fromEntries(CONNECTIONS.map((a, i) => [a.id, Object.fromEntries(a.links.map((l, j) => [l.key, hex(0x1000 + i * 16 + j)]))]))
const by = (look, id) => look.apps.find((a) => a.app.id === id)
const ticked = (look) => look.apps.filter((a) => a.chosen).map((a) => a.app.id)
/** Connect everything the look found, ticked or not. */
const all = (look, call) => connectApps(look, look.apps.map((a) => a.app.id), call)

beforeEach(() => { localStorage.clear(); sessionStorage.clear() })

describe('every app with a Notion connection', () => {
  it('is here, by its own name', () => {
    const uses = APPS.filter((a) => a.joins?.data.includes('notion'))
    expect(CONNECTIONS.map((c) => c.id).sort()).toEqual(uses.map((a) => a.src).sort())
    for (const c of CONNECTIONS) expect(c.title).toBe(uses.find((a) => a.src === c.id).title)
  })

  it('is written where that app reads it', async () => {
    const n = notion({ links: everyLink })
    await all(await lookAround('ntn_all', { call: n.call }), n.call)
    expect(loadFit()).toMatchObject({ notionToken: 'ntn_all', garmentsDbId: everyLink['fit-check'].garments })
    expect(notionReady(loadInFlow())).toBe(true)
    expect(loadListen()).toMatchObject({ notionToken: 'ntn_all', notionPage: everyLink['long-listen'].notebook })
    expect(loadSol()).toMatchObject({ token: 'ntn_all', dsCheckins: everyLink['sol-odyssey'].checkins })
    expect(loadSilvaConfig()).toMatchObject({ notionToken: 'ntn_all', pathsDb: everyLink.silva.paths })
    expect(JSON.parse(localStorage.getItem('whereItWent_config'))).toMatchObject({ token: 'ntn_all', demoMode: false, tripsDb: everyLink['where-it-went'].trips })
    // The rest read a key of their own: named in their code, so a renamed one fails here.
    const keys = { 'click-deck': ['cd_notion_token', 'cd_notion_db', 'cd_studios_db_id'], 'daily-stoic': ['daily-stoic:notion-token', 'daily-stoic:notion-db'], journal: ['jod_token', 'jod_database'], loom: ['loom_token', 'loom_database', 'loom_config_page'], marquee: ['marquee_token', 'marquee_venues_db', 'marquee_findings_db'], 'radar-b': ['radarb_token', 'radarb_radar_db', 'radarb_findings_db', 'radarb_suggested_page'], wanderlist: ['wanderlist_token', 'wanderlist_database'] }
    for (const [src, names] of Object.entries(keys)) {
      const code = globSync(`src/${src}/**/*.{js,jsx,ts,tsx}`).filter((f) => !f.includes('.test.')).map((f) => readFileSync(f, 'utf8')).join('\n')
      for (const k of names) { expect(localStorage.getItem(k), k).toBeTruthy(); expect(code, k).toContain(`'${k}'`) }
    }
  })

  it('has the same built-in databases as the app itself', () => {
    const bare = (s) => s.replaceAll('-', '')
    const silvas = Object.fromEntries(app('silva').links.map((l) => [l.key, l.builtIn]))
    expect(silvas).toEqual({ things: bare(silva.DEFAULT_THINGS_DATABASE_ID), sources: bare(silva.DEFAULT_SOURCES_DATABASE_ID), loci: bare(silva.DEFAULT_LOCI_DATABASE_ID), paths: bare(silva.DEFAULT_PATHS_DATABASE_ID) })
    for (const c of CONNECTIONS.filter((x) => x.links.some((l) => l.builtIn))) {
      const code = bare(globSync(`src/{${c.id},shared}/**/*.{js,jsx,ts,tsx}`).filter((f) => !f.includes('.test.')).map((f) => readFileSync(f, 'utf8')).join('\n'))
      for (const l of c.links) if (l.builtIn) expect(code, `${c.title}: ${l.label}`).toContain(l.builtIn)
    }
  })
})

describe('a new device', () => {
  it('needs only the token: the databases come from the page in Notion', async () => {
    const n = notion({ links: everyLink })
    const look = await lookAround('ntn_all', { call: n.call })
    expect(localStorage.getItem('jod_token')).toBeNull()
    // The ones that keep a journey here wait to be asked for.
    expect(look.apps.filter((a) => !a.chosen).map((a) => a.app.id)).toEqual(['daily-stoic', 'inflow', 'long-listen'])
    const { done, failed, listed } = await connectApps(look, ticked(look), n.call)
    expect([done.length, failed, listed]).toEqual([13, [], true])
    expect(sharedNotionToken()).toBe('ntn_all')
    expect(localStorage.getItem('cd_notion_db')).toBe(everyLink['click-deck'].games)
    expect(n.written()).toEqual(everyLink)
  })

  it('gives the apps that copy themselves to Notion their page, and Daily Stoic one when it is connected already', async () => {
    localStorage.setItem('daily-stoic:notion-token', 'ntn_all')
    localStorage.setItem('daily-stoic:notion-db', everyLink['daily-stoic'].reflections)
    const n = notion({ links: everyLink })
    const look = await lookAround('ntn_all', { call: n.call })
    await connectApps(look, [...ticked(look), 'daily-stoic'], n.call)
    expect(JSON.parse(localStorage.getItem('notion-copy:lexi5'))).toEqual({ token: 'ntn_all', page: everyLink.lexi5.page })
    expect(localStorage.getItem('daily-stoic:copy-page')).toBe(everyLink['daily-stoic'].page)
  })

  it('finds the page beside the databases when Notion’s search doesn’t know it yet', async () => {
    const n = notion({ links: everyLink, inSearch: false })
    const look = await lookAround('ntn_all', { call: n.call })
    expect(look.setup).toBeTruthy()
    expect(by(look, 'sol-odyssey').ok).toBe(true)
  })

  it('finds the page, or makes it, over the apps’ own pages when each has its databases inside', async () => {
    const n = notion({ links: everyLink, inSearch: false, inPages: true })
    const look = await lookAround('ntn_all', { call: n.call })
    expect(look.setup).toBeTruthy()
    expect(by(look, 'sol-odyssey').ok).toBe(true)
    localStorage.clear()
    const fresh = notion({ inPages: true })
    await connectApps(await lookAround('ntn_all', { call: fresh.call }), ['wanderlist'], fresh.call)
    expect(fresh.page().parent).toBe(HOME)
  })

  it('without the page, asks for the links it can’t know, and then writes the page', async () => {
    const n = notion()
    const look = await lookAround('ntn_all', { call: n.call })
    expect(by(look, 'sol-odyssey')).toMatchObject({ ok: false, unset: ['Odysseys', 'Check-ins', 'Weekly Reflections'] })
    expect(by(look, 'wanderlist').ok).toBe(true)
    expect((await connectApps(look, ticked(look), n.call)).listed).toBe(true)
    expect(n.page().parent).toBe(HOME)
    expect(Object.keys(n.written()).sort()).toEqual(['journal', 'loom', 'marquee', 'radar-b', 'silva', 'wanderlist'])
    expect(JSON.stringify(n.page())).not.toContain('ntn_')
  })
})

describe('moving apps from tokens of their own', () => {
  beforeEach(() => {
    localStorage.setItem('jod_token', 'ntn_journal')
    localStorage.setItem('jod_database', hex(0xd1))
    localStorage.setItem('wanderlist_token', 'ntn_wander')
  })

  it('changes the token and never the database, whatever the page says', async () => {
    const n = notion({ links: everyLink })
    const look = await lookAround('ntn_all', { call: n.call })
    expect(by(look, 'journal')).toMatchObject({ state: 'own', chosen: true, ids: {} })
    await connectApps(look, ['journal', 'wanderlist'], n.call)
    expect(localStorage.getItem('jod_token')).toBe('ntn_all')
    expect(localStorage.getItem('jod_database')).toBe(hex(0xd1))
    // On its built-in database, and left there.
    expect(localStorage.getItem('wanderlist_database')).toBeNull()
    expect(n.written().journal).toEqual({ journal: hex(0xd1) })
    expect(n.written().loom).toEqual(everyLink.loom)
  })

  it('leaves an app the token can’t open as it was', async () => {
    const n = notion({ closed: [hex(0xd1)] })
    const look = await lookAround('ntn_all', { call: n.call })
    expect(by(look, 'journal')).toMatchObject({ ok: false, chosen: false, closed: ['Journal'] })
    await all(look, n.call)
    expect(localStorage.getItem('jod_token')).toBe('ntn_journal')
  })

  it('won’t take away something optional the app is using', async () => {
    localStorage.setItem('radarb_token', '"ntn_radar"')
    const n = notion({ closed: [hex(0xe1)] })
    localStorage.setItem('radarb_suggested_page', JSON.stringify(hex(0xe1)))
    expect(by(await lookAround('ntn_all', { call: n.call }), 'radar-b').ok).toBe(false)
  })

  it('an app given another token afterwards is on its own, and isn’t ticked again', async () => {
    const n = notion({ links: everyLink })
    await all(await lookAround('ntn_all', { call: n.call }), n.call)
    localStorage.setItem('jod_token', 'ntn_someone')
    expect(connectionsNow().find((a) => a.app.id === 'journal').state).toBe('own')
    expect(by(await lookAround('ntn_all', { call: n.call }), 'journal').chosen).toBe(false)
    const newer = notion({ token: 'ntn_new', links: everyLink })
    const look = await lookAround('ntn_new', { call: newer.call })
    await connectApps(look, ticked(look), newer.call)
    expect([localStorage.getItem('jod_token'), localStorage.getItem('loom_token')]).toEqual(['ntn_someone', 'ntn_new'])
    await disconnectApps()
    expect([localStorage.getItem('jod_token'), localStorage.getItem('loom_token'), sharedNotionToken()]).toEqual(['ntn_someone', '', ''])
    expect(loadInFlow()).toMatchObject({ notionToken: '', mode: 'device' })
  })

  it('keeps everything else in an app’s settings', async () => {
    localStorage.setItem('fitCheck_config', JSON.stringify({ notionToken: 'ntn_fit', garmentsDbId: hex(1), wardrobesDbId: hex(2), outfitsDbId: hex(3), theme: 'dark' }))
    localStorage.setItem(SETTINGS_KEY, JSON.stringify({ notionToken: 'ntn_in', incomeDbId: hex(4), mode: 'device', monthlyTarget: 7 }))
    const n = notion()
    await all(await lookAround('ntn_all', { call: n.call }), n.call)
    expect(JSON.parse(localStorage.getItem('fitCheck_config'))).toMatchObject({ notionToken: 'ntn_all', garmentsDbId: hex(1), theme: 'dark' })
    expect(loadInFlow()).toMatchObject({ notionToken: 'ntn_all', mode: 'device', monthlyTarget: 7 })
  })
})

describe('an app waiting for access', () => {
  const shut = everyLink['radar-b'].radar
  const own = () => { localStorage.setItem('radarb_token', '"ntn_radar"'); localStorage.setItem('radarb_radar_db', JSON.stringify(shut)) }

  it('is ticked by itself once the token can open it, and only then', async () => {
    own()
    const before = notion({ links: everyLink, closed: [shut] })
    const look = await lookAround('ntn_all', { call: before.call })
    expect(by(look, 'radar-b')).toMatchObject({ ok: false, chosen: false, waiting: true })
    await connectApps(look, ticked(look), before.call)
    expect(ticked(await lookAround('ntn_all', { call: before.call }))).not.toContain('radar-b')
    const after = notion({ links: everyLink })
    // Looking and cancelling decides nothing: still ticked the next time.
    await lookAround('ntn_all', { call: after.call })
    const again = await lookAround('ntn_all', { call: after.call })
    expect(ticked(again)).toContain('radar-b')
    // Unticked by hand is an answer: it is left alone from then on.
    await connectApps(again, ticked(again).filter((id) => id !== 'radar-b'), after.call)
    expect(ticked(await lookAround('ntn_all', { call: after.call }))).not.toContain('radar-b')
  })

  it('is not one that holds data here, nor one left on its own token', async () => {
    saveSharedNotionToken('ntn_all')
    own()
    const n = notion({ links: everyLink, closed: [shut, everyLink['long-listen'].notebook] })
    const look = await lookAround('ntn_all', { call: n.call })
    expect(look.apps.filter((a) => a.waiting)).toEqual([])
  })
})

describe('when it can’t', () => {
  it('a refused token or no connection changes nothing', async () => {
    localStorage.setItem('jod_token', 'ntn_journal')
    await expect(lookAround('ntn_wrong', { call: notion().call })).rejects.toThrow('doesn’t accept this token')
    await expect(lookAround('ntn_all', { call: notion({ offline: true }).call })).rejects.toThrow('could not be reached')
    expect({ ...localStorage }).toEqual({ jod_token: 'ntn_journal' })
  })

  it('WhereItWent isn’t disconnected with changes still to send', async () => {
    saveSharedNotionToken('ntn_all')
    localStorage.setItem('whereItWent_config', JSON.stringify({ token: 'ntn_all' }))
    localStorage.setItem('whereItWent_outbox', '[{"id":1}]')
    expect(await disconnectApps()).toEqual(['WhereItWent'])
    expect(sharedNotionToken()).toBe('ntn_all')
    expect(app('where-it-went').read().token).toBe('ntn_all')
  })
})

describe('an older link saved on this device', () => {
  const OLD = hex(0x01d)
  const loom = everyLink.loom.threads
  beforeEach(() => { localStorage.setItem('loom_token', 'ntn_loom'); localStorage.setItem('loom_database', OLD) })
  const look = (n) => lookAround('ntn_all', { call: n.call })

  it('is offered the one from the setup page, and changed only when ticked', async () => {
    const n = notion({ links: everyLink, closed: [OLD] })
    const found = await look(n)
    expect(by(found, 'loom')).toMatchObject({ ok: true, chosen: false, old: { how: 'offer', labels: ['Threads'] } })
    await connectApps(found, ticked(found), n.call)
    expect([localStorage.getItem('loom_token'), localStorage.getItem('loom_database')]).toEqual(['ntn_loom', OLD])
    const again = await look(n)
    expect(by(again, 'loom').chosen).toBe(false)
    await connectApps(again, ['loom'], n.call)
    expect([localStorage.getItem('loom_token'), localStorage.getItem('loom_database')]).toEqual(['ntn_all', loom])
    expect(by(await look(n), 'loom')).toMatchObject({ ok: true, old: null, state: 'shared' })
  })

  it('is left alone while it opens, or when the other one doesn’t open either', async () => {
    expect(by(await look(notion({ links: everyLink })), 'loom')).toMatchObject({ ok: true, old: null, ids: {} })
    expect(by(await look(notion({ links: everyLink, closed: [OLD, loom] })), 'loom')).toMatchObject({ ok: false, old: null })
  })

  it('stays while there are changes to send, also ones made after the look', async () => {
    const n = notion({ links: everyLink, closed: [OLD] })
    const early = await look(n)
    localStorage.setItem(`loom_outbox:${OLD}`, '[{"op":"create"}]')
    expect((await connectApps(early, ['loom'], n.call)).failed).toEqual(['Loom'])
    expect(localStorage.getItem('loom_database')).toBe(OLD)
    expect(by(await look(n), 'loom')).toMatchObject({ ok: false, old: { how: 'queued' } })
  })

  it('moves all of an app’s databases or none, and forgets the ledger of the old ones', async () => {
    const wiw = everyLink['where-it-went']
    localStorage.setItem('whereItWent_config', JSON.stringify({ token: 'ntn_w', categoriesDb: hex(1), accountsDb: hex(2), transactionsDb: OLD }))
    localStorage.setItem('whereItWent_snapshot', '{"data":{}}')
    const shut = notion({ links: everyLink, closed: [OLD, wiw.accounts] })
    expect(by(await look(shut), 'where-it-went')).toMatchObject({ ok: false, old: null })
    const n = notion({ links: everyLink, closed: [OLD] })
    const found = await look(n)
    expect(by(found, 'where-it-went').ids).toEqual(wiw)
    await connectApps(found, ['where-it-went'], n.call)
    expect(JSON.parse(localStorage.getItem('whereItWent_config'))).toMatchObject({ token: 'ntn_all', categoriesDb: wiw.categories, accountsDb: wiw.accounts, transactionsDb: wiw.transactions })
    expect(localStorage.getItem('whereItWent_snapshot')).toBeNull()
  })

  it('is never offered to an app that keeps a journey here', async () => {
    localStorage.setItem('daily-stoic:notion-token', 'ntn_stoic')
    localStorage.setItem('daily-stoic:notion-db', OLD)
    expect(by(await look(notion({ links: everyLink, closed: [OLD] })), 'daily-stoic')).toMatchObject({ ok: false, old: { how: 'own' } })
  })

  it('every app with an offline queue says when it holds something', () => {
    for (const c of CONNECTIONS) {
      const code = globSync(`src/${c.id}/**/*.{js,jsx,ts,tsx}`).filter((f) => !f.includes('.test.')).map((f) => readFileSync(f, 'utf8')).join('\n')
      if (/_outbox|:outbox:|:queue'/.test(code)) expect(c.queued, c.title).toBeTypeOf('function')
    }
  })
})
