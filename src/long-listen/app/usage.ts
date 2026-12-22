import { createUsageLedger, type UsageCategory } from '../../shared/apiUsage'

/**
 * What the curator has cost on this device. The counting is shared
 * (src/shared/apiUsage.ts); the key and the categories are this app's. It isn't
 * part of the journey, so a fresh start or a restored backup doesn't touch it.
 * Shown in Settings → About.
 */
export { costOf, dollarsLabel, modelLabel, monthKey, monthName, previousMonth, requestsLabel } from '../../shared/apiUsage'

/** The primary things the curator is asked for, each job under one of them. */
export const CATEGORIES: UsageCategory[] = [
  { label: 'Directions and programmes', ops: ['themes', 'programme', 'sketch', 'evenings'] },
  { label: 'Notes on the music', ops: ['explain', 'compare', 'companion', 'tags', 'define', 'portrait', 'season'] },
  { label: 'Further reading', ops: ['resources'] },
  { label: 'Concerts', ops: ['concert', 'prepare'] },
  { label: 'Learning your taste', ops: ['taste', 'continuity'] },
]
const ledger = createUsageLedger({ key: 'long-listen:usage', categories: CATEGORIES, other: 'Other (key tests)' })
export const { categoryOf, recordUsage, usageSummary } = ledger

/** The day requests began to be filed by what they were for. */
export const COUNTED_BY_JOB_FROM = '26 October 2026'
