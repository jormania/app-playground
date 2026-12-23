import React, { useMemo } from 'react'
import { FILTERS, ANY } from '../lib/collectionFilters'
import { TagGroups } from './TagGroups'

const countBy = (games, keysOf) => {
  const counts = {}
  games.forEach(g => keysOf(g).forEach(k => { counts[k] = (counts[k] || 0) + 1 }))
  return counts
}

// The Collection's filters. `games` is the list as filtered now, which the tag
// counts describe; `beforeDevelopers` is the same list before the developer
// filter, so the other developers can still be added to it.
export function FilterPanel({ games, beforeDevelopers, values, onChange, activeTags, onToggleTag, activeDevelopers, onToggleDeveloper, onExportHtml, onExportJson }) {
  const tagCounts = useMemo(() => countBy(games, g => g.tags || []), [games])
  const developers = useMemo(() => {
    const counts = countBy(beforeDevelopers, g => (g.developer ? [g.developer] : []))
    activeDevelopers.forEach(d => { counts[d] = counts[d] || 0 })
    return Object.entries(counts).sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))
  }, [beforeDevelopers, activeDevelopers])

  return (
    <div className="cd-filter-panel cd-panel" id="cd-filters">
      {FILTERS.map(f => (
        <div key={f.key} className="cd-filter-row" role="group" aria-label={f.label}>
          <span className="cd-filter-label">{f.label}</span>
          {[ANY, ...f.options].map(o => (
            <button key={o} type="button" className={`cd-filter-btn ${values[f.key] === o ? 'active' : ''}`} aria-pressed={values[f.key] === o}
              onClick={() => onChange({ ...values, [f.key]: o })}>{o}</button>
          ))}
        </div>
      ))}
      <h3>TAG_MATRIX</h3>
      <TagGroups selected={activeTags} counts={tagCounts} onToggle={onToggleTag} />
      <h3>DEVELOPER_MATRIX</h3>
      <details className="cd-tag-group" open={activeDevelopers.length > 0 || undefined}>
        <summary>Developers <span className="cd-tag-count">{developers.length}</span></summary>
        <div className="cd-tag-group-body">
          {developers.map(([name, count]) => (
            <button key={name} type="button" className={`cd-picker-tag ${activeDevelopers.includes(name) ? 'active' : ''}`}
              aria-pressed={activeDevelopers.includes(name)} onClick={() => onToggleDeveloper(name)}>
              {name}<span className="cd-tag-count"> ({count})</span>
            </button>
          ))}
        </div>
      </details>
      <div className="cd-filter-export">
        <span className="cd-text-muted">Download the games shown:</span>
        <button type="button" className="cd-btn-icon" onClick={onExportHtml}>[EXPORT HTML]</button>
        <button type="button" className="cd-btn-icon" onClick={onExportJson}>[EXPORT JSON]</button>
      </div>
    </div>
  )
}
