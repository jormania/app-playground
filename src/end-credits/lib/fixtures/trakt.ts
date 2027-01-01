import { zip } from '../../../shared/fakeZip'

/** An export as Trakt writes one, of an invented person: what is in it was never watched by anybody. */
const show = (title: string, n: number, aired = 10, imdb = `tt10000${n}`) => ({ title, year: 2000 + n, ids: { imdb, slug: title.toLowerCase(), trakt: 900 + n }, aired_episodes: aired })
const movie = (title: string, n: number, imdb: string | null = `tt20000${n}`) => ({ title, year: 1990 + n, ids: { imdb, trakt: 800 + n } })
export const HARBOUR = show('The Harbour', 1)
export const LANTERN = show('Lantern Street', 2, 6)
export const COAST = movie('A Cold Coast', 1)
export const NOBODY = movie('Nobody’s Film', 2, null)
export const ep = (id: number, at: string, s: unknown, season: number, number: number) => ({ id, watched_at: at, action: 'scrobble', type: 'episode', episode: { season, number, title: `Part ${number}`, ids: {} }, show: s })
export const film = (id: number, at: string, m: unknown) => ({ id, watched_at: at, action: 'watch', type: 'movie', movie: m })
export const paused = (at: string, progress: number, x: object) => ({ id: 1, paused_at: at, progress, ...x })

export const HISTORY = [
  film(1, '2026-03-01T19:30:12.000Z', COAST),
  ep(2, '2026-03-02T20:00:00.000Z', HARBOUR, 1, 1), ep(3, '2026-03-02T21:00:00.000Z', HARBOUR, 1, 2), ep(4, '2026-03-04T21:00:00.000Z', HARBOUR, 1, 4),
  // Two sittings.
  ep(5, '2026-03-05T22:00:00.000Z', HARBOUR, 1, 5), ep(6, '2026-03-06T18:00:00.000Z', HARBOUR, 1, 5),
  // After midnight, by the clock in Bucharest.
  film(7, '2026-03-07T23:10:00.000Z', NOBODY),
]
export const exportOf = (files: Record<string, unknown>) => zip(Object.fromEntries(Object.entries(files).map(([k, v]) => [k, typeof v === 'string' ? v : JSON.stringify(v)])), 'trakt-export.zip')
export const anExport = (history: unknown[] = HISTORY, more: Record<string, unknown> = {}) => exportOf({ 'watched-history-1.json': history.slice(0, 4), 'watched-history-2.json': history.slice(4), 'user-settings.json': '{ not even json', ...more })
