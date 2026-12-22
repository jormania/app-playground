// Settings → Backup: the season, the record and the streak, which live only on this
// device. The Anthropic key is left out on purpose, and so is what it has cost:
// both belong to this phone.
import { createBackup } from '../../shared/backup'
import laws from '../data/laws.json'

const PREFIX = 'lawofday:'
const KEYS = ['season', 'lastShownDate', 'lastAnsweredDate', 'streak', 'bestStreak', 'history', 'difficulty', 'seasonsCompleted', 'theme']

const isRecord = (v) => !!v && typeof v === 'object' && !Array.isArray(v)

function check(values) {
  const get = (key) => values[PREFIX + key]
  const season = get('season')
  if (season !== undefined) {
    // The order must be the 48 laws, each once, or a day could come up with no law.
    const order = Array.isArray(season?.order) ? new Set(season.order) : new Set()
    if (order.size !== laws.length || !laws.every((l) => order.has(l.id))) return false
    if (!Number.isInteger(season.position) || season.position < 0 || season.position >= laws.length) return false
  }
  if (get('history') !== undefined && !(isRecord(get('history')) && Object.values(get('history')).every(isRecord))) return false
  return ['streak', 'bestStreak', 'seasonsCompleted'].every((key) => get(key) === undefined || Number.isFinite(get(key)))
}

export const lawBackup = createBackup({
  app: 'law-of-the-day',
  title: 'Law of the Day',
  includes: (key) => KEYS.some((k) => key === PREFIX + k),
  check,
})
