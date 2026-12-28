import { Bytes, ascii, u32 } from './bytes'

export interface Sound {
  secs: number
  kbps: number
  vbr: boolean
  hz: number
  bits: number | null
  /** The length the header promises, when the file ends more than CUT_SECS before it. */
  cutFrom?: number
  /** LAME's variable setting, 0 to 9, when it says so. */
  v?: number
}
/** Less than this short of the promise is padding or a tagger's rounding. */
export const CUT_SECS = 2
/** Where and how much to listen to a file without a header. */
const PLACES = 12
const PIECE = 16 * 1024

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

/**
 * The "V0" of a variable file. After the frame count, the size and the seek table comes a quality number,
 * 100 less ten times V less LAME's effort. Only LAME's own means that, and only by its variable methods.
 */
function lameSetting(b: Uint8Array, x: number, flags: number): number | undefined {
  const at = x + 8 + (flags & 1 ? 4 : 0) + (flags & 2 ? 4 : 0) + (flags & 4 ? 100 : 0)
  if (!(flags & 8) || at + 14 > b.length || ascii(b, at + 4, 4) !== 'LAME') return undefined
  const method = b[at + 4 + 9] & 15
  const said = u32(b, at)
  return method >= 3 && method <= 5 && said > 0 && said <= 100 ? Math.floor((100 - said) / 10) : undefined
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
      const v = vbr ? lameSetting(b, x, flags) : undefined
      return { secs: there, kbps: vbr ? mean : next?.kbps ?? f.kbps, vbr, hz: f.hz, bits: null, ...(v === undefined ? {} : { v }), ...(secs - there > CUT_SECS ? { cutFrom: secs } : {}) }
    }
  }
  if (ascii(b, i + 36, 4) === 'VBRI') {
    const frames = u32(b, i + 36 + 14)
    const secs = (frames * f.samples) / f.hz
    if (secs) return { secs, kbps: Math.round((u32(b, i + 36 + 10) * 8) / secs / 1000), vbr: true, hz: f.hz, bits: null }
  }
  // No header: listen in places. A variable file opens quietly, so its first half second says little about the rest.
  const from0 = base + i
  let n = 0
  let sum = 0
  let varies = false
  const walk = (p: Uint8Array, from: number) => {
    const rates: number[] = []
    let bytes = 0
    for (let at = from, g = frameAt(p, at); g && g.hz === f.hz; g = frameAt(p, at)) { rates.push(g.kbps); bytes += g.bytes; at += g.bytes; if (at + 4 > p.length) break }
    if (rates.length < 3) return // Too few to be sure these are frames.
    // Bytes over time, not a mean of rates: a stretch of so many bytes holds more frames where the rate is low.
    n += rates.length; sum += bytes; varies ||= rates.some((r) => r !== f.kbps)
  }
  // The opening is one place among many, not a twelfth of the file.
  if (audio <= PLACES * PIECE) walk(await src.at(from0, audio), 0)
  else for (let k = 0; k < PLACES; k++) {
    const p = await src.at(Math.floor(from0 + (audio - PIECE) * ((k + 0.5) / PLACES)), PIECE)
    const from = firstFrame(p)
    if (from >= 0) walk(p, from)
  }
  const kbps = varies ? Math.round((sum * 8 * f.hz) / (n * f.samples) / 1000) : f.kbps
  return { secs: (audio * 8) / (kbps * 1000), kbps, vbr: varies, hz: f.hz, bits: null }
}
