import { describe, it, expect } from 'vitest'
import { asCredited, matchTrack, searchQueries, type SpotifyTrackLike } from './match'
import type { ProposedRecording } from '../domain/types'

// December 2026: the curator proposed Sarah Chang with Dutoit and Montréal, a recording that doesn't exist
// (hers is with the Concertgebouw). Spotify had Joshua Bell's, with Dutoit and Montréal, and it was held as close.
const CHANG: ProposedRecording = {
  composer: 'Édouard Lalo', work: 'Symphonie espagnole', catalogue: 'Op. 21',
  conductor: 'Charles Dutoit', orchestra: 'Orchestre symphonique de Montréal', soloists: [{ name: 'Sarah Chang', instrument: 'violin' }],
}
const BELL = ['Édouard Lalo', 'Joshua Bell', 'Orchestre Symphonique de Montréal', 'Charles Dutoit']
const track = (artists: string[], name = 'Symphonie espagnole, Op. 21: I. Allegro non troppo'): SpotifyTrackLike => ({
  id: 't1', name, uri: 'spotify:track:t1', artists: artists.map((n) => ({ name: n })), album: { id: 'a', name: 'Violin Concertos by Lalo & Saint-Saens etc' },
})

describe('in a concerto the soloist is the recording (matcher 12)', () => {
  it('another soloist with the same conductor and orchestra is not close', () => {
    expect(matchTrack(track(BELL), CHANG).level).toBe('none')
  })
  it('the soloist named, the conductor not: close, for the listener to say', () => {
    expect(matchTrack(track(['Édouard Lalo', 'Sarah Chang', 'Royal Concertgebouw Orchestra', 'Charles Dutoit']), CHANG).level).toBe('probable')
  })
  it('everyone named: the recording', () => {
    expect(matchTrack(track(['Édouard Lalo', 'Sarah Chang', 'Orchestre symphonique de Montréal', 'Charles Dutoit']), CHANG).level).toBe('strong')
  })
  it('a work without a soloist still leads with its conductor', () => {
    const p: ProposedRecording = { composer: 'Claude Debussy', work: 'La mer', conductor: 'Pierre Boulez', orchestra: 'Cleveland Orchestra', soloists: [] }
    expect(matchTrack(track(['Claude Debussy', 'Pierre Boulez', 'Chicago Symphony Orchestra'], 'La mer, L. 109: I. De l’aube'), p).level).toBe('probable')
  })
  it('Spotify is searched by the soloist first, then with the conductor too', () => {
    const qs = searchQueries(CHANG)
    expect(qs[0]).toContain('chang')
    expect(qs[1]).toContain('chang')
    expect(qs[1]).toContain('dutoit')
  })
})

describe('who plays what plays (asCredited)', () => {
  it('names the soloist Spotify credits, in the role, and says whom the curator proposed', () => {
    const { credit, instead } = asCredited(CHANG, BELL)
    expect(credit.soloists).toEqual([{ name: 'Joshua Bell', instrument: 'violin' }])
    expect(credit.conductor).toBe('Charles Dutoit')
    expect(instead).toEqual([{ proposed: 'Sarah Chang', credited: 'Joshua Bell' }])
  })
  it('the curator’s own recording: nothing changes', () => {
    expect(asCredited(CHANG, ['Édouard Lalo', 'Sarah Chang', 'Orchestre Symphonique de Montréal', 'Charles Dutoit'])).toEqual({ credit: CHANG, instead: [] })
  })
  it('an orchestra Spotify credits another in place of', () => {
    const { credit, instead } = asCredited(CHANG, ['Édouard Lalo', 'Sarah Chang', 'Royal Concertgebouw Orchestra', 'Charles Dutoit'])
    expect(credit.orchestra).toBe('Royal Concertgebouw Orchestra')
    expect(instead).toEqual([{ proposed: 'Orchestre symphonique de Montréal', credited: 'Royal Concertgebouw Orchestra' }])
  })
  it('an orchestra Spotify leaves out stays, said as not credited', () => {
    const { credit, instead } = asCredited(CHANG, ['Édouard Lalo', 'Sarah Chang', 'Charles Dutoit'])
    expect(credit.orchestra).toBe(CHANG.orchestra)
    expect(instead).toEqual([{ proposed: 'Orchestre symphonique de Montréal' }])
  })
  it('two roles unaccounted for and two people in their place: no guessing which is which', () => {
    const { credit, instead } = asCredited(CHANG, ['Édouard Lalo', 'Joshua Bell', 'Orchestre Symphonique de Montréal', 'Kent Nagano'])
    expect(credit.conductor).toBeUndefined()
    expect(credit.soloists.map((s) => s.name)).toEqual(['Joshua Bell', 'Kent Nagano'])
    expect(credit.soloists.every((s) => !s.instrument)).toBe(true)
    expect(instead.map((x) => x.proposed)).toEqual(['Sarah Chang', 'Charles Dutoit'])
  })
  it('no credits read: the curator’s', () => {
    expect(asCredited(CHANG, [])).toEqual({ credit: CHANG, instead: [] })
  })
})

describe('a surname is not a person (26 December 2026)', () => {
  it('shows the Fischer Spotify credits, not the curator\'s', () => {
    const p = { composer: 'Béla Bartók', work: 'Romanian Folk Dances', conductor: 'Iván Fischer', orchestra: 'Budapest Festival Orchestra', soloists: [] }
    const { credit, instead } = asCredited(p, ['Béla Bartók', 'Hungarian State Symphony Orchestra', 'Ádám Fischer'])
    expect(credit.conductor).toBe('Ádám Fischer')
    expect(credit.orchestra).toBe('Hungarian State Symphony Orchestra')
    expect(instead).toContainEqual({ proposed: 'Iván Fischer', credited: 'Ádám Fischer' })
  })
  it('keeps the curator\'s name when Spotify credits the same person', () => {
    const p = { composer: 'Béla Bartók', work: 'Concerto for Orchestra', conductor: 'Iván Fischer', orchestra: 'Budapest Festival Orchestra', soloists: [] }
    expect(asCredited(p, ['Iván Fischer', 'Budapest Festival Orchestra']).credit.conductor).toBe('Iván Fischer')
    expect(asCredited(p, ['Ivan Fischer', 'Budapest Festival Orchestra']).credit.conductor).toBe('Iván Fischer')
  })
})
