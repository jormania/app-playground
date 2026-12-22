// Settings → backup: your blends and how you like the night, which live only on this
// device. A night in progress, and its note, stay out: they belong to that night.
import { createBackup } from '../../shared/backup'

const SETTINGS = 'yoru:settings'
const isRecord = (v) => !!v && typeof v === 'object' && !Array.isArray(v)

export const yoruBackup = createBackup({
  app: 'yoru',
  title: 'Yoru',
  includes: (key) => key === SETTINGS,
  check: ({ [SETTINGS]: s }) =>
    isRecord(s) && (s.mix === undefined || isRecord(s.mix)) &&
    (s.customMixes === undefined || (Array.isArray(s.customMixes) && s.customMixes.every((m) => isRecord(m) && typeof m.name === 'string' && isRecord(m.mix)))),
})
