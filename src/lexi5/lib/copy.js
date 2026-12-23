// Statistics and the word list in Notion as well: src/shared/notionCopy.ts.
import { copyConnection, createNotionCopy } from '../../shared/notionCopy'
import { backupCopy } from '../../shared/notionCopyOfBackup'
import { lexi5Backup } from './backup'

export const lexi5Copy = createNotionCopy({
  app: 'lexi5', title: 'Lexi5', ...copyConnection('lexi5'),
  ...backupCopy(lexi5Backup, (get) => {
    const games = Object.values(get('lexi5_stats') ?? {}).reduce((sum, d) => sum + (d?.gamesPlayed || 0), 0)
    if (games) return { n: games, words: `${games} ${games === 1 ? 'game' : 'games'} played` }
    const n = get('lexi5_custom_dict')?.length ?? 0
    return { n, words: `${n} ${n === 1 ? 'word' : 'words'} in your list` }
  }),
})
