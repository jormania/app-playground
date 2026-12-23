// The whole record in Notion as well: src/shared/notionCopy.ts.
import { copyConnection, createNotionCopy } from '../../shared/notionCopy'
import { backupCopy } from '../../shared/notionCopyOfBackup'
import { lawBackup } from './backup'

export const lawCopy = createNotionCopy({
  app: 'law-of-the-day', title: 'Law of the Day', ...copyConnection('law-of-the-day'),
  ...backupCopy(lawBackup, (get) => {
    const n = Object.keys(get('lawofday:history') ?? {}).length
    return { n, words: `${n} ${n === 1 ? 'law' : 'laws'} answered` }
  }),
})
