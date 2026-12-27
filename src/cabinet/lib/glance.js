// "At a glance" on All my apps: what each app keeps, where, and what it shares, as things are on this device.
// Every cell is read: `joins` in the registry, CONNECTIONS, PARTS, THEMED and the apps' own settings. Nothing
// in the table is written here, so a new app is in it by joining those. Three lines of `sharedNow` are by hand
// (coming events, the reminder email, the server): they are said nowhere else to read them from.
import { APPS } from '../../apps-registry.js'
import { claudeIsOn, ownClaudeKey, savedClaudeKey } from '../../shared/claudeKey'
import { sharedNotionToken } from '../../shared/notionShared'
import { THEMED } from './appThemes'
import { CONNECTIONS, connectionsNow } from './notionSetup'

import { COPIED, copies, inBackup, inflowIsHere } from './whereKept'

const list = (names) => new Intl.ListFormat('en-GB').format(names)
const byTitle = (a, b) => a.title.localeCompare(b.title)
const joined = (a) => a.joins && (a.joins.data.length || a.joins.claude || a.joins.theme || a.joins.reminders)

/** Databases that more than one app opens: the same one is built in to each. */
export const SHARED_DATABASES = (() => {
  const by = new Map()
  for (const { title, links } of CONNECTIONS) for (const l of links) {
    if (l.builtIn) by.set(l.builtIn, { label: l.label, apps: [...(by.get(l.builtIn)?.apps ?? []), title] })
  }
  return [...by.values()].filter((d) => d.apps.length > 1)
})()

function notionOf(app, states) {
  if (!app.joins.data.includes('notion')) return null
  const { links } = CONNECTIONS.find((c) => c.id === app.src)
  const state = states.get(app.src)
  const on = app.src === 'inflow' ? !inflowIsHere() : state !== 'none'
  const label = (l) => {
    const d = SHARED_DATABASES.find((x) => x.label === l.label && x.apps.includes(app.title))
    return d ? `${l.label} (shared with ${list(d.apps.filter((t) => t !== app.title))})` : l.label
  }
  const names = list(links.filter((l) => !l.fill && !(COPIED.includes(app.src) && l.page)).map(label))
  // Daily Stoic is both: its reflections live there, and the rest is copied to its page.
  const kind = names ? 'data' : 'copy'
  const token = !on ? 'Not connected on this device.' : state === 'shared' ? 'On the Cabinet’s token.' : 'On a token of its own.'
  const copy = !COPIED.includes(app.src) ? '' : copies(app.src) ? 'Keeps a full copy of this device there.' : names && on ? 'The rest is only on this device: name a page for its copy in its Settings.' : ''
  return { kind, on, text: [names && `${names}.`, copy, token].filter(Boolean).join(' ') }
}

function claudeOf({ src, joins }) {
  if (!joins.claude) return null
  if (!claudeIsOn(src)) return { on: false, text: 'Switched off in its Settings.' }
  if (ownClaudeKey(src)) return { on: true, text: 'On a key of its own.' }
  return savedClaudeKey() ? { on: true, text: 'On the shared key.' } : { on: false, text: 'No key on this device yet.' }
}

const LOOK = { light: 'Light now.', dark: 'Dark now.', system: 'Follows the phone.' }

const SOURCES = new Set(APPS.map((a) => a.src).filter(Boolean))

/** One row for each app that keeps, shares or can be set anything. */
export function glance() {
  const states = new Map(connectionsNow(CONNECTIONS, sharedNotionToken()).map((c) => [c.app.id, c.state]))
  const parts = inBackup()
  return APPS.filter(joined).sort(byTitle).map((app) => {
    // An app's own part, and any of its rooms (The Long Listen's side and back rooms).
    const mine = parts.filter((p) => p.id === app.src || (p.id.startsWith(`${app.src}-`) && !SOURCES.has(p.id)))
    const kept = app.joins.data.includes('device')
    const theme = THEMED.find((t) => t.title === app.title)
    const notion = notionOf(app, states)
    return {
      id: app.src, title: app.title, file: app.file,
      notion,
      // Only in this browser: nothing elsewhere has it but a backup file.
      onlyHere: kept && !(app.src === 'inflow' ? !inflowIsHere() : COPIED.includes(app.src) && copies(app.src)),
      backup: mine.length ? { on: true, text: `${list(mine.map((p) => p.what))}.` } : null,
      claude: claudeOf(app),
      theme: theme ? { on: true, text: LOOK[theme.get()] } : null,
      reminders: app.joins.reminders ? { on: true, text: app.joins.reminders === 'email' ? 'By email, sent from the server. Set in the app.' : 'On this device. Set in the app.' } : null,
    }
  })
}

/** What more than one app uses, and which. Backup and light and dark are columns of the table, and have sections of their own. */
export function sharedNow(rows = glance()) {
  const titles = (test) => list(rows.filter(test).map((r) => r.title))
  return [
    { what: 'Notion token', who: titles((r) => r.notion?.on && r.notion.text.includes('Cabinet’s token')) || 'No app yet' },
    ...SHARED_DATABASES.map((d) => ({ what: `${d.label} database`, who: list([...d.apps].sort()) })),
    { what: 'Coming events', who: 'Radar-B and Marquee pass theirs to each other and to Wanderlist, on this device' },
    { what: 'Reminder email', who: 'Wanderlist’s, which can carry Marquee’s dates too' },
    { what: 'Claude key', who: `${titles((r) => r.claude)}, and the three static Touch Grass pages` },
    { what: 'On the server', who: 'Wanderlist’s reminder settings, Click Deck’s last price check and Marquee’s record of its venues' },
  ]
}
/** Apps with no light/dark setting of their own, by title: KeyPath follows the phone, the rest have one look. */
export const ONE_LOOK = APPS.filter((a) => a.joins && !a.joins.theme && a.src !== 'keypath').map((a) => a.title).sort()

/** Neither keeps, shares nor sets anything. */
export const NOTHING = APPS.filter((a) => !joined(a) && !a.title.startsWith('Touch Grass')).map((a) => a.title).sort()
