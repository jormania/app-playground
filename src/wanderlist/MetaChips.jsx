import { PlaceIcon } from './icons.jsx'
import { categoryGlyph } from './categoryIcons.js'
import { mapsLink } from './links.js'
import { splitPlace } from './sections.js'

// An item's place and its small facts, as the list rows and the calendar's agenda show them: in
// words, like Radar-B and Marquee. When `onChip` is given each word filters the list by itself.

function Word({ scope, value, onChip, className = '', title, children }) {
  return onChip
    ? <button type="button" className={`word ${className}`} title={title ?? `Filter by ${value}`}
        onClick={e => { e.stopPropagation(); onChip(scope, value) }}>{children}</button>
    : <span className={`word ${className}`} title={title}>{children}</span>
}

/** The venue's name on one line, the full address in its tooltip and on the item's own page. The pin
 *  opens Maps. */
export function PlaceLine({ place, placeUrl, onChip }) {
  if (!place) return null
  const href = mapsLink(place, placeUrl)
  const { name, address } = splitPlace(place) ?? {}
  return (
    <div className="place-line ct-where">
      {href && (
        <a className="place-pin" href={href} target="_blank" rel="noopener"
          title="Open in Maps" aria-label="Open in Maps" onClick={e => e.stopPropagation()}><PlaceIcon /></a>
      )}
      <Word scope="place" value={place} title={place} onChip={onChip}><span>{name || address || place}</span></Word>
    </div>
  )
}

/** What kind of thing it is, its price in words (Paid.jsx's `priceWords`), its tags. */
export function Facts({ category, tags = [], price = null, onChip }) {
  const list = tags || []
  if (!category && !list.length && !price) return null
  return (
    <div className="ct-facts">
      {category && <Word scope="category" value={category} onChip={onChip}>{categoryGlyph(category)}{category}</Word>}
      {price && price !== 'free' && <span className="word cost">{price}</span>}
      {list.map(t => <Word key={t} scope="tags" value={t} onChip={onChip}>{t}</Word>)}
    </div>
  )
}
