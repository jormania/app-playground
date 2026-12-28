import { fold, nameKey, surname, workTitleKey } from '../domain/identity'
import type { ProposedRecording } from '../domain/types'

/**
 * Does a Spotify track carry the recording the curator proposed?
 *
 * This is the factual check behind every Spotify link in the app. The curator
 * names a work and its performers; Spotify returns tracks with a title and an
 * artist list. A track only counts if it is the right WORK *and* the right
 * PERFORMERS — "Beethoven 5" by anyone is not "Beethoven 5, Kleiber / Vienna".
 *
 *   strong   — the composer is named, the work title matches, and every named
 *              performer is credited. Accepted as the recording.
 *   probable — composer named, work mostly matches, the conductor (or first
 *              soloist) is credited but someone else isn't. Might be the same
 *              recording credited differently, might be another one by the
 *              same conductor; only the listener can say, so it is held as
 *              `unconfirmed` and never linked, played or counted until they do.
 *   none     — anything less, or a track that contradicts the proposal (another
 *              catalogue number, a release older than the recording). The UI
 *              says "not found on Spotify" rather than link a different
 *              interpretation.
 */
export interface SpotifyTrackLike {
  id: string
  name: string
  uri: string
  artists: { name: string; id?: string }[]
  album?: { id: string; name: string; release_date?: string; artists?: { name: string; id?: string }[]; album_type?: string; total_tracks?: number }
  track_number?: number
  disc_number?: number
  duration_ms?: number
  /** The id that was asked for, when Spotify relinked the track for the listener's market. */
  linked_from?: { id?: string }
}

export type MatchLevel = 'strong' | 'probable' | 'none'

// Orchestras are billed in several languages, and German runs a band's words together
// ("Gewandhausorchester", Dutch "Concertgebouworkest"): one spelling for both sides.
const ORCHESTRA_WORDS: [RegExp, string][] = [
  [/\b(\w+?)(?:orchester|orkest)\b/g, '$1 orchestra'],
  [/\bsaint\b|\bsankt\b/g, 'st'],
  [/\bwiener\b/g, 'vienna'],
  [/\bberliner\b/g, 'berlin'],
  [/\bleningrader\b/g, 'leningrad'],
  [/\bmunchner\b/g, 'munich'],
  [/\bbayerisch(?:e|en|es|er)?\b/g, 'bavarian'],
  [/\brundfunks?\b/g, 'radio'],
  [/\bceska\b/g, 'czech'],
  [/\bstaats\b/g, 'state'],
  [/\bkammer\b/g, 'chamber'],
  [/\bphilharmoniker\b/g, 'philharmonic'],
  [/\bphilharmonie\b/g, 'philharmonic'],
  [/\bphilharmonique\b/g, 'philharmonic'],
  [/\bfil(?:h)?armoni(?:a|ca|e|c)\b/g, 'philharmonic'],
  [/\bsymphoniker\b/g, 'symphony'],
  [/\bsinfonie\b/g, 'symphony'],
  [/\bsymphonie\b/g, 'symphony'],
  [/\bsymphonique\b/g, 'symphony'],
  [/\bsinfonica\b/g, 'symphony'],
  [/\borchestre\b/g, 'orchestra'],
  [/\borchester\b/g, 'orchestra'],
  [/\borquesta\b/g, 'orchestra'],
  [/\borkest\b/g, 'orchestra'],
  // Chamber groups too: the "Alban Berg Quartett" is the Alban Berg Quartet.
  [/\b(?:quartett|quatuor|quartetto|cuarteto|kvartet)\b/g, 'quartet'],
  [/\b(?:quintett|quintette|quintetto)\b/g, 'quintet'],
  [/\b(?:ensemble|ensemblet)\b/g, 'ensemble'],
]
const band = (folded: string) => ORCHESTRA_WORDS.reduce((acc, [re, to]) => acc.replace(re, to), folded)
// Words every orchestra's name may carry: not what tells one from another. "royal" goes too
// ("Concertgebouw Orchestra" was "Royal" only from 1988), unless nothing else is left.
const FILLER = new Set(['the', 'of', 'de', 'des', 'du', 'la', 'le', 'and', 'et', 'und', 'orchestra', 'radio', 'royal', 'symphony', 'philharmonic', 'national', 'chamber'])
// …but these say which of a city's orchestras it is: the London Symphony is not the London
// Philharmonic, the Orchestre National de France not Radio France's Philharmonique.
const KIND = new Set(['symphony', 'philharmonic', 'national', 'chamber'])

export function orchestraTokens(name: string): string[] {
  const all = band(fold(name)).split(' ').filter(Boolean)
  const distinctive = all.filter((t) => !FILLER.has(t))
  // "London Symphony Orchestra" → [london, symphony]; "Cleveland Orchestra" → [cleveland];
  // "Orchestre de Paris" → [paris]. Nothing distinctive ("Royal Philharmonic Orchestra"): the name itself.
  if (!distinctive.length) return all.filter((t) => t !== 'orchestra' && t !== 'the' && t !== 'of')
  return [...new Set([...distinctive, ...all.filter((t) => KIND.has(t))])]
}

function credited(artists: { name: string }[]): string {
  return ` ${artists.map((a) => band(fold(a.name))).join(' | ')} `
}

const tokens = (s: string) => s.split(' ').filter(Boolean)

/**
 * Bumped whenever matching gets better, so recordings an older matcher
 * decided about are looked at once more.
 *   2 — bracketed version notes no longer count as title words
 *   3 — the composer must be named; a contradicting catalogue number or a
 *       release older than the recording rules a track out; a near miss is
 *       held for the listener to confirm instead of being linked. Matches an
 *       older matcher accepted are re-checked (it once passed Beethoven's 7th
 *       for Sibelius's, same conductor, same orchestra).
 *   4 — "violoncello" is "cello" in a title, so "Concerto for Violoncello"
 *       is found for a cello concerto.
 *   5 — a movement number after the colon no longer passes for the work's
 *       number ("Symphony No. 2: 4. Urlicht" is not the fourth); another
 *       work's opus on a coupling album no longer rules a track out; "BWV1048"
 *       and "KV 550" read as "BWV 1048" and "K. 550"; a track naming the
 *       proposal's catalogue number is the work despite a nickname; albums
 *       past their 200th track are read to the end.
 *   6 — a work no longer runs on into a neighbour of the same title with
 *       another catalogue number (Grieg's Op. 16 beside Schumann's Op. 54).
 *   7 — a count spelt as a word is the figure ("Quattro pezzi" is "4 pezzi"),
 *       and Spotify is also searched with the figure.
 *       The album no longer speaks for a track that names another work on it
 *       (Pärt's Cantus taken for Fratres from "Tabula Rasa, Fratres, Cantus …").
 *       And the audit that followed (LONG_LISTEN.md §40): names under another
 *       transliteration; orchestras in another language or run together, and two
 *       of one city kept apart; titles in German, French and Italian, "&" for
 *       "and"; a movement after " - "; a work in another key; an excerpt on a
 *       compilation passed over; a last search by composer and work alone.
 *   8 — a composer billed with the orchestrator ("Modest Mussorgsky / Dmitri
 *       Shostakovich") is the composer: searched and credited as Mussorgsky.
 *   9 — a choice of pieces from a set ("Gymnopédies Nos. 1 and 3") is searched
 *       as the set and takes the pieces chosen; an arrangement named in the
 *       title ("orchestrated by Claude Debussy") is searched with its arranger
 *       and never matched to the original, or to another hand's.
 *  10 — a set under one title (The Four Seasons: four concertos, each its own
 *       RV number and key) is the whole set when the set is proposed; and a
 *       catalogue listed under one scheme ("RV 269, 315, 293, 297") is all of
 *       its numbers.
 *  11 — a work no longer runs on into its album neighbour (December 2026: Boulez's
 *       Dumbarton Oaks took the three movements of Berg's Chamber Concerto before
 *       it, "Concerto in E-flat" read as "concerto"). A neighbour billed under
 *       another credited composer ("Berg: …"), one without the nickname the work
 *       carries, one under another title when the proposal's is a genre and a key,
 *       or one whose numbering starts over (another work, or the same one played
 *       again), ends the run.
 *       A track billed under another composer is never the match. A run the
 *       listener confirmed keeps its album and is re-read within it.
 *  12 — in a concerto the soloist is the recording (December 2026: Joshua Bell's
 *       Symphonie espagnole with Dutoit and Montréal was held as "close" to a
 *       proposal of Sarah Chang's with the same two). A track without every named
 *       soloist is not close, whoever else it credits; a soloist is searched first.
 *  13 — an album's title is read word by word across an elision (December 2026:
 *       "Le Fabuleux destin d'Amélie Poulain" read as "damelie", so an album named
 *       "Amélie" was never found), and French, Italian and Spanish soundtrack billing
 *       ("Bande originale du film", "Colonna sonora originale") is billing.
 *  14 — a matched track that titles the work its own way ("Romanian Concerto: I. Andantino" for
 *       "Concert Românesc") takes its movements by its own title, not just the one track.
 *       An album as the work is searched as an album first (Once Upon a Time in the West: its
 *       track results were all compilations of the theme, and the original was never found).
 *  15 — the same, mended: an album found as an album kept its album on the track that stands for
 *       it (14 marked every such album not found, Under the Skin among them); looked at again.
 *  16 — an album as the work is never a single, and the fullest of equal matches wins (Once Upon a Time
 *       in the West's one-track releases); a run the listener confirmed is re-read from its own track
 *       when no title names the curator's work ("Ligeti: Romanian Concerto" for "Concert Românesc").
 *  17 — an album named with its translation in brackets ("C'era una volta il West (Once Upon a Time in
 *       the West)") agrees with either title billed alone.
 *  23 — of albums alike in title, maker and strength, the one nearer the curator's length, not the fuller
 *       (NEU!'s 1972 debut, not the 39-track box set also titled "NEU!").
 *  24 — a number closing an album's title is another record ("NEU! '86", "NEU! 2" are not "NEU!").
 *  25 — but "+ 4" is bonus tracks: "Nova + 4 (Extended Version)" is Nova (24 had refused it).
 */
