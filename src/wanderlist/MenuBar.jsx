import { StatsIcon, MapIcon } from './icons.jsx'
import { SCOPES, STATUSES } from './search.js'
import { Masthead } from '../city/Masthead.jsx'
import { Bar } from '../city/Bar.jsx'
import { CardsIcon, MonthIcon, PlusIcon, RowsIcon } from '../city/icons.jsx'

const VIEWS = [
  { id: 'cards', label: 'Cards', Icon: CardsIcon },
  { id: 'compact', label: 'Compact', Icon: RowsIcon },
  { id: 'calendar', label: 'Calendar', Icon: MonthIcon },
]

/** The top of the list, in the shape the three city apps share (src/city): the masthead with this app's
 *  one action (Add), search, the funnel and ⋯, where the map and the stats are; then the bar that stays
 *  while you scroll, which part of the list on the left, how it is shown on the right, and the week. */
export default function MenuBar({ statusLine, onRefresh, loading, status, onStatus, query, scope, onQuery, onScope, searchOpen, onSearchOpen, searchNote, filterCount, onFilter, view, onView, onAdd, onMap, onStats, onSettings, dark, onTheme, context, onTop, children }) {
  return (
    <header className="menubar">
      <Masthead here="wanderlist" name="Wanderlist" word={<>Wander<em>list</em></>} context={context} onTop={onTop}
        status={loading ? 'reading your list…' : statusLine} statusLabel="Read the list again" onStatus={onRefresh} busy={loading}
        action={{ label: 'Add something to your list', short: 'Add', Icon: PlusIcon, onClick: onAdd }}
        search={{
          value: query, onChange: onQuery, open: searchOpen, onOpen: onSearchOpen, placeholder: 'search your list…', label: 'Search your list', note: searchNote,
          before: (
            <select className="scope" value={scope} onChange={(e) => onScope(e.target.value)} aria-label="Search scope">
              {SCOPES.map((s) => <option key={s.value} value={s.value}>{s.label}</option>)}
            </select>
          ),
        }}
        filterCount={filterCount} onFilter={onFilter} dark={dark} onTheme={onTheme} guide="/wanderlist-guide.html" onSettings={onSettings}
        own={[{ label: 'Map of your places', Icon: MapIcon, onClick: onMap }, { label: 'Stats', Icon: StatsIcon, onClick: onStats }]}
      />
      <Bar label="Which part of the list" tabs={STATUSES.map((s) => ({ id: s.value, label: s.label }))} tab={status} onTab={onStatus} onTop={onTop} views={VIEWS} view={view} onView={onView}>
        {children}
      </Bar>
    </header>
  )
}
