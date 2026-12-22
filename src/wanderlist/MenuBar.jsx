import { useState, useRef, useEffect } from 'react'
import { GuideIcon, GearIcon, PlusIcon, MoreIcon, CloseIcon, SearchIcon, SortIcon, StatsIcon, MapIcon, SunIcon, MoonIcon, CheckIcon } from './icons.jsx'
import { SCOPES, STATUSES, FLAGS, SORTS } from './search.js'
import { CityNav } from '../city/CityNav.jsx'
import { useBackToClose } from '../shared/useBackToClose'

const GUIDE_URL = '/wanderlist-guide.html'
const VIEWS = [
  { id: 'list', label: 'List' },
  { id: 'calendar', label: 'Calendar' },
]

// Shared behaviour for the status/sort/⋯ dropdowns: Escape closes and returns focus to
// the button that opened it, and opening one focuses its first item — the same two things
// Modal.jsx already does for the bigger dialogs, brought down to these small popovers too.
//
// Also: Back closes an open popover (not the app); ↑/↓/Home/End move between items, as a
// role="menu" promises; Tab leaves the menu and closes it; and choosing an item hands
// focus back to the trigger BEFORE the item's action runs — otherwise focus sat on a
// menu item that had just been removed, i.e. nowhere, and a dialog opened from the menu
// (Settings, Stats, Map) had nothing to restore focus to when it closed.
function usePopover() {
  const [open, setOpen] = useState(false)
  const triggerRef = useRef(null)
  const menuRef = useRef(null)
  useBackToClose(open, () => setOpen(false))

  useEffect(() => {
    if (!open) return
    const items = () => Array.from(menuRef.current?.querySelectorAll('[role^="menuitem"]') || [])
    ;(items().find(i => i.classList.contains('active')) || items()[0])?.focus()
    function onKeyDown(e) {
      if (e.key === 'Escape') { setOpen(false); triggerRef.current?.focus(); return }
      if (!menuRef.current?.contains(document.activeElement)) return
      if (e.key === 'Tab') { setOpen(false); return }
      const list = items()
      const i = list.indexOf(document.activeElement)
      const go = { ArrowDown: i + 1, ArrowUp: i - 1, Home: 0, End: list.length - 1 }[e.key]
      if (go === undefined || !list.length) return
      e.preventDefault()
      list[(go + list.length) % list.length].focus()
    }
    document.addEventListener('keydown', onKeyDown)
    return () => document.removeEventListener('keydown', onKeyDown)
  }, [open])

  // Close and return focus to the trigger; then run what was chosen, if anything.
  function choose(action) {
    setOpen(false)
    triggerRef.current?.focus()
    action?.()
  }

  return { open, setOpen, triggerRef, menuRef, choose }
}

