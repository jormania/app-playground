import { describe, expect, it } from 'vitest'
import type { Song, SongNote } from '../../engine'
import { sameMusic } from './sameMusic'

const line = (seed: number, n = 40) => Array.from({ length: n }, (_, i) => 60 + ((i * seed + ((i * i) % 7)) % 12))
const song = (id: string, right: number[], left: number[], o: Partial<Song> = {}): Song => {
  const notes = (ps: number[], hand: SongNote['hand']) => ps.map((pitch, i) => ({ pitch, hand, startMs: i * 500, durationMs: 400, bar: Math.floor(i / 4), beat: i % 4 }) as unknown as SongNote)
  return { id, title: id, bpm: 120, beatsPerBar: 4, durationMs: 20000, notes: [...notes(right, 'right'), ...notes(left, 'left')], ...o } as Song
}
const R = line(5)
const L = line(7).map((p) => p - 12)
const up = (ps: number[], from: number, to: number) => ps.map((p, i) => (i >= from && i < to ? p + 12 : p))

describe('sameMusic: a song read again by a better reader', () => {
  const others = [song('other', line(11), line(3))]

  it('is known with some of it an octave out, or with a hand missing', () => {
    const now = song('now', up(R, 10, 30), L)
    expect(sameMusic([...others, song('octave', R, L)], now)?.id).toBe('octave')
    expect(sameMusic([...others, song('one hand', R, [])], now)?.id).toBe('one hand')
    expect(sameMusic(others, now)).toBeNull()
  })

  it('is not another arrangement of the piece', () => {
    expect(sameMusic([song('longer', [...R, ...line(11, 12)], [...L, ...line(3, 12)])], song('now', R, L))).toBeNull()
  })

  it('MIDI never replaces a score, and a score is matched with a score first', () => {
    const labels = { barLabels: ['1'] }
    expect(sameMusic([song('score', R, L, labels)], song('now', R, L))).toBeNull()
    expect(sameMusic([song('midi', R, L), song('score', up(R, 0, 9), L, labels)], song('now', R, L, labels))?.id).toBe('score')
  })
})
