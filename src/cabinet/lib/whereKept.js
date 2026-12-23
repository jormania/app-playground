// Where each app's data is, for "All my apps": in Notion, or only on this device. Read off `joins.data`
// in the registry and PARTS, so a new app is in the right list without being named here.
import { APPS } from '../../apps-registry.js'
import { loadSettings } from '../../inflow/store/settings'
import { loadSettings as loadListen } from '../../long-listen/app/settings'
import { parseNotionId } from '../../shared/notionId'
import { PARTS } from './allBackups'
import { CONNECTIONS } from './notionSetup'

// Said to keep data in both. In Notion, InFlow has all of it there, so it counts as Notion's (the owner's call,
// 2026-12-23). The rest work from this device and keep a full copy there: The Long Listen a room at a time (its
// notion/copy.ts), the others through src/shared/notionCopy.ts. Not connected on this device, they are only here.
const COPIED = ['daily-stoic', 'law-of-the-day', 'lexi5', 'long-listen', 'mat-days']
const ALL_IN_NOTION = ['inflow', ...COPIED]
const ROOMS = ['long-listen', 'long-listen-side']

const inNotion = ({ src, joins }) => joins?.data.includes('notion') && (!joins.data.includes('device') || ALL_IN_NOTION.includes(src))
const byTitle = (a, b) => a.title.localeCompare(b.title)

export const IN_NOTION = APPS.filter(inNotion).sort(byTitle)
/** What only this device has, as the one backup divides it. */
export const ON_DEVICE = PARTS.filter((p) => !IN_NOTION.some((a) => a.src === p.id) && !ROOMS.includes(p.id))
export const KEEP_NOTHING = APPS.filter((a) => !a.joins?.data.length).sort(byTitle)

/** InFlow not switched to Notion on this device keeps its data here, whatever the list says (as buildDevice asks it). */
export const inflowIsHere = () => loadSettings().mode === 'device'
/** The Long Listen not connected on this device: its two rooms are only here. */
export const listenIsHere = () => { const s = loadListen(); return !(s.notionToken.trim() && parseNotionId(s.notionPage)) }
/** Whether an app that copies itself to Notion does so on this device. */
const copies = (id) => {
  if (id === 'long-listen') return !listenIsHere()
  const { token, ids } = CONNECTIONS.find((c) => c.id === id).read()
  return !!(token.trim() && parseNotionId(ids.page))
}
/** The apps that keep a full copy in Notion: those that do here, and those not connected here, which are only on this device. */
export const copiedNow = () => ({ there: IN_NOTION.filter((a) => COPIED.includes(a.src) && copies(a.src)), here: IN_NOTION.filter((a) => COPIED.includes(a.src) && !copies(a.src)) })
/** The parts the one backup takes, as things are on this device. Those with a copy in Notion always: it is made only while the app is open. */
export const inBackup = () => PARTS.filter((p) => p.id !== 'inflow' || inflowIsHere())
