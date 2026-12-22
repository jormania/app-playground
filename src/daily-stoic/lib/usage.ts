// What Claude has cost here, shown under the API key in Settings (src/shared/ApiSpend.tsx).
import { createUsageLedger } from '../../shared/apiUsage';

export const usage = createUsageLedger({
  key: 'daily-stoic:usage',
  since: '2026-12-22',
  categories: [
    { label: 'The mentor', ops: ['mentor'] },
    { label: 'Key tests', ops: ['ping'] },
  ],
});
