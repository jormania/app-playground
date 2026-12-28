import type { Track } from '../domain'
import { clock } from './quality'

/**
 * An album's tracks as text: what its row in Notion holds. A person can read it there, and another device
 * reads it back, so what an album is said to be is the same everywhere.
 *
 *   03 · 4:12 · MP3 320 · 44.1 kHz · 9.8 MB · Low Tide
 *   2-01 · 1:20 · MP3 variable V0 238 · 44.1 kHz · 2.4 MB · cut off, should be 4:12 · Second Disc
 *   04 · 5:01 · FLAC 24-bit 2847 · 96 kHz · 107 MB · Title
 *
 * The title comes last: it may hold anything.
 */
const MB = 1024 * 1024
const size = (bytes: number) => { const n = bytes / MB; return n < 100 ? n.toFixed(1) : String(Math.round(n)) }
const secsOf = (c: string) => c.split(':').reduce((s, n) => s * 60 + Number(n), 0)

export function lineOf(t: Track, manyDiscs: boolean): string {
  const no = t.no === null ? '–' : `${manyDiscs ? `${t.disc}-` : ''}${String(t.no).padStart(2, '0')}`
  const sound = t.codec === 'flac' ? `FLAC ${t.bits ?? 16}-bit ${t.kbps}` : `MP3 ${t.vbr ? `variable ${t.v === undefined ? '' : `V${t.v} `}` : ''}${t.kbps}`
  return [no, clock(t.secs), sound, `${Math.round(t.hz / 100) / 10} kHz`, `${size(t.bytes)} MB`, ...(t.cutFrom ? [`cut off, should be ${clock(t.cutFrom)}`] : []), t.title].join(' · ')
}
export const linesOf = (tracks: Track[]) => { const many = new Set(tracks.map((t) => t.disc)).size > 1; return tracks.map((t) => lineOf(t, many)).join('\n') }

const LINE = /^(–|(?:(\d+)-)?(\d+)) · ([\d:]+) · (MP3|FLAC) (variable (?:V\d )?|(\d+)-bit )?(\d+) · ([\d.]+) kHz · ([\d.]+) MB · (?:cut off, should be ([\d:]+) · )?(.*)$/
/** Lines that aren't ours (typed by hand) are left out. */
export function tracksFrom(text: string): Track[] {
  return text.split('\n').flatMap((line): Track[] => {
    const m = LINE.exec(line.trim())
    if (!m) return []
    const flac = m[5] === 'FLAC'
    return [{
      file: `${m[1]} - ${m[12]}`, disc: Number(m[2] ?? 1), no: m[3] ? Number(m[3]) : null, title: m[12], secs: secsOf(m[4]),
      codec: flac ? 'flac' : 'mp3', kbps: Number(m[8]), vbr: flac || !!m[6]?.startsWith('variable'), ...(/V(\d)/.test(m[6] ?? '') ? { v: Number(/V(\d)/.exec(m[6])![1]) } : {}), hz: Math.round(Number(m[9]) * 1000), bits: flac ? Number(m[7] ?? 16) : null,
      bytes: Math.round(Number(m[10]) * MB), ...(m[11] ? { cutFrom: secsOf(m[11]) } : {}),
    }]
  })
}
