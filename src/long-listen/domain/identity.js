/**
 * Identity for music named in prose.
 *
 * Plain JS with identity.d.ts beside it, because the curator's validators
 * (curator/validate.js, plain JS) check a returning theme's programme against
 * what the thread already covered.
 *
 * The curator writes "Symphony No. 5 in C-sharp minor" one month and "Symphony
 * No. 5" the next. Continuity depends on recognising those as one Work, and on
 * recognising "Boulez / Vienna Philharmonic" as one Recording — otherwise a
 * returning theme cannot know what it already covered. These keys are
 * deliberately conservative: a false merge (two works treated as one) would
 * hide music from the listener, which is worse than a missed one.
 */

/** Lowercase, strip accents and punctuation, collapse spaces. */
export function fold(s) {
  return s
    .normalize('NFKD')
    .replace(/[̀-ͯ]/g, '')
    .replace(/ł/g, 'l')
    .replace(/Ł/g, 'L')
    .replace(/ø/g, 'o')
    .replace(/ß/g, 'ss')
    .toLowerCase()
    .replace(/[’'`"“”]/g, '')
    .replace(/[^a-z0-9]+/g, ' ')
    .trim()
}

const KEY_SIGNATURE = /\bin [a-g](?:[ -]?(?:sharp|flat|dur|moll))?(?: (?:major|minor))?\b/g
const NUMBER_WORDS = /\b(?:no|nr|number|op|opus)\b/g

/**
 * A nickname, bracketed or in quotes: `(Scottish)`, `[Eroica]`, `"Unfinished"`,
 * `„Neterminata”`. Taken off the raw title, before fold() strips the brackets
 * and quote marks that show where it starts and ends. Single quotes are left
 * alone: they are as often an apostrophe ("L'apprenti sorcier").
 */
const NICKNAME = /\([^)]*\)|\[[^\]]*\]|"[^"]*"|“[^”]*”|„[^“”]*[“”]|«[^»]*»/g

/** A catalogue designation closing a title: ", Op. 82", "BWV 1048", "K. 550", "D. 759", "Hob. I:104". */
const TRAILING_CATALOGUE = /[\s,;]*\b((?:op(?:us)?|bwv|kv?|d|hob|rv|hwv|woo)\.?\s*(?:[ivxlc]+\s*[:.]\s*)?\d+[a-z]?)\s*$/i

/** "No. 8" / "Nr. 8": a title's own number, which a shared opus does not override. */
const TITLE_NUMBER = /\b(?:no|nr|number)\.?\s*(\d+)/gi

/** The title without its nicknames, and the catalogue written at its end, if any. */
function splitTitle(title) {
  const plain = String(title ?? '').replace(NICKNAME, ' ').replace(/[\s,;:–—-]+$/, '')
  const m = TRAILING_CATALOGUE.exec(plain)
  if (!m) return { rest: plain, catalogue: '' }
  const rest = plain.slice(0, m.index)
  // Only a catalogue beside a number is noise in the key ("Symphony No. 5, Op. 82").
  // In "Cantata, BWV 140" it is all that tells one cantata from the next.
  return /\d/.test(rest) ? { rest, catalogue: m[1] } : { rest: plain, catalogue: m[1] }
}

/** The catalogue designation a title carries at its end, or '': "Symphony No. 8, D. 759" → "D. 759". */
export function titleCatalogue(title) {
  return splitTitle(title).catalogue
}

/** The parts of a work title that identify it, without its key, nickname, catalogue or numbering noise. */
export function workTitleKey(title) {
  return fold(splitTitle(title).rest)
    .replace(KEY_SIGNATURE, ' ')
    .replace(NUMBER_WORDS, ' ')
    .replace(/\s+/g, ' ')
    .trim()
}

export function catalogueKey(catalogue) {
  return catalogue ? fold(catalogue).replace(/\s+/g, '') : ''
}

/** Stable id for an artist of a kind: `conductor:pierre-boulez`. */
export function artistId(kind, name) {
  return `${kind}:${fold(name).replace(/ /g, '-')}`
}

export function workId(composer, title) {
  return `work:${fold(composer).replace(/ /g, '-')}:${workTitleKey(title).replace(/ /g, '-')}`
}

/**
 * Same composer, and either the same title key or the same catalogue number.
 * A title that merely contains the other ("Symphony 5" in "Symphony 5 Adagietto")
 * is NOT a match — a movement is not its symphony.
 *
 * @param {{composer: string, title: string, catalogue?: string}} a
 * @param {{composer: string, title: string, catalogue?: string}} b
 */
export function sameWork(a, b) {
  if (fold(a.composer) !== fold(b.composer)) return false
  if (workTitleKey(a.title) === workTitleKey(b.title)) return true
  // A catalogue written into the title counts when the field is empty.
  const ca = catalogueKey(a.catalogue || titleCatalogue(a.title))
  if (ca === '' || ca !== catalogueKey(b.catalogue || titleCatalogue(b.title))) return false
  // One opus can hold many pieces (Slavonic Dances, Op. 46): titles numbered
  // differently are different pieces, whatever catalogue they share.
  const na = titleNumbers(a.title)
  const nb = titleNumbers(b.title)
  return !na.length || !nb.length || na.join(' ') === nb.join(' ')
}

function titleNumbers(title) {
  return [...splitTitle(title).rest.matchAll(TITLE_NUMBER)].map((m) => String(Number(m[1])))
}

/** Who performs it, as one key: conductor | orchestra-or-ensemble | soloists. */
export function performersKey(r) {
  const soloists = r.soloists.map((s) => fold(s.name)).sort().join('+')
  return [fold(r.conductor ?? ''), fold(r.orchestra ?? r.ensemble ?? ''), soloists].join('|')
}

