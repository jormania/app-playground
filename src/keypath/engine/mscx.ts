import { fileFromParts, type Bar, type BarMarks, type ReadPart, type Written } from './musicxml'
import type { SmfFile } from './smf'
import type { Finger } from './song'
import { child, childrenOf, parseXml, textOf, XmlError, type XmlElement } from './xml'

// MuseScore's own format (KEYPATH_TUTOR.md §9, "Songs from MuseScore"): the
// .mscx score inside an .mscz, as MuseScore 1 to 4 write it (1 much as 2 does). Read into
// the same bars as a MusicXML score (engine/musicxml.ts), which lays them
// out in time; so both formats get the same repeats, ties, tempo and bars.
//
// What differs by version, and is read:
//   voices   MuseScore 3–4 give each its own <voice>; MuseScore 2 writes
//            voice 1, then <tick> back to the bar's start and <track> on
//            the chords of the next.
//   tuplets  3–4: a <Tuplet> before its notes and <endTuplet/> after; 2: a
//            <Tuplet id> the notes name.
//   ties     3–4: <Spanner type="Tie"> with a <next> on the first note; 2: a
//            <Tie> in it. Either way the next note of that pitch is joined on.
//   endings  3–4: <Spanner type="Volta"> saying how many bars it lasts;
//            2: <Volta id> closed by an <endSpanner id>.
// Jumps (D.C., D.S., Coda, Fine) come from <Marker> and <Jump> on the first
// staff and are followed by playingOrder, as for MusicXML.
//   octaves  the pitch under an 8va line is the one on the staff, not the one
//            heard: 3–4 give the line's length on a <Spanner type="Ottava">, 2
//            closes an <Ottava id> with an <endSpanner id>.
// MuseScore 1 is as 2, but keeps the metre, tempo, endings and octave lines in
// lists of their own, by tick (`timeline`).
// Repeats, endings, jumps and tempo are written on the score's first staff
// only, so they are read from it even when it isn't one to play (drums).
// Left out, as for MusicXML: grace notes, ornaments, dynamics. Tablature and percussion staves are skipped.

export class MscxError extends Error {
  constructor(
    message: string,
    readonly kind: 'not-score' | 'unsupported' = 'not-score',
  ) {
    super(message)
    this.name = 'MscxError'
  }
}

/** Quarter notes in each note value. */
const VALUE: Record<string, number> = { long: 16, breve: 8, whole: 4, half: 2, quarter: 1, eighth: 0.5, '16th': 0.25, '32nd': 0.125, '64th': 0.0625, '128th': 0.03125, '256th': 0.015625 }
const GRACE = /^(appoggiatura|acciaccatura|grace\d+(after)?)$/

const num = (s: string | undefined, fallback = 0) => {
  const v = Number(s)
  return Number.isFinite(v) ? v : fallback
}
/** "3/4" as quarter notes: 3. */
const fraction = (s: string | undefined): number | null => {
  const m = s?.trim().match(/^(-?\d+)\/(\d+)$/)
  return m && Number(m[2]) ? (Number(m[1]) / Number(m[2])) * 4 : null
}
const endingsOf = (s: string) => (s.match(/\d+/g) ?? []).map(Number).filter((x) => x > 0)

function fingerOf(note: XmlElement): Finger | undefined {
  for (const f of childrenOf(note, 'Fingering')) {
    const d = (textOf(f, 'text') || f.text).match(/[1-5]/)
    if (d) return Number(d[0]) as Finger
  }
  return undefined
}

/** Does this note start a tie to the next? */
const tiesOn = (note: XmlElement) => !!child(note, 'Tie') || childrenOf(note, 'Spanner').some((s) => s.attrs.type === 'Tie' && !!child(s, 'next'))

/** Semitones an octave line moves what's under it, by its name (MuseScore 2 may number them, in this order). */
const OCTAVES: Record<string, number> = { '8va': 12, '8vb': -12, '15ma': 24, '15mb': -24, '22ma': 36, '22mb': -36 }
const octavesOf = (line: XmlElement | undefined): number => {
  const name = textOf(line, 'subtype')
  return OCTAVES[name] ?? Object.values(OCTAVES)[name ? num(name, -1) : -1] ?? 0
}