// The top of the list, in the shape the three city apps share (src/city): the masthead with the app's
// one action (Add), Search and ⋯; under it the bar that stays while you scroll, List | Calendar on
// the left, Filter and Sort on the right. Filter narrows WHICH entries show (the status segment plus
// the Going-only/Has-tickets toggles), Sort only reorders. Both are single popovers, so adding
// options to either costs no width. Search opens its own row and stays until its ✕, never on blur.
export default function MenuBar({ statusLine, status, onStatus, query, scope, onQuery, onScope, sort, onSort, goingOnly, onGoingOnly, ticketsOnly, onTicketsOnly, view, onView, onAdd, onMap, onStats, onSettings, themeMode, themeName, onCycleTheme }) {
  const more = usePopover()
  const statusPop = usePopover()
  const sortPop = usePopover()
  const [searchOpen, setSearchOpen] = useState(false)
  const searchRef = useRef(null)
  const dark = themeMode !== 'light'
  const searchActive = searchOpen || query.trim().length > 0
  const currentStatus = STATUSES.find(s => s.value === status) || STATUSES[0]
  const currentSort = SORTS.find(s => s.value === sort) || SORTS[0]
  const flagValues = { goingOnly, ticketsOnly }
  const flagSetters = { goingOnly: onGoingOnly, ticketsOnly: onTicketsOnly }
  const activeFlags = FLAGS.filter(f => flagValues[f.key])
  const filterLabel = activeFlags.length ? `${currentStatus.label} — ${activeFlags.map(f => f.label).join(', ')}` : currentStatus.label

  useEffect(() => { if (searchActive) searchRef.current?.focus() }, [searchActive])

  // Grouped under small captions, so the menu reads as three kinds of thing.
  const appActions = [
    { key: 'h-see', heading: 'See your list' },
    { key: 'map', Icon: MapIcon, label: 'Map of your places', onClick: onMap },
    { key: 'stats', Icon: StatsIcon, label: 'Stats', onClick: onStats },
    { key: 'h-look', heading: 'Appearance' },
    { key: 'theme', Icon: dark ? SunIcon : MoonIcon, label: `Next theme (now ${themeName})`, onClick: onCycleTheme },
    { key: 'h-help', heading: 'Help & settings' },
    { key: 'guide', Icon: GuideIcon, label: 'How Wanderlist works', href: GUIDE_URL },
    { key: 'settings', Icon: GearIcon, label: 'Settings — Notion, reminders', onClick: onSettings },
  ]

  function closeSearch() { onQuery(''); setSearchOpen(false) }

  return (
    <header className="menubar">
      <CityNav here="wanderlist" />
      <div className="ct-head">
        <div className="ct-head__name">
          <h1 className="ct-word" aria-label="Wanderlist">Wander<em>list</em></h1>
          <p className="ct-status">{statusLine}</p>
        </div>
        <div className="ct-acts">
          <button type="button" className="ct-do" onClick={onAdd} title="Add something to your list" aria-label="Add something to your list"><PlusIcon /> Add</button>
          <button type="button" className="ct-icon" onClick={() => (searchActive ? closeSearch() : setSearchOpen(true))} aria-expanded={searchActive}
            aria-label={searchActive ? 'Close search' : 'Search'} title={searchActive ? 'Close search' : 'Search'}>
            {searchActive ? <CloseIcon /> : <SearchIcon />}
          </button>
          {/* ⋯ — map, stats, theme, guide, settings */}
          <div className="actions-overflow">
            <button ref={more.triggerRef} className="ct-icon" onClick={() => more.setOpen(o => !o)} aria-haspopup="menu" aria-expanded={more.open} aria-label="More" title="Map, stats, theme, guide, settings"><MoreIcon /></button>
            {more.open && (
              <>
                <div className="more-scrim" onClick={() => more.setOpen(false)} />
                <div className="more-menu" role="menu" ref={more.menuRef}>
                  {appActions.map(a => a.heading
                    ? <div key={a.key} className="menu-heading" role="presentation">{a.heading}</div>
                    : a.href
                    ? <a key={a.key} role="menuitem" href={a.href} target="_blank" rel="noopener" onClick={() => more.setOpen(false)}><a.Icon /> {a.label}</a>
                    : <button key={a.key} role="menuitem" onClick={() => more.choose(a.onClick)}><a.Icon /> {a.label}</button>
                  )}
                </div>
              </>
            )}
          </div>
        </div>
      </div>

      {searchActive && (
        <div className="ct-search">
          <select className="scope" value={scope} onChange={e => onScope(e.target.value)} aria-label="Search scope">
            {SCOPES.map(s => <option key={s.value} value={s.value}>{s.label}</option>)}
          </select>
          <input
            ref={searchRef}
            type="search"
            value={query}
            placeholder="search your list…"
            onChange={e => onQuery(e.target.value)}
            onKeyDown={e => { if (e.key === 'Escape') closeSearch() }}
            autoComplete="off"
            spellCheck="false"
            aria-label="Search your list"
          />
        </div>
      )}

      <div className="ct-bar">
        <div className="ct-tabs" role="tablist" aria-label="View">
          {VIEWS.map(v => (
            <button key={v.id} type="button" role="tab" className="ct-tab" aria-selected={view === v.id} onClick={() => onView(v.id)}>{v.label}</button>
          ))}
        </div>
        <div className="bar-tools">
          <div className="status-wrap">
            <button ref={statusPop.triggerRef} className="pill-btn ct-chip" onClick={() => statusPop.setOpen(o => !o)} aria-haspopup="menu" aria-expanded={statusPop.open} aria-label={`Filter — ${filterLabel}`} title="Filter">
              <span>{filterLabel}</span><span className="caret" />
            </button>
            {statusPop.open && (
              <>
                <div className="more-scrim" onClick={() => statusPop.setOpen(false)} />
                <div className="more-menu" role="menu" ref={statusPop.menuRef}>
                  {STATUSES.map(s => (
                    <button key={s.value} role="menuitemradio" aria-checked={status === s.value} className={status === s.value ? 'active' : ''} onClick={() => statusPop.choose(() => onStatus(s.value))}>
                      {s.label}
                    </button>
                  ))}
                  <div className="menu-divider" role="separator" />
                  {FLAGS.map(f => (
                    <button key={f.key} role="menuitemcheckbox" aria-checked={flagValues[f.key]} className={flagValues[f.key] ? 'active' : ''} onClick={() => flagSetters[f.key](!flagValues[f.key])}>
                      {flagValues[f.key] ? <CheckIcon /> : <span style={{ width: '1em' }} />} {f.label}
                    </button>
                  ))}
                </div>
              </>
            )}
          </div>

          {/* Sort — only in the list view (the calendar places things by date) */}
          {view === 'list' && (
            <div className="sort-wrap">
              <button ref={sortPop.triggerRef} className="ct-icon" onClick={() => sortPop.setOpen(o => !o)} aria-haspopup="menu" aria-expanded={sortPop.open} aria-label="Sort order" title={`Sort: ${currentSort.label}`}><SortIcon /></button>
              {sortPop.open && (
                <>
                  <div className="more-scrim" onClick={() => sortPop.setOpen(false)} />
                  <div className="more-menu" role="menu" ref={sortPop.menuRef}>
                    {SORTS.map(s => (
                      <button key={s.value} role="menuitemradio" aria-checked={sort === s.value} className={sort === s.value ? 'active' : ''} onClick={() => sortPop.choose(() => onSort(s.value))}>
                        {sort === s.value ? <CheckIcon /> : <span style={{ width: '1em' }} />} {s.label}
                      </button>
                    ))}
                  </div>
                </>
              )}
            </div>
          )}
        </div>
      </div>
    </header>
  )
}
