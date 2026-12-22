import { useRef } from 'react'
import { flushSync } from 'react-dom'
import { CityNav } from './CityNav.jsx'
import { Menu } from './Menu.jsx'
import { BookIcon, CloseIcon, FunnelIcon, MoonIcon, MoreIcon, SearchIcon, SlidersIcon, SunIcon } from './icons.jsx'
import { words } from './words.js'

/**
 * The top of every city app, so the same thing is under the same thumb in all three:
 *
 *   name, and what state it is in (tap: read it again) · the app's one action · search · filter · ⋯
 *
 * ⋯ holds the app's own screens first, then the look, the guide and Settings, in that order.
 * `search`: `{ value, onChange, open, onOpen, placeholder, label, note }`; closing it clears it.
 * `action`: `{ label, short, Icon, onClick, disabled, busy }`.
 */
export function Masthead({ here, word, name, status, onStatus, statusLabel, busy = false, action, search, filterCount = 0, onFilter, own = [], dark, onTheme, guide, onSettings, context, onTop, lang }) {
  const t = words(lang)
  const input = useRef(null)
  const shown = search.open || Boolean(search.value)
  // Only the magnifier brings the keyboard up. A search that was filled in for you (another app, a place
  // tapped on an event) is there to be read under, not typed into.
  const openSearch = () => { flushSync(() => search.onOpen(true)); input.current?.focus() }
  const closeSearch = () => { search.onChange(''); search.onOpen(false) }
  const more = [
    ...(own.length ? [{ heading: t('own') }, ...own] : []),
    { heading: t('look') },
    { label: dark ? t('toLight') : t('toDark'), Icon: dark ? SunIcon : MoonIcon, onClick: onTheme },
    { heading: t('help') },
    { label: t('guide'), Icon: BookIcon, href: guide },
    { label: t('settings'), Icon: SlidersIcon, onClick: onSettings },
  ]
  return (
    <>
      <CityNav here={here} context={context} lang={lang} onTop={onTop} />
      <div className="ct-head">
        <div className="ct-head__name">
          <h1 className="ct-word" aria-label={name}>{word ?? name}</h1>
          {onStatus
            ? <button type="button" className="ct-status" onClick={onStatus} disabled={busy} aria-label={statusLabel} title={statusLabel}><span>{status}</span></button>
            : <p className="ct-status">{status}</p>}
        </div>
        <div className="ct-acts">
          {action && (
            <button type="button" className="ct-do" onClick={action.onClick} disabled={action.disabled} aria-label={action.label} title={action.title ?? action.label}>
              <action.Icon className={action.busy ? 'ct-spin' : undefined} />
              <span aria-hidden="true">{action.short}</span>
            </button>
          )}
          <button type="button" className="ct-icon" aria-expanded={shown} aria-label={shown ? t('closeSearch') : t('search')} title={shown ? t('closeSearch') : t('search')}
            onClick={() => (shown ? closeSearch() : openSearch())}>
            {shown ? <CloseIcon /> : <SearchIcon />}
          </button>
          <button type="button" className={`ct-icon${filterCount ? ' ct-icon--on' : ''}`} onClick={onFilter}
            aria-label={filterCount ? t('filterOn', { n: filterCount }) : t('filter')} title={filterCount ? t('filterOn', { n: filterCount }) : t('filter')}>
            <FunnelIcon />
            {filterCount > 0 && <span className="ct-badge" aria-hidden="true">{filterCount}</span>}
          </button>
          <Menu className="ct-more" label={t('more')} icon={<MoreIcon />} items={more} />
        </div>
      </div>
      {shown && (
        <div className="ct-search">
          {search.before}
          <input ref={input} type="search" value={search.value} onChange={(e) => search.onChange(e.target.value)} placeholder={search.placeholder} aria-label={search.label}
            autoComplete="off" spellCheck="false" enterKeyHint="search" onKeyDown={(e) => { if (e.key === 'Escape') closeSearch() }} />
        </div>
      )}
      {shown && search.note}
    </>
  )
}
