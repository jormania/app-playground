import { indexedDbStore, type KeyValueStore } from '../../shared/kvStore'
import { withoutDemo } from '../data/demo'
import { makeBackup, type Backup } from './backup'
import { importKey, loadImports } from './imports'
import { DeviceRepo, normalise } from './repo'
import { loadSettings, saveSettings } from './settings'
import type { Settings } from '../domain/types'

/**
 * This device's own data for the Cabinet's backup of every app: the same file InFlow's Backup
 * makes, without opening InFlow. Null while the data lives in Notion, or there is none.
 */
export async function buildDevice(store: KeyValueStore = indexedDbStore('inflow')): Promise<Backup | null> {
  const settings = loadSettings()
  const data = withoutDemo(await new DeviceRepo(store).load())
  if (settings.mode !== 'device' || (!data.records.length && !data.costs.length)) return null
  return makeBackup(data, settings, new Date(), await loadImports(store, importKey('device')).catch(() => null))
}

/** Puts it back as InFlow's own restore does: the data and its import history, then the settings, keeping this device's token. */
export async function restoreDevice(b: Backup, store: KeyValueStore = indexedDbStore('inflow')): Promise<void> {
  await new DeviceRepo(store).replaceAll(normalise(b.data))
  if (b.imports) await store.set(importKey('device'), b.imports)
  const { notionToken: _never, ...kept } = b.settings as Settings
  saveSettings({ ...loadSettings(), ...kept, notionToken: loadSettings().notionToken, mode: 'device', demoSeeded: true, workspace: 'mine' })
}
