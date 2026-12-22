// A few breaths of a pattern drawn as one line, from the same phases the orb plays
// (breath.js), so the picture and the breath can't disagree. The lengthening exhale is
// shown from the first breath of a night to the last, which is what makes it lengthen.
import { cyclePhases } from './breath'

export const BREATH_BOX = { width: 300, height: 34, pad: 2 }

export function breaths(mode, count = mode === '478' ? 3 : 4) {
  return Array.from({ length: count }, (_, i) => cyclePhases(mode, i / (count - 1), 1)).flat()
}

export function breathPath(mode) {
  const phases = breaths(mode)
  const total = phases.reduce((sum, p) => sum + p.dur, 0)
  const { width, height, pad } = BREATH_BOX
  const x = (t) => +(pad + (t / total) * (width - 2 * pad)).toFixed(1)
  const y = (level) => +(height - pad - level * (height - 2 * pad)).toFixed(1)
  let t = 0
  let d = `M${x(0)} ${y(phases[0].from)}`
  for (const { dur, from, to } of phases) {
    const end = t + dur
    d += from === to
      ? `L${x(end)} ${y(to)}`
      : `C${x(t + dur * 0.36)} ${y(from)} ${x(end - dur * 0.36)} ${y(to)} ${x(end)} ${y(to)}`
    t = end
  }
  return d
}
