import { saveFile, type SaveResult } from '../../shared/backup'
import { readJson, removeJson, writeJson } from '../../shared/storage'
import { isoDateIn } from '../domain/week'
import type { Repo } from '../store/repo'
import { currentRoom, roomKey } from './room'

/**
 * The journey lives on this device alone (IndexedDB; Notion is a partial,
 * one-way copy), so two things guard it: asking the browser to keep the app's
 * data rather than clear it when space runs short, and remembering when a
 * backup was last saved — said in Settings, and once in a while on This week.
 */
const LAST_KEY = 'long-listen:last-backup'
const SNOOZE_KEY = 'long-listen:backup-nudge-until'
const DAY = 86_400_000
/** Four weeks: about one reminder a month while backups go unsaved. */
export const BACKUP_DUE_AFTER_MS = 28 * DAY
const SNOOZE_MS = 14 * DAY
/** A journey worth guarding: a few weeks of it, not the first day. */
const WEEKS_BEFORE_ASKING = 3

export function markBackedUp(now = Date.now()): void {
  writeJson(roomKey(LAST_KEY), new Date(now).toISOString())
  removeJson(roomKey(SNOOZE_KEY))
}

export function lastBackup(): string | undefined {
  // Each room's own: a backup of the journal doesn't keep the side room (app/room.ts).
  const v = readJson<unknown>(roomKey(LAST_KEY), null)
  return typeof v === 'string' && !Number.isNaN(Date.parse(v)) ? v : undefined
}

/** Whether This week should mention it: a few weeks of journey, no backup for four weeks (or ever), not put off. */
export function backupDue(weeks: number, last: string | undefined, now = Date.now(), snoozedUntil = snoozed()): boolean {
  if (weeks < WEEKS_BEFORE_ASKING) return false
  if (snoozedUntil && now < snoozedUntil) return false
  return !last || now - Date.parse(last) > BACKUP_DUE_AFTER_MS
}

function snoozed(): number | undefined {
  const v = readJson<unknown>(roomKey(SNOOZE_KEY), null)
  return typeof v === 'number' ? v : undefined
}

export function snoozeBackupNudge(now = Date.now()): void {
  writeJson(roomKey(SNOOZE_KEY), now + SNOOZE_MS)
}

/**
 * Ask the browser to keep this origin's storage. Chrome grants it to an
 * installed or often-used app without a prompt; elsewhere it may say no, and
 * nothing changes. Asked once per start; the answer is remembered by the browser.
 */
export async function askToKeepData(): Promise<boolean> {
  try {
    if (!navigator.storage?.persist) return false
    if (await navigator.storage.persisted?.()) return true
    return await navigator.storage.persist()
  } catch {
    return false
  }
}

/** Whether the browser has agreed to keep the data; undefined where it can't say. */
export async function dataKept(): Promise<boolean | undefined> {
  try {
    return navigator.storage?.persisted ? await navigator.storage.persisted() : undefined
  } catch {
    return undefined
  }
}

/** The room's own journey, and its name on the file: "the-long-listen-side-room-2026-12-11.json". */
async function backupFile(repo: Repo, name: string, timeZone: string): Promise<{ name: string; json: string }> {
  const room = currentRoom()
  if (room === 'side') name = name.replace(/^the-long-listen/, 'the-long-listen-side-room')
  // Today's date where the listener is, as the week reckons it — not UTC's, a day behind after midnight.
  return { name: `${name}-${isoDateIn(new Date(), timeZone)}.json`, json: JSON.stringify(await repo.exportAll(room)) }
}

/** What the Backup panel's button does: the share sheet where there is one, the downloads elsewhere. */
export async function saveBackup(repo: Repo, timeZone: string): Promise<SaveResult> {
  const file = await backupFile(repo, 'the-long-listen', timeZone)
  const r = await saveFile(file.name, file.json, 'The Long Listen backup')
  if (r !== 'cancelled') markBackedUp()
  return r
}

/** Everything in the store, straight to the downloads, with nothing to dismiss: for the copy kept before a restore or a fresh start. */
export async function downloadBackup(repo: Repo, name: string, timeZone: string): Promise<void> {
  const file = await backupFile(repo, name, timeZone)
  const url = URL.createObjectURL(new Blob([file.json], { type: 'application/json' }))
  const a = document.createElement('a')
  a.href = url
  a.download = file.name
  a.click()
  setTimeout(() => URL.revokeObjectURL(url), 10_000)
  markBackedUp()
}
