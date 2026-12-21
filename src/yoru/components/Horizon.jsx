import { useEffect, useRef } from 'react'
import { makeFuji, paintFuji } from '../lib/scenery'
import { moonPhase, season, starColor } from '../lib/sky'
import styles from './Home.module.css'

// The far edge of home: the same mountain you'll find in the dark, barely there,
// and a few stars. A still picture, painted once after the page is up, in the
// palette's own dark. It gives Begin somewhere to be going, and asks nothing.
export default function Horizon() {
  const ref = useRef(null)
  useEffect(() => {
    const canvas = ref.current
    const ctx = canvas?.getContext('2d')
    if (!ctx) return undefined
    const draw = () => {
      const w = canvas.clientWidth
      const h = canvas.clientHeight
      if (!w || !h) return
      const dpr = Math.min(1.5, window.devicePixelRatio || 1)
      canvas.width = Math.floor(w * dpr)
      canvas.height = Math.floor(h * dpr)
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0)
      for (let i = 0; i < 70; i++) {
        const mag = Math.random() ** 3
        ctx.globalAlpha = 0.12 + mag * 0.6
        ctx.fillStyle = `rgb(${starColor().join(',')})`
        ctx.beginPath()
        ctx.arc(Math.random() * w, Math.random() * h * 0.62, 0.4 + mag * 0.8, 0, Math.PI * 2)
        ctx.fill()
      }
      ctx.globalAlpha = 1
      const light = { xFrac: 0.68, altitude: 24, light: 0.35 + 0.5 * moonPhase().fraction }
      const fuji = makeFuji(w, h)
      const layer = paintFuji(fuji, dpr, light, season())
      // Low, its feet off the bottom of the screen: a horizon, not a picture.
      ctx.drawImage(layer.canvas, layer.x, h - layer.h * 0.56, layer.w, layer.h)
      canvas.dataset.ready = ''
    }
    // after the first paint, so the way in is never waiting on the view
    let timer = setTimeout(draw, 60)
    const onResize = () => {
      clearTimeout(timer)
      timer = setTimeout(draw, 200)
    }
    window.addEventListener('resize', onResize)
    return () => {
      clearTimeout(timer)
      window.removeEventListener('resize', onResize)
    }
  }, [])
  return <canvas ref={ref} className={styles.horizon} aria-hidden="true" />
}
