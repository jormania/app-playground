import { describe, it, expect } from 'vitest'
import { matchTrack, movementTitles, workTracks } from './match'
import type { ProposedRecording } from '../domain/types'
import type { SpotifyTrackLike } from './match'

// Kennedy's Four Seasons as Spotify titles it: four concertos, each with its own RV number and key.
const concertos = [
  ['RV 269 "Spring"', 'E Major, Op. 8 No. 1', ['I. Allegro', 'II. Largo', 'III. Allegro']],
  ['RV 315 "Summer"', 'G Minor, Op. 8 No. 2', ['I. Allegro non molto', 'II. Adagio', 'III. Presto']],
  ['RV 293 "Autumn"', 'F Major, Op. 8 No. 3', ['I. Allegro', 'II. Adagio molto', 'III. Allegro']],
  ['RV 297 "Winter"', 'F Minor, Op. 8 No. 4', ['I. Allegro non molto', 'II. Largo', 'III. Allegro']],
] as const
const by = ['Antonio Vivaldi', 'Nigel Kennedy', 'English Chamber Orchestra'].map((name) => ({ name }))
let n = 0
const seasons: SpotifyTrackLike[] = concertos.flatMap(([rv, key, mv]) => mv.map((m) => ({ id: `t${++n}`, uri: `spotify:track:t${n}`, track_number: n, name: `Vivaldi: The Four Seasons, Violin Concerto in ${key}, ${rv}: ${m}`, artists: by, album: { id: 'a', name: 'Vivaldi: The Four Seasons' } })))
const after: SpotifyTrackLike = { id: 'x1', uri: 'spotify:track:x1', track_number: 13, name: 'Concerto for 2 Violins in A Minor, Op. 3 No. 8, RV 522: I. Allegro', artists: by, album: { id: 'a', name: 'Vivaldi: The Four Seasons' } }

describe('a set under one title (December 2026)', () => {
  it('is all of its concertos, whatever catalogue the curator gives, and stops at the next work', () => {
    for (const catalogue of ['', 'Op. 8, Nos. 1–4', 'RV 269, 315, 293, 297', 'Op. 8']) {
      const p: ProposedRecording = { composer: 'Antonio Vivaldi', work: 'The Four Seasons', catalogue, soloists: [{ name: 'Nigel Kennedy' }], orchestra: 'English Chamber Orchestra' }
      // Matched on Winter's first movement, as it was: the set is still all twelve, Spring first.
      expect(matchTrack(seasons[9], p).level).toBe('strong')
      const run = workTracks([...seasons, after], seasons[9], p.work, p)
      expect(run.map((t) => t.id)).toEqual(seasons.map((t) => t.id))
    }
  })

  it('leaves one concerto of the set as one, when that is what is proposed', () => {
    const p: ProposedRecording = { composer: 'Antonio Vivaldi', work: 'Violin Concerto in F minor, "Winter"', catalogue: 'RV 297', soloists: [{ name: 'Nigel Kennedy' }] }
    expect(workTracks(seasons, seasons[9], p.work, p).map((t) => t.id)).toEqual(['t10', 't11', 't12'])
  })

  it('names each movement with its concerto, and leaves one work’s movements as they are', () => {
    const names = movementTitles(seasons.map((t) => t.name))
    expect(names.slice(0, 4)).toEqual(['I. Allegro — Spring', 'II. Largo — Spring', 'III. Allegro — Spring', 'I. Allegro non molto — Summer'])
    expect(movementTitles(seasons.slice(9).map((t) => t.name))).toEqual(['I. Allegro non molto', 'II. Largo', 'III. Allegro'])
  })
})
