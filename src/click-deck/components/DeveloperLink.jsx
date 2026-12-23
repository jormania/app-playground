import React from 'react'

// A developer's name, wherever it is shown. Tapping it opens the Timeline on that
// developer's games. Plain text when there is no name or nowhere to send the tap.
export function DeveloperLink({ name, onPick, className = '' }) {
  if (!name) return null
  if (!onPick) return <span className={className}>{name}</span>
  return (
    <button type="button" className={`cd-developer-link ${className}`} onClick={() => onPick(name)} aria-label={`Show games by ${name}`}>
      {name}
    </button>
  )
}
