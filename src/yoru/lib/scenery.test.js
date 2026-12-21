// @vitest-environment happy-dom
// The scene is judged by eye; what is pinned here is what an eye would miss in
// review: that there is one light and it comes from the moon, that the tiles have
// no seam, and that the seasons and phases land the right way round.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { fbm, isPainted, makeFuji, paintFuji, painted, paintMoon, paintSky, SNOWLINE } from './scenery'

let last = null
beforeEach(() => {
  vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockImplementation(() => ({
    createImageData: (w, h) => ({ width: w, height: h, data: new Uint8ClampedArray(w * h * 4) }),
    putImageData: (img) => { last = img },
  }))
})
afterEach(() => vi.restoreAllMocks())

// mean brightness of the opaque pixels inside a box given in fractions
const mean = (x0, x1, y0, y1) => {
  const { data, width: W, height: H } = last
  let sum = 0
  let n = 0
  for (let y = Math.floor(y0 * H); y < y1 * H; y++) {
    for (let x = Math.floor(x0 * W); x < x1 * W; x++) {
      const i = (y * W + x) * 4
      if (data[i + 3] < 250) continue
      sum += data[i] + data[i + 1] + data[i + 2]
      n++
    }
  }
  return n ? sum / n / 3 : 0
}
const W = 192
const H = 412

describe('noise', () => {
  it('repeats exactly where a tile meets itself, so drifting mist has no seam', () => {
    for (let k = 0; k < 20; k++) {
      const v = k * 0.37
      expect(fbm(0, v, 5, 57, 4, 4)).toBeCloseTo(fbm(4, v, 5, 57, 4, 4), 9)
      expect(fbm(v, 0, 5, 57, 4, 4)).toBeCloseTo(fbm(v, 4, 5, 57, 4, 4), 9)
    }
  })
})

describe('Fuji', () => {
  const fuji = makeFuji(W, H)
  const shot = (light, season = 'winter') => paintFuji(fuji, 1, light, season)

  it('runs off the foot of the screen, its summit well under the middle of the sky', () => {
    expect(fuji.baseY).toBeGreaterThan(H)
    expect(fuji.peakY).toBeGreaterThan(H * 0.55)
  })

  it('is lit from whichever side the moon is on', () => {
    shot({ xFrac: 0.26, altitude: 12, light: 1 })
    expect(mean(0.2, 0.45, 0.2, 0.55)).toBeGreaterThan(mean(0.55, 0.8, 0.2, 0.55) * 1.15)
    shot({ xFrac: 0.74, altitude: 12, light: 1 })
    expect(mean(0.55, 0.8, 0.2, 0.55)).toBeGreaterThan(mean(0.2, 0.45, 0.2, 0.55) * 1.15)
  })

  it('is dark but still there with no moon at all', () => {
    shot({ xFrac: 0.5, altitude: null, light: 0 })
    const dark = mean(0, 1, 0, 1)
    shot({ xFrac: 0.3, altitude: 40, light: 1 })
    expect(dark).toBeGreaterThan(12)
    expect(dark).toBeLessThan(mean(0, 1, 0, 1))
  })

  it('wears less snow from winter through spring and autumn to summer', () => {
    expect(SNOWLINE.winter).toBeLessThan(SNOWLINE.spring)
    expect(SNOWLINE.spring).toBeLessThan(SNOWLINE.autumn)
    expect(SNOWLINE.autumn).toBeLessThan(SNOWLINE.summer)
    const bright = Object.keys(SNOWLINE).map((s) => {
      shot({ xFrac: 0.3, altitude: 40, light: 1 }, s)
      return [s, mean(0, 1, 0, 1)]
    })
    const by = Object.fromEntries(bright)
    expect(by.winter).toBeGreaterThan(by.spring)
    expect(by.spring).toBeGreaterThan(by.autumn)
    expect(by.autumn).toBeGreaterThan(by.summer)
  })
})

describe("the moon's face", () => {
  it('lights the right half waxing and the left half waning', () => {
    paintMoon(40, 0.25, 0)
    expect(mean(0.6, 0.9, 0.3, 0.7)).toBeGreaterThan(mean(0.1, 0.4, 0.3, 0.7) * 2)
    paintMoon(40, 0.75, 0)
    expect(mean(0.1, 0.4, 0.3, 0.7)).toBeGreaterThan(mean(0.6, 0.9, 0.3, 0.7) * 2)
  })

  it('is a flat bright coin when full and only earthshine when new', () => {
    paintMoon(40, 0.5, 0)
    const centre = mean(0.4, 0.6, 0.4, 0.6)
    const edge = mean(0.8, 0.92, 0.4, 0.6)
    expect(edge / centre).toBeGreaterThan(0.7)
    paintMoon(40, 0, 0)
    const dark = mean(0.2, 0.8, 0.2, 0.8)
    expect(dark).toBeGreaterThan(5)
    expect(dark).toBeLessThan(centre / 3)
  })
})

describe('the sky', () => {
  it('stays dark enough for a dark room, even at full moon', () => {
    paintSky(40, 80, 1, 1)
    expect(mean(0, 1, 0, 1)).toBeLessThan(40)
  })
})

describe('painted', () => {
  it('makes a thing once, and lets go of the oldest unused', () => {
    const make = vi.fn(() => ({}))
    const first = painted('t0', make)
    expect(painted('t0', make)).toBe(first)
    expect(make).toHaveBeenCalledTimes(1)
    for (let i = 1; i <= 20; i++) painted(`t${i}`, () => i)
    expect(isPainted('t0')).toBe(false)
    expect(isPainted('t20')).toBe(true)
  })
})
