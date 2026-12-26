import { words } from './words.js'

/** Rows put away under one line that says what they are and how many. The line is the way in; the rows
 *  stay in the page, so something that points at one can open it (`reveal`). */
export function Fold({ label, note, className = '', children }) {
  return (
    <details className={`ct-fold ${className}`}>
      <summary>{label}{note && <> <span className="ct-fold__note">· {note}</span></>}</summary>
      {children}
    </details>
  )
}

/** What is already in Wanderlist, under the rows still to be decided on: a day's, or the ones for any
 *  time. `note` is the one thing worth opening it for. */
export function KeptFold({ count, note, lang, children }) {
  if (!count) return null
  return <Fold className="ct-fold--kept" label={words(lang)('inKept', { n: count })} note={note}>{children}</Fold>
}

/** Opens whatever fold a row is in, before scrolling to it. */
export function reveal(el) {
  for (let at = el?.closest('details'); at; at = at.parentElement?.closest('details')) at.open = true
}
