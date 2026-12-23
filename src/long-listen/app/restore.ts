import { CuratorUnavailable } from '../curation/api'
import { archiveNotebook, type NotionCall } from '../notion/mirror'
import type { Repo } from '../store/repo'
import { downloadBackup } from './backup'
import { forgetPlaces } from './kept'
import { holdsJourney } from './portable'
import type { Room } from './room'

/** Put a checked backup in this room's place, whether from a file or from Notion. Answers whether a journey was replaced. */
export async function replaceJourney(repo: Repo, data: unknown, room: Room, timeZone: string, call?: NotionCall): Promise<boolean> {
  // The journey it replaces goes to the downloads first, as before a fresh start — when there is one.
  const replaced = await holdsJourney(repo)
  if (replaced) await downloadBackup(repo, 'the-long-listen-before-restore', timeZone)
  // The notebook rows of the journey being replaced go to Notion's trash first, as a fresh start's do:
  // their states leave with it, and nothing would update or remove those pages again.
  if (call) {
    const leaving = await repo.notionLeaving(data)
    if (leaving.length) {
      await archiveNotebook(call, repo, leaving).catch((e: unknown) => {
        throw new CuratorUnavailable('failed', e instanceof Error && e.message.startsWith('Notion') ? e.message : 'Notion couldn’t be reached, so nothing was restored. Try again in a minute.')
      })
    }
  }
  await repo.importAll(data, room)
  forgetPlaces()
  return replaced
}
