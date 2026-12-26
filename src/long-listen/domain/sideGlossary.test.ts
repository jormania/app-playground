import { describe, it, expect } from 'vitest'
import { GLOSSARY_TERMS, SIDE_GLOSSARY_TERMS, bakedDefinition, glossPieces } from './glossary'
import { DEFINITIONS_EN } from './glossaryDefinitions'
import { SIDE_ALIASES, SIDE_DEFINITIONS_EN, SIDE_SHARED_TERMS } from './sideGlossary'
import { allWords, crossReferences, filtersIn } from './dictionary'

const terms = (text: string, room?: 'journal' | 'side') => glossPieces(text, undefined, room).filter((p) => typeof p !== 'string').map((p) => (p as { term: string }).term)

describe('the side room’s words', () => {
  it('defines every term on its list, its own or the main hall’s for one the rooms share, and nothing off it', () => {
    expect(SIDE_GLOSSARY_TERMS.filter((t) => !bakedDefinition(t, 'en', 'side'))).toEqual([])
    expect(Object.keys(SIDE_DEFINITIONS_EN).filter((t) => !SIDE_GLOSSARY_TERMS.includes(t))).toEqual([])
    // A shared term is on both lists and defined once, in the main hall's book.
    for (const t of SIDE_SHARED_TERMS) {
      expect(GLOSSARY_TERMS).toContain(t)
      expect(SIDE_GLOSSARY_TERMS).toContain(t)
      expect(SIDE_DEFINITIONS_EN[t]).toBeUndefined()
      expect(bakedDefinition(t, 'en', 'side')).toBe(DEFINITIONS_EN[t])
    }
    expect(bakedDefinition('Synthesizer', 'en', 'side')).toBe(SIDE_DEFINITIONS_EN.synthesiser)
    expect(SIDE_ALIASES.synthesizer).toBe('synthesiser')
    expect(bakedDefinition('tape loop', 'ro', 'side')).toBeUndefined()
  })

  it('underlines its own words in the side room, and the main hall’s in the main hall', () => {
    const note = 'A tape loop and a prepared piano over an ostinato, then a passacaglia, pizzicato.'
    expect(terms(note, 'side')).toEqual(['tape loop', 'prepared piano', 'ostinato', 'pizzicato'])
    expect(terms(note, 'journal')).toEqual(['ostinato', 'passacaglia', 'pizzicato'])
    expect(terms(note)).toEqual(terms(note, 'journal'))
  })

  it('is shown on its own Words page, on its own shelves, apart from the main hall’s', () => {
    const side = allWords('side').map((w) => w.term)
    const main = allWords('journal').map((w) => w.term)
    expect(side).toContain('granular synthesis')
    expect(side).toContain('album')
    expect(side).not.toContain('passacaglia')
    expect(main).not.toContain('granular synthesis')
    expect(side).not.toContain('synthesizer')
    expect(allWords('side').find((w) => w.term === 'synthesiser')?.aka).toEqual(['synthesizer'])
    expect(filtersIn('side').map((f) => f.label)).toEqual(['Electronics', 'Process', 'Instruments', 'Film'])
    expect(filtersIn('journal').map((f) => f.label)).toEqual(['Orchestra', 'Forms', 'Markings', 'Harmony'])
    // Every side word sits on one of its shelves, or among the basics shown with them all.
    const shelved = new Set(filtersIn('side').flatMap((f) => f.kinds))
    expect(allWords('side').filter((w) => !shelved.has(w.kind) && w.kind !== 'basics')).toEqual([])
  })

  it('links a definition to the side room’s other words, not the main hall’s', () => {
    const refs = crossReferences(SIDE_DEFINITIONS_EN['tape delay'] + ' Like reverb, or a passacaglia.', 'tape delay', 'side')
      .filter((p) => typeof p !== 'string').map((p) => (p as { term: string }).term)
    expect(refs).toEqual(['reverb'])
  })
})
