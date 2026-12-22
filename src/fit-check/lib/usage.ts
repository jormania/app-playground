// What Claude has cost here, shown under the API key in Settings (src/shared/ApiSpend.tsx).
import { createUsageLedger } from '../../shared/apiUsage'

export const usage = createUsageLedger({
  app: 'fit-check-react',
  key: 'fit-check:usage',
  since: '2026-12-22',
  categories: [
    { label: 'Tagging photos', ops: ['tag'] },
    { label: 'Key tests', ops: ['ping'] },
  ],
})
