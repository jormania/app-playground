import { describe, it, expect } from 'vitest'
import { moonShadowPath } from './moonShape.js'

// The shadow is two arcs: the outer half-disc on the dark limb, then the
// terminator back to the top. Its sweep flag decides which way the terminator
// bulges, and so whether the moon reads as a crescent or a gibbous.
function flags(phase) {
  const arcs = [...moonShadowPath(0, 0, 10, phase).matchAll(/A [\d.]+ [\d.]+ 0 0 (\d)/g)].map(m => Number(m[1]))
  return { outer: arcs[0], inner: arcs[1] }
}

describe('moonShadowPath', () => {
  it('darkens the left limb while waxing and the right while waning', () => {
    expect(flags(0.15).outer).toBe(0) // counter-clockwise from the top: the left half
    expect(flags(0.85).outer).toBe(1) // clockwise: the right half
  })

  it('bulges the terminator into the lit side for a crescent (most of the disc dark)', () => {
    expect(flags(0.1).inner).toBe(0)  // waxing crescent: back via the right
    expect(flags(0.9).inner).toBe(1)  // waning crescent: back via the left
  })

  it('keeps the terminator on the dark side past the quarter (most of the disc lit)', () => {
    expect(flags(0.4).inner).toBe(1)  // waxing gibbous: back via the left
    expect(flags(0.6).inner).toBe(0)  // waning gibbous: back via the right
  })

  it('leaves only a hairline at full moon', () => {
    // out along the right limb and straight back along it: no area
    expect(flags(0.5)).toEqual({ outer: 1, inner: 0 })
    expect(moonShadowPath(0, 0, 10, 0.5)).toContain('A 10.00 10 0 0 0')
  })
})