export const MATCHER_VERSION = 25

/**
 * The curator often adds a version note in brackets — "(original piano
 * version)", "[orch. Ravel]" — that Spotify's track names never carry. They
 * describe the recording, not the work's title, so matching ignores them.
 * (`workTitleKey` drops them too now; this stays for the catalogue spelling, which runs first.)
 */
function matchTitle(title: string): string {
  return title.replace(/\([^)]*\)|\[[^\]]*\]/g, ' ')
}

/**
 * One word for one thing, whatever language the title is billed in: DG bills
 * "Klavierkonzert Nr. 5", Erato "Quatuor à cordes", the curator "Piano Concerto
 * No. 5" and "String Quartet". German compounds come apart first. Applied to
 * both sides, on folded text, so only the spelling changes, never the claim.
 */
const SAME_WORD: [RegExp, string][] = [
  [/\b(klavier|violin|violoncello|cello|bratschen|viola|horn|klarinetten|floten|oboen|trompeten|fagott|harfen|orgel|doppel|tripel)(konzert|sonate|trio|quartett|quintett)\b/g, '$1 $2'],
  [/\bstreich(quartett|quintett|sextett|trio|orchester)\b/g, 'string $1'],
  [/\bviolon(?:cello|celle|cel)\b/g, 'cello'],
  [/\bvioloncelo\b/g, 'cello'],
  [/\bklavier\b|\bpianoforte\b/g, 'piano'],
  [/\bviolin[eo]?\b|\bviolon\b/g, 'violin'],
  [/\bbratschen?\b/g, 'viola'],
  [/\bklarinetten?\b|\bclarinette\b|\bclarinetto\b/g, 'clarinet'],
  [/\bfloten?\b|\bflote\b|\bflauto\b/g, 'flute'],
  [/\boboen\b/g, 'oboe'],
  [/\btrompeten?\b|\btromba\b|\btrompette\b/g, 'trumpet'],
  [/\bfagott\b|\bbasson\b|\bfagotto\b/g, 'bassoon'],
  [/\bharfen?\b|\bharpe\b|\barpa\b/g, 'harp'],
  [/\borgel\b|\borgue\b|\borgano\b/g, 'organ'],
  [/\bdoppel\b/g, 'double'],
  [/\btripel\b/g, 'triple'],
  [/\b(?:sinfonie|symphonie|sinfonia|symfonie|simfonia|symphonia|szimfonia)\b/g, 'symphony'],
  [/\b(?:konzert|concierto|concert|koncert|koncerto)\b/g, 'concerto'],
  [/\b(?:sonate|sonaten)\b/g, 'sonata'],
  [/\b(?:quartett|quatuor|quartetto|cuarteto|kvartet)\b/g, 'quartet'],
  [/\b(?:quintett|quintette|quintetto)\b/g, 'quintet'],
  [/\b(?:sextett|sextuor|sestetto)\b/g, 'sextet'],
  [/\b(?:messe|missa|messa|misa)\b/g, 'mass'],
  [/\b(?:ouverture|overtura|obertura)\b/g, 'overture'],
  [/\b(?:prelude|praludium|preludio|preludium)\b/g, 'prelude'],
  [/\b(?:fuge|fuga)\b/g, 'fugue'],
  [/\b(?:variationen|variazioni|variaciones|variacoes)\b/g, 'variations'],
  [/\b(?:cordes|archi|streicher|strings)\b/g, 'string'],
  [/\b(?:orchester|orchestre|orchestra|orquesta)\b/g, 'orchestra'],
]
const SAME_WORD_KEYS = (s: string) => SAME_WORD.reduce((acc, [re, to]) => acc.replace(re, to), s)
const sameWords = (s: string) => numerals(SAME_WORD_KEYS(stripKeys(s)))

/**
 * Words a title is held together with, in any language, and the single letters
 * left of an apostrophe: they say nothing of which work it is, so a title isn't
 * a lesser match for "&" where the curator wrote "and", or "für" for "for".
 */
const GLUE = new Set(['and', 'und', 'et', 'e', 'y', 'the', 'a', 'an', 'of', 'de', 'des', 'du', 'la', 'le', 'les', 'il', 'lo', 'der', 'die', 'das', 'dem', 'den', 'for', 'fur', 'pour', 'per', 'para', 'in', 'en', 'on', 'to', 'von', 'zu', 'di', 'del', 'della', 'da', 'op', 'no', 'nr'])
const significant = (ts: string[]) => {
  const kept = ts.filter((t) => !GLUE.has(t) && (t.length > 1 || /\d/.test(t)))
  return kept.length ? kept : ts
}

/**
 * The key a title names, as one spelling: "c#m", "ebM", or "c" when no mode is
 * said ("Symphony in C"). Read from English ("in E-flat major"), German ("Es-Dur",
 * "h-Moll": H is B, B is B-flat), French ("en sol mineur") and Italian ("in re
 * maggiore"). Folded text; ♭ and ♯ are spelt out before folding (`spelt`).
 */
const SOLFEGE: Record<string, string> = { ut: 'c', do: 'c', re: 'd', mi: 'e', fa: 'f', sol: 'g', la: 'a', si: 'b' }
const MODE: Record<string, string> = { major: 'M', dur: 'M', majeur: 'M', maggiore: 'M', minor: 'm', moll: 'm', mineur: 'm', minore: 'm' }
const KEY_PATTERNS: { re: RegExp; read: (m: RegExpMatchArray) => string }[] = [
  { re: /\b([a-h])(is|es|s)? (dur|moll)\b/, read: (m) => germanKey(m[1], m[2]) + MODE[m[3]] },
  { re: /\b(?:en )?(ut|do|re|mi|fa|sol|la|si)(?: (diese|bemol))? (majeur|mineur)\b/, read: (m) => SOLFEGE[m[1]] + (m[2] === 'diese' ? '#' : m[2] ? 'b' : '') + MODE[m[3]] },
  { re: /\b(?:in )?(do|re|mi|fa|sol|la|si)(?: (diesis|bemolle))? (maggiore|minore)\b/, read: (m) => SOLFEGE[m[1]] + (m[2] === 'diesis' ? '#' : m[2] ? 'b' : '') + MODE[m[3]] },
  { re: /\b(?:in )?([a-g])(?: (sharp|flat))? (major|minor)\b/, read: (m) => m[1] + (m[2] === 'sharp' ? '#' : m[2] ? 'b' : '') + MODE[m[3]] },
  { re: /\bin ([a-g])(?: (sharp|flat))?\b(?! (?:major|minor))/, read: (m) => m[1] + (m[2] === 'sharp' ? '#' : m[2] ? 'b' : '') },
]
function germanKey(letter: string, suffix?: string): string {
  if (letter === 'h') return 'b'
  if (letter === 'b' && !suffix) return 'bb'
  if (suffix === 'is') return `${letter}#`
  if (suffix === 'es' || suffix === 's') return `${letter}b`
  return letter
}
const spelt = (s: string) => s.replace(/♭/g, ' flat').replace(/♯/g, ' sharp')

