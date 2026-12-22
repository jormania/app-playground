// A session drawn as one line: time runs along it, effort lifts it, rest lets it
// down. A breath rises on the inhale, stays through a hold and falls on the
// exhale. Always built from the same segment list the engine plays, so the line
// on a card, on its setup screen and in the Player can't disagree with the clock.
const LEVEL = { active: 1, focus: 1, walk: 0.55, prepare: 0.3, rest: 0, sit: 0.12 }

export const LINE = { width: 300, height: 32, pad: 3 }

/** The line's turning points as [fraction of the session, level 0–1]. `slope` is
 *  the widest a side may be, so a short rest stays a clear dip. */
export function rhythmKnots(segments, slope = 0.012) {
  const total = segments.reduce((sum, s) => sum + s.seconds, 0)
  if (!(total > 0)) return []
  const knots = []
  let t = 0
  let level = segments[0].kind === 'inhale' ? 0 : LEVEL[segments[0].kind] ?? 0
  for (const { kind, seconds } of segments) {
    const start = t / total
    const end = (t + seconds) / total
    if (kind === 'inhale' || kind === 'exhale') {
      knots.push([start, level])
      level = kind === 'inhale' ? 1 : 0
      knots.push([end, level])
    } else {
      if (kind !== 'hold') level = LEVEL[kind] ?? 0
      // Leave each neighbour room for the slope between them.
      const room = Math.min((end - start) * 0.3, slope)
      knots.push([t === 0 ? 0 : start + room, level])
      knots.push([t + seconds >= total ? 1 : end - room, level])
    }
    t += seconds
  }
  return knots
}

const px = (f) => +(LINE.pad + f * (LINE.width - 2 * LINE.pad)).toFixed(2)
const py = (level) => +(LINE.height - LINE.pad - level * (LINE.height - 2 * LINE.pad)).toFixed(2)

/** The line as an SVG path in a LINE-sized box. */
export function rhythmPath(knots) {
  return knots
    .map(([f, level], i) => {
      if (i === 0) return `M${px(f)} ${py(level)}`
      const [f0, level0] = knots[i - 1]
      if (level === level0) return `L${px(f)} ${py(level)}`
      return `C${px(f0 + (f - f0) / 3)} ${py(level0)} ${px(f0 + ((f - f0) * 2) / 3)} ${py(level)} ${px(f)} ${py(level)}`
    })
    .join('')
}

/** Where the line is at a fraction of its length, as percentages of its box. */
export function rhythmPoint(knots, fraction) {
  if (knots.length === 0) return { left: 0, top: 100 }
  const f = Math.min(1, Math.max(0, fraction))
  const i = knots.findIndex(([k]) => k >= f)
  const [f1, l1] = knots.at(i)
  const [f0, l0] = knots[Math.max(0, i - 1)] ?? knots.at(-1)
  const u = f1 > f0 ? Math.max(0, (f - f0) / (f1 - f0)) : 1
  const level = l0 + (l1 - l0) * u * u * (3 - 2 * u)
  return { left: (px(f) / LINE.width) * 100, top: (py(level) / LINE.height) * 100 }
}

// More steps than this and each is too narrow to see from a distance.
export const PAGE = 18

/** The stretch of the session to show: all of it when it fits, otherwise a page
 *  of steps that turns as you reach its end (not a scroll: a still picture is
 *  easier to glance at). `at` is how far through that stretch you are, 0–1. */
export function rhythmPage(segments, index, stepFraction) {
  const start = Math.max(0, Math.min(Math.floor(index / PAGE) * PAGE, segments.length - PAGE))
  const steps = segments.slice(start, start + PAGE)
  const total = steps.reduce((sum, s) => sum + s.seconds, 0)
  const before = steps.slice(0, index - start).reduce((sum, s) => sum + s.seconds, 0)
  const here = (segments[index]?.seconds ?? 0) * Math.min(1, Math.max(0, stepFraction))
  return { start, steps, at: total > 0 ? (before + here) / total : 0, more: start + PAGE < segments.length, earlier: start > 0 }
}

/** "Set 2 of 3 · Round 4 of 8" as the figure to read from afar, "4/8", and the
 *  words to read up close, "Set 2 of 3 · Round". Words alone stay words. */
export function progressParts(text) {
  const m = /^(.*?)\s*(\d+) of (\d+)$/.exec(text)
  return m ? { words: m[1], figure: `${m[2]}/${m[3]}` } : { words: text, figure: null }
}
