import { Bytes, ascii, u32 } from './bytes'

export interface Sound {
  secs: number
  kbps: number
  vbr: boolean
  hz: number
  bits: number | null
  /** The length the header promises, when the file ends more than CUT_SECS before it. */
  cutFrom?: number
}
/** Less than this short of the promise is padding or a tagger's rounding. */
export const CUT_SECS = 2

const RATES_1 = [0, 32, 40, 48, 56, 64, 80, 96, 112, 128, 160, 192, 224, 256, 320]
const RATES_2 = [0, 8, 16, 24, 32, 40, 48, 56, 64, 80, 96, 112, 128, 144, 160]
const HZ = [44100, 48000, 32000]

interface Frame { v1: boolean; kbps: number; hz: number; mono: boolean; bytes: number; samples: number }

/** An MPEG Layer III frame header, or null when these four bytes aren't one. */
export function frameAt(b: Uint8Array, i: number): Frame | null {
  if (b[i] !== 0xff || (b[i + 1] & 0xe0) !== 0xe0) return null
  const version = (b[i + 1] >> 3) & 3 // 3 is MPEG 1, 2 is MPEG 2, 0 is 2.5
  if (version === 1 || ((b[i + 1] >> 1) & 3) !== 1) return null
  const rate = b[i + 2] >> 4
  const hzAt = (b[i + 2] >> 2) & 3
  if (!rate || rate === 15 || hzAt === 3) return null
  const v1 = version === 3
  const hz = HZ[hzAt] / (v1 ? 1 : version === 2 ? 2 : 4)
  const kbps = (v1 ? RATES_1 : RATES_2)[rate]
  const samples = v1 ? 1152 : 576
  return { v1, kbps, hz, mono: b[i + 3] >> 6 === 3, samples, bytes: Math.floor((samples / 8) * kbps * 1000 / hz) + ((b[i + 2] >> 1) & 1) }
}

/** The first frame, sure of itself only when another follows where it says. */
function firstFrame(b: Uint8Array): number {
  for (let i = 0; i + 4 < b.length; i++) {
    const f = frameAt(b, i)
    if (f && (i + f.bytes + 4 > b.length || frameAt(b, i + f.bytes)?.hz === f.hz)) return i
  }
  return -1
}

/** Length and bitrate of an MP3 whose sound starts at `start` (after its tag). */
export async function readMp3(src: Bytes, start: number, tail = 0): Promise<Sound | null> {
  let base = start
  let b = await src.at(base, 16 * 1024)
  let i = firstFrame(b)
  // Some taggers leave a tag's worth of zeros behind.
  for (let hop = 0; i < 0 && hop < 24 && base + b.length < src.size; hop++) { base += Math.max(1, b.length - 4); b = await src.at(base, 16 * 1024); i = firstFrame(b) }
  if (i < 0) return null
  const f = frameAt(b, i)!
  const audio = src.size - tail - (base + i)
  const side = f.v1 ? (f.mono ? 17 : 32) : f.mono ? 9 : 17
  const x = i + 4 + side
  const mark = ascii(b, x, 4)
  if (mark === 'Xing' || mark === 'Info') {
    const flags = u32(b, x + 4)
    const frames = flags & 1 ? u32(b, x + 8) : 0
    const bytes = flags & 2 ? u32(b, x + (flags & 1 ? 12 : 8)) : 0
    if (frames) {
      const secs = (frames * f.samples) / f.hz
      const vbr = mark === 'Xing'
      // "Info" is LAME's word for a constant rate: then the rate is a sound frame's, not a sum.
      const next = frameAt(b, i + f.bytes)
      const mean = Math.round(((bytes || audio) * 8) / secs / 1000)
      // The header counts the bytes that were written. Fewer here means the end never arrived.
      const there = bytes && audio < bytes ? (secs * audio) / bytes : secs
      return { secs: there, kbps: vbr ? mean : next?.kbps ?? f.kbps, vbr, hz: f.hz, bits: null, ...(secs - there > CUT_SECS ? { cutFrom: secs } : {}) }
    }
  }
  if (ascii(b, i + 36, 4) === 'VBRI') {
    const frames = u32(b, i + 36 + 14)
    const secs = (frames * f.samples) / f.hz
    if (secs) return { secs, kbps: Math.round((u32(b, i + 36 + 10) * 8) / secs / 1000), vbr: true, hz: f.hz, bits: null }
  }
  // No header: walk the frames in hand. All of one rate is a constant file; otherwise their mean stands for the rest.
  let at = i
  let n = 0
  let sum = 0
  let varies = false
  for (let g = frameAt(b, at); g; g = frameAt(b, at)) { n++; sum += g.kbps; varies ||= g.kbps !== f.kbps; at += g.bytes; if (at + 4 > b.length) break }
  const kbps = Math.round(sum / n)
  return { secs: (audio * 8) / (kbps * 1000), kbps, vbr: varies, hz: f.hz, bits: null }
}
