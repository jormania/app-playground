import { Bytes, ascii, u24, u32, u32le } from './bytes'
import { CUT_SECS, type Sound } from './mp3'
import { pictureFacts } from './picture'
import { OVER, type TagRead, type Tags } from './tags'

const COMMENT: Record<string, keyof Tags> = {
  title: 'title', artist: 'artist', albumartist: 'albumArtist', 'album artist': 'albumArtist', album: 'album', tracknumber: 'track', discnumber: 'disc',
  date: 'date', year: 'date', originaldate: 'originalDate', originalyear: 'originalDate', genre: 'genre', composer: 'composer', conductor: 'conductor', work: 'work', compilation: 'compilation',
}

/** The player keeps room for 127 characters, and for two in a track number: "1/12" runs into the year. A plain 104 can't be written shorter. */
const tooLong = (key: keyof Tags, value: string) => (key === 'track' ? value.length > 2 && /\D/.test(value) : value.length > 127)

const crc8 = (b: Uint8Array, from: number, to: number) => {
  let c = 0
  for (let i = from; i < to; i++) { c ^= b[i]; for (let k = 0; k < 8; k++) c = c & 0x80 ? ((c << 1) ^ 0x07) & 0xff : (c << 1) & 0xff }
  return c
}

/** Where a FLAC frame starts in the music, or null when these bytes aren't a frame's header (which signs itself with a checksum). */
export function flacFrameAt(b: Uint8Array, i: number, block: number): { sample: number } | null {
  if (b[i] !== 0xff || (b[i + 1] & 0xfe) !== 0xf8 || i + 16 > b.length) return null
  const variable = b[i + 1] & 1
  const size = b[i + 2] >> 4
  const rate = b[i + 2] & 0x0f
  if (!size || rate === 15 || b[i + 3] & 1) return null
  let n = 0
  while (n < 8 && b[i + 4] & (0x80 >> n)) n++
  if (n === 1 || n === 8) return null
  const len = n || 1
  let value = n ? b[i + 4] & (0x7f >> n) : b[i + 4]
  for (let k = 1; k < len; k++) { if ((b[i + 4 + k] & 0xc0) !== 0x80) return null; value = value * 64 + (b[i + 4 + k] & 0x3f) }
  let at = i + 4 + len
  at += size === 6 ? 1 : size === 7 ? 2 : 0
  at += rate === 12 ? 1 : rate === 13 || rate === 14 ? 2 : 0
  if (crc8(b, i, at) !== b[at]) return null
  return { sample: variable ? value : value * block }
}

/** The start of the last frame in the file, in samples. Null when none is found near its end. */
async function lastSample(src: Bytes, from: number, block: number): Promise<number | null> {
  // One frame of high-resolution sound is some 30 KB: 128 holds a few.
  const at = Math.max(from, src.size - 128 * 1024)
  const b = await src.at(at, src.size - at)
  for (let i = b.length - 16; i >= 0; i--) { const f = b[i] === 0xff ? flacFrameAt(b, i, block) : null; if (f) return f.sample }
  return null
}

/** A FLAC's sound and tags, from the blocks before the music. `start` is past an ID3 tag, which a few files have. */
export async function readFlac(src: Bytes, start = 0): Promise<{ sound: Sound; read: TagRead } | null> {
  if (ascii(await src.at(start, 4), 0, 4) !== 'fLaC') return null
  const tags: Tags = {}
  let cover: TagRead['cover']
  let pic: TagRead['pic']
  const over = new Set<keyof Tags>()
  let info: { hz: number; bits: number; samples: number; block: number } | null = null
  let total: string | undefined
  let at = start + 4
  for (let last = false; !last && at + 4 <= src.size;) {
    const h = await src.at(at, 4)
    last = (h[0] & 0x80) !== 0
    const kind = h[0] & 0x7f
    const n = u24(h, 1)
    const body = at + 4
    if (kind === 0) {
      const b = await src.at(body, 18)
      const hz = (b[10] << 12) | (b[11] << 4) | (b[12] >> 4)
      const samples = (b[13] & 0x0f) * 2 ** 32 + u32(b, 14)
      if (!hz) return null
      info = { hz, bits: (((b[12] & 1) << 4) | (b[13] >> 4)) + 1, samples, block: (b[0] << 8) | b[1] }
    } else if (kind === 4 && n < 1024 * 1024) {
      const b = (await src.at(body, n)).slice()
      const text = new TextDecoder('utf-8')
      let i = 4 + u32le(b, 0)
      const count = u32le(b, i)
      i += 4
      for (let k = 0; k < count && i + 4 <= b.length; k++) {
        const len = u32le(b, i)
        const line = text.decode(b.subarray(i + 4, i + 4 + len))
        i += 4 + len
        const eq = line.indexOf('=')
        const name = line.slice(0, eq).toLowerCase()
        const value = line.slice(eq + 1).trim()
        if (eq < 1 || !value) continue
        if (name === 'tracktotal' || name === 'totaltracks') total = value
        const key = COMMENT[name]
        if (key && tooLong(key, value)) over.add(key)
        if (key) (tags as Record<string, string>)[key] = tags[key] ? `${tags[key]}; ${value}` : value
      }
    } else if (kind === 6 && n > 100) {
      tags.picture = true
      if (!cover) {
        /** The kind of picture, and where its length and then its bytes are. */
        const lay = (b: Uint8Array) => { const typeLen = u32(b, 4); const i = 8 + typeLen; return { type: ascii(b, 8, typeLen), data: i + 4 + u32(b, i) + 16 } }
        cover = async () => {
          const b = await src.at(body, n)
          const { type, data } = lay(b)
          return { type: type || 'image/jpeg', bytes: b.slice(data + 4, data + 4 + u32(b, data)) }
        }
        const b = (await src.at(body, Math.min(n, 1024))).slice()
        const typeLen = u32(b, 4)
        const data = typeLen < 256 ? lay(b).data : n
        if (data + 4 < b.length) pic = await pictureFacts((i, k) => src.at(body + data + 4 + i, Math.min(k, n - data - 4 - i)), u32(b, data)) ?? undefined
      }
    }
    at = body + n
  }
  if (!info) return null
  if (tags.track && total && !tags.track.includes('/')) tags.track = `${tags.track}/${total}`
  const { hz, bits, samples, block } = info
  const promised = samples / hz
  const end = await lastSample(src, at, block)
  const cut = end !== null && promised - (end + block) / hz > CUT_SECS
  const secs = cut ? (end + block) / hz : promised
  const sound: Sound = { secs, hz, bits, vbr: true, kbps: secs ? Math.round(((src.size - at) * 8) / secs / 1000) : 0, ...(cut ? { cutFrom: promised } : {}) }
  return { sound, read: { tags, end: at, cover, pic, ...(over.size ? { over: OVER.filter((k) => over.has(k)) } : {}) } }
}
