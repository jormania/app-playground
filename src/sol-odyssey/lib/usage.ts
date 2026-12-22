// What Claude has cost here, shown under the API key in Settings (src/shared/ApiSpend.tsx).
import { createUsageLedger } from '../../shared/apiUsage'

export const usage = createUsageLedger({
  app: 'sol-odysseys-react',
  key: 'sol-odyssey:usage',
  since: '2026-12-22',
  categories: [
    { label: 'Reflections', ops: ['reflection'] },
    { label: 'Key tests', ops: ['ping'] },
  ],
})
