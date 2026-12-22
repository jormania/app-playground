// What Claude has cost here, shown under the API key in Settings (src/shared/ApiSpend.tsx).
import { createUsageLedger } from '../../shared/apiUsage'

export const usage = createUsageLedger({
  key: 'silva:usage',
  since: '2026-12-22',
  categories: [
    { label: 'Reading photographed pages', ops: ['ocr'] },
    { label: 'Tension', ops: ['tension'] },
  ],
})
