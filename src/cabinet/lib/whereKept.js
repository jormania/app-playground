// Where each app's data is, for "All my apps": in Notion, or only on this device. Read off `joins.data`
// in the registry and PARTS, so a new app is in the right list without being named here.
import { APPS } from '../../apps-registry.js'
import { loadSettings } from '../../inflow/store/settings'
import { PARTS } from './allBackups'

// Said to keep data in both. In Notion, InFlow has all of it there, so it counts as Notion's (the owner's call,
// 2026-12-23). Any other app with both still has something only here, and is listed under this device.
const ALL_IN_NOTION = ['inflow']

const inNotion = ({ src, joins }) => joins?.data.includes('notion') && (!joins.data.includes('device') || ALL_IN_NOTION.includes(src))
const byTitle = (a, b) => a.title.localeCompare(b.title)

export const IN_NOTION = APPS.filter(inNotion).sort(byTitle)
/** What only this device has, as the one backup divides it. */
export const ON_DEVICE = PARTS.filter((p) => !IN_NOTION.some((a) => a.src === p.id))
export const KEEP_NOTHING = APPS.filter((a) => !a.joins?.data.length).sort(byTitle)

/** InFlow not switched to Notion on this device keeps its data here, whatever the list says (as buildDevice asks it). */
export const inflowIsHere = () => loadSettings().mode === 'device'
/** The parts the one backup takes, as things are on this device. */
export const inBackup = () => (inflowIsHere() ? PARTS : ON_DEVICE)
