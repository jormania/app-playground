import { useState, useRef } from 'react'
import { CloseIcon } from './icons.jsx'

// Freeform multi-value input. Suggests values that already exist in the journal
// (passed in via `options`) but never restricts to them — Enter, comma, or
// clicking "create" adds a brand-new value inline. This is the spec's rule:
// tags/people emerge from what's written, never a closed taxonomy.
export default function TagInput({ values, options, onChange, kind = 'tag', placeholder }) {
  const [draft, setDraft] = useState('')
  const [open, setOpen] = useState(false)
  const inputRef = useRef(null)

  const norm = (s) => s.trim()
  const lower = draft.trim().toLowerCase()
  const suggestions = options.filter(
    o => !values.includes(o) && (lower === '' || o.toLowerCase().includes(lower))
  )
  const exactExists = options.some(o => o.toLowerCase() === lower) || values.some(v => v.toLowerCase() === lower)

  // Notion refuses a multi-select option with a comma in it — a pasted "light, rain" would
  // have failed the whole save (or sat in the offline outbox, refused) — so commas split
  // into separate values. A value that already exists in another case takes the existing
  // spelling, so "mara" doesn't mint a second option beside "Mara".
  function add(value, refocus = true) {
    const next = [...values]
    for (const piece of String(value).split(',')) {
      const v = norm(piece)
      if (!v) continue
      const canonical = options.find(o => o.toLowerCase() === v.toLowerCase()) || v
      if (!next.some(x => x.toLowerCase() === canonical.toLowerCase())) next.push(canonical)
    }
    if (next.length !== values.length) onChange(next)
    setDraft('')
    setOpen(false)
    if (refocus) inputRef.current?.focus()
  }

  // Commit a typed-but-unconfirmed value when focus leaves the field, so a tag
  // entered without pressing Enter isn't silently lost on Save. (Clicks on the
  // suggestion buttons keep focus via onMouseDown, so they don't trigger this.)
  function onBlur() {
    if (draft.trim()) add(draft, false)
    setTimeout(() => setOpen(false), 120)
  }

  function remove(value) {
    onChange(values.filter(v => v !== value))
  }

  function onKeyDown(e) {
    if (e.key === 'Enter' || e.key === ',') {
      e.preventDefault()
      if (draft.trim()) add(draft)
    } else if (e.key === 'Backspace' && draft === '' && values.length) {
      remove(values[values.length - 1])
    }
  }

  return (
    <div className="taginput">
      <div className="box" onClick={() => inputRef.current?.focus()}>
        {values.map(v => (
          <span key={v} className={`token ${kind}`}>
            {v}
            <button type="button" aria-label={`Remove ${v}`} onClick={() => remove(v)}><CloseIcon /></button>
          </span>
        ))}
        <input
          ref={inputRef}
          type="text"
          value={draft}
          placeholder={values.length ? '' : placeholder}
          onChange={e => { setDraft(e.target.value); setOpen(true) }}
          onFocus={() => setOpen(true)}
          onBlur={onBlur}
          onKeyDown={onKeyDown}
          autoComplete="off"
          spellCheck="false"
        />
      </div>
      {open && (suggestions.length > 0 || (draft.trim() && !exactExists)) && (
        <div className="suggest">
          {draft.trim() && !exactExists && (
            <button type="button" className="create" onMouseDown={e => e.preventDefault()} onClick={() => add(draft)}>
              + create “{draft.trim()}”
            </button>
          )}
          {suggestions.map(s => (
            <button key={s} type="button" onMouseDown={e => e.preventDefault()} onClick={() => add(s)}>{s}</button>
          ))}
        </div>
      )}
    </div>
  )
}
