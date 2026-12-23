import { createNotionCopy } from '../../shared/notionCopy';
import { backupCopy } from '../../shared/notionCopyOfBackup';
import { stoicBackup } from './backup';

/**
 * What the reflections database doesn't have (commitments, notes on past obstacles, settings), kept in Notion too:
 * src/shared/notionCopy.ts. On the app's own token, and a page of its own, so without one nothing is copied.
 */
export const COPY_PAGE_KEY = 'daily-stoic:copy-page';

export const stoicCopy = createNotionCopy({
  app: 'daily-stoic',
  title: 'Daily Stoic',
  connection: () => ({ token: localStorage.getItem('daily-stoic:notion-token') || '', page: localStorage.getItem(COPY_PAGE_KEY) || '' }),
  connect: ({ page }) => {
    try { localStorage.setItem(COPY_PAGE_KEY, page); return true; } catch { return false; }
  },
  ...backupCopy(stoicBackup, (get, keys) => {
    const days = keys.filter((k) => /^daily-stoic:reflection-\d+$/.test(k)).length;
    const list = (k: string) => { const v = get(k); return Array.isArray(v) ? v.length : 0; };
    const n = days + list('daily-stoic:commitments') + list('daily-stoic:dichotomy');
    return { n, words: `${n} ${n === 1 ? 'entry or note' : 'entries, commitments and notes'}` };
  }),
});
