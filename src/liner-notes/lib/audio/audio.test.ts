// @vitest-environment node
import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { readAudio } from './index'
import { ceilingOf, sample, say } from './ceiling'

// Made with ffmpeg from a rising tone, six seconds each: nobody's music.
const bytes = (name: string) => new Uint8Array(readFileSync(new URL(`./fixtures/${name}`, import.meta.url)))
const read = (name: string, part = 1) => { const b = bytes(name); return readAudio(new Blob([b.slice(0, Math.round(b.length * part))]), name) }

describe('what a file says about itself', () => {
  it('reads a constant bitrate and its ID3v2.3 tags, accents included', async () => {
    const { codec, sound, tags } = await read('cbr-v23.mp3')
    expect(codec).toBe('mp3')
    expect(sound).toMatchObject({ kbps: 32, vbr: false, hz: 44100, bits: null })
    expect(sound.secs).toBeCloseTo(6, 0)
    expect(tags).toMatchObject({ title: 'Café', artist: 'Ann', albumArtist: 'Ann', album: 'Harbour', track: '1/9', date: '1999', genre: 'Rock' })
  })
  it('reads a variable one, its average and its picture', async () => {
    const { sound, tags, cover } = await read('vbr-v24-cover.mp3')
    expect(sound.vbr).toBe(true)
    expect(sound.kbps).toBeGreaterThan(20)
    expect(sound.kbps).toBeLessThan(80)
    expect(sound.secs).toBeCloseTo(6, 0)
    expect(tags).toMatchObject({ track: '2', disc: '1/2', picture: true })
    expect((await cover!())!.type).toBe('image/jpeg')
    expect([...(await cover!())!.bytes.slice(0, 2)]).toEqual([0xff, 0xd8])
  })
  it('manages without a header, on the old 128-byte tag', async () => {
    const { sound, tags } = await read('plain-v1.mp3')
    expect(sound).toMatchObject({ kbps: 32, vbr: false })
    expect(sound.secs).toBeCloseTo(6, 0)
    expect(tags).toMatchObject({ title: 'Café', artist: 'Ann', album: 'Harbour', date: '1999' })
  })
  it('hears that a file without a header is variable, however quietly it opens', async () => {
    const RATES = [0, 32, 40, 48, 56, 64, 80, 96, 112, 128, 160, 192, 224, 256, 320]
    const frames = (n: number, rate: (i: number) => number) => new Blob(Array.from({ length: n }, (_, i) => {
      const f = new Uint8Array(Math.floor((144000 * rate(i)) / 44100))
      f.set([0xff, 0xfb, RATES.indexOf(rate(i)) << 4, 0])
      return f
    }))
    const secs = (6000 * 1152) / 44100
    const { sound } = await readAudio(frames(6000, (i) => (i < 200 ? 32 : i % 2 ? 256 : 224)), 'a.mp3')
    expect(sound.vbr).toBe(true)
    expect(Math.abs(sound.kbps - 234)).toBeLessThan(12)
    expect(Math.abs(sound.secs - secs)).toBeLessThan(secs * 0.05)
    expect((await readAudio(frames(6000, () => 192), 'a.mp3')).sound).toMatchObject({ kbps: 192, vbr: false })
  })
  it('reads a FLAC, its depth and rate, and its picture', async () => {
    const { codec, sound, tags, cover } = await read('cover.flac')
    expect(codec).toBe('flac')
    expect(sound).toMatchObject({ hz: 16000, bits: 16 })
    expect(sound.secs).toBeCloseTo(6, 1)
    expect(sound.cutFrom).toBeUndefined()
    expect(tags).toMatchObject({ title: 'Café', track: '4/9', album: 'Harbour', picture: true })
    expect((await cover!())!.type).toBe('image/jpeg')
  })
  it('goes by the bytes and not by the name', async () => {
    expect((await readAudio(new Blob([bytes('cover.flac')]), 'wrong.mp3')).codec).toBe('flac')
  })
})

describe('a file that stops too early', () => {
  it.each(['cbr-v23.mp3', 'vbr-v24-cover.mp3', 'cover.flac'])('%s, cut to half, says how long it should have been', async (name) => {
    const { sound } = await read(name, 0.5)
    expect(sound.cutFrom).toBeCloseTo(6, 0)
    expect(sound.secs).toBeLessThan(4)
  })
  it.each(['cbr-v23.mp3', 'vbr-v24-cover.mp3', 'plain-v1.mp3', 'cover.flac'])('%s, whole, says nothing', async (name) => {
    expect((await read(name)).sound.cutFrom).toBeUndefined()
  })
  it('refuses what has no sound in it, in words', async () => {
    await expect(readAudio(new Blob([]), 'a.mp3')).rejects.toThrow('empty file')
    await expect(readAudio(new Blob([new Uint8Array(5000)]), 'a.mp3')).rejects.toThrow('no MP3 sound')
    await expect(readAudio(new Blob([new Uint8Array(5000)]), 'a.flac')).rejects.toThrow('not a FLAC')
  })
})

describe('where the treble ends', () => {
  const hz = 44100
  // Noise, through a steep filter: every bin of a long transform above `khz` is simply not there.
  const noise = (khz: number, slope = 0) => {
    const out = new Float32Array(hz * 4)
    let seed = 7
    const rnd = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647 }
    for (let f = 60; f < khz * 1000; f += 43) { const p = rnd() * 6.28; const w = (2 * Math.PI * f) / hz; const a = 0.004 * 10 ** ((-slope * f) / 1000 / 20); const k = 2 * Math.cos(w); let was = Math.sin(p - w); let now = Math.sin(p); for (let i = 0; i < out.length; i++) { out[i] += a * now; const next = k * now - was; was = now; now = next } }
    return out
  }
  it('finds an encoder’s wall, and lets a true 320 pass', () => {
    const wall = ceilingOf(noise(16), hz)
    expect(wall.verdict).toBe('wall')
    expect(wall.khz).toBeGreaterThan(15.4)
    expect(wall.khz).toBeLessThan(16.6)
    expect(ceilingOf(noise(20), hz).verdict).toBe('full')
    expect(ceilingOf(noise(22), hz).verdict).toBe('full')
  })
  it('makes no claim about music that has little treble anyway', () => {
    expect(ceilingOf(noise(22, 6), hz).verdict).toBe('soft')
    expect(say([{ verdict: 'soft', khz: 0 }]).state).toBe('look')
  })
  it('calls it bad only when most of the tracks tried show it', () => {
    const [w, f] = [{ verdict: 'wall', khz: 16 } as const, { verdict: 'full', khz: 20 } as const]
    expect(say([w, w, f]).state).toBe('bad')
    expect(say([w, f, f]).state).toBe('look')
    expect(say([f, f, f]).state).toBe('ok')
    expect(say([]).state).toBe('unknown')
  })
  it('tries three of middling length, never the forty-minute one', () => {
    expect(sample([5, 100, 200, 300, 400, 2400].map((secs) => ({ secs }))).map((t) => t.secs)).toEqual([200, 300, 400])
  })
})
