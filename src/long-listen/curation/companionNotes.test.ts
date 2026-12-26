import { describe, expect, it } from 'vitest'
import { alignNotes, movementNumeral, type WrittenMovement } from './companionNotes'

const m = (numeral: string, title: string, note: string): WrittenMovement => ({ numeral, title, note })
const LALO = [m('I', 'Allegro non troppo', 'n1'), m('II', 'Scherzando: Allegro molto', 'n2'), m('III', 'Intermezzo: Allegretto non troppo', 'n3'), m('IV', 'Andante', 'n4'), m('V', 'Rondo: Allegro', 'n5')]

describe('the curator’s notes laid under the album’s tracks', () => {
  it('matches by the numeral each track carries', () => {
    const tracks = ['Symphonie espagnole, Op. 21: I. Allegro non troppo', 'Symphonie espagnole, Op. 21: II. Scherzando', 'Symphonie espagnole, Op. 21: III. Intermezzo', 'Symphonie espagnole, Op. 21: IV. Andante', 'Symphonie espagnole, Op. 21: V. Rondo']
    expect(alignNotes(tracks, LALO)).toEqual(['n1', 'n2', 'n3', 'n4', 'n5'])
  })

  it('leaves out a movement the album leaves out, without sliding the others (the old Intermezzo cut)', () => {
    const tracks = ['Symphonie espagnole: I. Allegro non troppo', 'Symphonie espagnole: II. Scherzando', 'Symphonie espagnole: IV. Andante', 'Symphonie espagnole: V. Rondo']
    expect(alignNotes(tracks, LALO)).toEqual(['n1', 'n2', 'n4', 'n5'])
  })

  it('gives a track that holds two movements both their notes', () => {
    const tracks = ['Symphony No. 5: I. Allegro con brio', 'Symphony No. 5: II. Andante con moto', 'Symphony No. 5: III. Allegro – IV. Allegro']
    const written = [m('I', 'Allegro con brio', 'a'), m('II', 'Andante con moto', 'b'), m('III', 'Allegro', 'c'), m('IV', 'Allegro', 'd')]
    expect(alignNotes(tracks, written)).toEqual(['a', 'b', 'c d'])
  })

  it('matches scenes without numerals by their titles', () => {
    const tracks = ['Daphnis et Chloé, Suite No. 2: Lever du jour', 'Daphnis et Chloé, Suite No. 2: Pantomime', 'Daphnis et Chloé, Suite No. 2: Danse générale']
    const written = [m('', 'Lever du jour', 'dawn'), m('', 'Pantomime', 'mime'), m('', 'Danse générale', 'dance')]
    expect(alignNotes(tracks, written)).toEqual(['dawn', 'mime', 'dance'])
  })

  it('falls back to order only when nothing matched and the counts agree', () => {
    expect(alignNotes(['Track one', 'Track two'], [m('', 'Prelude', 'p'), m('', 'Fugue', 'f')])).toEqual(['p', 'f'])
    expect(alignNotes(['Track one', 'Track two', 'Track three'], [m('', 'Prelude', 'p'), m('', 'Fugue', 'f')])).toEqual(['', '', ''])
  })

  it('a single track takes a single note, never a whole set of them: the opening part’s (26 December 2026)', () => {
    expect(alignNotes(['Tapiola, Op. 112'], [m('', 'Tapiola', 't')])).toEqual(['t'])
    expect(alignNotes(['La mer'], [m('I', 'De l’aube à midi', 'a'), m('II', 'Jeux de vagues', 'b')])).toEqual(['a'])
  })
})

describe('the movement sounding, as the curator is told of it', () => {
  it('is its numeral alone, and nothing when the track gives none', () => {
    expect(movementNumeral('Symphonie espagnole, Op. 21: IV. Andante')).toBe('IV')
    expect(movementNumeral('II. Jeux de vagues')).toBe('II')
    expect(movementNumeral('Daphnis et Chloé: Lever du jour')).toBeUndefined()
    expect(movementNumeral(undefined)).toBeUndefined()
  })
})

describe('a work written about in parts that Spotify keeps as one track (26 December 2026)', () => {
  it('shows the opening part’s note rather than none', () => {
    const written = [
      { numeral: '', title: 'Theme (Enigma)', note: 'The theme, hesitant, in the strings.' },
      { numeral: 'I', title: 'C.A.E.', note: 'Warm and tender.' },
      { numeral: '', title: 'Finale (E.D.U.)', note: 'Organ and full orchestra.' },
    ]
    expect(alignNotes(['Enigma Variations, Op. 36'], written)).toEqual(['The theme, hesitant, in the strings.'])
  })
})
