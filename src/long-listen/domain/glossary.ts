import { ALIASES, DEFINITIONS_EN } from './glossaryDefinitions'
import { SIDE_ALIASES, SIDE_DEFINITIONS_EN, SIDE_SHARED_TERMS, SIDE_TERM_GROUPS } from './sideGlossary'
import { BACK_ALIASES, BACK_DEFINITIONS_EN, BACK_SHARED_TERMS, BACK_TERM_GROUPS } from './backGlossary'

/** Whose book: the main hall's, the side room's or the back room's (app/room.ts). Each room underlines and defines its own list. */
export type GlossaryRoom = 'journal' | 'side' | 'back'

/**
 * Words on tap (release four): the terms in the curator's notes a listener
 * might stop at — forms, techniques, textures — each found once per passage
 * and given a faint dotted underline. A tap shows two lines the app keeps for
 * every term (glossaryDefinitions.ts, 9 November 2026); only in a language it
 * has none for does it ask the curator, once per term (journey.define).
 *
 * A closed list, not the model's guess: what is underlined has to be
 * predictable, and a list costs nothing to find in a passage. Longer terms
 * first, so "sonata form" wins over "sonata" and "double bass" isn't "bass".
 * Everyday words that are also terms (tempo, texture, development, march,
 * grave) are left out: underlined in "the development of his style" they'd be
 * wrong, and nobody stops at them.
 */
/** The list, in the groups the dictionary shows them under (screens/Words.tsx). */
export const TERM_GROUPS = {
  forms: [
    'sonata form', 'sonata-allegro', 'rondo', 'scherzo', 'minuet', 'trio section', 'passacaglia', 'chaconne', 'fugue', 'fugato', 'canon',
    'theme and variations', 'symphonic poem', 'tone poem', 'concerto grosso', 'sinfonia concertante', 'divertimento', 'serenade',
    'overture', 'prelude', 'intermezzo', 'nocturne', 'rhapsody', 'cantata', 'oratorio', 'requiem', 'song cycle', 'ballade',
    'toccata', 'fantasia', 'waltz', 'ländler', 'siciliano', 'barcarolle', 'habanera', 'bolero', 'polonaise', 'mazurka', 'tarantella',
    'sinfonia', 'concert overture', 'chorale prelude', 'pastorale', 'allemande', 'courante', 'sarabande', 'gavotte', 'gigue', 'polka',
    'doina', 'hora',
  ],
  structure: [
    'exposition', 'recapitulation', 'coda', 'codetta', 'cadenza', 'cadence', 'second subject', 'first subject',
    'leitmotif', 'motif', 'idée fixe', 'cyclic form', 'ostinato', 'pedal point', 'ground bass', 'cantus firmus', 'chorale',
    'stretto', 'countersubject', 'inversion', 'retrograde',
  ],
  harmony: [
    'counterpoint', 'polyphony', 'homophony', 'canonic', 'modulation', 'chromaticism', 'dissonance', 'consonance', 'atonal', 'atonality',
    'twelve-tone', 'serialism', 'tonality', 'major key', 'minor key', 'pentatonic', 'whole-tone',
    'polytonality', 'bitonality', 'tone cluster', 'microtonal', 'quarter-tone', 'spectralism', 'minimalism', 'neoclassicism', 'impressionism',
    'chromatic', 'diatonic', 'modal', 'octatonic', 'tritone', 'tristan chord', 'heterophony', 'klangfarbenmelodie', 'parlando rubato',
    'hemiola', 'syncopation', 'polyrhythm', 'rubato', 'appoggiatura', 'tremolo', 'trill', 'glissando', 'portamento',
  ],
  tempo: [
    'adagio', 'andante', 'allegro', 'presto', 'largo', 'lento', 'moderato', 'allegretto', 'vivace', 'accelerando', 'ritardando',
    'crescendo', 'diminuendo', 'decrescendo', 'sforzando', 'pianissimo', 'fortissimo', 'tutti', 'ritornello', 'sostenuto', 'staccato', 'legato',
    'andantino', 'larghetto', 'maestoso', 'agitato', 'cantabile', 'espressivo', 'dolce', 'morendo', 'rallentando', 'stringendo',
  ],
  orchestra: [
    'pizzicato', 'col legno', 'sul ponticello', 'sul tasto', 'con sordino', 'divisi', 'double stops', 'arpeggio',
    'stopped horn', 'flutter-tongue', 'cor anglais', 'english horn', 'contrabassoon', 'bass clarinet', 'celesta', 'glockenspiel', 'timpani',
    'double bass', 'ondes martenot', 'continuo', 'basso continuo', 'obbligato', 'concertino', 'ripieno', 'orchestration',
    'harmonics', 'cimbalom', 'tam-tam', 'vibraphone', 'xylophone', 'harpsichord', 'wagner tuba', 'natural horn',
  ],
  performance: [
    'period instruments', 'historically informed', 'vibrato', 'timbre',
  ],
} as const satisfies Record<string, readonly string[]>

