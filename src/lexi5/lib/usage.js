// What Claude has cost here, shown under the API key in Settings (src/shared/ApiSpend.tsx).
import { createUsageLedger } from '../../shared/apiUsage'

export const usage = createUsageLedger({
  app: 'lexi5-react',
  key: 'lexi5_usage',
  since: '2026-12-22',
  categories: [
    { label: 'Word lists', ops: ['curate'] },
    { label: 'Key tests', ops: ['ping'] },
  ],
})
