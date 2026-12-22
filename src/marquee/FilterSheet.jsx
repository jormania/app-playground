import { FilterFoot, Sheet, SheetGroup } from '../city/Sheet.jsx'
import FilterCascade from './FilterCascade.jsx'
import { FACETS } from './facets.js'
import { WHEN } from './programme.js'

/** The funnel's sheet, its questions in the order the three city apps share: what kind, where, when,
 *  what state it is in. Kind, venue and hall are the cascade (§9.60): every level on screen at once,
 *  each scoped by the ones above it and by nothing else. */
export default function FilterSheet({ levels, onReset, when, onWhen, whenCounts, status, onStatus, facetCounts, count, active, onClear, onClose }) {
  return (
    <Sheet title="Filter" onClose={onClose} foot={<FilterFoot count={count} active={active} onClear={onClear} onDone={onClose} />}>
      <FilterCascade levels={levels} onReset={onReset} />
      <SheetGroup many label="When" value={when} onChange={onWhen}
        options={Object.entries(WHEN).map(([value, label]) => ({ value, label, count: whenCounts[value] }))} />
      {/* Which state it is in cuts across kind, venue and hall rather than narrowing within them. */}
      <SheetGroup label="Show" value={status} onChange={(v) => onStatus(v === status ? null : v)}
        options={[{ value: null, label: 'Everything' }, ...FACETS.map((f) => ({ value: f.id, label: f.label, title: f.title, count: facetCounts.get(f.id) ?? 0 }))]} />
    </Sheet>
  )
}
