/** An MP3 of silence made from nothing, for tests: real headers, real tags, nobody's music. */
import type { SourceFile } from '../../source'

const RATES = [0, 32, 40, 48, 56, 64, 80, 96, 112, 128, 160, 192, 224, 256, 320]
const ascii = (s: string) => Uint8Array.from(s, (c) => c.charCodeAt(0))
const u32 = (n: number) => [(n >>> 24) & 255, (n >>> 16) & 255, (n >>> 8) & 255, n & 255]
const FRAMES: Record<string, string> = { title: 'TIT2', artist: 'TPE1', albumArtist: 'TPE2', album: 'TALB', track: 'TRCK', disc: 'TPOS', year: 'TYER', genre: 'TCON', first: 'TORY' }

export interface Made { kbps?: number; secs?: number; /** Part of the file that is there. */ part?: number; cover?: boolean; title?: string; artist?: string; albumArtist?: string; album?: string; track?: string; disc?: string; year?: string; genre?: string; first?: string }

export function mp3(o: Made): Uint8Array<ArrayBuffer> {
  const { kbps = 320, secs = 200, part = 1 } = o
  const tags: number[] = []
  const frame = (id: string, body: Uint8Array | number[]) => tags.push(...ascii(id), ...u32(body.length), 0, 0, ...body)
  for (const [k, id] of Object.entries(FRAMES)) {
    const v = o[k as keyof Made]
    if (typeof v === 'string') frame(id, [1, 0xff, 0xfe, ...[...v].flatMap((c) => [c.charCodeAt(0) & 255, c.charCodeAt(0) >> 8])])
  }
  if (o.cover) frame('APIC', [0, ...ascii('image/jpeg'), 0, 3, 0, 0xff, 0xd8, ...Array(200).fill(1), 0xff, 0xd9])
  const n = tags.length
  const head = [...ascii('ID3'), 3, 0, 0, (n >> 21) & 127, (n >> 14) & 127, (n >> 7) & 127, n & 127, ...tags]
  const size = Math.floor((144000 * kbps) / 44100)
  const count = Math.round((secs * 44100) / 1152)
  const out = new Uint8Array(head.length + size * (count + 1))
  out.set(head)
  for (let i = 0; i <= count; i++) out.set([0xff, 0xfb, RATES.indexOf(kbps) << 4, 0], head.length + i * size)
  out.set([...ascii('Info'), 0, 0, 0, 3, ...u32(count), ...u32(size * (count + 1))], head.length + 36)
  return out.slice(0, Math.round(out.length * part))
}
export const fileAt = (path: string, bytes: Uint8Array<ArrayBuffer>, lastModified = 1): SourceFile => {
  const file = new File([bytes], path.split('/').at(-1)!, { lastModified })
  return { path, open: async () => file, size: async () => file.size }
}
/** A whole album in a folder: `n` tracks, agreeing tags, a cover. */
export function album(folder: string, artist: string, title: string, year: string, n: number, o: Made & { skip?: number[]; each?: (no: number) => Made } = {}): SourceFile[] {
  const { skip = [], each, ...rest } = o
  return Array.from({ length: n }, (_, i) => i + 1).filter((i) => !skip.includes(i)).map((i) => fileAt(
    `${folder}/${String(i).padStart(2, '0')} - Song ${i}.mp3`,
    mp3({ title: `Song ${i}`, artist, albumArtist: artist, album: title, year, track: `${i}/${n}`, cover: true, secs: 60 + i, kbps: 320, ...rest, ...each?.(i) }),
  ))
}
