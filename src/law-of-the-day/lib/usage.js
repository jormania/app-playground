// What writing the scenarios has cost on this device (Settings → What it has cost).
// The counting is shared with The Long Listen: src/shared/apiUsage.ts.
import { createUsageLedger } from '../../shared/apiUsage'

/** The day this app began to count; anything earlier is only in the Console. */
export const COUNTED_FROM = '22 December 2026'

export const { recordUsage, usageSummary, usageMonths } = createUsageLedger({
  key: 'lawofday:usage',
  categories: [
    { label: 'Daily scenarios', ops: ['scenario'] },
    { label: 'Key tests', ops: ['ping'] },
  ],
  other: 'Other',
})
