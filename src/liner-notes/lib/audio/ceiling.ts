/**
 * Is a 320 really a 320? A lossy encoder throws away everything above some pitch: 128 kbps stops at about
 * 16 kHz, 192 near 19, a true 320 at 20. Encode that again at 320, or store it as FLAC, and the size grows
 * but the missing top never comes back. So: decode a track, look at its spectrum, and find where it ends.
 *
 * A wall is an encoder's. A slope is only quiet or old music, which has little up there to begin with
 * (drones, piano, tape), and it says nothing about the file.
 */
export type Verdict = 'full' | 'wall' | 'soft'
export interface Ceiling { verdict: Verdict; khz: number }

const SIZE = 4096
export function fft(re: Float64Array, im: Float64Array): void {
  const n = re.length
  for (let i = 1, j = 0; i < n; i++) {
    let bit = n >> 1
    for (; j & bit; bit >>= 1) j ^= bit
    j ^= bit
    if (i < j) { [re[i], re[j]] = [re[j], re[i]]; [im[i], im[j]] = [im[j], im[i]] }
  }
  // Plain variables in the inner loop: this runs millions of times a track.
  for (let len = 2; len <= n; len <<= 1) {
    const half = len / 2
    for (let k = 0; k < half; k++) {
      const c = Math.cos((-2 * Math.PI * k) / len)
      const s = Math.sin((-2 * Math.PI * k) / len)
      for (let p = k; p < n; p += len) {
        const q = p + half
        const x = re[q] * c - im[q] * s
        const y = re[q] * s + im[q] * c
        re[q] = re[p] - x; im[q] = im[p] - y; re[p] += x; im[p] += y
      }
    }
  }
}

/** Mean power by frequency, in dB, over `windows` stretches spread through the track. */
export function spectrum(samples: Float32Array, windows = 80): Float64Array {
  const power = new Float64Array(SIZE / 2)
  const hann = Float64Array.from({ length: SIZE }, (_, i) => 0.5 - 0.5 * Math.cos((2 * Math.PI * i) / SIZE))
  const room = samples.length - SIZE
  const n = Math.max(1, Math.min(windows, Math.floor(room / SIZE)))
  for (let w = 0; w < n; w++) {
    const at = Math.max(0, Math.floor((room * (w + 0.5)) / n))
    const re = new Float64Array(SIZE)
    const im = new Float64Array(SIZE)
    for (let i = 0; i < SIZE; i++) re[i] = (samples[at + i] ?? 0) * hann[i]
    fft(re, im)
    for (let i = 0; i < SIZE / 2; i++) power[i] += re[i] ** 2 + im[i] ** 2
  }
  return power.map((p) => 10 * Math.log10(p / n + 1e-12))
}

export function ceilingOf(samples: Float32Array, hz: number): Ceiling {
  const db = spectrum(samples)
  const bin = (k: number) => Math.min(db.length - 1, Math.round((k * 1000 * SIZE) / hz))
  const mean = (a: number, b: number) => { let s = 0; let n = 0; for (let i = bin(a); i < bin(b); i++) { s += db[i]; n++ } return n ? s / n : -120 }
  const nyquist = hz / 2000
  // The steepest fall over half a kilohertz, from 10 kHz up.
  let khz = 0
  let fall = 0
  for (let k = 10; k + 1 < nyquist - 0.2; k += 0.1) { const d = mean(k - 0.5, k) - mean(k + 0.5, k + 1); if (d > fall) { fall = d; khz = k } }
  // A wall drops a long way and there is nothing after it, up to the end.
  const after = khz ? mean(khz + 0.5, Math.min(nyquist, 21.5)) : 0
  const before = khz ? mean(khz - 1, khz) : 0
  if (fall > 18 && before - after > 18) return { verdict: khz < 18.5 ? 'wall' : 'full', khz: Math.round(khz * 10) / 10 }
  const top = mean(17, Math.min(19, nyquist))
  return top > mean(1, 3) - 75 ? { verdict: 'full', khz: Math.round(Math.min(nyquist, 22) * 10) / 10 } : { verdict: 'soft', khz: 0 }
}

/** Decode one file here in the browser and look. Nothing leaves the computer. */
export async function listen(file: Blob): Promise<Ceiling> {
  const hz = 44100
  const ctx = new OfflineAudioContext(1, 1, hz)
  const buf = await ctx.decodeAudioData(await file.arrayBuffer())
  return ceilingOf(buf.getChannelData(0), buf.sampleRate)
}

/** Three from the middle by length: not the interludes, not the forty-minute one that takes a gigabyte to decode. */
export function sample<T extends { secs: number }>(tracks: T[]): T[] {
  const ok = tracks.filter((t) => t.secs >= 30 && t.secs <= 900).sort((a, b) => a.secs - b.secs)
  const mid = Math.floor(ok.length / 2)
  return ok.length <= 3 ? ok : [ok[mid - 1], ok[mid], ok[mid + 1]]
}

export function say(all: Ceiling[]): { state: 'ok' | 'bad' | 'look' | 'unknown'; detail: string } {
  if (!all.length) return { state: 'unknown', detail: 'No track of a length to judge by' }
  const walls = all.filter((c) => c.verdict === 'wall')
  if (walls.length) return { state: walls.length > all.length / 2 ? 'bad' : 'look', detail: `Nothing above ${Math.min(...walls.map((w) => w.khz))} kHz in ${walls.length} of ${all.length}: probably made from a lower-quality file` }
  if (all.every((c) => c.verdict === 'soft')) return { state: 'look', detail: 'Little treble to judge by. Quiet or old recordings are like this' }
  return { state: 'ok', detail: `Treble reaches the top in ${all.filter((c) => c.verdict === 'full').length} of ${all.length} tried` }
}
