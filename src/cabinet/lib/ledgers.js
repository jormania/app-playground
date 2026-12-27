// Every app that asks Claude, by its own monthly ledger. Spending reads these for what
// was spent before requests were logged one by one, and the header's button for the
// month so far. spending.test.js fails when an app with an <ClaudePanel> isn't here.
import { usage as dailyStoic } from '../../daily-stoic/lib/usage'
import { usage as fitCheck } from '../../fit-check/lib/usage'
import { usage as keypath } from '../../keypath/app/usage'
import { usage as law } from '../../law-of-the-day/lib/usage'
import { usage as lexi5 } from '../../lexi5/lib/usage'
import { usage as longListen } from '../../long-listen/app/usage'
import { usage as silva } from '../../silva/lib/usage'
import { usage as sol } from '../../sol-odyssey/lib/usage'
import { PAGE_KEY as TOUCH_GRASS_PAGE, splitPageUsage, usage as touchGrass } from '../../touch-grass/usage'
import { usage as whereItWent } from '../../where-it-went/lib/usage'
import { monthKey } from '../../shared/apiUsage'
import { MODEL_SONNET } from '../../shared/models.js'
import { readJson } from '../../shared/storage'

const MONTH = /^\d{4}-\d{2}$/

// The static Touch Grass pages keep one plain total a month: { requests, dollars }. The first
// page's key isn't `touch-grass:usage`, which is the React app's ledger (src/touch-grass/usage.js).
function staticLedger(app, key = `${app}:usage`) {
  const read = () => {
    const all = readJson(key, {})
    return all && typeof all === 'object' ? all : {}
  }
  return {
    app,
    since: '2026-12-22',
    usageMonths: () => Object.keys(read()).filter((m) => MONTH.test(m)).sort().reverse(),
    usageSummary(month = monthKey()) {
      const m = read()[month]
      const requests = Number(m?.requests) || 0
      const dollars = Number(m?.dollars) || 0
      const some = requests > 0
      return {
        month, requests, dollars, unsorted: null,
        byCategory: some ? [{ label: 'Finds', requests, dollars }] : [],
        byModel: some ? [{ model: MODEL_SONNET, requests, dollars }] : [],
      }
    },
  }
}

export const LEDGERS = [
  dailyStoic, fitCheck, keypath, law, lexi5, longListen, silva, sol, touchGrass, whereItWent,
  staticLedger('touch-grass', TOUCH_GRASS_PAGE), staticLedger('touch-grass-vio'), staticLedger('touch-grass-nora'),
]

/** What this device has spent this month, from the ledgers alone: quick enough for the front of the Cabinet. */
export function spentThisMonth(ledgers = LEDGERS) {
  splitPageUsage()
  return ledgers.reduce((sum, l) => sum + l.usageSummary(monthKey()).dollars, 0)
}
