import { Bytes, ascii, syncsafe, u24, u32 } from './bytes'
import { pictureFacts } from './picture'
import type { Picture, TagRead, Tags } from './tags'

/** The frames we read, by version: ID3v2.2 names are three letters. */
const FRAME: Record<string, keyof Tags> = {
  TIT2: 'title', TT2: 'title', TPE1: 'artist', TP1: 'artist', TPE2: 'albumArtist', TP2: 'albumArtist', TALB: 'album', TAL: 'album',
  TRCK: 'track', TRK: 'track', TPOS: 'disc', TPA: 'disc', TDRC: 'date', TYER: 'date', TYE: 'date', TDOR: 'originalDate', TORY: 'originalDate', TOR: 'originalDate',
  TCON: 'genre', TCO: 'genre', TCOM: 'composer', TCM: 'composer', TPE3: 'conductor', TP3: 'conductor', TIT1: 'work', TT1: 'work', TCMP: 'compilation', TCP: 'compilation',
}
/** The genres people meet most; a number without a name here is left as nothing rather than guessed. */
const GENRES: Record<number, string> = {
  0: 'Blues', 1: 'Classic Rock', 2: 'Country', 3: 'Dance', 4: 'Disco', 5: 'Funk', 6: 'Grunge', 7: 'Hip-Hop', 8: 'Jazz', 9: 'Metal', 10: 'New Age', 11: 'Oldies',
  12: 'Other', 13: 'Pop', 14: 'R&B', 15: 'Rap', 16: 'Reggae', 17: 'Rock', 18: 'Techno', 19: 'Industrial', 20: 'Alternative', 21: 'Ska', 22: 'Death Metal',
  24: 'Soundtrack', 26: 'Ambient', 27: 'Trip-Hop', 28: 'Vocal', 29: 'Jazz+Funk', 30: 'Fusion', 31: 'Trance', 32: 'Classical', 33: 'Instrumental', 34: 'Acid',
  35: 'House', 36: 'Game', 40: 'Alternative Rock', 41: 'Bass', 42: 'Soul', 43: 'Punk', 44: 'Space', 52: 'Electronic', 80: 'Folk', 98: 'Easy Listening', 131: 'Indie',
}

function decode(b: Uint8Array): string {
  const body = b.subarray(1)
  const enc = b[0]
  if (enc === 3) return new TextDecoder('utf-8').decode(body)
  if (enc === 1) {
    const big = body[0] === 0xfe && body[1] === 0xff
    return new TextDecoder(big ? 'utf-16be' : 'utf-16le').decode(body)
  }
  if (enc === 2) return new TextDecoder('utf-16be').decode(body)
  return new TextDecoder('windows-1252').decode(body)
}
const tidy = (s: string) => s.split('\0').map((x) => x.replace(/^\ufeff/, '').trim()).filter(Boolean).join('; ')

/** "(24)", "24" and "(24)Soundtrack" all name a genre in some file or other. */
export function genreName(s: string): string {
  const m = /^\(?(\d{1,3})\)?(.*)$/.exec(s)
  if (!m) return s
  return m[2].trim() || GENRES[Number(m[1])] || ''
}

const unsync = (b: Uint8Array) => {
  const out = new Uint8Array(b.length)
  let n = 0
  for (let i = 0; i < b.length; i++) { out[n++] = b[i]; if (b[i] === 0xff && b[i + 1] === 0) i++ }
  return out.subarray(0, n)
}

/** Where the picture itself starts in its frame, and what it says it is. */
function pictureAt(b: Uint8Array, v2: boolean): { type: string; at: number } | null {
  const wide = b[0] === 1 || b[0] === 2
  let i: number
  let type: string
  if (v2) { type = ascii(b, 1, 3) === 'PNG' ? 'image/png' : 'image/jpeg'; i = 4 } else {
    const z = b.indexOf(0, 1)
    if (z < 0) return null
    type = ascii(b, 1, z - 1).toLowerCase() || 'image/jpeg'
    if (!type.includes('/')) type = `image/${type}`
    i = z + 1
  }
  i += 1 // what it is a picture of
  if (wide) { while (i + 1 < b.length && (b[i] || b[i + 1])) i += 2; i += 2 } else { while (i < b.length && b[i]) i++; i += 1 }
  return i < b.length ? { type, at: i } : null
}
const picture = (b: Uint8Array, v2: boolean): Picture | null => { const p = pictureAt(b, v2); return p && { type: p.type, bytes: b.slice(p.at) } }

