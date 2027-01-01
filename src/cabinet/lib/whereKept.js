// Where an app's data is on this device, for "All my apps" (glance.js) and what the one backup takes.
import { loadSettings } from '../../inflow/store/settings'
import { loadSettings as loadListen } from '../../long-listen/app/settings'
import { parseNotionId } from '../../shared/notionId'
import { PARTS } from './allBackups'
import { CONNECTIONS } from './notionSetup'

// These work from the device and keep a full copy in Notion: The Long Listen a room at a time (its
// notion/copy.ts), Liner Notes an album a row and Marginalia a book and a note a row, End Credits a title and a viewing a row (their store/notion.ts), the others through src/shared/notionCopy.ts. Not connected on this device, they are only here.
export const COPIED = ['daily-stoic', 'end-credits', 'law-of-the-day', 'lexi5', 'liner-notes', 'long-listen', 'marginalia', 'mat-days']

/** InFlow not switched to Notion on this device keeps its data here, whatever the list says (as buildDevice asks it). */
export const inflowIsHere = () => loadSettings().mode === 'device'
/** The Long Listen not connected on this device: its three rooms are only here. */
export const listenIsHere = () => { const s = loadListen(); return !(s.notionToken.trim() && parseNotionId(s.notionPage)) }
/** Whether an app that copies itself to Notion does so on this device. */
export const copies = (id) => {
  if (id === 'long-listen') return !listenIsHere()
  const { token, ids } = CONNECTIONS.find((c) => c.id === id).read()
  return !!(token.trim() && parseNotionId(ids.page))
}
/** The parts the one backup takes, as things are on this device. Those with a copy in Notion always: it is made only while the app is open. */
export const inBackup = () => PARTS.filter((p) => p.id !== 'inflow' || inflowIsHere())
