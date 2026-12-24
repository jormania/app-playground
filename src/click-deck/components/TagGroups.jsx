import React, { useEffect, useState } from 'react'
import { TAG_GROUPS, TAG_RULES } from '../lib/tags'

// A folded list that opens by itself when something in it is chosen, and stays as you
// left it after that: taking the last choice off must not fold it under your finger.
export function Fold({ hasChosen, title, count, children }) {
  const [isOpen, setIsOpen] = useState(hasChosen)
  useEffect(() => { if (hasChosen) setIsOpen(true) }, [hasChosen])
  return (
    <details className="cd-tag-group" open={isOpen} onToggle={e => setIsOpen(e.currentTarget.open)}>
      <summary>{title} <span className="cd-tag-count">{count}</span></summary>
      <div className="cd-tag-group-body">{children}</div>
    </details>
  )
}

// Every tag, in the groups of lib/tags.js, each group folded until it is opened
// or holds a chosen tag. Shared by the Editor (which tags a game has) and the
// Collection's filters (which tags to show, with how many games have each), and by
// Leaning, where `ways` says whether a chosen tag is wanted 'more' or 'less'.
export function TagGroups({ selected, onToggle, counts, ways, full = false }) {
  const listed = (tag) => !counts || counts[tag] || selected.includes(tag)
  // A tag typed into Notion that isn't in the list stays visible and removable.
  const extra = [...new Set([...selected, ...Object.keys(counts || {})])].filter(t => !TAG_RULES[t])
  const groups = [...Object.entries(TAG_GROUPS).map(([name, tags]) => [name, Object.keys(tags)]), ['Not in the list', extra]]
  return (
    <div className="cd-tag-groups">
      {groups.map(([name, tags]) => {
        const shown = tags.filter(listed)
        if (shown.length === 0) return null
        const chosen = shown.filter(t => selected.includes(t)).length
        return (
          <Fold key={name} title={name} hasChosen={chosen > 0} count={chosen > 0 ? `${chosen} of ${shown.length}` : shown.length}>
              {shown.map(tag => {
                const on = selected.includes(tag)
                return (
                  <button
                    key={tag}
                    type="button"
                    className={`cd-picker-tag ${on ? 'active' : ''} ${ways?.[tag] === 'less' ? 'is-less' : ''}`}
                    aria-label={ways?.[tag] ? `${tag}: ${ways[tag]}` : undefined}
                    title={TAG_RULES[tag] || 'No longer in the list'}
                    aria-pressed={on}
                    disabled={!on && full}
                    onClick={() => onToggle(tag)}
                  >
                    {ways?.[tag] && (ways[tag] === 'more' ? '▲ ' : '▼ ')}{tag}{counts && <span className="cd-tag-count"> ({counts[tag] || 0})</span>}
                  </button>
                )
              })}
          </Fold>
        )
      })}
    </div>
  )
}
