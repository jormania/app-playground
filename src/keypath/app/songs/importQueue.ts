import type { FitMode, Song } from '../../engine'
import { ratedLevel, type Level } from './level'
import { buildImport, openSongFile, type Built, type ImportDraft, type ImportProblem } from './library'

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
}

export type FileState = { state: 'waiting' } | { state: 'reading' } | { state: 'problem'; problem: ImportProblem } | ReadySong

/** One picked file on its way to being a song. */
export type QueueItem = { key: number; fileName: string } & FileState

export const readySong = (choices: SongChoices): ReadySong => ({
  state: 'ready',
  choices,
  built: choices.draft.right ? buildImport(choices.draft, choices.title, choices.fit, choices.easy) : null,
})

/** Read one picked file. Never throws: one bad file mustn't stop the ones behind it. */
export async function readSongFile(file: File): Promise<FileState> {
  try {
    const draft = await openSongFile(await file.arrayBuffer(), file.name)
    return typeof draft === 'string' ? { state: 'problem', problem: draft } : readySong({ draft, title: draft.title, fit: null, level: null, easy: null })
  } catch {
    // A file the phone can't hand over (gone from the folder, a cloud file not downloaded) is damaged too.
    return { state: 'problem', problem: 'damaged' }
  }
}

/** The song to save. A chosen level is kept only when it differs from the rating, so the rating stays live otherwise. */
export function songToAdd({ choices, built }: ReadySong): Song | null {
  if (!built) return null
  return choices.level !== null && choices.level !== ratedLevel(built.song) ? { ...built.song, level: choices.level } : built.song
}
