import React, { useState } from 'react'
import { TagGroups } from './TagGroups'
import { readLeaning, saveLeaning, nextLeaning } from '../lib/leaning'

// What you want more or less of now (lib/leaning.js), in Stats under your taste.
export function Leaning({ onChange }) {
  const [leaning, setLeaning] = useState(readLeaning)
  const [isOpen, setIsOpen] = useState(false)
  const change = (next) => { setLeaning(next); saveLeaning(next); onChange?.(next) }
  const tags = Object.keys(leaning).sort((a, b) => a.localeCompare(b))
  const line = (way, title) => {
    const list = tags.filter(t => leaning[t] === way)
    return list.length > 0 && (
      <div className="cd-lean-line">
        <span className="cd-lean-label">{title}</span>
        {list.map(tag => (
          <button key={tag} type="button" className={`cd-picker-tag active ${way === 'less' ? 'is-less' : ''}`} aria-label={`Remove ${tag}`}
            onClick={() => change(Object.fromEntries(Object.entries(leaning).filter(([t]) => t !== tag)))}>{tag} ×</button>
        ))}
      </div>
    )
  }
  return (
    <div className="cd-sub-panel cd-lean">
      <h4>WHAT YOU WANT NOW</h4>
      {line('more', '▲ MORE')}
      {line('less', '▼ LESS')}
      <details className="cd-editor-more" onToggle={e => { if (e.target === e.currentTarget) setIsOpen(e.currentTarget.open) }}>
        <summary>{tags.length > 0 ? 'CHANGE' : 'CHOOSE TAGS'}</summary>
        <p className="cd-price-sync-note">Tap once for more, twice for less, three times to clear.</p>
        {isOpen && <TagGroups selected={tags} ways={leaning} onToggle={tag => change(nextLeaning(leaning, tag))} />}
      </details>
      <p className="cd-price-sync-note">
        For when your ratings are older than your taste. The random pick gives a game with something you want more of twice the odds, and one with something you want less of a quarter less, so nothing disappears. Kept on this device.
      </p>
    </div>
  )
}
