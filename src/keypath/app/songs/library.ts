import { isZip, looksLikeXml, MscxError, parseMscx, MusicXmlError, MxlError, parseMusicXml, unzipScore, suggestScoreParts, parseSmf, partsOf, songFromParts, suggestParts, suggestSplit, splitHands, fitOptions, fitSong, notesToFit, withSuggestedFingers, SmfError, type FitMode, type FitOption, type Part, type Song, type SmfFile } from '../../engine'
import { READER } from '../../engine/song'
import { STARTER_PACK, starterSong } from '../../engine/starterPack'
import { decodeText } from '../../engine/xml'
import type { Language } from '../profiles'
import { ratedLevel, type Level } from './level'
import { PREFIX, update, type KeyValueStore } from '../store'

const SONGS_KEY = `${PREFIX}songs`

export interface LibraryEntry {
  song: Song
  source: 'starter' | 'import'
}

/**
 * The songs on this phone: the starter pack, built in, plus MIDI files added
 * with "Add a song". Imported songs are the family's — every player on the
 * phone sees them — and they never leave it (KEYPATH_TUTOR.md §5).
 */
export class SongLibrary {
  constructor(private readonly store: KeyValueStore) {}

  async list(lang: Language): Promise<LibraryEntry[]> {
    const starters = STARTER_PACK.map((s): LibraryEntry => ({ song: starterSong(s, lang), source: 'starter' }))
    // A song saved before the fitting choice existed, with notes past the keys, gets the best one on the way out:
    // left as it was, the song would wait for keys that aren't there. One saved before the easy
    // version existed gets it when its notes as written are rated Harder, as a song added now would.
    // One saved before suggested fingers existed, with none written, gets them the same way.
    const imported = ((await this.store.get<Song[]>(SONGS_KEY)) ?? []).map((song): LibraryEntry => {
      if (song.easy === undefined) return { song: fitSong({ ...song, easy: suggestEasy(song) }, song.fit ?? null), source: 'import' }
      const ready = song.fit || song.easy ? song : fitSong(song, null)
      return { song: ready.fingersSuggested || ready.notes.some((n) => n.finger) ? ready : withSuggestedFingers(ready), source: 'import' }
    })
    return [...starters, ...imported]
  }

  /** The added songs as they are stored. */
  async added(): Promise<Song[]> {
    return (await this.store.get<Song[]>(SONGS_KEY)) ?? []
  }

  async get(id: string, lang: Language): Promise<Song | null> {
    return (await this.list(lang)).find((e) => e.song.id === id)?.song ?? null
  }

  /** Add songs, in one write: all of them or none. One with the id of a song already here takes its place in the list. */
  async add(...songs: Song[]): Promise<void> {
    await update<Song[]>(this.store, SONGS_KEY, (imported = []) => {
      const byId = new Map(imported.map((s) => [s.id, s]))
      for (const s of songs) byId.set(s.id, s)
      return [...byId.values()]
    })
  }

  /** Retitle an added song. A blank title leaves it as it was; starter songs can't be renamed. */
  async rename(id: string, title: string): Promise<void> {
    const clean = title.replace(/\s+/g, ' ').trim().slice(0, MAX_TITLE)
    if (!clean) return
    await update<Song[]>(this.store, SONGS_KEY, (imported = []) =>
      imported.map((s) => (s.id === id ? { ...s, title: clean } : s)),
    )
  }

  /** Change how an added song's notes are fitted to the keyboard, from the notes as written. */
  async refit(id: string, mode: FitMode): Promise<void> {
    await update<Song[]>(this.store, SONGS_KEY, (imported = []) =>
      imported.map((s) => (s.id === id ? fitSong(s, mode) : s)),
    )
  }

  /** Play an added song as its easy version, or as written. The fit is kept where it still applies. */
  async setEasy(id: string, easy: boolean): Promise<void> {
    await update<Song[]>(this.store, SONGS_KEY, (imported = []) =>
      imported.map((s) => (s.id === id ? fitSong({ ...s, easy }, s.fit ?? null) : s)),
    )
  }