export function keyOf(title: string): string | undefined {
  const t = fold(spelt(title))
  for (const { re, read } of KEY_PATTERNS) {
    const m = t.match(re)
    if (m) return read(m)
  }
  return undefined
}
function stripKeys(folded: string): string {
  return KEY_PATTERNS.reduce((acc, { re }) => acc.replace(new RegExp(re.source, 'g'), ' '), folded)
}

/** Two keys that can't both be right: another tonic, or another mode where both say one. */
export function keysDiffer(a: string | undefined, b: string | undefined): boolean {
  if (!a || !b) return false
  const tonic = (k: string) => k.replace(/[Mm]$/, '')
  const mode = (k: string) => (/[Mm]$/.test(k) ? k.slice(-1) : '')
  return tonic(a) !== tonic(b) || Boolean(mode(a) && mode(b) && mode(a) !== mode(b))
}

/**
 * A count is spelt as a word in one title and a figure in another: the curator's
 * "Quattro pezzi su una nota sola" is Spotify's "4 pezzi (su una nota sola)", "Vier
 * letzte Lieder" is often "4 letzte Lieder". The words, in the languages titles are
 * written in, read as figures. "One" isn't among them: un, uno, ein are as often articles.
 */
const NUMERALS: [RegExp, string][] = [
  [/\b(?:due|two|zwei|deux|dos)\b/gi, '2'],
  [/\b(?:tre|three|drei|trois|tres)\b/gi, '3'],
  [/\b(?:quattro|four|vier|quatre|cuatro)\b/gi, '4'],
  [/\b(?:cinque|five|f(?:u|ü)nf|cinq|cinco)\b/gi, '5'],
  [/\b(?:sei|six|sechs|seis)\b/gi, '6'],
  [/\b(?:sette|seven|sieben|sept|siete)\b/gi, '7'],
  [/\b(?:otto|eight|acht|huit|ocho)\b/gi, '8'],
  [/\b(?:nove|nine|neun|neuf|nueve)\b/gi, '9'],
  [/\b(?:dieci|ten|zehn|dix|diez)\b/gi, '10'],
  [/\b(?:dodici|twelve|zw(?:o|ö)lf|douze|doce)\b/gi, '12'],
]
export const numerals = (s: string): string => NUMERALS.reduce((acc, [re, to]) => acc.replace(re, to), s)

/**
 * Spotify spells catalogue numbers several ways — "BWV1048" for "BWV 1048",
 * "KV 550" for "K. 550" — and each spelling folds to different words, so the
 * same number would count as missing from the title. One spelling for both
 * sides before the words are compared.
 */
function catalogueSpelling(title: string): string {
  return title
    .replace(/\b(bwv|kv|k|hob|rv|wwv|op|d|l)\.?(?=\d)/gi, '$1 ')
    .replace(/\bkv\b/gi, 'K')
}

/**
 * Where a track name's movement begins: at the first colon, dash or slash set off
 * by spaces that a numbered movement follows ("…: IV. Adagietto", "… Op. 92 - 2.
 * Allegretto", as older and budget releases bill them). The first, so a dash inside
 * the movement's own name ("I. Adagio - Moderato") is never taken for the break.
 * -1 when no numbered movement follows any.
 */
function movementAt(trackName: string): { at: number; width: number } {
  for (const m of trackName.matchAll(/\s*:\s*|\s+[-–—/]\s+/g)) {
    const at = m.index ?? -1
    if (movementNumber(trackName.slice(at + m[0].length)) !== undefined) return { at, width: m[0].length }
  }
  return { at: -1, width: 0 }
}

/**
 * The part of a track name that names the work. "Symphony No. 2 in C Minor:
 * 4. Urlicht" is the second symphony's fourth movement, and the "4" must not
 * pass for "Symphony No. 4" — so a numbered movement after the last colon (or
 * " - ") is left out. Only a numbered movement: in "Bach: Brandenburg Concerto
 * No. 3" or "Pictures at an Exhibition: Promenade I" what follows the colon is
 * the work, or part of its name, and stays.
 */
export function workPart(trackName: string): string {
  const { at } = movementAt(trackName)
  return at < 0 ? trackName : trackName.slice(0, at)
}

/** The track's own movement number, when it names one after its work: "…: IV. Adagietto" → 4. */
function movementOf(trackName: string): number | undefined {
  const { at, width } = movementAt(trackName)
  return movementNumber(at < 0 ? trackName : trackName.slice(at + width))
}

/** The title's words that identify the work, both spellings considered. */
function titleWords(title: string): string[] {
  return significant(tokens(sameWords(workTitleKey(catalogueSpelling(matchTitle(spelt(title)))))))
}

/** How much of the work's identifying title appears in a track (or album) name, 0..1. */
export function workOverlap(workTitle: string, trackName: string): number {
  const want = titleWords(workTitle)
  if (want.length === 0) return 0
  const name = catalogueSpelling(spelt(workPart(trackName)))
  const have = new Set(tokens(sameWords(workTitleKey(name))).concat(tokens(sameWords(fold(name)))))
  return want.filter((t) => have.has(t)).length / want.length
}

// Catalogue schemes and billing notes a track adds to a title: never a title of its own.
const CATALOGUE_WORDS = new Set(['op', 'opus', 'bwv', 'k', 'kv', 'd', 'l', 'hob', 'rv', 'wwv', 'hwv', 'woo', 'sz', 'bb', 'trv', 'jw', 'fs', 'b', 's', 'm', 'z', 'posth', 'version', 'live', 'remastered', 'remaster', 'arr', 'orch', 'ed', 'edition'])

// What a title is made of when it says only what kind of piece it is: "Symphony in C",
// "Cello Concerto", "String Quartet in G minor". Such a title is the work only with its key.
const GENRE = new Set(['symphony', 'concerto', 'sonata', 'quartet', 'quintet', 'sextet', 'trio', 'octet', 'suite', 'mass', 'overture', 'serenade', 'piano', 'violin', 'cello', 'viola', 'flute', 'oboe', 'clarinet', 'horn', 'trumpet', 'bassoon', 'harp', 'organ', 'string', 'double', 'triple', 'chamber', 'orchestra', 'small'])

/**
 * A track whose work is in another key than the proposal's ("Piano Concerto No. 26
 * in D Major" for "Piano Concerto in D minor"), or — when the proposal's title is
 * only a genre and a key ("Symphony in C") — whose title names something more and
 * no key ("Symphony in Three Movements"): another work, whatever else agrees. A
 * track naming the proposal's own catalogue number is the work, whatever key the
 * proposal gave it.
 */
export function keyContradicts(p: Pick<ProposedRecording, 'work' | 'catalogue' | 'composer'>, trackName: string): boolean {
  const want = keyOf(p.work)
  if (!want || catalogueAgrees({ ...p, soloists: [] }, trackName)) return false
  const have = keyOf(workPart(trackName))
  if (have) return keysDiffer(want, have)
  if (!titleWords(p.work).every((t) => GENRE.has(t)) || keyOf(trackName)) return false
  // The title as the track bills it, before any movement and without the composer's name ("Elgar: Cello Concerto").
  const composer = nameKey(surname(p.composer))
  const head = trackName.split(/\s*:\s*|\s+[-–—/]\s+/).find((part) => !tokens(fold(part)).every((t) => nameKey(t) === composer)) ?? trackName
  return significant(tokens(sameWords(workTitleKey(catalogueSpelling(spelt(head))))))
    .some((t) => !GENRE.has(t) && !CATALOGUE_WORDS.has(t) && !/^\d+$/.test(t) && nameKey(t) !== composer)
}

/** Is this person credited among these artists (by surname)? */
export function isCredited(name: string, artists: { name: string }[]): boolean {
  return personCredited(name, credited(artists))
}

function personCredited(name: string, credits: string): boolean {
  const last = surname(name)
  if (last.length < 2) return false
  // Spelt as credited, or under another transliteration ("Rachmaninoff", "Tschaikowsky", "Oistrach").
  const key = nameKey(last)
  return credits.split(/[\s|]+/).some((w) => w === last || (w.length > 1 && nameKey(w) === key))
}

function orchestraCredited(name: string, credits: string): boolean {
  const toks = orchestraTokens(name)
  return toks.length > 0 && toks.every((t) => new RegExp(`\\b${t}\\b`).test(credits))
}

export interface MatchResult {
  level: MatchLevel
  work: number
  composer: boolean
  missing: string[]
}

// Catalogue schemes common in track titles: "Op. 92", "BWV 1048", "K. 550", "D. 944", "L. 109", "Hob. I:104".
const CATALOGUE = /\b(op|opus|bwv|k|kv|d|l|hob|s|rv|wwv)\.?\s*([ivx]+:)?\s*(\d+)/gi

