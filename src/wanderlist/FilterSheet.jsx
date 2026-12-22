import { FilterFoot, Sheet, SheetGroup } from '../city/Sheet.jsx'
import { KIND_ICON } from '../city/icons.jsx'
import { words } from '../city/words.js'
import { FLAGS, SORTS } from './search.js'

const t = words('en')

/** The funnel's sheet, its questions in the order the three city apps share: what kind, what state it is
 *  in, and, only here, in what order. */
export default function FilterSheet({ kinds, value, onKinds, flags, onFlags, flagCounts, sort, onSort, count, active, onClear, onClose }) {
  return (
    <Sheet title="Filter" onClose={onClose} foot={<FilterFoot count={count} active={active} onClear={onClear} onDone={onClose} />}>
      {kinds.length > 1 && <SheetGroup many label="What kind" value={value} onChange={onKinds} options={kinds.map(({ kind, count: n }) => ({ value: kind, label: t(kind), count: n, Icon: KIND_ICON[kind] }))} />}
      <SheetGroup many label="Show" value={flags} onChange={onFlags} options={FLAGS.map((f) => ({ value: f.key, label: f.label, count: flagCounts[f.key] }))} />
      <SheetGroup label="Order" value={sort} onChange={onSort} options={SORTS} />
    </Sheet>
  )
}
