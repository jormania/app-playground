export interface Picture { type: string; bytes: Uint8Array }
export interface Tags {
  title?: string
  artist?: string
  albumArtist?: string
  album?: string
  track?: string
  disc?: string
  date?: string
  originalDate?: string
  genre?: string
  composer?: string
  conductor?: string
  work?: string
  /** iTunes' and foobar's "part of a compilation" flag: TCMP, or COMPILATION in FLAC. "1" when set. */
  compilation?: string
  picture?: boolean
}
/** Where the cover's bytes are, so that a reading takes one cover an album and not twelve. */
export interface TagRead { tags: Tags; end: number; cover?: () => Promise<Picture | null> }

export const yearOf = (s: string | undefined): string => /\d{4}/.exec(s ?? '')?.[0] ?? ''
/** "3/12" is track 3 of 12. */
export function numberOf(s: string | undefined): { no: number | null; of: number | null } {
  const m = /^\s*(\d+)(?:\s*\/\s*(\d+))?/.exec(s ?? '')
  return { no: m ? Number(m[1]) : null, of: m?.[2] ? Number(m[2]) : null }
}
