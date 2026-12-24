import type { Song, SongNote } from '../../engine'

// Whether a song already here is the music in a file, read by an older reader
// that got some of it wrong: an octave out, one hand missing, the bars in
// another order. So it can't be told by equal notes. What survives all of
// those is how each hand goes from note to note, whatever the octave.

/** Notes in a row that count as one turn of the music. */
const RUN = 5
/**
 * The share of the old song's runs that must be in the new one: nearly all of
 * them; or most, when there are about as many notes. Another arrangement of
 * the same piece shares most of its runs, but not its number of notes.
 */
const SURE = 0.97
const LIKELY = 0.75
const ABOUT = 0.1

function runsOf(notes: readonly SongNote[]): string[] {
  const line = notes
    .map((n) => ({ at: Math.round(n.startMs), name: n.pitch % 12 }))
    .sort((a, b) => a.at - b.at || a.name - b.name)
    .map((n) => n.name)
  return line.slice(RUN - 1).map((_, i) => line.slice(i, i + RUN).join(' '))
}

const written = (song: Song) => song.source ?? song.notes

/** How much of the old song is in the new one, 0 to 1. */
export function overlap(old: Song, now: Song): number {
  const hands = (notes: readonly SongNote[]) => (['right', 'left'] as const).map((h) => notes.filter((n) => n.hand === h))
  const after = new Set([written(now), ...hands(written(now))].flatMap(runsOf))
  const share = (lines: SongNote[][]) => {
    const before = [...new Set(lines.flatMap(runsOf))]
    return before.length ? before.filter((r) => after.has(r)).length / before.length : 0
  }
  // Hand by hand; or all together, where one hand had been taken for both and split.
  return Math.max(share(hands(written(old))), share([written(old)]))
}

/** The song that is most surely the same music as this one, if any is. */
export function sameMusic(songs: readonly Song[], now: Song): Song | null {
  let best: { song: Song; rank: number } | null = null
  const count = written(now).length
  for (const song of songs) {
    // Only a score has printed bar numbers: MIDI never replaces one, and of two alike a score's own comes first.
    if (song.barLabels && !now.barLabels) continue
    const share = overlap(song, now)
    const about = Math.abs(written(song).length - count) <= count * ABOUT
    const rank = share + (!song.barLabels === !now.barLabels ? 1 : 0)
    if (share >= (about ? LIKELY : SURE) && (!best || rank > best.rank)) best = { song, rank }
  }
  return best?.song ?? null
}
