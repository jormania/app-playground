// the unlit portion of the disc for a given phase (0 new … 0.5 full … 1 new).
// A translucent overlay on the full faced disc — never a thin crescent — so the
// artwork stays the strong central element; full moon yields a zero-area path.
export function moonShadowPath(cx, cy, r, phase) {
  const cos = Math.cos(2 * Math.PI * phase)
  const rx = Math.abs(cos) * r
  const waxing = phase < 0.5
  const sweepOuter = waxing ? 0 : 1
  // the terminator bulges into the lit side while a crescent, into the dark side
  // past the quarter (this was inverted: a waxing crescent drew as a gibbous,
  // and a full moon came out fully shaded)
  const innerSweep = ((cos > 0) === waxing) ? 0 : 1
  return `M ${cx} ${cy - r} A ${r} ${r} 0 0 ${sweepOuter} ${cx} ${cy + r} `
    + `A ${rx.toFixed(2)} ${r} 0 0 ${innerSweep} ${cx} ${cy - r} Z`
}
