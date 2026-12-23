/**
 * A venue's title, as people write one. For showing only: what identifies a show, matches it with
 * Wanderlist and goes into Notion is the title exactly as the venue gave it, so nothing here can turn a
 * show into a new one.
 *
 *   IT WAS JUST AN ACCIDENT / UN SIMPLU ACCIDENT 15+  →  It Was Just an Accident · Un Simplu Accident · 15+
 */

/** Words that stay small inside a title, in the languages these venues list films in. */
const SMALL = new Set(('a an and as at but by for from in into nor of on or the to with vs '
  + 'al ale ai ca cu de din după fără în și la lui o pe pentru prin sau un unei unui '
  + 'au aux d des du et l le les une der die das und von del el las los y e il di da').split(' '))

const letters = (s) => s.replace(/[^\p{L}]/gu, '')
const shouted = (s) => { const l = letters(s); return l.length >= 5 && l === l.toUpperCase() && l !== l.toLowerCase() }
const ROMAN = /^(?=[IVXLC]{2,}$)(?:XC|XL|L?X{0,3})(?:IX|IV|V?I{0,3})$/
const capital = (w) => w.replace(/\p{L}/u, (c) => c.toUpperCase())

function calm(text) {
  if (!shouted(text)) return text
  let first = true
  return text.split(/(\s+)/).map((word) => {
    const bare = letters(word)
    if (!bare) return word
    const start = first
    first = /[:.!?|]$/.test(word)
    // XX, DJ, TVR, K7, A.G.: not words, so not to be read as one.
    if (ROMAN.test(bare) || /\d|\p{L}\.\p{L}/u.test(word) || (bare.length > 1 && !/[AEIOUYĂÂÎÀ-ÖØ-Þ]/.test(bare))) return word
    const low = word.toLowerCase()
    if (!start && SMALL.has(letters(low))) return low
    // L'ATTACHEMENT, NU-I, SPIDER-MAN: each half of its own.
    return low.split(/(['’-])/).map((part, i, all) => (i > 0 && all[i - 1] !== '-' && part.length < 3 ? part : capital(part))).join('')
  }).join('')
}

const MONTHS = ['ianuarie', 'februarie', 'martie', 'aprilie', 'mai', 'iunie', 'iulie', 'august', 'septembrie', 'octombrie', 'noiembrie', 'decembrie']

/** Does this end of a title only repeat a day the show is on anyway? */
function saysDate(text, dates) {
  const s = text.trim().toLowerCase()
  const word = s.match(/^(\d{1,2})\s+(\p{L}+)(?:\s+\d{4})?$/u)
  const figure = s.match(/^(\d{1,2})[./](\d{1,2})(?:[./]\d{2,4})?$/)
  const month = word ? MONTHS.indexOf(word[2]) + 1 : figure ? Number(figure[2]) : 0
  const day = Number((word ?? figure)?.[1])
  return month > 0 && dates.some((d) => Number(d.slice(5, 7)) === month && Number(d.slice(8, 10)) === day)
}
const same = (a, b) => a.trim().toLowerCase() === String(b ?? '').trim().toLowerCase()

const AGE = /\s+\(?(?:(\d{1,2})\s?\++|(A\.?G\.?))\)?$/

/**
 * `{ name, second, age }`. `second` is the same film in another language, split off only for films: at a
 * concert "A / B" is two bands. `age` is "15+", or "all" for A.G.
 */
export function titleOf({ title, venue, showings = [] }, kind = null) {
  const raw = String(title ?? '').trim()
  const dates = showings.map((s) => s.date).filter(Boolean)
  let text = raw, age = null
  const rated = text.match(AGE)
  if (rated && (rated[2] || Number(rated[1]) <= 21)) { age = rated[2] ? 'all' : `${rated[1]}+`; text = text.slice(0, rated.index) }
  for (;;) {
    const end = text.match(/^(.+\S)\s*(?:\s[-–—•]|\|)\s*([^|–—•]+)$/)
    if (!end || !(saysDate(end[2], dates) || same(end[2], venue))) break
    text = end[1].trim()
  }
  let second = null
  if (kind === 'movie') {
    const two = text.split(/\s+\/\s+|\s*\|\s*/)
    if (two.length === 2 && two.every((p) => p.trim())) {
      text = two[0].trim()
      second = same(two[0], two[1]) ? null : calm(two[1].trim())
    }
  }
  return { name: calm(text.trim()) || raw, second, age }
}