/** Catalogue numbers named in a text, as "op 92", "bwv 1048" … */
function catalogueNumbers(text: string): Set<string> {
  const out = new Set<string>()
  for (const m of text.matchAll(CATALOGUE)) {
    const scheme = m[1].toLowerCase().replace(/^opus$/, 'op').replace(/^kv$/, 'k')
    out.add(`${scheme} ${(m[2] ?? '').toLowerCase()}${Number(m[3])}`)
    // A list under one scheme: "RV 269, 315, 293, 297" (The Four Seasons) is four RV numbers, not one —
    // read as one, every concerto but the first contradicted the proposal (December 2026). Never a year.
    const rest = /^(?:\s*(?:,|&|and)\s*\d{1,4}\b(?![.:]))+/i.exec(text.slice((m.index ?? 0) + m[0].length))
    if (rest) for (const n of rest[0].match(/\d+/g) ?? []) if (!/^(1[6-9]|20)\d\d$/.test(n)) out.add(`${scheme} ${(m[2] ?? '').toLowerCase()}${Number(n)}`)
  }
  return out
}

/**
 * Does the track name the proposal's own catalogue number? "Concerto for
 * Violin, Cello and Orchestra in A minor, Op. 102" shares one word with
 * "Double Concerto", and is the same work: the number says so.
 */
export function catalogueAgrees(p: ProposedRecording, trackText: string): boolean {
  const want = catalogueNumbers(`${p.catalogue ?? ''} ${p.work}`)
  if (!want.size) return false
  for (const h of catalogueNumbers(trackText)) if (want.has(h)) return true
  return false
}

const schemeOf = (n: string) => n.split(' ')[0]

/**
 * Does the track name a catalogue number of the same scheme as the proposal's,
 * but a different one?
 *
 * The album is a weaker witness than the track. A coupling is billed with
 * both works' numbers — "Symphony No. 5, Op. 67 & Symphony No. 7, Op. 92" —
 * so another opus on the album says nothing against this track. It is only
 * heard for a scheme the track's own name doesn't use (a track named "I. Poco
 * sostenuto" leaves the album to say which work it is), and only when none of
 * the album's numbers of that scheme is the proposal's.
 */
export function catalogueContradicts(p: ProposedRecording, trackText: string, albumText = ''): boolean {
  const want = catalogueNumbers(`${p.catalogue ?? ''} ${p.work}`)
  if (!want.size) return false
  const wanted = (scheme: string) => [...want].filter((w) => schemeOf(w) === scheme)
  const have = catalogueNumbers(trackText)
  for (const h of have) {
    const same = wanted(schemeOf(h))
    if (same.length && !same.includes(h)) return true
  }
  const named = new Set([...have].map(schemeOf))
  const onAlbum = [...catalogueNumbers(albumText)].filter((h) => !named.has(schemeOf(h)))
  for (const scheme of new Set(onAlbum.map(schemeOf))) {
    const same = wanted(scheme)
    if (same.length && !onAlbum.some((h) => schemeOf(h) === scheme && same.includes(h))) return true
  }
  return false
}

/** The numbers after "No." in a title: "String Quartet No. 7, Op. 59 No. 1" → 7, 1. */
function numberedAs(text: string): Set<number> {
  return new Set([...text.matchAll(/\b(?:no|nr|nos)\.?\s*(\d+)/gi)].map((m) => Number(m[1])))
}

/**
 * Does the track's own name identify the proposal's work by its catalogue
 * number? Then a title spelt differently — a nickname the curator added
 * ("Eroica"), a key left out — doesn't make it a lesser match. Guarded twice:
 * nothing may contradict it, and a numbered work must not be another of the
 * same opus (Op. 59 No. 1 and No. 2 are two quartets under one number).
 */
function catalogueIdentifies(p: ProposedRecording, trackName: string, albumName = ''): boolean {
  const name = workPart(trackName)
  if (!catalogueAgrees(p, name) || catalogueContradicts(p, trackName, albumName)) return false
  const want = numberedAs(`${p.work} ${p.catalogue ?? ''}`)
  const have = numberedAs(name)
  return !want.size || !have.size || [...want].every((n) => have.has(n))
}

/** A release can't come before the recording on it: a proposed 1987 recording isn't on a 1964 album. */
function releasedTooEarly(p: ProposedRecording, track: SpotifyTrackLike): boolean {
  const recorded = Number(/\b(1[89]\d\d|20\d\d)\b/.exec(p.year ?? '')?.[1])
  const released = Number(track.album?.release_date?.slice(0, 4))
  return Boolean(recorded && released && released < recorded - 1)
}

/**
 * The album speaks for a track named only by its movement ("I. Allegro"). It doesn't for a
 * track that names another work the album also lists: on "Arvo Pärt: Tabula Rasa, Fratres,
 * Cantus in memoriam Benjamin Britten", the track "Cantus in memoriam Benjamin Britten" is
 * not Fratres, though the album names both (29 October 2026; it was offered as a near match).
 */
export function namesAnotherWork(p: Pick<ProposedRecording, 'work'>, track: Pick<SpotifyTrackLike, 'name' | 'album'>): boolean {
  if (!track.album) return false
  return workOverlap(p.work, track.name) < 0.5 && workOverlap(workPart(track.name), track.album.name) >= 0.75
}

/**
 * A choice of pieces from a set: "Gymnopédies Nos. 1 and 3" → {1, 3}. Undefined
 * for a work that is not one ("Symphony No. 5"). The pieces are each a track of
 * their own, numbered in the set ("3 Gymnopédies: No. 3, Lent et grave").
 */
export function selectionOf(work: string): Set<number> | undefined {
  const m = /\b(?:nos|nrs|nn)\.?\s*(\d+(?:\s*(?:,|&|and|et|und|e|y)\s*\d+)+)/i.exec(work)
  return m ? new Set((m[1].match(/\d+/g) ?? []).map(Number)) : undefined
}

/** The work as a set, the choice taken out: "Gymnopédies (orchestrated by Claude Debussy)". */
export function setTitle(work: string): string {
  return work.replace(/\b(?:nos|nrs|nn)\.?\s*\d+(?:\s*(?:,|&|and|et|und|e|y)\s*\d+)+/i, ' ').replace(/\s+/g, ' ').trim()
}

/** A piece's number in its set, as the track names it: "3 Gymnopédies: No. 3, Lent et grave" → 3. */
function pieceNumber(name: string): number | undefined {
  const all = [...name.matchAll(/\b(?:no|nr|n°)\.?\s*(\d+)/gi)]
  return all.length ? Number(all[all.length - 1][1]) : undefined
}

/** Who arranged it, as the title says: "(orchestrated by Claude Debussy)" → the name and how. */
export function arrangerOf(work: string): { name: string; orchestration: boolean } | undefined {
  const m = /\b(orchestrated|orch\.?|arranged|arr\.?|transcribed|instrumented)\s+(?:by\s+)?([^),;:]+)/i.exec(work)
  if (!m || !surname(m[2])) return undefined
  return { name: m[2].trim(), orchestration: /^(orch|instrument)/i.test(m[1]) }
}

const ORCHESTRAL = /\b(orchest|philharm|symphon|sinfoni|filarmon|kapelle|staatskapelle|ensemble|camerata|consort|academy|akademie)/

/**
 * The track is the arrangement the proposal names, or may be. Gymnopédies
 * "orchestrated by Claude Debussy" were matched to Aldo Ciccolini at the
 * piano (28 November 2026). The arranger named on the track (in its title,
 * its album's or its credits) is the arrangement. Another hand named there
 * ("Orch. Ducros") is not. An orchestration may also stand unnamed when an
 * orchestra plays it: Pictures at an Exhibition is often billed without
 * Ravel. A soloist alone is never an orchestration.
 */
export function arrangementFits(p: Pick<ProposedRecording, 'work'>, track: SpotifyTrackLike): boolean {
  const a = arrangerOf(p.work)
  if (!a) return true
  const credits = credited(track.artists)
  const titles = ` ${fold(`${track.name} ${track.album?.name ?? ''}`)} `
  if (personCredited(a.name, credits) || personCredited(a.name, titles)) return true
  if (/\b(orch|arr|transcr|instrument)/.test(titles)) return false
  return a.orchestration && track.artists.some((x) => ORCHESTRAL.test(fold(x.name)))
}

