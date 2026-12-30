/**
 * What a book is: its type, its genres, and when it was written. By rules, from the words others filed it under:
 * your own tags in Calibre, the subjects in the file, Open Library's subjects once it was asked. What you say
 * yourself stands over all of it. A device that has never had the Kobo takes it from the row in Notion (`said`).
 *
 * The rules read English and Romanian. A word that fits nothing changes nothing: better unsorted than wrong.
 */
import { foldText } from '../../shared/text'
import { GENRES, PERIODS, type Book, type Genre, type Period, type Type, type When } from '../domain'
import { authorTimes } from '../data/authors'

export const periodOf = (year: number): Period => PERIODS.find((p) => year <= p.to)!.name

const TYPE_RULES: [Type, RegExp][] = [
  ['Manga & comics', /\b(manga|manhwa|manhua|comics?( books?| strips?)?|graphic novels?|bande dessinee|bd|benzi desenate|shonen|shojo|seinen|josei)\b/],
  ['Poetry', /\b(poetry|poems?|poezie|poezii|versuri|verse|haiku|sonnets?)\b/],
  ['Drama', /\b(drama|plays|theatre|theater|teatru|tragedies|comedies|piese de teatru)\b/],
  ['Short stories', /\b(short stories|short fiction|nuvele|povestiri|schite|proza scurta)\b/],
  ['Essays', /\b(essays?|eseuri|eseu|eseistica|literary collections)\b/],
  ['Memoir & letters', /\b(memoirs?|memorii|autobiograph\w*|autobiografi\w*|diaries|diary|journals|jurnal|letters|correspondence|corespondenta|scrisori|personal memoirs)\b/],
  ['Non-fiction', /\b(non-?fiction|nonfictiune|non-?fictiune|popular science|reference|handbooks?|self-?help|dezvoltare personala|textbooks?|guidebooks?|stiinta|reportage|reportaj)\b/],
  ['Fiction', /\b(fiction|novels?|roman(e)?|fictiune|beletristica|literatura (universala|romana|contemporana|straina)|proza)\b/],
]
const GENRE_RULES: [Genre, RegExp][] = [
  ['Science fiction', /\b(science[- ]fiction|sci-?fi|sf|sff|space opera|cyberpunk|dystopi\w*|distopi\w*|time travel|speculative fiction|stiintifico-fantastic)\b/],
  ['Fantasy', /\b(fantasy|fantastic fiction|fantastique|epic fantasy|wizards|dragons|sword and sorcery|sff)\b/],
  ['Horror & gothic', /\b(horror|gothic|ghost stories|vampires?|supernatural fiction|weird fiction|groaza)\b/],
  ['Crime & mystery', /\b(crime|mystery|detective\w*|noir|whodunit|police procedural|politist\w*|murder)\b/],
  ['Thriller', /\b(thrillers?|suspense|espionage|spy stories|spionaj)\b/],
  ['Historical', /\b(historical (fiction|novel|romance)|roman istoric|fiction,? historical)\b/],
  ['Adventure', /\b(adventure( stories)?|aventuri?|sea stories|action & adventure)\b/],
  ['Romance', /\b(romance|love stories|romantic fiction|dragoste)\b/],
  ['Humour', /\b(humou?r\w*|satire|satira|umor|comedy|funny|parody|wit)\b/],
  ['Myth & folklore', /\b(myth\w*|mitologi\w*|folklore|folclor|fairy tales?|basme|legends|legende|epic poetry|epopee)\b/],
  ['Young readers', /\b(juvenile \w+|children'?s? (fiction|stories|books|literature)|young adult|middle grade|copii)\b/],
  ['Philosophy', /\b(philosoph\w*|filosofi\w*|filozofi\w*|ethics|etica|stoic\w*|existentialism|metaphysics|logic)\b/],
  ['Psychology', /\b(psycholog\w*|psiholog\w*|psychoanalysis|psihanaliza|cognitive science|neuroscience|behaviou?r|mind|consciousness)\b/],
  ['History', /\b(history|istorie|historiography|ancient history|world war\w*|civilization)\b/],
  ['Politics & society', /\b(politic\w*|society|social sciences?|sociolog\w*|societate|anthropolog\w*|antropologi\w*|feminism|current affairs|journalism|economics? and society|law|race relations)\b/],
  ['Science', /\b(science|physics|fizica|mathematics|matematica|astronomy|cosmology|biology|biologie|chemistry|evolution|genetics|popular science|stiinta)\b/],
  ['Nature', /\b(nature|natura|natural history|animals|birds|ecology|environment\w*|gardening|trees|botany)\b/],
  ['Religion & spirit', /\b(religio\w*|spiritual\w*|theology|teologi\w*|buddhis\w*|budis\w*|zen|christian\w*|taois\w*|meditation|meditatie|mysticism|yoga|sufi\w*)\b/],
  ['Biography', /\b(biograph\w*|biografi\w*)\b/],
  ['Travel', /\b(travel\w*|calatori\w*|voyages and travels|exploration|description and travel)\b/],
  ['Arts & music', /\b(arts?|arta|music\w*|muzica|painting|architecture|photography|film|cinema|design|dance)\b/],
  ['Language & books', /\b(language|linguistics?|lingvistica|writing|literary criticism|critica literara|books and reading|authorship|grammar)\b/],
  ['Work & money', /\b(business\w*|afaceri|management|economics?|economie|finance|leadership|productivity|money|entrepreneur\w*|project management|marketing)\b/],
  ['Body & health', /\b(health\w*|sanatate|medicine|fitness|nutrition|sleep|exercise|wellness)\b/],
  ['Food', /\b(cook\w*|food|recipes|retete|gastronom\w*|wine)\b/],
  ['Technology', /\b(technology|computers?|programming|software|internet|artificial intelligence|engineering|tehnologie|informatica)\b/],
  ['Literary', /\b(literary( fiction)?|literature|classics?|clasici|modernist|literatura)\b/],
]
/** Filed under these, a book is told, not reported, unless it also says otherwise. */
const TOLD = new Set<Genre>(['Science fiction', 'Fantasy', 'Horror & gothic', 'Crime & mystery', 'Thriller', 'Historical', 'Romance'])
const REPORTED = new Set<Genre>(['Philosophy', 'Psychology', 'History', 'Politics & society', 'Science', 'Nature', 'Religion & spirit', 'Biography', 'Travel', 'Arts & music', 'Language & books', 'Work & money', 'Body & health', 'Food', 'Technology'])
/** "History, Fiction, 1914" says of a novel what it is about, and "English literature, History and criticism" files a study. */
const words = (tags: string[]) => tags.flatMap((t) => t.split(/\s*(?:--|[/;|]|, (?=fiction|general|history))\s*/i)).map((t) => foldText(t).replace(/_/g, ' ').trim()).filter((t) => t && t.length < 90)

export interface Kind { type: Type | null; genres: Genre[] }
export function kindFrom(tags: string[], format: string): Kind & { /** The type only follows from the genres: no word says it. */ guessed: boolean } {
  const ws = words(tags)
  const hit = (r: RegExp) => ws.filter((w) => r.test(w)).length
  const isStory = ws.some((w) => /\bfiction\b|\bnovel(la)?s?\b|\b(detective|mystery|sea|ghost|love|adventure|spy|war|horror|western) stories\b|\broman(e)?\b|\bfictiune\b/.test(w) && !/non-?fiction|nonfictiune|science/.test(w))
  let genres = GENRE_RULES.filter(([, r]) => hit(r)).map(([g]) => g)
  // "Science fiction" isn't science, and "historical fiction" isn't history.
  if (!ws.some((w) => /\bscience\b|stiinta/.test(w.replace(/science[- ]fiction/g, '')) || /physics|fizica|mathemat|matemat|astronom|cosmolog|biolog|chemistr|evolution|genetic/.test(w))) genres = genres.filter((g) => g !== 'Science')
  let type = format === 'Comic' ? 'Manga & comics' as const : TYPE_RULES.find(([t, r]) => (t === 'Fiction' ? isStory : hit(r)))?.[0] ?? null
  // One word among many files a novel under drama or diaries. A play or a memoir says so more than once, or says no story.
  if ((type === 'Drama' || type === 'Memoir & letters') && isStory && hit(TYPE_RULES.find(([t]) => t === type)![1]) < 2) type = 'Fiction'
  const guessed = !type
  if (!type) type = genres.some((g) => TOLD.has(g)) ? 'Fiction' : genres.some((g) => REPORTED.has(g)) ? 'Non-fiction' : null
  if (type === 'Fiction' || type === 'Short stories') {
    // What a story is set in or about isn't its genre.
    const own = genres.filter((g) => !REPORTED.has(g))
    genres = own.length ? own : ['Literary']
  }
  if (genres.length > 1) genres = genres.filter((g) => g !== 'Literary')
  return { type, genres: genres.slice(0, 3), guessed }
}

/** Everything a book is filed under, the nearest to you first. */
export function kindOf(b: Pick<Book, 'tags' | 'asked' | 'format' | 'mine' | 'said'>): Kind & { mine: { type: boolean; genres: boolean } } {
  const mine = { type: !!b.mine.type, genres: !!b.mine.genres }
  if (b.said) return { type: b.mine.type ?? b.said.type ?? null, genres: b.mine.genres ?? b.said.genres ?? [], mine }
  const own = kindFrom(b.tags, b.format)
  const asked = kindFrom(b.asked?.subjects ?? [], b.format)
  // Filed under what it is about, a novel looks like a study, until somebody says that it is one.
  const novel = own.guessed && own.type === 'Non-fiction' && !asked.guessed && (asked.type === 'Fiction' || asked.type === 'Short stories')
  const type = b.mine.type ?? (novel ? asked.type : own.type) ?? asked.type ?? null
  // One may say it is a novel and the other what it is about: that isn't its genre either.
  const story = type === 'Fiction' || type === 'Short stories'
  const [mineOwn, theirs] = [own.genres, asked.genres].map((gs) => (story ? gs.filter((g) => !REPORTED.has(g)) : gs))
  const found = mineOwn.length && !(mineOwn.length === 1 && mineOwn[0] === 'Literary' && theirs.length) ? mineOwn : theirs
  const genres = b.mine.genres ?? (story && !found.length ? ['Literary' as const] : found)
  return { type, genres: [...genres].sort((x, y) => GENRES.indexOf(x) - GENRES.indexOf(y)), mine }
}

/**
 * When it was written. An author's working life usually falls in one period, and says it better than any
 * catalogue: Open Library's first year for Homer is that of the first printed book. The year in the file
 * comes last, being mostly this edition's.
 */
export function whenOf(b: Pick<Book, 'author' | 'asked' | 'editionYear' | 'mine' | 'said'>): When | null {
  if (b.mine.year !== undefined) return { period: periodOf(b.mine.year), year: b.mine.year, how: 'you' }
  if (b.said) return b.said.period ? { period: b.said.period, ...(b.said.year !== undefined ? { year: b.said.year } : {}), how: 'catalogue' } : null
  const life = authorTimes(b.author)
  // 1900 and 1901 are what Open Library has for many books whose year it doesn't know. Of a known author they may be true.
  const asked = !life && (b.asked?.year === 1900 || b.asked?.year === 1901) ? undefined : b.asked?.year
  if (life) {
    const inLife = (y: number | undefined) => (y !== undefined && y >= life[0] - 2 && y <= life[1] + 4 ? y : undefined)
    const year = inLife(asked) ?? inLife(b.editionYear)
    if (year !== undefined) return { period: periodOf(year), year, how: 'author' }
    if (periodOf(life[0]) === periodOf(life[1])) return { period: periodOf(life[0]), how: 'author' }
    if (asked === undefined) return { period: periodOf((life[0] + life[1]) / 2), how: 'edition' }
  }
  if (asked !== undefined) return { period: periodOf(asked), year: asked, how: 'catalogue' }
  if (b.editionYear !== undefined) return { period: periodOf(b.editionYear), year: b.editionYear, how: 'edition' }
  return null
}
/** Is the period known, or only guessed from the edition? */
export const isSure = (w: When | null) => !!w && w.how !== 'edition'
export const yearWords = (y: number) => (y < 0 ? `${-y} BC` : y < 1000 ? `AD ${y}` : String(y))
export const whenWords = (w: When | null) => (w && isSure(w) ? w.year !== undefined ? yearWords(w.year) : w.period : '')
/** The period, where it is known. */
export const periodFor = (b: Parameters<typeof whenOf>[0]): Period | undefined => { const w = whenOf(b); return isSure(w) ? w!.period : undefined }
