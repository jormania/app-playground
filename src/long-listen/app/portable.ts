import { loadSettings } from './settings'
import { forgetPlaces } from './kept'
import { currentRoom, databaseOf, enterRoom, keyIn, type Room } from './room'
import { archiveNotebook, relayCaller } from '../notion/mirror'
import { PREFIX, Repo, checkBackup, indexedDbStore } from '../store/repo'
import { readJson, writeJson } from '../../shared/storage'

/**
 * A room's journey for the Cabinet's backup of every app: the same file this app's own Backup
 * makes, saved and put back without opening the app. The other room is never touched.
 */
const open = (room: Room) => new Repo(indexedDbStore(databaseOf(room)))
const lastKey = (room: Room) => keyIn(room, 'long-listen:last-backup')

export async function holdsJourney(repo: Repo): Promise<boolean> {
  return (await repo.store.keys()).some((k) => k.startsWith(`${PREFIX}week:`))
}

export async function buildRoom(room: Room) {
  const repo = open(room)
  return (await holdsJourney(repo)) ? repo.exportAll(room) : null
}
export const lastOf = (room: Room) => readJson<string | null>(lastKey(room), null)
export const markRoom = (room: Room, at: string) => { writeJson(lastKey(room), at) }
export { checkBackup }

/** As this app's own restore: the replaced journey's notebook rows go to Notion's trash first, or nothing would ever update them. */
export async function restoreRoom(room: Room, data: unknown): Promise<void> {
  const repo = open(room)
  const token = loadSettings().notionToken.trim()
  const leaving = token ? await repo.notionLeaving(data) : []
  if (leaving.length) await archiveNotebook(relayCaller(token), repo, leaving)
  await repo.importAll(data, room)
  const was = currentRoom()
  try { enterRoom(room); forgetPlaces() } finally { enterRoom(was) }
}