export function matchTrack(track: SpotifyTrackLike, p: ProposedRecording): MatchResult {
  const credits = credited(track.artists)
  // Classical tracks often carry the work in the album name and only the
  // movement in the track name ("I. Allegro con brio"); take the better of the two.
  // A track whose own name carries the proposal's catalogue number is the work,
  // however else its title is spelt.
  // A choice of pieces from a set is read as the set: each piece is a track of its own (workTracks takes the chosen).
  const title = selectionOf(p.work) ? setTitle(p.work) : p.work
  const work = catalogueIdentifies(p, track.name, track.album?.name)
    ? 1
    : Math.max(workOverlap(title, track.name), track.album && !namesAnotherWork(p, track) ? workOverlap(title, track.album.name) * 0.95 : 0)
  // The composer is credited as an artist on nearly every classical track; a
  // few older uploads only name them in the title. Either will do — but one of
  // them must, or "Symphony No. 7" by the right conductor could be anyone's.
  const titles = `${track.name} ${track.album?.name ?? ''}`
  const composer = personCredited(p.composer, credits) || personCredited(p.composer, ` ${fold(titles)} `)
  const missing: string[] = []
  if (p.conductor && !personCredited(p.conductor, credits)) missing.push(p.conductor)
  if (p.orchestra && !orchestraCredited(p.orchestra, credits)) missing.push(p.orchestra)
  if (p.ensemble && !orchestraCredited(p.ensemble, credits)) missing.push(p.ensemble)
  for (const s of p.soloists) if (!personCredited(s.name, credits)) missing.push(s.name)

  // In a concerto the soloist is the recording: the same conductor and orchestra with another
  // violinist is another recording, never a near one (version 12). Elsewhere the conductor leads.
  const lead = p.soloists[0]?.name ?? p.conductor ?? p.ensemble ?? p.orchestra
  const leadOk = lead ? !missing.includes(lead) && p.soloists.every((s) => !missing.includes(s.name)) : false

  let level: MatchLevel = 'none'
  if (!composer || billedUnderAnother(p, track) || !arrangementFits(p, track) || catalogueContradicts(p, track.name, track.album?.name) || keyContradicts(p, track.name) || releasedTooEarly(p, track)) level = 'none'
  else if (work >= 0.99 && missing.length === 0) level = 'strong'
  else if (work >= 0.75 && leadOk) level = 'probable'
  return { level, work, composer, missing }
}

const RANK: Record<MatchLevel, number> = { none: 0, probable: 1, strong: 2 }

/** The best candidate, or null when none is good enough to link. */
export function bestTrack(candidates: SpotifyTrackLike[], p: ProposedRecording): { track: SpotifyTrackLike; result: MatchResult } | null {
  let best: { track: SpotifyTrackLike; result: MatchResult } | null = null
  for (const track of candidates) {
    const result = matchTrack(track, p)
    if (result.level === 'none') continue
    if (!best || RANK[result.level] > RANK[best.result.level] || (result.level === best.result.level && result.work > best.result.work)) {
      best = { track, result }
    }
  }
  return best
}

/**
 * Of an album's tracks, the ones that make up the work: the run of
 * consecutive tracks around the matched one that carry the work's title.
 * Falls back to the matched track alone. Given the proposal, a track naming
 * its catalogue number carries the work too, as it does for `matchTrack` —
 * otherwise a work matched that way would shrink to the one movement found.
 */
export function workTracks(albumTracks: SpotifyTrackLike[], matched: SpotifyTrackLike, workTitle: string, p?: ProposedRecording): SpotifyTrackLike[] {
  const ordered = [...albumTracks].sort((a, b) => (a.disc_number ?? 1) - (b.disc_number ?? 1) || (a.track_number ?? 0) - (b.track_number ?? 0))
  const at = ordered.findIndex((t) => t.id === matched.id)
  if (at < 0) return [matched]
  // A choice of pieces from a set: of the set's tracks around the matched one, the pieces chosen, in order.
  const chosen = selectionOf(workTitle)
  if (chosen) {
    const ofSet = (t: SpotifyTrackLike) => workOverlap(setTitle(workTitle), t.name) >= 0.99
    if (ofSet(ordered[at])) {
      let s = at
      let e = at
      while (s > 0 && ofSet(ordered[s - 1])) s--
      while (e < ordered.length - 1 && ofSet(ordered[e + 1])) e++
      const picked = ordered.slice(s, e + 1).filter((t) => chosen.has(pieceNumber(t.name) ?? -1))
      if (picked.length) return picked
    }
  }
  const fits = (t: SpotifyTrackLike) => workOverlap(workTitle, t.name) >= 0.99 || Boolean(p && catalogueIdentifies(p, t.name))
  if (!fits(ordered[at])) {
    // The matched track titles the work its own way ("Romanian Concerto: I. Andantino" for the curator's
    // "Concert Românesc", December 2026): its movements are the tracks that carry that title, read as the work.
    const own = workPart(ordered[at].name).replace(/[\s:–—-]+$/, '')
    // Never when the proposal is that one movement ("the Adagietto"): then the track alone is the work.
    const oneMovement = Boolean(p) && workOverlap(p!.work, movementTitle(ordered[at].name)) > 0
    if (own && own !== ordered[at].name && !oneMovement && workOverlap(own, ordered[at].name) >= 0.99) {
      const run = workTracks(albumTracks, matched, own, p && { ...p, work: own })
      if (run.length > 1) return run
    }
    return movementRun(ordered, at) ?? [matched]
  }
  // A neighbour with the same title can still be another work: Grieg's and Schumann's piano
  // concertos are both "in A minor" on one album, Brahms's and Tchaikovsky's violin concertos
  // both "in D". A different number of the matched track's own scheme (Op. 54 beside Op. 16),
  // or one the proposal rules out, ends the run.
  const own = catalogueNumbers(ordered[at].name)
  // A set under one title — The Four Seasons is four concertos, each with its own RV number and key — is one
  // work when the proposal names the set: not by key, not by a title of genre words alone ("Cello Concerto"
  // beside another), and only across tracks that all carry the set's title (December 2026: Kennedy's Four
  // Seasons played only Winter).
  const setPhrase = p && !keyOf(p.work) && !titleWords(p.work).every((t) => GENRE.has(t)) ? ` ${workTitleKey(matchTitle(p.work))} ` : ''
  const namesSet = (t: SpotifyTrackLike) => Boolean(setPhrase.trim()) && ` ${workTitleKey(matchTitle(t.name))} `.includes(setPhrase)
  const here = ordered[at]
  // Another work on the album, however much of the title it shares (version 11, the Dumbarton Oaks run).
  const nickname = p ? nicknameOf(p.work) : undefined
  const carriesNick = (t: SpotifyTrackLike) => Boolean(nickname) && fold(workPart(t.name)).includes(nickname!)
  const genreOnly = Boolean(p) && titleWords(p!.work).every((t) => GENRE.has(t))
  const another = (t: SpotifyTrackLike) =>
    Boolean(p && billedUnderAnother(p, t) && !billedUnderAnother(p, here)) ||
    (carriesNick(here) && !carriesNick(t)) ||
    (genreOnly && headOf(t.name) !== headOf(here.name))
  const sameWork = (t: SpotifyTrackLike) => {
    if (namesSet(ordered[at]) && namesSet(t)) return !(p && catalogueContradicts(p, t.name))
    if (another(t)) return false
    for (const h of catalogueNumbers(t.name)) {
      const mine = [...own].filter((o) => schemeOf(o) === schemeOf(h))
      if (mine.length && !mine.includes(h)) return false
    }
    // Another key is another work too: Mozart's D minor concerto beside his D major.
    if (keysDiffer(keyOf(workPart(t.name)), keyOf(workPart(ordered[at].name)))) return false
    return !(p && catalogueContradicts(p, t.name))
  }
  const joins = (t: SpotifyTrackLike) => fits(t) && sameWork(t)
  // Numbering that starts over is the next work ("III." then "I."), or the same work played again (a
  // second take, a live encore): one performance is one run. Not in a work in parts, nor in a set the
  // proposal names, whose concertos each count from "I." again.
  const startsOver = (before: SpotifyTrackLike, after: SpotifyTrackLike) => {
    const a = movementOf(before.name)
    const b = movementOf(after.name)
    if (a === undefined || b === undefined || b > a) return false
    if (namesSet(before) && namesSet(after)) return false
    return !IN_PARTS.test(headOf(before.name)) && !IN_PARTS.test(headOf(after.name))
  }
  let start = at
  let end = at
  while (start > 0 && joins(ordered[start - 1]) && !startsOver(ordered[start - 1], ordered[start])) start--
  while (end < ordered.length - 1 && joins(ordered[end + 1]) && !startsOver(ordered[end], ordered[end + 1])) end++
  return ordered.slice(start, end + 1)
}

