import { useState } from 'react'
import { ListIcon, CalendarIcon, YearIcon, RediscoverIcon, GuideIcon, GearIcon, PlusIcon, StatsIcon, ExportIcon, MoreIcon, CloseIcon, SunIcon, MoonIcon } from './icons.jsx'
import { SCOPES } from './search.js'
import { useBackToClose } from '../shared/useBackToClose'

const GUIDE_URL = '/journal-of-delights-guide.html'
const VIEWS = [
  { id: 'list', Icon: ListIcon, label: 'List' },
  { id: 'calendar', Icon: CalendarIcon, label: 'Calendar' },
  { id: 'year', Icon: YearIcon, label: 'Heatmap' },
  { id: 'rediscover', Icon: RediscoverIcon, label: 'Rediscover' },
]

// The slim sticky bar: view selector · search (with scope) · Today · actions.
// On desktop the view toggle is a segmented control and the actions sit inline;
// on phones BOTH collapse into ⋯-style menus so the bar stays one row with the
// search box on it (not pushed to a second row).
export default function MenuBar({ view, onView, query, scope, onQuery, onScope, onToday, onStats, onExport, onSettings, themeMode, themeName, onCycleTheme }) {
  const [moreOpen, setMoreOpen] = useState(false)
  const [viewOpen, setViewOpen] = useState(false)
  // An open menu is a layer too: the phone's Back closes it rather than leaving the app.
  useBackToClose(moreOpen, () => setMoreOpen(false))
  useBackToClose(viewOpen, () => setViewOpen(false))
  const dark = themeMode !== 'light'

  // `group` puts a small caption over the items in the phone's ⋯ menu.
  const actions = [
    { key: 'stats', group: 'Your journal', Icon: StatsIcon, label: 'Stats', onClick: onStats, title: 'Stats' },
    { key: 'export', Icon: ExportIcon, label: 'Export', onClick: onExport, title: 'Export the journal' },
    // Cycles through the six palettes (each press flips light↔dark, so the sun/moon glyph — the mode
    // you'll switch TO — stays truthful); the title names the palette you're on.
    { key: 'theme', group: 'Appearance', Icon: dark ? SunIcon : MoonIcon, label: 'Theme', menuLabel: `Next theme (now ${themeName})`, onClick: onCycleTheme, title: `${themeName} — tap to cycle themes` },
    { key: 'guide', group: 'Help & settings', Icon: GuideIcon, label: 'Guide', menuLabel: 'How the journal works', href: GUIDE_URL, title: 'How to use this journal' },
    { key: 'settings', Icon: GearIcon, label: 'Settings', menuLabel: 'Settings — Notion, reminders', onClick: onSettings, title: 'Connect to Notion' },
  ]
  const currentView = VIEWS.find(v => v.id === view) || VIEWS[0]
  const CurrentViewIcon = currentView.Icon

  return (
    <nav className="menubar">
      <div className="menubar-inner">
        {/* Desktop: segmented control */}
        <div className="seg" role="tablist" aria-label="View">
          {VIEWS.map(v => (
            <button key={v.id} className={view === v.id ? 'active' : ''} aria-selected={view === v.id} aria-label={v.label} title={v.label} onClick={() => onView(v.id)}>
              <v.Icon /><span>{v.label}</span>
            </button>
          ))}
        </div>

        {/* Mobile: view collapses into a small menu */}
        <div className="view-overflow">
          <button className="view-btn" onClick={() => setViewOpen(o => !o)} aria-haspopup="menu" aria-expanded={viewOpen} aria-label={`View: ${currentView.label} — change`}>
            <CurrentViewIcon /><span className="view-name">{currentView.label}</span><span className="caret" />
          </button>
          {viewOpen && (
            <>
              <div className="more-scrim" onClick={() => setViewOpen(false)} />
              <div className="more-menu left" role="menu">
                {VIEWS.map(v => (
                  <button key={v.id} role="menuitem" className={view === v.id ? 'active' : ''} onClick={() => { setViewOpen(false); onView(v.id) }}>
                    <v.Icon /> {v.label}
                  </button>
                ))}
              </div>
            </>
          )}
        </div>

        <div className="search-wrap">
          <select className="scope" value={scope} onChange={e => onScope(e.target.value)} aria-label="Search scope">
            {SCOPES.map(s => <option key={s.value} value={s.value}>{s.label}</option>)}
          </select>
          <input
            className="search-input"
            type="search"
            value={query}
            placeholder="search…"
            title={'Words, or #tag @person "a phrase" -not year:2025 after:2025-03 before:2025-09'}
            onChange={e => onQuery(e.target.value)}
            autoComplete="off"
            spellCheck="false"
            aria-label="Search delights"
          />
          {query && <button className="search-clear" onClick={() => onQuery('')} aria-label="Clear search"><CloseIcon /></button>}
        </div>

        <div className="menu-actions">
          <button className="btn-today" onClick={onToday} title="Write or open today’s delight" aria-label="Today’s delight"><PlusIcon /> <span>Today</span></button>

          {/* Desktop: actions inline */}
          <div className="actions-inline">
            {actions.map(a => a.href
              ? <a key={a.key} className="icon-btn" href={a.href} target="_blank" rel="noopener" aria-label={a.label} title={a.title}><a.Icon /></a>
              : <button key={a.key} className="icon-btn" onClick={a.onClick} aria-label={a.label} title={a.title}><a.Icon /></button>
            )}
          </div>

          {/* Mobile: one ⋯ button opening a popover of the same actions */}
          <div className="actions-overflow">
            <button className="icon-btn" onClick={() => setMoreOpen(o => !o)} aria-haspopup="menu" aria-expanded={moreOpen} aria-label="More actions" title="Stats, export, theme, guide, settings"><MoreIcon /></button>
            {moreOpen && (
              <>
                <div className="more-scrim" onClick={() => setMoreOpen(false)} />
                <div className="more-menu" role="menu">
                  {actions.map(a => [
                    a.group && <div key={`h-${a.key}`} className="menu-heading" role="presentation">{a.group}</div>,
                    a.href
                      ? <a key={a.key} role="menuitem" href={a.href} target="_blank" rel="noopener" onClick={() => setMoreOpen(false)}><a.Icon /> {a.menuLabel || a.label}</a>
                      : <button key={a.key} role="menuitem" onClick={() => { setMoreOpen(false); a.onClick() }}><a.Icon /> {a.menuLabel || a.label}</button>,
                  ])}
                </div>
              </>
            )}
          </div>
        </div>
      </div>
    </nav>
  )
}