  /**
   * Move an added song up or down by whole semitones, from where it is now (0 puts it back), from the
   * notes as written. Relative, so two quick taps make two steps, not one.
   */
  async nudgeTranspose(id: string, by: number): Promise<void> {
    await update<Song[]>(this.store, SONGS_KEY, (imported = []) =>
      imported.map((s) => {
        if (s.id !== id) return s
        const shift = Math.max(-MAX_TRANSPOSE, Math.min(MAX_TRANSPOSE, Math.round((s.transpose ?? 0) + by)))
        const { transpose: _old, ...rest } = s
        return fitSong(shift ? { ...rest, transpose: shift } : rest, s.fit ?? null)
      }),
    )
  }

  /** Set an added song's level. The level its notes earn is kept as none, so the rating stays live. */
  async setLevel(id: string, level: Level): Promise<void> {
    await update<Song[]>(this.store, SONGS_KEY, (imported = []) =>
      imported.map((s): Song => {
        if (s.id !== id) return s
        const { level: _set, ...rest } = s
        return ratedLevel(rest) === level ? rest : { ...rest, level }
      }),
    )
  }

  /**
   * Take an added song off the phone, for every player. Their logs keep its
   * plays (Progress shows the id where the title is gone); the starter pack
   * can't be removed. Returns what went, for an Undo.
   */
  async remove(id: string): Promise<{ song: Song; at: number } | null> {
    let gone: { song: Song; at: number } | null = null
    await update<Song[]>(this.store, SONGS_KEY, (imported = []) => {
      const at = imported.findIndex((s) => s.id === id)
      gone = at < 0 ? null : { song: imported[at], at }
      return imported.filter((s) => s.id !== id)
    })
    return gone
  }

  /** Undo a removal: the song as it was stored, back in its place. */
  async restore({ song, at }: { song: Song; at: number }): Promise<void> {
    await update<Song[]>(this.store, SONGS_KEY, (imported = []) => (imported.some((s) => s.id === song.id) ? imported : [...imported.slice(0, at), song, ...imported.slice(at)]))
  }
}

/** How far a song can be moved by hand: half an octave either way. */
export const MAX_TRANSPOSE = 6

/** Song titles are kept short enough for the list and the play screen's title bar. */
export const MAX_TITLE = 80

/** A short fingerprint of a file's bytes (FNV-1a, with its length). */
export function fileIdOf(bytes: ArrayBuffer): string {
  let hash = 0x811c9dc5
  for (const b of new Uint8Array(bytes)) hash = Math.imul(hash ^ b, 0x01000193) >>> 0
  return `${bytes.byteLength}-${hash.toString(36)}`
}

/**
 * What a song is known by: the file it came from, as this version reads it, and
 * its notes as written, bar by bar (the only way to know one added before files
 * were remembered). Never its title,
 * which can be changed, and which two arrangements can share.
 */
export function marksOf(song: Song): string[] {
  const notes = (song.source ?? song.notes).map((n) => `${n.bar}:${n.pitch}@${Math.round(n.startMs)}`).sort()
  return [...(song.fileId && song.reader === READER ? [`file:${song.fileId}`] : []), `notes:${notes.join(' ')}`]
}

export interface ImportDraft {
  file: SmfFile
  title: string
  parts: Part[]
  right: Part | null
  left: Part | null
  /** With no left-hand part: split the right-hand part between the hands below this pitch; null keeps it whole. */
  split: number | null
  /** Where a split would go, when the right-hand part looks like both hands in one; null if it doesn't. */
  splitSuggested: number | null
}

/** Where to split a part between the hands, if it looks like both hands in one track. */
function splitFor(file: SmfFile, part: Part | null): number | null {
  if (!part) return null
  return suggestSplit(file.notes.filter((n) => `${n.track}:${n.channel}` === part.key))
}

