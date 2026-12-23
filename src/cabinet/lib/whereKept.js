// Where each app's data is, for "All my apps": in Notion, or only on this device. Read off `joins.data`
// in the registry and PARTS, so a new app is in the right list without being named here.
import { APPS } from '../../apps-registry.js'
import { loadSettings } from '../../inflow/store/settings'
import { loadSettings as loadListen } from '../../long-listen/app/settings'
import { parseNotionId } from '../../shared/notionId'
import { PARTS } from './allBackups'

// Said to keep data in both. In Notion, InFlow has all of it there, so it counts as Notion's (the owner's call,
// 2026-12-23). The Long Listen works from this device and keeps each room's whole journey there (its notion/copy.ts).
// Any other app with both still has something only here, and is listed under this device.
const ALL_IN_NOTION = ['inflow', 'long-listen']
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
/** The parts the one backup takes, as things are on this device. The Long Listen's rooms always: a room is copied to Notion only when it is opened. */
export const inBackup = () => PARTS.filter((p) => ON_DEVICE.includes(p) || ROOMS.includes(p.id) || (p.id === 'inflow' && inflowIsHere()))
