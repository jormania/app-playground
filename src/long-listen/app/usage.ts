import { createUsageLedger, type UsageCategory } from '../../shared/apiUsage'

/**
 * What the curator has cost on this device. The counting is shared
 * (src/shared/apiUsage.ts); the key and the categories are this app's. It isn't
 * part of the journey, so a fresh start or a restored backup doesn't touch it.
 * Shown in Settings, under the Claude key (src/shared/ApiSpend.tsx).
 */
export { costOf, modelLabel, monthKey, monthName, previousMonth } from '../../shared/apiUsage'

/** The primary things the curator is asked for, each job under one of them. */
export const CATEGORIES: UsageCategory[] = [
  { label: 'Directions and programmes', ops: ['themes', 'programme', 'sketch', 'evenings'] },
  { label: 'Notes on the music', ops: ['explain', 'background', 'compare', 'companion', 'tags', 'define', 'portrait', 'season'] },
  { label: 'Further reading', ops: ['resources'] },
  { label: 'Concerts', ops: ['concert', 'prepare'] },
  { label: 'Learning your taste', ops: ['taste', 'continuity'] },
]
/** Counted since October; by what it was for only from 26 October 2026, so that month has some "Not sorted". */
export const usage = createUsageLedger({ app: 'long-listen-react', key: 'long-listen:usage', since: '2026-10-09', categories: CATEGORIES, other: 'Other (key tests)' })
export const { categoryOf, recordUsage, usageSummary } = usage
