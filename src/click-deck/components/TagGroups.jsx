import React from 'react'
import { TAG_GROUPS, TAG_RULES } from '../lib/tags'

// Every tag, in the groups of lib/tags.js, each group folded until it is opened
// or holds a chosen tag. Shared by the Editor (which tags a game has) and the
// Collection's filters (which tags to show, with how many games have each).
export function TagGroups({ selected, onToggle, counts, full = false }) {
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
          <details key={name} className="cd-tag-group" open={chosen > 0 || undefined}>
            <summary>{name} <span className="cd-tag-count">{chosen > 0 ? `${chosen} of ${shown.length}` : shown.length}</span></summary>
            <div className="cd-tag-group-body">
              {shown.map(tag => {
                const on = selected.includes(tag)
                return (
                  <button
                    key={tag}
                    type="button"
                    className={`cd-picker-tag ${on ? 'active' : ''}`}
                    title={TAG_RULES[tag] || 'No longer in the list'}
                    aria-pressed={on}
                    disabled={!on && full}
                    onClick={() => onToggle(tag)}
                  >
                    {tag}{counts && <span className="cd-tag-count"> ({counts[tag] || 0})</span>}
                  </button>
                )
              })}
            </div>
          </details>
        )
      })}
    </div>
  )
}
