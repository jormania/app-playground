import { fitSong, type FitMode, type Song } from '../../engine'
import { READER } from '../../engine/song'
import { ratedLevel, type Level } from './level'
import { sameMusic } from './sameMusic'
import { buildImport, choosePart, fileIdOf, marksOf, openSongFile, type Built, type ImportDraft, type ImportProblem } from './library'

/** Everything that can be chosen about a song before it's added; null is the suggestion for this song. */
export interface SongChoices {
  draft: ImportDraft
  title: string
  /** How notes past the keyboard are handled. */
  fit: FitMode | null
  /** The level she chose; null keeps the one its notes earn. */
  level: Level | null
  /** The easy version, or as written. */
  easy: boolean | null
}

export interface ReadySong {
  state: 'ready'
  choices: SongChoices
  /** What adding it would save, rebuilt with each choice; null while no part is chosen for the right hand. */
  built: Built | null
  fileId: string
  /** What the file is known by, to tell one already added (`marksOf`). */
  marks: string[]
  /** The song this file corrects: the same music, added when the readers got some of it wrong. */
  corrects: Song | null
  /** Add it beside that song instead. */
  apart: boolean
}

export type FileState = { state: 'waiting' } | { state: 'reading' } | { state: 'problem'; problem: ImportProblem } | ReadySong

/** One picked file on its way to being a song. */
export type QueueItem = { key: number; fileName: string } & FileState

const build = ({ draft, title, fit, easy }: SongChoices) => (draft.right ? buildImport(draft, title, fit, easy) : null)

/** The same file with other choices. */
export const rechoose = (song: ReadySong, choices: SongChoices): ReadySong => ({ ...song, choices, built: build(choices) })

const MAX_FILE_BYTES = 50 * 1024 * 1024

/** What was chosen for a song when it was added, for the same music read again. */
function choicesFrom(old: Song, draft: ImportDraft): SongChoices {
  // One hand of a piano score was her choice; a MIDI file's missing hand was the reader's mistake.
  const oneHand = (draft.right?.staves ?? 1) > 1 && !(old.source ?? old.notes).some((n) => n.hand === 'left')
  return { draft: oneHand ? { ...choosePart(draft, 'left', ''), split: null } : draft, title: old.title, fit: old.fit ?? null, level: old.level ?? null, easy: old.easy ?? null }
}

/**
 * Read one picked file, beside the songs already added; `taken` are those another
 * file of the queue corrects. Never throws: one bad file mustn't stop the ones behind it.
 */
export async function readSongFile(file: File, added: readonly Song[], taken: ReadonlySet<string> = new Set()): Promise<FileState> {
  try {
    // No score is anywhere near this big: a video picked by mistake isn't read into memory to find out.
    if (file.size > MAX_FILE_BYTES) return { state: 'problem', problem: 'not-midi' }
    const bytes = await file.arrayBuffer()
    const draft = await openSongFile(bytes, file.name)
    if (typeof draft === 'string') return { state: 'problem', problem: draft }
    const choices: SongChoices = { draft, title: draft.title, fit: null, level: null, easy: null }
    const built = build(choices)
    const fileId = fileIdOf(bytes)
    const marks = built ? marksOf({ ...built.song, fileId, reader: READER }) : []
    const known = new Set(added.flatMap(marksOf))
    const older = added.filter((s) => s.reader !== READER && !taken.has(s.id))
    const corrects = built && !marks.some((m) => known.has(m)) ? (older.find((s) => s.fileId === fileId) ?? sameMusic(older, built.song)) : null
    if (!corrects) return { state: 'ready', choices, built, fileId, marks, corrects, apart: false }
    const kept = choicesFrom(corrects, draft)
    return { state: 'ready', choices: kept, built: build(kept), fileId, marks, corrects, apart: false }
  } catch {
    // A file the phone can't hand over (gone from the folder, a cloud file not downloaded) is damaged too.
    return { state: 'problem', problem: 'damaged' }
  }
}

/** The song to save. A chosen level is kept only when it differs from the rating, so the rating stays live otherwise. */
export function songToAdd({ choices, built, fileId, corrects, apart }: ReadySong): Song | null {
  if (!built) return null
  let song: Song = { ...built.song, fileId, reader: READER }
  // Under the old song's id, everything kept by it stays: stars, plays, parts learnt, its setup.
  if (corrects && !apart) song = { ...song, id: corrects.id }
  if (corrects?.transpose && !apart) song = fitSong({ ...song, transpose: corrects.transpose }, choices.fit)
  return choices.level !== null && choices.level !== ratedLevel(song) ? { ...song, level: choices.level } : song
}

/** The files that are already songs here, or repeat one earlier in the queue. */
export function repeats(items: readonly QueueItem[], known: ReadonlySet<string>): Set<number> {
  const seen = new Set(known)
  const out = new Set<number>()
  for (const i of items) {
    if (i.state !== 'ready') continue
    if (i.marks.some((m) => seen.has(m))) out.add(i.key)
    for (const m of i.marks) seen.add(m)
  }
  return out
}