/**
 * The person a track is billed under ahead of its work, when that person is credited on the
 * track and isn't the proposal's composer: "Berg: Chamber Concerto…" on Boulez's Berg/Stravinsky
 * album → "Berg". Never a work's own title ("Má vlast: Vltava"), which no artist is called.
 */
export function billedUnderAnother(p: Pick<ProposedRecording, 'composer' | 'work'>, track: Pick<SpotifyTrackLike, 'name' | 'artists' | 'album'>): boolean {
  const credits = credited(track.artists)
  // The composer credited on the track itself: theirs, whoever else the title or album names.
  if (personCredited(p.composer, credits)) return false
  const arranger = arrangerOf(p.work)
  const other = (name: string) => !personCredited(p.composer, ` ${name} `) && !(arranger && personCredited(arranger.name, ` ${name} `))
  const m = /^([^:]{2,40}?)\s*:\s+\S/.exec(track.name)
  if (m) {
    const head = fold(m[1]).trim()
    const words = tokens(head)
    if (words.length && words.length <= 3 && !words.some((w) => /\d/.test(w)) && other(head) &&
      (personCredited(head, credits) || track.artists.some((a) => nameKey(surname(a.name)) === nameKey(words[words.length - 1])))) return true
  }
  // A coupling billed by composer ("Berg: Chamber Concerto / Stravinsky: Dumbarton Oaks"): a track
  // crediting one of the album's other composers, and not this one, is that composer's work.
  const album = ` ${fold((track.album?.name ?? '').replace(/\s*:/g, ' zzbilledzz '))} `
  return track.artists.some((a) => {
    const last = fold(surname(a.name))
    return last.length > 1 && album.includes(` ${last} zzbilledzz `) && other(last)
  })
}

