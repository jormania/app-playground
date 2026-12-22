// Settings → Backup: statistics, Crown history, the custom word list and the
// preferences, which live only on this device. Today's unfinished game and its hint
// stay out: they belong to this device and this day. The curation key is never stored
// at all, so it can't be in here.
import { createBackup } from '../../shared/backup'

const KEYS = [
  'lexi5_stats', 'lexi5_history', 'lexi5_served', 'lexi5_config', 'lexi5_seen_guide',
  'lexi5_custom_dict', 'lexi5_custom_dict_epoch', 'lexi5_custom_dict_theme', 'lexi5_endless_progress',
]
const isRecord = (v) => !!v && typeof v === 'object' && !Array.isArray(v)

export const lexi5Backup = createBackup({
  app: 'lexi5',
  title: 'Lexi5',
  includes: (key) => KEYS.includes(key),
  check: (values) => {
    const words = values.lexi5_custom_dict
    if (words !== undefined && !(Array.isArray(words) && words.every((w) => typeof w === 'string' && /^[a-z]{5}$/i.test(w)))) return false
    return ['lexi5_stats', 'lexi5_history', 'lexi5_served', 'lexi5_config', 'lexi5_endless_progress']
      .every((key) => values[key] === undefined || isRecord(values[key]))
  },
})
