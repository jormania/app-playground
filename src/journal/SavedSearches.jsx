import { CloseIcon } from './icons.jsx'

// Searches kept on this device (store.js), above the list when no search is running.
// A tap runs it again; × forgets it. They hold no results, only the query, so they
// stay true as the journal grows.
export function savedLabel(s) {
  return s.scope && s.scope !== 'all' ? `${s.query} · in ${s.scope}` : s.query
}

export default function SavedSearches({ saved, onRun, onRemove }) {
  if (!saved.length) return null
  return (
    <nav className="saved-strip" aria-label="Saved searches">
      <span className="field-label">saved searches</span>
      {saved.map(s => (
        <span key={`${s.scope}:${s.query}`} className="saved-item">
          <button type="button" className="saved-run" onClick={() => onRun(s)} title={`Search for ${savedLabel(s)}`}>{savedLabel(s)}</button>
          <button type="button" className="saved-remove" onClick={() => onRemove(s)} aria-label={`Forget saved search ${savedLabel(s)}`} title="Forget this search"><CloseIcon /></button>
        </span>
      ))}
    </nav>
  )
}
