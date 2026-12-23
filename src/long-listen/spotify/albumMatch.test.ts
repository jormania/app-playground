import { describe, expect, it } from 'vitest'
import { albumAgrees, albumQueries, matchAlbum, type SpotifyTrackLike } from './match'
import type { ProposedRecording } from '../domain/types'

const billed = "Le Fabuleux destin d'Amélie Poulain (Bande originale du film)"
const track = { id: 't', name: "Comptine d'un autre été, l'après-midi", uri: 'spotify:track:t', artists: [{ name: 'Yann Tiersen' }], album: { id: 'a', name: billed, artists: [{ name: 'Yann Tiersen' }] } } as unknown as SpotifyTrackLike
const proposal = (album: string) => ({ composer: 'Yann Tiersen', work: 'Amélie', album, soloists: [{ name: 'Yann Tiersen', instrument: 'piano' }] }) as unknown as ProposedRecording

describe('an album named across an elision (version 13)', () => {
  it('finds "Amélie" in d’Amélie Poulain, and searches by the word', () => {
    expect(albumAgrees('Amélie', billed)).toBe('probable')
    expect(matchAlbum(track, proposal('Amélie'))).toBe('probable')
    expect(albumQueries(proposal('Amélie'))[0]).toBe('tiersen amelie')
  })
  it('reads the full French title, with its French billing, as the album', () => {
    expect(matchAlbum(track, proposal("Le Fabuleux Destin d'Amélie Poulain (Original Motion Picture Soundtrack)"))).toBe('strong')
    expect(albumQueries(proposal("Le Fabuleux Destin d'Amélie Poulain"))[0]).toBe('tiersen le fabuleux destin amelie poulain')
  })
  it('still turns away another album', () => {
    expect(albumAgrees('Amélie', 'Dust Lane')).toBe('none')
  })
})