/** The split offered with this choice of parts: only when there's no left-hand part, and on when the part looks two-handed. */
function withSplit(d: Omit<ImportDraft, 'split' | 'splitSuggested'>): ImportDraft {
  const suggested = d.left ? null : splitFor(d.file, d.right)
  return { ...d, split: suggested, splitSuggested: suggested }
}

/** `damaged`: the right kind of file, but broken (a download cut short, a zip that won't open, notes with no time). */
export type ImportProblem = 'not-midi' | 'unsupported' | 'no-notes' | 'too-long' | 'damaged'

/**
 * The most a song may hold: an hour of music, or 20,000 notes. A long sonata
 * movement is a fraction of either; past them a file is damaged or not meant
 * to be learnt (a note that never ends, a tempo of one beat a minute), and
 * would only make a song days long that the phone has to draw and judge.
 */
export const MAX_SONG_MS = 60 * 60 * 1000
export const MAX_SONG_NOTES = 20_000

/**
 * Give a hand a part ('' for none). One part can't be both hands, or every
 * note would be there twice: taking the left hand's part for the right leaves
 * the left with none; taking the right's for the left moves the right hand to
 * the left's old part, or else to any other.
 */
export function choosePart(d: ImportDraft, hand: 'right' | 'left', key: string): ImportDraft {
  const part = d.parts.find((p) => p.key === key) ?? null
  if (part && hand === 'right' && d.left?.key === part.key) return withSplit({ ...d, right: part, left: null })
  if (part && hand === 'left' && d.right?.key === part.key) return withSplit({ ...d, left: part, right: d.left ?? d.parts.find((p) => p.key !== part.key) ?? null })
  return withSplit({ ...d, [hand]: part })
}

/** A file name as a title: no extension, underscores and dashes as spaces. */
const titleFrom = (fileName: string) => fileName.replace(/\.(mid|midi|kar|musicxml|xml|mxl|mscz|mscx)$/i, '').replace(/[_-]+/g, ' ').trim() || 'Untitled'

/** The title a score gives itself, on one line; none if it was left as its program's "Untitled score". */
function scoreTitle(file: SmfFile): string {
  const title = (file.score?.title ?? '').replace(/\s+/g, ' ').trim().slice(0, MAX_TITLE)
  return /^untitled( score)?$/i.test(title) ? '' : title
}

/** A read file, MIDI or score, as a draft: its parts, the hands guessed, a title. */
function draftOf(file: SmfFile, fileName: string): ImportDraft | ImportProblem {
  const parts = partsOf(file).filter((p) => !p.isDrums)
  if (parts.length === 0) return 'no-notes'
  const played = new Set(parts.map((p) => p.key))
  let count = 0
  for (const n of file.notes) {
    if (!played.has(`${n.track}:${n.channel}`)) continue
    // A broken header (no ticks to a beat) leaves notes with no time at all: nothing to play from.
    if (!Number.isFinite(n.startMs) || !Number.isFinite(n.endMs)) return 'damaged'
    if (++count > MAX_SONG_NOTES || n.endMs > MAX_SONG_MS) return 'too-long'
  }
  // A score prints its hands on two staves; a MIDI file has to be guessed from.
  const { right, left } = file.score ? suggestScoreParts(parts) : suggestParts(parts)
  return withSplit({ file, title: scoreTitle(file) || titleFrom(fileName).slice(0, MAX_TITLE), parts, right, left })
}

/** A score as text: MuseScore's own (.mscx, as inside an .mscz), or MusicXML. */
function draftFromScore(text: string, fileName: string): ImportDraft | ImportProblem {
  try {
    return draftOf(/<museScore[\s>]/.test(text.slice(0, 1000)) ? parseMscx(text) : parseMusicXml(text), fileName)
  } catch (err) {
    if (err instanceof MusicXmlError || err instanceof MscxError) return err.kind === 'unsupported' ? 'unsupported' : 'not-midi'
    throw err
  }
}

