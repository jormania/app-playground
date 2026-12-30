import { ascii, u16, u32 } from './bytes'

/** What a picture's own first bytes say of it. `w` and `h` are 0 where they can't be told. */
export interface PictureFacts { kind: 'jpeg' | 'progressive' | 'png' | 'other'; w: number; h: number; bytes: number }

/**
 * How large an embedded picture is and how it was saved, without reading the picture: a JPEG says so in a marker that
 * comes after its colour profile and thumbnails, so those are stepped over. Null when that can't be made out, and then
 * nothing is claimed. `get` reads from the picture's first byte.
 */
export async function pictureFacts(get: (at: number, n: number) => Promise<Uint8Array>, bytes: number): Promise<PictureFacts | null> {
  const b = await get(0, 24)
  if (b.length < 24) return null
  if (ascii(b, 1, 3) === 'PNG') return { kind: 'png', w: u32(b, 16), h: u32(b, 20), bytes }
  if (/^(GIF8|RIFF)/.test(ascii(b, 0, 4))) return { kind: 'other', w: 0, h: 0, bytes }
  if (b[0] !== 0xff || b[1] !== 0xd8) return null
  for (let at = 2, n = 0; n < 200 && at + 9 < bytes; n++) {
    const s = await get(at, 9)
    if (s.length < 9 || s[0] !== 0xff) return null
    const m = s[1]
    if (m === 0xff) { at += 1; continue }
    if (m === 0x01 || (m >= 0xd0 && m <= 0xd7)) { at += 2; continue }
    // The picture itself, or its end: whatever told its size should have come before.
    if (m === 0xd9 || m === 0xda) return null
    if (m >= 0xc0 && m <= 0xcf && m !== 0xc4 && m !== 0xc8 && m !== 0xcc) return { kind: m <= 0xc1 ? 'jpeg' : m === 0xc2 ? 'progressive' : 'other', h: u16(s, 5), w: u16(s, 7), bytes }
    at += 2 + u16(s, 2)
  }
  return null
}