/** The nickname a title carries in quotes: 'Concerto in E-flat "Dumbarton Oaks"' → "dumbarton oaks". */
function nicknameOf(title: string): string | undefined {
  const all = [...title.matchAll(/["“”„«»]([^"“”„«»]{2,40})["“”„«»]/g)]
  return all.length ? fold(all[all.length - 1][1]).trim() : undefined
}

/** A track's title before its movement, as words: what tells two works on one album apart. */
const headOf = (name: string) => tokens(fold(workPart(name))).join(' ')
// A work in parts or books numbers each part's movements afresh: "Part I: 1." then "Part II: 1.".
const IN_PARTS = /\b(part|pt|teil|partie|parte|book|buch|livre|act|akt|acte|atto)\b/

const ROMAN: Record<string, number> = { i: 1, ii: 2, iii: 3, iv: 4, v: 5, vi: 6, vii: 7, viii: 8, ix: 9, x: 10, xi: 11, xii: 12 }

/**
 * A run of the work's tracks that begins past its first movement: the Adagietto
 * alone on a compilation, not the symphony. Such an album is passed over for the
 * work. Not when the proposal is that movement ("the Adagietto from Symphony No.
 * 5"), and never for a work with no numbered movements.
 */
export function isExcerpt(run: SpotifyTrackLike[], p?: Pick<ProposedRecording, 'work'>): boolean {
  if (!run.length) return false
  const first = movementOf(run[0].name)
  if (first === undefined || first <= 1) return false
  if (!p) return true
  const movement = new Set(significant(tokens(sameWords(fold(movementTitle(run[0].name))))).filter((t) => !/^\d+$/.test(t) && !(t in ROMAN)))
  return !titleWords(p.work).some((t) => movement.has(t))
}

/** "III. Allegro" → 3, "2. Andante" → 2; anything else, undefined. */
function movementNumber(name: string): number | undefined {
  const m = /^\s*([ivx]+|\d{1,2})[.:)]\s/i.exec(name)
  if (!m) return undefined
  return /\d/.test(m[1]) ? Number(m[1]) : ROMAN[m[1].toLowerCase()]
}

/**
 * Tracks named only by their movement ("I. Allegro", "II. Andante"), as some
 * albums name them — the work's title is on the album, not the track. The run
 * is the matched track and its neighbours numbered one up and one down, so it
 * stops where the next work's "I." begins.
 */
function movementRun(ordered: SpotifyTrackLike[], at: number): SpotifyTrackLike[] | undefined {
  const n = movementNumber(ordered[at].name)
  if (n === undefined) return undefined
  let start = at
  let end = at
  while (start > 0 && movementNumber(ordered[start - 1].name) === (movementNumber(ordered[start].name) ?? 0) - 1) start--
  while (end < ordered.length - 1 && movementNumber(ordered[end + 1].name) === (movementNumber(ordered[end].name) ?? 0) + 1) end++
  return end > start ? ordered.slice(start, end + 1) : undefined
}

/** Search queries, most specific first. Spotify's search caps a page at ten results. */
export function searchQueries(p: ProposedRecording): string[] {
  // A choice of pieces is searched as its set ("Gymnopédies"): Spotify names each piece on its own track.
  const work = workTitleKey(matchTitle(selectionOf(p.work) ? setTitle(p.work) : p.work)).split(' ').slice(0, 6).join(' ')
  const composer = surname(p.composer)
  // An arrangement with its arranger ("Satie Gymnopédies Debussy"): without it, the piano originals fill the results.
  const arranger = arrangerOf(p.work)
  // The soloist first where there is one: the conductor's search finds their other soloists' recordings too.
  const lead = p.soloists[0] ? surname(p.soloists[0].name) : p.conductor ? surname(p.conductor) : ''
  const conductor = p.soloists[0] && p.conductor ? surname(p.conductor) : ''
  const group = p.orchestra ?? p.ensemble
  const bandWords = group ? orchestraTokens(group).slice(0, 2).join(' ') : ''
  const qs = [
    [composer, work, lead].filter(Boolean).join(' '),
    ...(conductor ? [[composer, work, lead, conductor].join(' ')] : []),
    [work, lead, bandWords].filter(Boolean).join(' '),
    [composer, work, bandWords].filter(Boolean).join(' '),
    // Spotify's search is literal: "quattro" doesn't find "4 pezzi". Asked only when the title counts in words.
    ...(numerals(work) !== work ? [[composer, numerals(work), lead].filter(Boolean).join(' ')] : []),
    // Last, and only when nothing better turned up: the composer and the work alone. It finds
    // what the performer-led queries miss — a stand-in chosen from just this search's results
    // (spotifyCandidates), or performers Spotify bills under another spelling.
    ...(arranger ? [[composer, work, surname(arranger.name)].filter(Boolean).join(' ')] : []),
    [composer, work].filter(Boolean).join(' '),
  ]
  return [...new Set(qs.filter((q) => q.trim().length > 0))]
}

/**
 * The movements of a run, named as `movementTitle` names them — and, where the run holds several works of
 * one set (The Four Seasons' four concertos), each with the work it belongs to: "I. Allegro — Spring",
 * never "I. Allegro" four times over with nothing to say which (December 2026). A work is told by its
 * nickname in quotes ("Spring"), else by its catalogue number; a run of one work is unchanged.
 */
export function movementTitles(trackNames: string[]): string[] {
  const own = trackNames.map((n) => {
    const { at } = movementAt(n)
    const head = at >= 0 ? n.slice(0, at) : n.slice(0, Math.max(0, n.lastIndexOf(':')))
    const nick = [...head.matchAll(/["“]([^"”]{2,40})["”]/g)].pop()?.[1]
    return nick ?? [...catalogueNumbers(head)].pop()?.toUpperCase().replace(/^([A-Z]+) /, '$1 ')
  })
  const several = new Set(own.filter(Boolean)).size > 1 && own.every(Boolean)
  return trackNames.map((n, i) => (several ? `${movementTitle(n)} — ${own[i]}` : movementTitle(n)))
}

/** "La mer, L. 109: II. Jeux de vagues" → "II. Jeux de vagues". A single-track work keeps its name. */
export function movementTitle(trackName: string): string {
  // The numbered movement wherever it begins ("…: IV. Adagietto", "… Op. 92 - 2. Allegretto"); else what follows the last colon.
  const { at, width } = movementAt(trackName)
  if (at >= 0) return trackName.slice(at + width).trim()
  const colon = trackName.lastIndexOf(':')
  return colon >= 0 && colon < trackName.length - 1 ? trackName.slice(colon + 1).trim() : trackName.trim()
}

/** One of the curator's performers Spotify doesn't credit on what plays, and who it credits there instead, if it can tell. */
export interface CreditedInstead { proposed: string; credited?: string }

// A band, choir or ensemble, by the words such names carry; anyone else credited is a person.
const BAND_WORDS = /\b(orchestr\w*|orkest\w*|orquesta|philharmon\w*|filarmonic\w*|symphon\w*|sinfoni\w*|ensemble|consort|camerata|academy|akademie|players|choir|chorus|chor|coro|choeur|quartet\w*|quatuor|quartett|trio|kammer\w*|chamber|band|baroque|soloists|virtuosi|musici)\b/

/**
 * Who plays a recording, as Spotify credits it: the curator's performers where Spotify credits them,
 * and where it doesn't, the person or band it credits instead — named in that role when it is the
 * only one left of its kind, else without a role. A performer Spotify credits no one in place of stays
 * as the curator named them (Spotify often leaves an orchestra out), and is said in `instead` either way.
 * A fact, so a recording the listener confirmed with other performers is never shown under the
 * curator's names (December 2026: Joshua Bell's Lalo, shown and written about as Sarah Chang's).
 */
export function asCredited(p: ProposedRecording, artistNames: string[]): { credit: ProposedRecording; instead: CreditedInstead[] } {
  if (!artistNames.length) return { credit: p, instead: [] }
  const credits = credited(artistNames.map((name) => ({ name })))
  const one = (name: string) => credited([{ name }])
  const arranger = arrangerOf(p.work)?.name
  const people = [p.composer, arranger, p.conductor, ...p.soloists.map((s) => s.name)].filter((x): x is string => Boolean(x))
  const bands = [p.orchestra, p.ensemble].filter((x): x is string => Boolean(x))
  // Credited, and not one of the curator's: the people and bands Spotify names that the proposal doesn't.
  const extra = artistNames.filter((a) => !people.some((n) => personCredited(n, one(a))) && !bands.some((n) => orchestraCredited(n, one(a))))
  const extraBands = extra.filter((a) => BAND_WORDS.test(band(fold(a))))
  const extraPeople = extra.filter((a) => !extraBands.includes(a))
  const instead: CreditedInstead[] = []
  const credit: ProposedRecording = { ...p, soloists: p.soloists.map((s) => ({ ...s })) }

  const missingSoloists = credit.soloists.filter((s) => !personCredited(s.name, credits))
  const conductorMissing = Boolean(p.conductor && !personCredited(p.conductor, credits))
  const missingPeople = missingSoloists.length + (conductorMissing ? 1 : 0)
  if (missingPeople && extraPeople.length) {
    if (missingPeople === 1 && extraPeople.length === 1) {
      // One role unaccounted for, one person in its place: theirs.
      if (missingSoloists[0]) { instead.push({ proposed: missingSoloists[0].name, credited: extraPeople[0] }); missingSoloists[0].name = extraPeople[0] }
      else { instead.push({ proposed: p.conductor!, credited: extraPeople[0] }); credit.conductor = extraPeople[0] }
    } else {
      // Roles can't be told apart: the curator's go, and Spotify's names stand without a role.
      for (const s of missingSoloists) instead.push({ proposed: s.name })
      if (conductorMissing) { instead.push({ proposed: p.conductor! }); credit.conductor = undefined }
      credit.soloists = [...credit.soloists.filter((s) => !missingSoloists.includes(s)), ...extraPeople.map((name) => ({ name }))]
    }
  } else {
    for (const s of missingSoloists) instead.push({ proposed: s.name })
    if (conductorMissing) instead.push({ proposed: p.conductor! })
  }

  // A surname is not a person (26 December 2026: the curator's Iván Fischer kept on an album Spotify credits to his
  // brother Ádám): one credited under the same surname with another first initial is shown as Spotify names them.
  const sameSurname = (name: string) => artistNames.find((a) => a !== name && personCredited(name, one(a)) && nameKey(surname(a)) === nameKey(surname(name)))
  const initial = (name: string) => fold(name).trim().charAt(0)
  const differs = (name: string, a: string) => name.trim().includes(' ') && a.trim().includes(' ') && initial(name) !== initial(a)
  if (credit.conductor) {
    const a = sameSurname(credit.conductor)
    if (a && differs(credit.conductor, a)) { instead.push({ proposed: credit.conductor, credited: a }); credit.conductor = a }
  }
  for (const s of credit.soloists) {
    const a = sameSurname(s.name)
    if (a && differs(s.name, a)) { instead.push({ proposed: s.name, credited: a }); s.name = a }
  }

  for (const key of ['orchestra', 'ensemble'] as const) {
    const name = p[key]
    if (!name || orchestraCredited(name, credits)) continue
    const other = extraBands.length === 1 && !(key === 'ensemble' && p.orchestra && !orchestraCredited(p.orchestra, credits)) ? extraBands[0] : undefined
    instead.push({ proposed: name, credited: other })
    if (other) credit[key] = other
  }
  return { credit, instead }
}

// ── The album as the work (11 December 2026, the side room) ─────────────────

/** Words an album's billing adds that say nothing about which album it is. */
// Hardened 12 December 2026 against reissue billing: "(Remastered 2014)", "Bonus Track Version", "Collector's Edition".
const ALBUM_EXTRA = new Set(['original', 'motion', 'picture', 'soundtrack', 'score', 'music', 'from', 'the', 'ost', 'deluxe', 'edition', 'expanded', 'remastered', 'remaster', 'anniversary', 'version', 'series', 'television', 'tv', 'film', 'complete', 'a', 'an', 'of', 'and', 'by', 'reissue', 'bonus', 'track', 'tracks', 'special', 'collector', 'collectors', 's', 'limited', 'mono', 'stereo',
  // Soundtrack billing in other languages, and the elided articles an apostrophe leaves (d', l').
  'bande', 'originale', 'originales', 'du', 'de', 'des', 'colonna', 'sonora', 'originali', 'banda', 'original', 'del', 'pelicula', 'd', 'l'])

// An apostrophe parts words before folding: "d'Amélie" is "d amelie", never "damelie".
const albumWords = (s: string): string[] => fold(s.replace(/['’‘`]/g, ' ')).split(/[^a-z0-9]+/).filter((w) => w.length > 0)

/**
 * How well an album Spotify bills agrees with the one the curator named: "strong" when every word of the
 * curator's title is there and Spotify adds only billing ("Original Motion Picture Soundtrack", "Deluxe
 * Edition"); "probable" when every word is there among others (a compilation, a "Live at…"); else "none".
 */
export function albumAgrees(proposed: string, billed: string): MatchLevel {
  // "C'era una volta il West (Once Upon a Time in the West)": a title and its translation in brackets. Either one,
  // billed alone, is the album (26 December 2026: the score's own album is billed in Italian alone on Spotify).
  const [outside, inside] = [proposed.replace(/\s*[([][^)\]]*[)\]]\s*/g, ' ').trim(), /[([]([^)\]]+)[)\]]/.exec(proposed)?.[1]?.trim()]
  if (outside && outside !== proposed.trim()) {
    const levels = [outside, inside].filter((x): x is string => Boolean(x)).map((x) => albumAgreesWhole(x, billed))
    if (levels.includes('strong')) return 'strong'
    if (levels.includes('probable')) return 'probable'
  }
  return albumAgreesWhole(proposed, billed)
}

/**
 * Which of several agreeing albums is the curator's, lowest first: billed by the title as written before the
 * translation in its brackets, the composer billed first on it before anyone else, then the fewest words besides.
 * Spotify bills a dozen albums "Once Upon a Time in the West" — covers, compilations — and Morricone's own
 * "C'era una volta il West" (26 December 2026: matcher 18 took the fullest, a 32-track compilation of westerns).
 */
export function albumRank(p: ProposedRecording, name: string, artists: { name: string }[] = []): number {
  if (!p.album) return 9
  const outside = p.album.replace(/\s*[([][^)\]]*[)\]]\s*/g, ' ').trim() || p.album
  const inside = /[([]([^)\]]+)[)\]]/.exec(p.album)?.[1]?.trim()
  const asWritten = albumAgreesWhole(outside, name)
  const title = asWritten === 'strong' ? 0 : inside && albumAgreesWhole(inside, name) === 'strong' ? 2 : asWritten === 'probable' ? 4 : 6
  const first = artists[0]
  const composerFirst = first !== undefined && makerCredited(p.composer, [first])
  // The album as released before any edition of it (26 December 2026): of "Spiderland" and "Spiderland (Remastered)"
  // with its outtakes and demos, the album; an edition's bonus discs are never the work.
  const edition = EDITION.test(name) && !EDITION.test(p.album) ? 0.5 : 0
  return title + (composerFirst ? 0 : 1) + edition
}