export function recordingId(workIdValue, r) {
  return `rec:${workIdValue.slice(5)}:${performersKey(r).replace(/ /g, '-')}`
}

/** A short, readable credit line: "Boulez · Vienna Philharmonic". */
export function creditLine(r) {
  // The order every list in the app uses (Credits' creditRows): conductor, soloists, then the orchestra.
  const parts = []
  // A soloist who directs (Pinnock at the harpsichord) is named once, as the soloist.
  if (r.conductor && !r.soloists.some((s) => fold(s.name) === fold(r.conductor))) parts.push(r.conductor)
  for (const s of r.soloists) parts.push(s.name)
  if (r.orchestra) parts.push(r.orchestra)
  else if (r.ensemble) parts.push(r.ensemble)
  return parts.join(' · ')
}

const GENERATION = new Set(['i', 'ii', 'iii', 'iv', 'jr', 'sr', 'junior', 'senior'])

/**
 * Surname, for search queries and matching: "Pierre Boulez" → "boulez". A
 * generational suffix is not a surname: "Johann Strauss II" → "strauss", as is
 * "the Elder" ("Pieter Bruegel the Elder"). Of "A / B" (a composer and the
 * orchestrator a programme bills beside them), A's.
 */
export function surname(name) {
  // "Modest Mussorgsky / Dmitri Shostakovich", as a concert billing names a work and its orchestrator: the
  // composer is the first. Spotify credits Mussorgsky, and the last word made it Shostakovich (19 November 2026).
  const words = fold(String(name ?? '').split(/\s+\/\s+/)[0]).split(' ').filter(Boolean)
  if (words.length > 2 && words[words.length - 2] === 'the' && /^(elder|younger)$/.test(words[words.length - 1])) words.splice(-2)
  while (words.length > 1 && GENERATION.has(words[words.length - 1])) words.pop()
  return words[words.length - 1] ?? ''
}

/**
 * One spelling for a name word across transliterations, for telling whether two
 * billings name one person: Rachmaninov / Rachmaninoff / Rachmaninow, Tchaikovsky /
 * Tschaikowsky / Čajkovskij, Shostakovich / Schostakowitsch, Prokofiev / Prokofjew,
 * Oistrakh / Oistrach, Khachaturian / Chatschaturjan, Scriabin / Skrjabin,
 * Schoenberg / Schönberg. Only ever compared with another key, never shown.
 */
export function nameKey(word) {
  return fold(word)
    .replace(/\s+/g, '')
    .replace(/ae/g, 'a').replace(/oe/g, 'o').replace(/ue/g, 'u')
    .replace(/tsch/g, 'c').replace(/sch/g, 'sh').replace(/tch/g, 'c').replace(/ch/g, 'c').replace(/kh/g, 'c').replace(/cz/g, 'c')
    .replace(/sc/g, 'sk').replace(/ph/g, 'f').replace(/ff$/, 'v').replace(/w/g, 'v').replace(/z/g, 's').replace(/ou/g, 'u')
    .replace(/[jy]/g, 'i').replace(/ii$/, 'i')
    .replace(/([a-z])\1+/g, '$1')
}

/** The surname as written, for a line a person reads: "Johann Strauss II" → "Strauss". */
/**
 * Names whose last word alone would say the wrong thing: "Williams" is not how
 * anyone calls Vaughan Williams, and "Adams" for John Luther Adams is John
 * Adams, who is in the same Journal ("Adams — Become Ocean", "Adams —
 * Harmonielehre", December 2026). Bach's sons go by their initials.
 */
const SHOWN_AS = [
  // A two-word surname: matched however many forenames come before it ("R. Vaughan Williams" too).
  [/(^| )vaughan williams$/, 'Vaughan Williams'],
  [/(^| )lloyd webber$/, 'Lloyd Webber'],
  // A whole name: only that person.
  [/^john luther adams$/, 'John Luther Adams'],
  [/^(carl philipp emanuel|c p e) bach$/, 'C. P. E. Bach'],
  [/^(johann christian|j c) bach$/, 'J. C. Bach'],
  [/^(wilhelm friedemann|w f) bach$/, 'W. F. Bach'],
]

// Whole names, not surnames (the back room, app/room.ts): a band is named as on its sleeve, never "Twins" for
// Cocteau Twins or "Division" for Joy Division, and an artist by the name they record under. Set by the room.
let wholeNames = false
export function nameWhole(on) { wholeNames = Boolean(on) }

export function displaySurname(name) {
  if (wholeNames) return String(name ?? '').split(/\s+\/\s+/)[0].trim()
  // The composer of "A / B" (a work and its orchestrator) is A, as surname() reads it.
  const lead = fold(String(name ?? '').split(/\s+\/\s+/)[0])
  const known = SHOWN_AS.find(([re]) => re.test(lead))
  if (known) return known[1]
  const key = surname(name)
  // Searched from the end, whole written words: "Rimsky-Korsakov" stays hyphenated.
  const written = String(name ?? '').trim().split(/\s+/).reverse().find((w) => fold(w).split(' ').pop() === key)
  return written ?? (key ? key.charAt(0).toUpperCase() + key.slice(1) : '')
}

let counter = 0
/** A fresh id for things that have no natural key (events, feedback). */
export function newId(prefix) {
  counter = (counter + 1) % 1_000_000
  const rand = Math.random().toString(36).slice(2, 8)
  return `${prefix}_${Date.now().toString(36)}${counter.toString(36)}${rand}`
}
