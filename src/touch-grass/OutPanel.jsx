import { useState, useEffect } from 'react'
import { useWorld } from './world.jsx'
import { getGoldenHourStart } from './context.js'

// a small rite for the walk — the card is an oracle, after all. One is chosen
// per departure (stable for the walk) and sends you outward, not back to the screen.
const WANDER = [
  'Find one thing older than you, and one thing younger.',
  'Let the next sound you can’t name decide which way you turn.',
  'Choose a colour you have no word for, and follow it.',
  'Walk until a single thought finishes itself.',
  'Touch something that has weathered more winters than you.',
  'Find the quietest place within reach, and add nothing to it.',
  'Notice what was here long before the path was.',
  'Let one worry fall behind you with each corner you turn.',
  'Look up until the sky stops being a ceiling.',
  'Greet the first living thing that does not flee from you.',
]

// time until the next turn of the day, in plain words
function formatCountdown(ms) {
  if (ms < 60000) return 'under a minute'
  const totalMin = Math.round(ms / 60000)
  const h = Math.floor(totalMin / 60)
  const m = totalMin % 60
  if (h > 0) return `${h}h ${m}m`
  return `${m}m`
}

function formatElapsed(ms) {
  const s = Math.floor(ms / 1000)
  const h = Math.floor(s / 3600)
  const m = Math.floor((s % 3600) / 60)
  const sec = s % 60
  if (h > 0) return `${h}h ${m}m ${sec}s`
  if (m > 0) return `${m}m ${sec}s`
  return `${sec}s`
}

// the elapsed time warms as the walk grows, in the rarity colours whose odds it
// is improving: teal past 30 minutes, amber past an hour, violet past four
function elapsedColor(ms) {
  const minutes = ms / 60000
  if (minutes >= 240) return '#d17ef0'
  if (minutes >= 60)  return '#e0b04a'
  if (minutes >= 30)  return '#5cc4d2'
  return null
}

export default function OutPanel({ departedAt, onReturn }) {
  const { coords } = useWorld()
  const [now, setNow] = useState(Date.now())

  useEffect(() => {
    const id = setInterval(() => setNow(Date.now()), 1000)
    return () => clearInterval(id)
  }, [])

  const elapsed = Math.max(0, now - departedAt)
  const color = elapsedColor(elapsed)

  // a honey-coloured whisper when the evening golden hour is nearly here
  const goldenStart = getGoldenHourStart(new Date(now), coords)
  const untilGolden = goldenStart ? goldenStart.getTime() - now : -1
  const goldenSoon = untilGolden > 0 && untilGolden <= 35 * 60000

  // a slowly rotating rite — a new one every ~40s, seeded by the departure
  const wanderIdx = (Math.floor(departedAt / 1000) + Math.floor(elapsed / 40000)) % WANDER.length
  const setOut = new Date(departedAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', hour12: false })

  return (
    <div>
      <h1 className="tg-out-head">You’re outside.</h1>
      <p className="tg-elapsed">
        <span className="tg-elapsed-label">wandering for</span>
        {/* the figure ticks every second; it is not announced (the label is enough) */}
        <span className="tg-elapsed-figure" style={color ? { color } : undefined} aria-hidden="true">{formatElapsed(elapsed)}</span>
        <span className="tg-visually-hidden">{Math.floor(elapsed / 60000)} minutes</span>
        <span className="tg-elapsed-since">set out at <span className="tg-time">{setOut}</span></span>
      </p>
      {goldenSoon && (
        <p className="tg-golden-whisper">the light turns to honey in {formatCountdown(untilGolden)}</p>
      )}
      <div className="tg-wander">
        <p className="tg-wander-head">while you wander</p>
        <p className="tg-wander-text" key={wanderIdx}>{WANDER[wanderIdx]}</p>
      </div>
      <button type="button" className="tg-primary" onClick={onReturn}>Step back</button>
    </div>
  )
}
