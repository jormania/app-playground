import { createBackup } from '../../shared/backup';

/**
 * Settings → Backup. Without Notion the whole journal lives on this device; with it,
 * the commitments ledger, the notes on past obstacles and the settings still do.
 * Everything under the app's prefix goes in except what belongs to this phone or to
 * an account: the two keys, the database, the copy's page, the reminder switch, a test flag, what the mentor has cost.
 */
const PREFIX = 'daily-stoic:';
export const LEFT_OUT = ['notion-token', 'notion-db', 'copy-page', 'anthropic-key', 'reminder-enabled', 'simulate-celebration', 'usage', 'usage:ops'].map((k) => PREFIX + k);

export const stoicBackup = createBackup({
  app: 'daily-stoic',
  title: 'Daily Stoic',
  includes: (key) => key.startsWith(PREFIX) && !LEFT_OUT.includes(key),
  check: (values) => {
    const start = values[`${PREFIX}cycle-start-date`];
    if (start !== undefined && start !== '' && !(typeof start === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(start))) return false;
    return ['commitments', 'dichotomy'].every((k) => values[PREFIX + k] === undefined || Array.isArray(values[PREFIX + k]));
  },
});
