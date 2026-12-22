// What Claude has cost here, shown under the API key in Settings (src/shared/ApiSpend.tsx).
import { createUsageLedger } from '../shared/apiUsage'

export const usage = createUsageLedger({
  app: 'touch-grass-react',
  key: 'touch-grass:usage',
  since: '2026-12-22',
  categories: [
    { label: 'Finds', ops: ['find'] },
    { label: 'The Threshold', ops: ['threshold'] },
    { label: 'Key tests', ops: ['ping'] },
  ],
})