/** An octave line over one staff, from one point to another: a bar, and quarter notes into it. */
interface OctaveLine {
  semitones: number
  from: [bar: number, at: number]
  to: [bar: number, at: number]
}
const before = (a: readonly [number, number], b: readonly [number, number]) => a[0] < b[0] || (a[0] === b[0] && a[1] < b[1] - 1e-6)

interface VoltaMark {
  bar: number
  endings: number[]
  /** Bars it covers, when the file says (3–4). */
  length?: number
  /** MuseScore 2: the id its <endSpanner> will close. */
  id?: string
}

/**
 * A jump or a sign for one (MuseScore's <Jump> and <Marker>). A marker's label
 * says what it is: segno / varsegno (where a D.S. returns to), codab /
 * varcoda / codetta (a coda), coda ("To Coda"), fine. A jump names the label
 * it goes back to, the one it plays until, and the coda it continues at.
 */
function markBar(bar: Bar, el: XmlElement) {
  if (el.name === 'Marker') {
    const label = textOf(el, 'label').trim()
    const m: BarMarks = { ...bar.marks }
    if (/segno/.test(label)) m.segno = label
    else if (label === 'codab' || label === 'varcoda' || label === 'codetta') m.coda = label
    else if (label === 'coda') m.toCoda = label
    else if (label === 'fine') m.fine = true
    else return
    bar.marks = m
  } else if (el.name === 'Jump') {
    const to = textOf(el, 'jumpTo').trim()
    if (!to) return
    const until = textOf(el, 'playUntil').trim()
    bar.marks = { ...bar.marks, jump: { to: to === 'start' ? 'start' : { segno: to }, coda: textOf(el, 'continueAt').trim() || undefined, until: until || undefined } }
  }
}

/** The order MuseScore 1 numbers its octave lines in. */
const OCTAVES_1 = [12, 24, -12, -24]

/** What MuseScore 1 writes beside the staves instead of in them, for one staff (0 the top), in quarter notes. */
interface Timeline {
  metres: { at: number; length: number }[]
  tempos: { at: number; bpm: number }[]
  voltas: { from: number; to: number; endings: number[] }[]
  octaves: { from: number; to: number; semitones: number }[]
}
function timeline(score: XmlElement, staff: number, division: number): Timeline {
  const at = (el: XmlElement, name: string) => num(textOf(el, name)) / division
  return {
    metres: childrenOf(child(score, 'siglist'), 'sig').map((s) => ({ at: num(s.attrs.tick) / division, length: (num(textOf(s, 'nom'), 4) * 4) / (num(textOf(s, 'denom')) || 4) })),
    tempos: childrenOf(child(score, 'tempolist'), 'tempo').map((t) => ({ at: num(t.attrs.tick) / division, bpm: num(t.text) * 60 })),
    voltas: childrenOf(score, 'Volta').map((v) => ({ from: at(v, 'tick'), to: at(v, 'tick2'), endings: endingsOf(textOf(v, 'endings')) })),
    octaves: childrenOf(score, 'Ottava')
      .filter((o) => Math.floor(num(textOf(o, 'track')) / 4) === staff)
      .map((o) => ({ from: at(o, 'tick'), to: at(o, 'tick2'), semitones: OCTAVES_1[num(textOf(o, 'subtype'))] ?? 0 })),
  }
}

