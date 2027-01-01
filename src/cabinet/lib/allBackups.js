// One backup for every app that keeps its data only on this device.
//
// The file holds each app's own backup, exactly as that app's Backup panel would make it, so
// each is checked and put back by its app's own rules: Touch Grass and Spending add, the rest
// replace. Whatever an app leaves out of its own file (keys, tokens, this phone's switches)
// is left out here too, because nothing here writes data of its own.
//
// Apps that keep their data in Notion are not in it. Each part is a download of its own, so
// opening the Cabinet costs nothing.
import { createBackup, dayStamp, downloadFile, saveFile } from '../../shared/backup'
import { readJson, writeJson } from '../../shared/storage'

export const FILE_APP = 'all-my-apps'
const LAST = 'backup:last:all'
/** A year of songs, takes and finds is a few MB; anything near this isn't one of ours. */
const MAX_CHARS = 200_000_000

const parse = (raw) => { try { return JSON.parse(raw) } catch { return null } }
const notRead = { ok: false, error: 'This part can’t be read.' }

/** An app whose backup is `createBackup`'s. */
const plain = (load) => async () => {
  const b = await load()
  return {
    build: () => { const f = b.build(); return Object.keys(f.data).length ? f : null },
    check: (part) => { const r = b.parse(JSON.stringify(part)); return r.ok ? { ok: true, value: r.file } : r },
    put: (file) => { if (!b.restore(file)) throw new Error('It didn’t fit on this device.') },
    last: b.last, mark: b.mark,
  }
}

// The Cabinet's own order, sort and budget, so a new phone opens on the grid you arranged.
export const cabinetBackup = createBackup({
  app: 'cabinet', title: 'The Cabinet',
  includes: (key) => ['cabinet:order', 'cabinet:sort', 'cabinet:theme', 'cabinet:spendingBudget'].includes(key),
  check: (v) => v['cabinet:order'] === undefined || (Array.isArray(v['cabinet:order']) && v['cabinet:order'].every((x) => typeof x === 'string')),
})

const room = (which) => async () => {
  const m = await import('../../long-listen/app/portable.ts')
  return {
    build: () => m.buildRoom(which),
    check: (part) => { const no = m.checkBackup(part, which); return no ? { ok: false, error: no } : { ok: true, value: part } },
    put: (part) => m.restoreRoom(which, part),
    last: () => m.lastOf(which), mark: (at) => m.markRoom(which, at),
  }
}

export const PARTS = [
  { id: 'cabinet', title: 'The Cabinet', what: 'the order of your apps', open: plain(async () => cabinetBackup) },
  { id: 'daily-stoic', title: 'Daily Stoic', what: 'entries, commitments and notes', open: plain(async () => (await import('../../daily-stoic/lib/backup.ts')).stoicBackup) },
  {
    id: 'inflow', title: 'InFlow', what: 'payments, clients and costs',
    open: async () => {
      const [device, file] = await Promise.all([import('../../inflow/store/device.ts'), import('../../inflow/store/backup.ts')])
      return {
        build: () => device.buildDevice(),
        check: (part) => {
          try { return { ok: true, value: file.readBackup(JSON.stringify(part)), note: 'InFlow will keep its data on this device, not in Notion.' } } catch (e) { return { ok: false, error: e.message } }
        },
        put: (b) => device.restoreDevice(b),
        last: () => readJson('inflow:last-backup', null) || null, mark: (at) => writeJson('inflow:last-backup', at.slice(0, 10)),
      }
    },
  },
  { id: 'end-credits', title: 'End Credits', what: 'what you watched, and what you said of it', open: async () => (await import('../../end-credits/store/backup.ts')).deviceBackup() },
  { id: 'marginalia', title: 'Marginalia', what: 'your books, your notes and what you said of them', open: async () => (await import('../../marginalia/store/backup.ts')).deviceBackup() },
  { id: 'liner-notes', title: 'Liner Notes', what: 'what is on the player, your notes and the list', open: async () => (await import('../../liner-notes/store/backup.ts')).deviceBackup() },
  {
    id: 'keypath', title: 'KeyPath', what: 'every player’s progress and songs',
    open: async () => {
      const [m, { indexedDbStore: store }] = await Promise.all([import('../../keypath/app/backup.ts'), import('../../keypath/app/store.ts')])
      return {
        build: async () => { const f = await m.exportBackup(store); return Object.keys(f.data).some((k) => k.endsWith(':profiles')) ? f : null },
        check: (part) => { try { m.readBackupFile(JSON.stringify(part)); return { ok: true, value: part } } catch { return notRead } },
        put: (part) => m.restoreBackup(store, JSON.stringify(part)),
        last: () => m.lastBackup(store), mark: (at) => m.markBackedUp(store, new Date(at)),
      }
    },
  },
  { id: 'law-of-the-day', title: 'Law of the Day', what: 'season, record and streak', open: plain(async () => (await import('../../law-of-the-day/lib/backup.js')).lawBackup) },
  { id: 'lexi5', title: 'Lexi5', what: 'statistics and word list', open: plain(async () => (await import('../../lexi5/lib/backup.js')).lexi5Backup) },
  {
    id: 'mat-days', title: 'Mat Days', what: 'library and practice history',
    open: async () => {
      const m = await import('../../mat-days/store/repo.ts')
      const repo = m.openRepo()
      const last = async () => (await repo.load()).preferences.lastBackupAt ?? null
      return {
        build: async () => { const b = await repo.exportBackup(); return b.history.length || b.sessions.some((s) => !s.isDemo) ? b : null },
        check: (part) => (m.isBackup(part) ? { ok: true, value: part } : notRead),
        put: (part) => repo.restoreBackup(part),
        last, mark: async (at) => repo.putPreferences({ ...(await repo.load()).preferences, lastBackupAt: at }),
      }
    },
  },
  { id: 'tempo', title: 'Tempo', what: 'routines and setups', open: plain(async () => (await import('../../tempo/lib/backup.js')).tempoBackup) },
  { id: 'long-listen', title: 'The Long Listen', what: 'the main hall’s journey', open: room('journal') },
  { id: 'long-listen-side', title: 'The Long Listen, side room', what: 'the side room’s journey', open: room('side') },
  { id: 'long-listen-back', title: 'The Long Listen, back room', what: 'the back room’s journey', open: room('back') },
  {
    id: 'touch-grass', title: 'Touch Grass', what: 'finds and saved mixes', adds: true,
    open: async () => {
      const [m, { parseBackup }] = await Promise.all([import('../../touch-grass/stored.js'), import('../../touch-grass/backup.js')])
      return {
        build: m.backupFromStorage,
        check: (part) => { const r = parseBackup(JSON.stringify(part)); return r.ok ? { ok: true, value: r } : r },
        put: m.addToStorage,
        last: () => readJson(m.LAST_BACKUP, null), mark: (at) => writeJson(m.LAST_BACKUP, at),
      }
    },
  },
  { id: 'yoru', title: 'Yoru', what: 'blends and settings', open: plain(async () => (await import('../../yoru/lib/backup.js')).yoruBackup) },
  {
    id: 'spending', title: 'Spending', what: 'what Claude has cost', adds: true,
    open: async () => {
      const { spendingFile, spendingSource, SPENDING_LAST } = await import('./spendingData.js')
      const source = spendingSource()
      return {
        build: spendingFile,
        check: (part) => source.read(JSON.stringify(part)),
        put: source.restore,
        last: source.last, mark: (at) => writeJson(SPENDING_LAST, at),
      }
    },
  },
]

