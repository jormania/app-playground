// The breath of frost over the cone: a burst of ice from the point, thrown out
// and left to settle. It draws only while a burst is in the air (about two
// seconds) and then stops asking for frames, so a page left open costs nothing.

const HALF_ANGLE = Math.atan(0.5)
const COUNT = 130

function particle(reach) {
  return {
    angle: (Math.random() * 2 - 1) * HALF_ANGLE * 1.08,
    reach: reach * (0.25 + 0.85 * Math.sqrt(Math.random())),
    size: 1 + Math.random() ** 3 * 7,
    born: Math.random() * 0.35,
    life: 0.9 + Math.random() * 1.1,
    turn: Math.random() * Math.PI,
  }
}

/** Draws on `canvas`, whose point is the middle of its left edge. Returns `cast()`. */
export function createFrost(canvas) {
  const ctx = canvas.getContext('2d')
  let live = []
  let frame = 0
  let start = 0

  function draw(now) {
    const t = (now - start) / 1000
    const { width: w, height: h } = canvas
    ctx.clearRect(0, 0, w, h)
    ctx.lineCap = 'round'
    live = live.filter((p) => t < p.born + p.life)
    for (const p of live) {
      const age = t - p.born
      if (age < 0) continue
      const out = 1 - Math.exp(-4.2 * age)
      const r = p.reach * out
      const x = r * Math.cos(p.angle)
      const y = h / 2 + r * Math.sin(p.angle)
      const s = (p.size * w) / 700
      ctx.globalAlpha = Math.min(1, age * 8) * (1 - age / p.life)
      ctx.lineWidth = Math.max(1, s * 0.28)
      ctx.beginPath()
      if (age < 0.28) {
        // Still flying: a streak, pointing back at the hand that threw it.
        const tail = p.reach * 0.11 * (1 - out)
        ctx.moveTo(x, y)
        ctx.lineTo(x - tail * Math.cos(p.angle), y - tail * Math.sin(p.angle))
      } else {
        for (let k = 0; k < 3; k++) {
          const a = p.turn + age * 0.5 + (k * Math.PI) / 3
          ctx.moveTo(x - s * Math.cos(a), y - s * Math.sin(a))
          ctx.lineTo(x + s * Math.cos(a), y + s * Math.sin(a))
        }
      }
      ctx.stroke()
    }
    frame = live.length ? requestAnimationFrame(draw) : 0
    if (!frame) ctx.clearRect(0, 0, w, h)
  }

  return function cast() {
    if (!ctx) return
    const scale = Math.min(window.devicePixelRatio || 1, 2)
    // offsetWidth, not getBoundingClientRect: the stage may be turned.
    canvas.width = canvas.offsetWidth * scale
    canvas.height = canvas.offsetHeight * scale
    ctx.strokeStyle = getComputedStyle(canvas).color
    live = Array.from({ length: COUNT }, () => particle(canvas.width))
    start = performance.now()
    cancelAnimationFrame(frame)
    frame = requestAnimationFrame(draw)
  }
}