/**
 * Read a picked file into a draft for the "Which part?" step: a MIDI file, or
 * an uncompressed score (.musicxml, .xml, .mscx). For a compressed one (.mxl,
 * .mscz) use `openSongFile`.
 */
export function draftFromFile(bytes: ArrayBuffer, fileName: string): ImportDraft | ImportProblem {
  const head = new Uint8Array(bytes, 0, Math.min(bytes.byteLength, 512))
  if (looksLikeXml(new TextDecoder().decode(head)) || (head[0] === 0xff && head[1] === 0xfe) || (head[0] === 0xfe && head[1] === 0xff)) {
    return draftFromScore(decodeText(new Uint8Array(bytes)), fileName)
  }
  let file: SmfFile
  try {
    file = parseSmf(bytes)
  } catch (err) {
    if (err instanceof SmfError) return /not a MIDI file/i.test(err.message) ? 'not-midi' : err.kind
    throw err
  }
  return draftOf(file, fileName)
}

/** Any file "Add a song" takes: MuseScore (.mscz, .mscx), MusicXML (.mxl, .musicxml, .xml) or MIDI. */
export async function openSongFile(bytes: ArrayBuffer, fileName: string): Promise<ImportDraft | ImportProblem> {
  try {
    if (!isZip(new Uint8Array(bytes, 0, Math.min(bytes.byteLength, 4)))) return draftFromFile(bytes, fileName)
    try {
      return draftFromScore(await unzipScore(new Uint8Array(bytes)), fileName)
    } catch (err) {
      if (err instanceof MxlError) return 'not-midi'
      throw err
    }
  } catch {
    // Anything else the readers didn't see coming (a compressed part that won't
    // inflate, a directory pointing past the end): said, never a tap that does nothing.
    return 'damaged'
  }
}

export interface Built {
  /** The song as it will be saved: made easy or not, and fitted to the keyboard the chosen way. */
  song: Song
  /** The ways to fit it, best first; empty when every note it plays is on the keyboard. */
  options: FitOption[]
  /** Notes past the keyboard, of the ones it plays. */
  outside: number
  /** Whether the easy version is the one suggested: the song as written is rated Harder. */
  easySuggested: boolean
}

/**
 * The easy version is suggested for a song rated Harder as written: an
 * arrangement for someone who already plays (KEYPATH_TUTOR.md §9, "The easy
 * version"). Rated from the notes as written, never from a level chosen for it.
 */
export function suggestEasy(song: Song): boolean {
  const { level: _chosen, ...written } = { ...song, notes: song.source ?? song.notes }
  return ratedLevel(written) === 3
}

let lastId = 0
/** An id from the clock, a step on from the last one: songs built in the same millisecond must not share one, or adding them keeps only the last. */
function newId(): string {
  lastId = Math.max(Date.now(), lastId + 1)
  return `import:${lastId.toString(36)}`
}

/**
 * Build the song from the chosen parts: as its easy version or as written (the
 * suggested one, if none is chosen), fitted to the keyboard the chosen way (the
 * best way, if none is chosen).
 */
export function buildImport(d: ImportDraft, title: string, fit: FitMode | null = null, easy: boolean | null = null): Built {
  const built = songFromParts(d.file, { id: newId(), title: title.trim() || d.title, right: d.right, left: d.left })
  // One part holding both hands: shared out by pitch before anything else, so each hand fits the keys on its own terms.
  const written = !d.left && d.split !== null ? splitHands(built, d.split) : built
  const easySuggested = suggestEasy(written)
  const song = { ...written, easy: easy ?? easySuggested }
  const options = fitOptions(notesToFit(song))
  const outside = options.find((o) => o.mode === 'dropNotes')?.dropped ?? 0
  return { song: fitSong(song, fit), options, outside, easySuggested }
}
