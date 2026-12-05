import type { Thing } from '../lib/notion'

/** A kept thing with every field filled in, for component tests. */
export function thing(id: string, over: Partial<Thing> = {}): Thing {
  return {
    id, handle: id, body: `body of ${id}`, kind: null, state: 'Kept', sourceId: null, locator: '',
    encountered: '2026-08-01', kept: '2026-08-01', note: '', lociIds: [], image: null, link: null,
    koboBookmarkId: null, arrived: null, ...over,
  }
}