/**
 * An album that agrees only through the translation in the curator's brackets, billed with anyone besides the
 * composer: a cover ("Once Upon a Time in the West" by a cellist, or by another orchestra), never the score's own album,
 * which is billed by its own title (26 December 2026). Undefined brackets, or the title as written agreeing: never a cover.
 */
export function coverOfTranslation(p: ProposedRecording, name: string, artists: { name: string }[] = []): boolean {
  if (!p.album || !/[([][^)\]]+[)\]]/.test(p.album)) return false
  const outside = p.album.replace(/\s*[([][^)\]]*[)\]]\s*/g, ' ').trim()
  if (!outside || albumAgreesWhole(outside, name) !== 'none') return false
  const composer = nameKey(surname(p.composer))
  return artists.length === 0 || artists.some((a) => nameKey(surname(a.name)) !== composer)
}

/** An edition of an album rather than the album: what its billing adds when it brings more than the record. */
export const EDITION = /\b(deluxe|expanded|anniversary|bonus|collector'?s|special edition|super|legacy|reissue|remaster(ed)?|box set)\b/i

/**
 * What an edition adds, never the album's own running order: demos, outtakes, alternate takes, live takes and session
 * versions ("Glenn - Spiderland Outtake", "Good Morning, Captain - Demo"). A remaster's own tracks ("- Remastered") stay.
 */
export const EDITION_EXTRA = /\b(demo|outtake|alternate|alt\.? (take|version|mix)|early (version|take|mix)|rough mix|work(ing)? (in progress|mix|version)|song in progress|session|rehearsal|instrumental version|single (version|edit)|b-side|live (at|in|from|on|version)|bonus|unreleased|remix|peel session|bbc session|4-track|home recording)\b|\(live\b|[-–]\s*live\b/i

/** The album's own tracks from an edition's: the first disc only, and nothing an edition adds to it. */
export function albumOwnTracks<T extends { name: string; disc_number?: number }>(tracks: T[], billed: string, proposed: string): T[] {
  if (!EDITION.test(billed) || EDITION.test(proposed)) return tracks
  const own = tracks.filter((t) => (t.disc_number ?? 1) === 1 && !EDITION_EXTRA.test(t.name))
  return own.length >= 2 ? own : tracks
}

/** A compilation of themes from several films ("… (From \"The Good, the Bad and the Ugly\")"), never one score's album. */
export function isThemeCompilation(trackNames: string[]): boolean {
  const films = new Set(trackNames.map((n) => /\(from\s+["“'‘]([^"”'’]+)/i.exec(n)?.[1]?.trim().toLowerCase()).filter(Boolean))
  return films.size >= 3
}

function albumAgreesWhole(proposed: string, billed: string): MatchLevel {
  const want = albumWords(proposed).filter((w) => !ALBUM_EXTRA.has(w))
  if (!want.length) return 'none'
  const have = albumWords(billed)
  // A title that opens on "From" is a part of something larger, never the whole: Richter's From Sleep, an hour, is not
  // his eight-hour Sleep (26 December 2026); "Music from…" is billing, and stays ignored. Either way round.
  const opensFrom = (words: string[]) => words[0] === 'from'
  if (opensFrom(albumWords(proposed)) !== opensFrom(have)) return 'none'
  if (!want.every((w) => have.includes(numerals(w)) || have.includes(w))) return 'none'
  // A number closing the title is another record of the same name (28 December 2026): "NEU! '86", "NEU! 2" and
  // "NEU! 75" are not "NEU!", and '86, forty-five minutes long, played for the 1972 debut. A year in brackets or
  // after a dash ("(2009 Remaster)", "- 2011 Remaster") is billing, and stays ignored, as do numbers inside a title.
  // "+ 4" is bonus tracks (Yutaka Hirose's "Nova + 4 (Extended Version)" is Nova, 28 December 2026), not a record.
  const closing = (s: string) => albumWords(s.replace(/\s+[-–—]\s.*$/, '').replace(/\s*[([].*$/, '').replace(/\s*\+\s*\d+\s*$/, '')).at(-1)
  const last = closing(billed)
  if (last && /^\d+$/.test(last) && !albumWords(proposed).includes(last)) return 'none'
  const extra = have.filter((w) => !want.includes(w) && !ALBUM_EXTRA.has(w) && !/^\d+$/.test(w))
  return extra.length ? 'probable' : 'strong'
}

/**
 * The album's maker among these artists (26 December 2026, the back room): its whole name, as credited ("Cocteau
 * Twins", "Low", "The Sound", "the" aside), or, for a person's name, the surname with the same first initial.
 * A surname alone was right for a composer and wrong for a band: "Low" would be credited on "Low Roar", "The
 * Sound" on "Sound Tribe Sector 9", "Cocteau Twins" on "The Twins".
 */
export function makerCredited(name: string, artists: { name: string }[]): boolean {
  const whole = (s: string) => fold(s).replace(/^the\s+/, '').replace(/[^a-z0-9]+/g, ' ').trim()
  const want = whole(name)
  if (!want) return false
  if (artists.some((a) => whole(a.name) === want)) return true
  const words = want.split(' ')
  if (words.length < 2) return false
  const initial = words[0][0]
  return artists.some((a) => {
    const theirs = whole(a.name).split(' ')
    return theirs.length >= 2 && theirs[0][0] === initial && nameKey(theirs[theirs.length - 1]) === nameKey(surname(name))
  })
}

/**
 * A track from the album the curator named as the work: the album agrees and the composer is credited on
 * the track. No catalogue, soloist or movement rules — the album is the recording, its tracks the movements.
 */
export function matchAlbum(track: SpotifyTrackLike, p: ProposedRecording): MatchLevel {
  if (!p.album || !track.album) return 'none'
  const level = albumAgrees(p.album, track.album.name)
  if (level === 'none') return 'none'
  // A score's album often bills the composer on the album, the orchestra or a featured player on each track.
  const credits = [...track.artists, ...(track.album.artists ?? [])]
  const artists = [p.ensemble, p.orchestra, p.conductor, ...p.soloists.map((s) => s.name)].filter((x): x is string => Boolean(x))
  const composerThere = makerCredited(p.composer, credits)
  if (!composerThere && !artists.some((a) => isCredited(a, credits))) return 'none'
  // The composer's own album, credited to them: as strong as its title. Credited only to another artist, it may
  // be a re-recording: the listener says.
  return composerThere ? level : 'probable'
}

/** What to ask Spotify for an album as the work: the composer and the album, then the album alone. */
/**
 * What an album is searched as an album by: its title as written first — Spotify's search reads "C'era" as one word,
 * and never finds it from "c era" (26 December 2026: the original Once Upon a Time in the West, missed through
 * matcher 17) — then the translation in its brackets, then the word lists the track search uses.
 */
export function albumSearchQueries(p: ProposedRecording): string[] {
  if (!p.album) return []
  const who = surname(p.composer)
  // A band by its whole name first ("Cocteau Twins", never "twins"); a person's surname after, as it always was.
  const whole = p.composer.replace(/\s+\/\s+.*/, '').trim()
  const outside = p.album.replace(/\s*[([][^)\]]*[)\]]\s*/g, ' ').replace(/\s+/g, ' ').trim() || p.album
  const inside = [...p.album.matchAll(/[([]([^)\]]+)[)\]]/g)].map((m) => m[1].trim()).filter((x) => !BILLING.test(x))
  const written = [outside, ...inside].flatMap((t) => [`${whole} ${t}`.trim(), `album:"${t}" artist:"${whole}"`, `${who} ${t}`.trim(), `album:"${t}" artist:${who}`])
  return [...new Set([...written, ...albumQueries(p).filter((x) => !x.startsWith('album:'))])]
}

/** A bracket that bills an album rather than translating it: "(Original Motion Picture Soundtrack)", "(Deluxe)". */
const BILLING = /soundtrack|score|deluxe|remaster|edition|expanded|anniversary|music from|original/i

export function albumQueries(p: ProposedRecording): string[] {
  if (!p.album) return []
  // Searched by the words that name it, not its billing: "Arrival (Original Motion Picture Soundtrack)" is "arrival".
  // A title and its translation in brackets: searched by the title outside them.
  const outside = p.album.replace(/\s*[([][^)\]]*[)\]]\s*/g, ' ').trim() || p.album
  const named = albumWords(outside).filter((w) => !ALBUM_EXTRA.has(w))
  const title = (named.length ? named : albumWords(outside)).slice(0, 6).join(' ')
  return [...new Set([`${surname(p.composer)} ${title}`.trim(), `album:${title} ${surname(p.composer)}`.trim(), title].filter(Boolean))]
}
