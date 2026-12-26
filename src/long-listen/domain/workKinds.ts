import type { Room } from '../app/room'

/** What sort of work it is, for the stats page: when it was written and which family of form, read from the curator's free wording. */

/** The year a work was written, from the curator's words for it: "1903–05", "c. 1720", "early 18th century". */
export function yearOf(composed: string | undefined): number | undefined {
  const y = /\b(1[0-9]{3}|20[0-9]{2})\b/.exec(composed ?? '')?.[1]
  if (y) return Number(y)
  const c = /\b(1[0-9]|20|21)(?:st|th) century\b/i.exec(composed ?? '')?.[1]
  return c ? (Number(c) - 1) * 100 + 50 : undefined
}

const HALL_ERAS: [from: number, label: string][] = [
  [0, 'Before 1750'], [1750, '1750–1819'], [1820, '1820–1889'], [1890, '1890–1944'], [1945, '1945–1999'], [2000, 'Since 2000'],
]
const SIDE_ERAS: [from: number, label: string][] = [
  [0, 'Before 1970'], [1970, '1970s'], [1980, '1980s'], [1990, '1990s'], [2000, '2000s'], [2010, '2010s'], [2020, '2020s'],
]
/** The back room's: rock and pop's own history, from its roots to now, by the decade a record came out in. */
const BACK_ERAS: [from: number, label: string][] = [
  [0, 'Before 1975'], [1975, '1975–1979'], [1980, '1980s'], [1990, '1990s'], [2000, '2000s'], [2010, '2010s'], [2020, '2020s'],
]
export const erasIn = (room: Room) => (room === 'side' ? SIDE_ERAS : room === 'back' ? BACK_ERAS : HALL_ERAS)
export const eraOf = (year: number, room: Room): string => [...erasIn(room)].reverse().find(([from]) => year >= from)![1]

/** The curator writes a work's form freely ("symphonic sketches"): the first family that names it. */
const FORMS: [RegExp, string][] = [
  [/film|score|soundtrack|television/, 'Scores'],
  [/\bep\b|single/, 'EPs and singles'],
  [/album|\blp\b/, 'Albums'],
  [/concerto for orchestra/, 'Orchestral pieces'],
  [/concert(o|ante|ino)/, 'Concertos'],
  [/ballet/, 'Ballets'],
  [/suite|dances|serenade|divertimento/, 'Suites and dances'],
  [/mass|requiem|oratorio|cantata|chor|passion|te deum|stabat|psalm/, 'Choral works'],
  [/song|lied|lieder|vocal|opera/, 'Songs and voices'],
  [/overture|prelude/, 'Overtures and preludes'],
  [/symphonic|tone poem|\bpoem|rhapsod|fantas/, 'Tone poems'],
  [/symphon|sinfoni/, 'Symphonies'],
  [/quartet|quintet|trio|sextet|septet|octet|chamber|sonata|\bduo\b/, 'Chamber music'],
  [/piano|organ|solo|[ée]tude|nocturne/, 'Solo pieces'],
  [/orchestra|variation/, 'Orchestral pieces'],
]
export function formFamily(form: string | undefined): string | undefined {
  const f = (form ?? '').toLowerCase()
  return f.trim() ? FORMS.find(([re]) => re.test(f))?.[1] ?? 'Other pieces' : undefined
}