const TERMS: string[] = Object.values(TERM_GROUPS).flat()

/** Every term on the main hall's list, lower case. */
export const GLOSSARY_TERMS: readonly string[] = [...new Set(TERMS)]
/** Every term on the side room's list, lower case (sideGlossary.ts). */
export const SIDE_GLOSSARY_TERMS: readonly string[] = [...new Set(Object.values(SIDE_TERM_GROUPS).flat() as string[])]
/** Every term on the back room's list, lower case (backGlossary.ts). */
export const BACK_GLOSSARY_TERMS: readonly string[] = [...new Set(Object.values(BACK_TERM_GROUPS).flat() as string[])]


// A space in a term matches any run of spaces, a no-break space included ("idée\u00a0fixe").
const escape = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&').replace(/ /g, '\\s+')
const finderOf = (terms: readonly string[]) => new RegExp(`(?<![\\p{L}\\p{N}-])(${[...terms].sort((a, b) => b.length - a.length).map(escape).join('|')})(?![\\p{L}\\p{N}-])`, 'giu')
const FINDERS: Record<GlossaryRoom, RegExp> = { journal: finderOf(GLOSSARY_TERMS), side: finderOf(SIDE_GLOSSARY_TERMS), back: finderOf(BACK_GLOSSARY_TERMS) }

/** A passage, cut into plain text and terms. */
export type Piece = string | { term: string; text: string }

/**
 * The passage with its terms marked: each term once per passage (the first
 * time), in the passage's own case. `skip` holds terms already marked, for a
 * caller that wants one mark across several passages (none does yet: each
 * paragraph and each "listen for" point is a passage of its own).
 */
export function glossPieces(raw: string, skip: Set<string> = new Set(), room: GlossaryRoom = 'journal'): Piece[] {
  // Composed accents first: "idée" typed as e + combining accent is the same word.
  const text = raw.normalize('NFC')
  const out: Piece[] = []
  let at = 0
  for (const m of text.matchAll(FINDERS[room])) {
    const term = m[1].toLowerCase().replace(/\s+/g, ' ')
    if (skip.has(term)) continue
    skip.add(term)
    if (m.index > at) out.push(text.slice(at, m.index))
    out.push({ term, text: m[1] })
    at = m.index + m[1].length
  }
  if (at < text.length) out.push(text.slice(at))
  return out
}

/** The sentence around a term, for the curator to choose the sense meant (a "development" is not always sonata form's). */
export function sentenceAround(text: string, term: string): string {
  const sentences = text.normalize('NFC').split(/(?<=[.!?])\s+/)
  // As a word, as the finder reads it: "lied" is not in "relied".
  const word = new RegExp(`(?<![\\p{L}\\p{N}-])${escape(term)}(?![\\p{L}\\p{N}-])`, 'iu')
  return (sentences.find((x) => word.test(x)) ?? text).slice(0, 400)
}

/** A term's definition as the app keeps it, without asking anyone: English only, for now (glossaryDefinitions.ts). */
export function bakedDefinition(term: string, language: string, room: GlossaryRoom = 'journal'): string | undefined {
  if (language !== 'en') return undefined
  const t = term.trim().toLowerCase().replace(/\s+/g, ' ')
  // The side room's own, or the main hall's for a term the two share: one meaning, written once.
  if (room === 'side') return SIDE_SHARED_TERMS.includes(t) ? DEFINITIONS_EN[t] : SIDE_DEFINITIONS_EN[SIDE_ALIASES[t] ?? t]
  // The back room's own, or the room's whose book defines a term the two share (backGlossary.ts).
  if (room === 'back') {
    const own = BACK_ALIASES[t] ?? t
    const from = BACK_SHARED_TERMS[own]
    return from ? bakedDefinition(own, language, from) : BACK_DEFINITIONS_EN[own]
  }
  // A second name ("english horn") reads its thing's definition (glossaryDefinitions.ts, ALIASES).
  return DEFINITIONS_EN[ALIASES[t] ?? t]
}

/** The store's key for a term's definition, per language. */
export const termMark = (term: string, language: string) => `term:${language}:${term.toLowerCase()}`
