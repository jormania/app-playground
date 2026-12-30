import { Bytes } from './bytes'
import { readFlac } from './flac'
import { readId3, readId3v1 } from './id3'
import { readMp3, type Sound } from './mp3'
import type { PictureFacts } from './picture'
import type { Over, Picture, Tags } from './tags'

export type { Sound, Tags, Picture, PictureFacts, Over }
export { numberOf, yearOf } from './tags'

export interface AudioFacts { codec: 'mp3' | 'flac'; sound: Sound; tags: Tags; cover?: () => Promise<Picture | null>; pic?: PictureFacts; over?: Over[] }
export const isAudio = (name: string) => /\.(mp3|flac)$/i.test(name)

/** What one file is and says about itself. Throws a sentence when it can't be read. */
export async function readAudio(blob: Blob, name: string): Promise<AudioFacts> {
  const src = new Bytes(blob)
  if (!src.size) throw new Error('empty file')
  const id3 = await readId3(src)
  const start = id3?.end ?? 0
  const flac = await readFlac(src, start)
  // The bytes decide, not the name: a FLAC called .mp3 is a FLAC.
  if (flac) return { codec: 'flac', sound: flac.sound, tags: { ...id3?.tags, ...flac.read.tags }, cover: flac.read.cover ?? id3?.cover, pic: flac.read.cover ? flac.read.pic : id3?.pic, over: flac.read.over }
  const old = await readId3v1(src)
  const sound = await readMp3(src, start, old ? 128 : 0)
  if (!sound || !sound.secs) throw new Error(/\.flac$/i.test(name) ? 'not a FLAC file inside' : 'no MP3 sound found inside')
  return { codec: 'mp3', sound, tags: { ...old, ...id3?.tags }, cover: id3?.cover, pic: id3?.pic }
}
