import { copyConnection, createNotionCopy } from '../../shared/notionCopy'
import type { Backup } from '../domain/types'
import { isBackup, openRepo } from '../store/repo'

/** The library and the practice history in Notion as well: src/shared/notionCopy.ts. */
const repo = openRepo()
const byJson = <T,>(list: T[]) => list.map((x) => JSON.stringify(x)).sort()

export const matDaysCopy = createNotionCopy<Backup>({
  app: 'mat-days', title: 'Mat Days', ...copyConnection('mat-days'),
  build: () => repo.exportBackup(),
  // Not when it was last backed up, which is this device's.
  rows: ({ preferences: { lastBackupAt: _a, backupNudgeDismissedAt: _b, ...preferences }, ...b }) => [
    preferences, ...[b.sessions, b.userData, b.history, b.collections, b.seriesProgress ?? [], b.customSeries ?? []].map((l) => byJson(l as unknown[])),
  ],
  size: (b) => {
    const videos = b.sessions.filter((s) => !s.isDemo).length
    const done = b.history.length
    const v = `${videos} ${videos === 1 ? 'video' : 'videos'}`
    return done ? { n: done, words: `${done} ${done === 1 ? 'practice' : 'practices'}, ${v}` } : { n: videos, words: v }
  },
  read: (data) => (isBackup(data) ? { ok: true, value: data } : { ok: false, error: 'That file isn’t a Mat Days backup.' }),
  put: (b) => repo.restoreBackup(b),
  restart: () => window.location.reload(),
})
