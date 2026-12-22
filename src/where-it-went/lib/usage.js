// What Claude has cost here, shown under the API key in Settings (src/shared/ApiSpend.tsx).
import { createUsageLedger } from '../../shared/apiUsage';

export const usage = createUsageLedger({
  app: 'where-it-went-react',
  key: 'where-it-went:usage',
  since: '2026-12-22',
  categories: [
    { label: 'Entries you type', ops: ['parse'] },
    { label: 'Questions about your money', ops: ['ask'] },
    { label: 'Key tests', ops: ['ping'] },
  ],
});
