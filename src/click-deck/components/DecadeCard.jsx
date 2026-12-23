import React, { useEffect, useRef, useState } from 'react'
import '../styles/decades.css'

// What each decade's games were remembered by, under its number.
const ERA_NOTES = { 1980: 'the floppy years', 1990: 'the CD-ROM years', 2000: 'the DVD years', 2010: 'the download years', 2020: 'the wishlist years' }

export const decadeOf = (year) => Math.floor(year / 10) * 10

// The decades of a list in release order, and which games open one. Empty when
// there is a single decade: a heading over everything says nothing.
export function decadesIn(games, byYear) {
  const counts = new Map()
  if (byYear) games.forEach(g => { if (g.year) counts.set(decadeOf(g.year), (counts.get(decadeOf(g.year)) || 0) + 1) })
  if (counts.size < 2) return { decades: [], openers: new Map() }
  const openers = new Map() // the id of a decade's first game -> { decade, count }
  const seen = new Set()
  games.forEach(g => {
    const decade = g.year && decadeOf(g.year)
    if (!decade || seen.has(decade)) return
    seen.add(decade)
    openers.set(g.id, { decade, count: counts.get(decade) })
  })
  return { decades: [...seen], openers }
}

// A decade's title card, lettered in the fashion of its time (styles/decades.css).
// It switches on the first time it comes into view.
export function DecadeCard({ decade, count }) {
  const ref = useRef(null)
  const [isLit, setIsLit] = useState(false)
  useEffect(() => {
    const observer = new IntersectionObserver(([entry]) => {
      if (!entry?.isIntersecting) return
      setIsLit(true)
      observer.disconnect()
    }, { threshold: 0.4 })
    observer.observe(ref.current)
    return () => observer.disconnect()
  }, [])
  return (
    <h2 ref={ref} id={`cd-decade-${decade}`} className={`cd-decade-card cd-decade-${decade} ${isLit ? 'is-lit' : ''}`}>
      <span className="cd-decade-year">{decade}s</span>
      <span className="cd-decade-note">{count} {count === 1 ? 'game' : 'games'}{ERA_NOTES[decade] && ` · ${ERA_NOTES[decade]}`}</span>
    </h2>
  )
}

// The same lettering on one line, for the random pick. It flips through the decades
// with the roll and plays its entrance when the roll stops (.settled in decades.css).
export function DecadeBand({ year }) {
  if (!year) return null
  const decade = decadeOf(year)
  return (
    <div className={`cd-decade-card cd-decade-band is-lit cd-decade-${decade}`}>
      <span className="cd-decade-year">{decade}s</span>
      {ERA_NOTES[decade] && <span className="cd-decade-note">{ERA_NOTES[decade]}</span>}
    </div>
  )
}

// The list in years needs a way across it: at 140-odd games it is long, and it
// opens on the oldest. Stays in reach while you scroll.
export function DecadeJump({ decades }) {
  if (decades.length === 0) return null
  return (
    <nav className="cd-decade-jump" aria-label="Jump to a decade">
      {decades.map(d => (
        <button key={d} type="button" onClick={() => document.getElementById(`cd-decade-${d}`)?.scrollIntoView({ block: 'start' })}>
          {d}s
        </button>
      ))}
    </nav>
  )
}
