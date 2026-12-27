// What Claude has cost here, shown under the API key in Settings (src/shared/ApiSpend.tsx).
import { createUsageLedger } from '../shared/apiUsage'
import { readJson, writeJson } from '../shared/storage'

const KEY = 'touch-grass:usage'

// The static Touch Grass page (public/touch-grass.html) kept its plain monthly total under KEY too,
// as `{ requests, dollars }` beside this ledger's tally a model, so on a device that used both each
// read the other's month as its own. Its totals live under PAGE_KEY now; any left here move there.
export const PAGE_KEY = 'touch-grass-page:usage'

/** Move the static page's totals out of this ledger's months. Idempotent; the page does the same on load. */
export function splitPageUsage() {
  const all = readJson(KEY, null)
  if (!all || typeof all !== 'object') return
  const page = readJson(PAGE_KEY, {})
  let moved = false
  for (const [month, m] of Object.entries(all)) {
    if (!m || typeof m !== 'object' || !('requests' in m || 'dollars' in m)) continue
    const was = page[month] && typeof page[month] === 'object' ? page[month] : {}
    page[month] = {
      requests: (Number(was.requests) || 0) + (Number(m.requests) || 0),
      dollars: (Number(was.dollars) || 0) + (Number(m.dollars) || 0),
    }
    delete m.requests
    delete m.dollars
    if (Object.keys(m).length === 0) delete all[month]
    moved = true
  }
  if (moved) {
    writeJson(PAGE_KEY, page)
    writeJson(KEY, all)
  }
}

splitPageUsage()

export const usage = createUsageLedger({
  app: 'touch-grass-react',
  key: KEY,
  since: '2026-12-22',
  categories: [
    { label: 'Finds', ops: ['find'] },
    { label: 'The Threshold', ops: ['threshold'] },
    { label: 'Key tests', ops: ['ping'] },
  ],
})