export const lastAll = () => readJson(LAST, null)

/** Every app's own backup in one object. An app that fails is named, never left out in silence. */
export async function buildAll(parts = PARTS, now = new Date()) {
  const apps = {}
  const failed = []
  for (const p of parts) {
    try {
      const file = await (await p.open()).build()
      if (file) apps[p.id] = file
    } catch { failed.push(p.title) }
  }
  return { file: { app: FILE_APP, version: 1, exportedAt: now.toISOString(), apps }, failed }
}

const fileName = (name) => `${name}-${dayStamp()}.json`

/** Save the one file, and tell each app in it that it is backed up. */
export async function saveAll(parts = PARTS) {
  const { file, failed } = await buildAll(parts)
  const inIt = parts.filter((p) => file.apps[p.id])
  if (!inIt.length) return { result: 'empty', titles: [], failed }
  const result = await saveFile(fileName('all-my-apps-backup'), JSON.stringify(file), 'All my apps: backup')
  if (result !== 'cancelled') {
    writeJson(LAST, file.exportedAt)
    for (const p of inIt) { try { await (await p.open()).mark(file.exportedAt) } catch { /* it will only ask sooner */ } }
  }
  return { result, titles: inIt.map((p) => p.title), failed }
}

/** Read a file and check every part of it. `{ ok, from, found: [{ part, ok, value, error, note }] }`. */
export async function readAll(text, parts = PARTS) {
  const file = text.length > MAX_CHARS ? null : parse(text)
  if (!file || file.app !== FILE_APP || !file.apps || typeof file.apps !== 'object') {
    const own = typeof file?.app === 'string' || file?.keypathBackup || file?.kind
    return { ok: false, error: own ? 'That is one app’s own backup. Restore it in that app’s Settings.' : 'That file isn’t a backup of your apps.' }
  }
  if (file.version !== 1) return { ok: false, error: 'That backup was made by a newer Cabinet. Reload, then try again.' }
  const found = []
  for (const part of parts) {
    const held = file.apps[part.id]
    if (!held) continue
    try { found.push({ part, ...(await (await part.open()).check(held)) }) } catch { found.push({ part, ...notRead }) }
  }
  if (!found.some((f) => f.ok)) return { ok: false, error: 'There is nothing in that file this Cabinet can put back.' }
  return { ok: true, from: Number.isNaN(Date.parse(file.exportedAt)) ? null : file.exportedAt, found }
}

/** Put the chosen parts back, one app at a time, after keeping a copy of what they replace. */
export async function restoreAll(found, { keepCopy = downloadCopy } = {}) {
  const chosen = found.filter((f) => f.ok)
  await keepCopy(chosen.map((f) => f.part))
  const done = []
  const failed = []
  for (const { part, value } of chosen) {
    try { await (await part.open()).put(value); done.push(part.title) } catch { failed.push(part.title) }
  }
  return { done, failed }
}

/** What is here now, straight to the downloads: a restore can be undone with it. Refuses to go on without a whole copy. */
async function downloadCopy(parts) {
  const { file, failed } = await buildAll(parts)
  if (failed.length) throw new Error(`${failed.join(', ')} couldn’t be copied first, so nothing was changed.`)
  if (!Object.keys(file.apps).length) return
  downloadFile(fileName('all-my-apps-before-restore'), JSON.stringify(file))
}