/** One staff read bar by bar: its notes and, for the first staff, the score's repeats and endings. */
function readStaff(staff: XmlElement, staffNumber: number, division: number, lists?: Timeline): { bars: Bar[]; voltas: VoltaMark[] } {
  const bars: Bar[] = []
  const voltas: VoltaMark[] = []
  const openVoltas = new Map<string, VoltaMark>()
  const octaveLines: OctaveLine[] = []
  const openOctaves = new Map<string, OctaveLine>()
  let metre = 4
  const starts: number[] = []
  let startQ = 0 // where this bar starts, for MuseScore 2's absolute <tick>
  let numbered = 0
  const tupletsById = new Map<string, number>()
  for (const measure of childrenOf(staff, 'Measure')) {
    // With "multimeasure rests" on, the wide rest is written as well as the bars it stands for.
    if (child(measure, 'multiMeasureRest')) continue
    const index = bars.length
    const irregular = child(measure, 'irregular')?.text.trim() === '1'
    for (const ts of measure.children.flatMap((c) => (c.name === 'voice' ? c.children : [c])).filter((c) => c.name === 'TimeSig')) {
      const n = num(textOf(ts, 'sigN'), 4)
      const d = num(textOf(ts, 'sigD'), 4)
      if (n > 0 && d > 0) metre = (n * 4) / d
    }
    for (const m of lists?.metres ?? []) if (m.at <= startQ + 1e-6 && m.length > 0) metre = m.length
    const length = fraction(measure.attrs.len) ?? metre
    // Printed numbers skip an irregular bar (a pickup is bar 0); MuseScore 2 writes its own.
    const label = measure.attrs.number ?? String(irregular ? numbered : ++numbered)
    const endRepeat = child(measure, 'endRepeat')
    const bar: Bar = {
      label,
      notes: [],
      tempos: [],
      length: 0,
      metre: length,
      forward: !!child(measure, 'startRepeat'),
      backward: endRepeat ? { times: num(endRepeat.text.trim()) || null } : null,
      ending: null,
    }
    let sawContent = false
    const readVoice = (elements: XmlElement[], voice: string) => {
      let cursor = 0
      const tuplets: number[] = []
      for (const el of elements) {
        // MuseScore 1 writes a jump inside whatever it leads to (a note, a dynamic, a chord symbol), and what
        // follows goes on from there: so a second voice starts back at its own place.
        const jump = lists && child(el, 'tick')
        if (jump) cursor = num(jump.text) / division - startQ
        switch (el.name) {
          case 'Tempo': {
            const qps = num(textOf(el, 'tempo'))
            if (qps > 0) bar.tempos.push({ at: cursor, bpm: qps * 60 })
            break
          }
          case 'Tuplet': {
            const normal = num(textOf(el, 'normalNotes'))
            const actual = num(textOf(el, 'actualNotes'))
            if (!(normal > 0 && actual > 0)) break
            if (el.attrs.id !== undefined) tupletsById.set(el.attrs.id, normal / actual)
            else tuplets.push(normal / actual)
            break
          }
          case 'endTuplet':
            tuplets.pop()
            break
          case 'tick': // MuseScore 2: a jump to a point in the score, in ticks
            cursor = num(el.text) / division - startQ
            break
          case 'location': {
            const f = fraction(textOf(el, 'fractions'))
            if (f !== null) cursor += f
            break
          }
          case 'Spanner':
            if (el.attrs.type === 'Volta' && child(el, 'Volta')) {
              const measures = num(textOf(child(child(el, 'next'), 'location'), 'measures'), 1)
              voltas.push({ bar: index, endings: endingsOf(textOf(child(el, 'Volta'), 'endings')), length: Math.max(1, measures) })
            }
            if (el.attrs.type === 'Ottava' && child(el, 'Ottava')) {
              const length = child(child(el, 'next'), 'location')
              octaveLines.push({
                semitones: octavesOf(child(el, 'Ottava')),
                from: [index, cursor],
                to: [index + num(textOf(length, 'measures')), cursor + (fraction(textOf(length, 'fractions')) ?? 0)],
              })
            }
            break
          case 'Volta': // MuseScore 2
            if (el.attrs.id !== undefined) {
              const mark = { bar: index, endings: endingsOf(textOf(el, 'endings')), id: el.attrs.id }
              voltas.push(mark)
              openVoltas.set(el.attrs.id, mark)
            }
            break
          case 'Ottava': // MuseScore 2
            if (el.attrs.id !== undefined) {
              const line: OctaveLine = { semitones: octavesOf(el), from: [index, cursor], to: [Infinity, 0] }
              octaveLines.push(line)
              openOctaves.set(el.attrs.id, line)
            }
            break
          case 'endSpanner': {
            const line = openOctaves.get(el.attrs.id ?? '')
            if (line) line.to = [index, cursor]
            const mark = openVoltas.get(el.attrs.id ?? '')
            if (mark) {
              // Closed before this bar's notes: the ending was the bars before; after them: this bar too.
              mark.length = Math.max(1, (sawContent ? index + 1 : index) - mark.bar)
              openVoltas.delete(el.attrs.id ?? '')
            }
            break
          }
          case 'Chord':
          case 'Rest': {
            sawContent = true
            if (el.children.some((c) => GRACE.test(c.name))) break
            const type = textOf(el, 'durationType')
            let value: number
            if (type === 'measure') value = fraction(textOf(el, 'duration')) ?? fraction(`${child(el, 'duration')?.attrs.z}/${child(el, 'duration')?.attrs.n}`) ?? length
            else {
              const base = VALUE[type] ?? 1
              const dots = num(textOf(el, 'dots'))
              value = base * (2 - 1 / 2 ** dots)
              const ref = child(el, 'Tuplet')
              const ratio = ref && ref.children.length === 0 ? (tupletsById.get(ref.text.trim()) ?? 1) : 1
              value *= ratio * tuplets.reduce((a, b) => a * b, 1)
            }
            const track = textOf(el, 'track')
            const v = track ? String(num(track) % 4) : voice
            if (el.name === 'Chord') {
              for (const n of childrenOf(el, 'Note')) {
                const pitch = num(textOf(n, 'pitch'), -1)
                // A note marked not to play: written for the eye (a trill spelt out beside its sign).
                if (pitch < 0 || textOf(n, 'play') === '0') continue
                const w: Written = { at: cursor, length: value, pitch, staff: staffNumber, voice: v, tieStart: tiesOn(n), tieStop: true, finger: fingerOf(n) }
                bar.notes.push(w)
              }
            }
            cursor += value
            bar.length = Math.max(bar.length, cursor)
            break
          }
        }
      }
    }
    const voices = childrenOf(measure, 'voice')
    // Jumps and their signs belong to the bar, not a voice: MuseScore writes them before the voices.
    for (const el of [...measure.children, ...voices.flatMap((v) => v.children)]) markBar(bar, el)
    if (voices.length) voices.forEach((v, i) => readVoice(v.children, String(i)))
    else readVoice(measure.children, '0')
    bars.push(bar)
    starts.push(startQ)
    startQ += length
  }
  if (lists) {
    const place = (q: number): [number, number] => {
      let b = 0
      while (b + 1 < starts.length && starts[b + 1] <= q + 1e-6) b++
      return [b, q - (starts[b] ?? 0)]
    }
    for (const t of lists.tempos) {
      const [b, at] = place(t.at)
      if (t.bpm > 0) bars[b]?.tempos.push({ at, bpm: t.bpm })
    }
    for (const v of lists.voltas) voltas.push({ bar: place(v.from)[0], endings: v.endings, length: Math.max(1, starts.filter((s) => s >= v.from - 1e-6 && s < v.to - 1e-6).length) })
    for (const o of lists.octaves) octaveLines.push({ semitones: o.semitones, from: place(o.from), to: place(o.to) })
  }
  for (const { semitones, from, to } of octaveLines) {
    bars.forEach((bar, b) => {
      for (const n of bar.notes) if (!before([b, n.at], from) && before([b, n.at], to)) n.pitch += semitones
    })
  }
  return { bars, voltas }
}