/** The ID3v2 tag at the head of a file, read frame by frame and stepping over the pictures. Null when there is none. */
export async function readId3(src: Bytes): Promise<TagRead | null> {
  const head = await src.at(0, 10)
  if (head.length < 10 || ascii(head, 0, 3) !== 'ID3') return null
  const version = head[3]
  const flags = head[5]
  const size = syncsafe(head, 6)
  const end = 10 + size + (version === 4 && flags & 0x10 ? 10 : 0)
  const tags: Tags = {}
  let cover: TagRead['cover']
  let pic: TagRead['pic']
  // Unsynchronised as a whole (2.2, 2.3): the frame sizes only make sense once it is undone.
  const whole = version < 4 && flags & 0x80 ? unsync((await src.at(10, size)).slice()) : null
  const limit = whole ? whole.length : size
  const get = async (at: number, n: number) => (whole ? whole.subarray(at, Math.min(at + n, limit)) : src.at(10 + at, Math.min(n, limit - at)))
  let at = 0
  if (flags & 0x40 && version > 2) {
    const x = await get(0, 4)
    at = version === 4 ? syncsafe(x, 0) : u32(x, 0) + 4
  }
  const short = version === 2
  const step = short ? 6 : 10
  while (at + step < limit) {
    const h = await get(at, step)
    if (h.length < step || !h[0]) break
    const id = ascii(h, 0, short ? 3 : 4)
    if (!/^[A-Z0-9]+$/.test(id)) break
    let n = short ? u24(h, 3) : version === 4 ? syncsafe(h, 4) : u32(h, 4)
    // iTunes wrote plain sizes into 2.4 tags. If the frame after doesn't start where it should, that is why.
    if (version === 4 && n > 127) {
      const next = await get(at + step + n, 4)
      const plain = u32(h, 4)
      if (next.length === 4 && next[0] && !/^[A-Z0-9]{4}$/.test(ascii(next, 0, 4))) {
        const other = await get(at + step + plain, 4)
        if (other.length < 4 || !other[0] || /^[A-Z0-9]{4}$/.test(ascii(other, 0, 4))) n = plain
      }
    }
    if (n <= 0 || at + step + n > limit) break
    const start = at + step
    const f2 = short ? 0 : h[9]
    const extra = version === 4 && f2 & 0x01 ? 4 : 0
    const body = async () => { const b = (await get(start + extra, n - extra)); return version === 4 && f2 & 0x02 ? unsync(b) : b.slice() }
    const key = FRAME[id]
    if (key && n < 64 * 1024) {
      const text = tidy(decode(await body()))
      if (text && tags[key] === undefined) (tags as Record<string, string>)[key] = key === 'genre' ? text.split('; ').map(genreName).filter(Boolean).join('; ') : text
    } else if ((id === 'APIC' || id === 'PIC') && n > 100) {
      tags.picture = true
      if (!cover) {
        cover = async () => picture(await body(), short)
        // Only its head is read, unless the bytes have to be undone first.
        const b = version === 4 && f2 & 0x02 ? await body() : null
        const p = pictureAt(b ?? (await get(start + extra, Math.min(n - extra, 1024))).slice(), short)
        if (p) pic = await pictureFacts(async (i, k) => (b ? b.subarray(p.at + i, p.at + i + k) : get(start + extra + p.at + i, Math.min(k, n - extra - p.at - i))), (b?.length ?? n - extra) - p.at) ?? undefined
      }
    }
    at = start + n
  }
  return { tags, end, cover, pic }
}

/** ID3v1: 128 bytes at the very end, for files that have nothing better. */
export async function readId3v1(src: Bytes): Promise<Tags | null> {
  const b = await src.at(src.size - 128, 128)
  if (b.length < 128 || ascii(b, 0, 3) !== 'TAG') return null
  const s = (i: number, n: number) => new TextDecoder('windows-1252').decode(b.subarray(i, i + n)).split('\0')[0].trim() || undefined
  return { title: s(3, 30), artist: s(33, 30), album: s(63, 30), date: s(93, 4), track: b[125] === 0 && b[126] ? String(b[126]) : undefined, genre: GENRES[b[127]] }
}
