// What Claude has cost here, shown under the API key in Settings (src/shared/ApiSpend.tsx).
import { createUsageLedger } from '../../shared/apiUsage'

export const usage = createUsageLedger({
  app: 'keypath-react',
  key: 'keypath:usage',
  since: '2026-12-22',
  categories: [
    { label: 'The coach’s notes', ops: ['coach'] },
    { label: 'Weekly notes', ops: ['weekly'] },
    { label: 'Studio answers', ops: ['answer'] },
    { label: 'Key tests', ops: ['ping'] },
  ],
})