/** Read a MuseScore score (the .mscx text, as it is inside an .mscz). */
export function parseMscx(text: string): SmfFile {
  let root: XmlElement
  try {
    root = parseXml(text)
  } catch (e) {
    throw new MscxError(e instanceof XmlError ? e.message : 'Not XML')
  }
  if (root.name !== 'museScore') throw new MscxError(`Not a MuseScore file: <${root.name}>`)
  const version = num(root.attrs.version)
  // MuseScore 1 has no <Score>: what's in one stands in the root. (Version 0 files are another format.)
  if (version && version < 1.1) throw new MscxError(`MuseScore ${root.attrs.version} files aren’t read`, 'unsupported')
  const score = version && version < 2 ? root : child(root, 'Score')
  if (!score) throw new MscxError('A MuseScore file without a score', 'unsupported')
  const division = num(textOf(score, 'Division'), 480) || 480

  const meta = (name: string) => childrenOf(score, 'metaTag').find((m) => m.attrs.name === name)?.text.trim() ?? ''
  const titleText = childrenOf(score, 'Staff')
    .flatMap((s) => childrenOf(s, 'VBox'))
    .flatMap((b) => childrenOf(b, 'Text'))
    .find((t) => /^title$/i.test(textOf(t, 'style')))
  const title = meta('workTitle') || meta('movementTitle') || (titleText ? textOf(titleText, 'text').replace(/<[^>]*>/g, '') : '')

  // Each instrument's staves, by id; tablature and percussion staves are left out.
  const staffById = new Map(childrenOf(score, 'Staff').map((s) => [s.attrs.id ?? '', s]))
  let staffCount = 0
  const instruments = childrenOf(score, 'Part')
    .map((part, i) => {
      // MuseScore 1 doesn't number a part's staves (they are counted through the parts) and marks drums on the instrument.
      const drums = textOf(child(part, 'Instrument'), 'useDrumset') === '1'
      const staves = childrenOf(part, 'Staff')
        .map((s) => ({ id: s.attrs.id ?? String(++staffCount), group: child(s, 'StaffType')?.attrs.group ?? (drums ? 'percussion' : 'pitched') }))
        .filter((s) => s.group === 'pitched')
      const name = textOf(part, 'trackName') || textOf(child(part, 'Instrument'), 'longName') || textOf(child(part, 'Instrument'), 'trackName') || `Part ${i + 1}`
      return { name, ids: staves.map((s) => s.id).filter((id) => staffById.has(id)) }
    })
    .filter((p) => p.ids.length > 0)
  if (instruments.length === 0) throw new MscxError('A score without staves to play', 'unsupported')

  const allStaves = childrenOf(score, 'Staff')
  const listsFor = (staff: XmlElement) => (score === root ? timeline(score, allStaves.indexOf(staff), division) : undefined)
  const read = instruments.map((p) => p.ids.map((id, k) => readStaff(staffById.get(id)!, k + 1, division, listsFor(staffById.get(id)!))))
  // The score's repeats, endings, jumps and tempo are on its first staff, whether or not that is one to play.
  const top = allStaves[0]
  const first = top === staffById.get(instruments[0].ids[0]) ? read[0][0] : readStaff(top, 1, division, listsFor(top))
  for (const v of first.voltas) {
    for (let b = v.bar; b < v.bar + (v.length ?? 1) && b < first.bars.length; b++) first.bars[b].ending = v.endings.length ? v.endings : [1]
  }

  // Each instrument as one part, its staves' notes together (the staff says which hand).
  const parts: ReadPart[] = instruments.map((p, i) => {
    const staves = read[i]
    const bars: Bar[] = staves[0].bars.map((b, m) => ({
      ...b,
      notes: staves.flatMap((s) => s.bars[m]?.notes ?? []),
      tempos: staves.flatMap((s) => s.bars[m]?.tempos ?? []),
      length: Math.max(...staves.map((s) => s.bars[m]?.length ?? 0)),
      ...(i === 0 ? {} : { forward: false, backward: null, ending: null }),
    }))
    const firstMetre = childrenOf(staffById.get(p.ids[0])!, 'Measure')
      .flatMap((m) => m.children.flatMap((c) => (c.name === 'voice' ? c.children : [c])))
      .find((c) => c.name === 'TimeSig')
    const listed = score === root ? child(child(score, 'siglist'), 'sig') : undefined
    const [beats, beatType] = listed ? [textOf(listed, 'nom'), textOf(listed, 'denom')] : [textOf(firstMetre, 'sigN'), textOf(firstMetre, 'sigD')]
    return { name: p.name, staves: p.ids.length, bars, beats: num(beats, 4) || 4, beatType: num(beatType, 4) || 4 }
  })
  // The first part carries the score's repeats (fileFromParts reads them from there).
  parts[0] = {
    ...parts[0],
    bars: parts[0].bars.map((b, m) => {
      const f = first.bars[m]
      return f ? { ...b, label: f.label, tempos: [...f.tempos, ...b.tempos], forward: f.forward, backward: f.backward, ending: f.ending, marks: f.marks } : b
    }),
  }
  return fileFromParts(parts, title)
}
