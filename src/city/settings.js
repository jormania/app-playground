import { useEffect } from 'react'
import { readJson, writeJson } from '../shared/storage'
import { WANDERLIST_AUTO, wanderlistTheme } from '../wanderlist/theme.js'

/**
 * The few settings that are one choice for all three apps: the theme, swiping, full screen on tap,
 * compact rows. There is no fourth place where they live. Each app keeps them where it always did
 * (its page paints from that before anything loads, and the Cabinet writes there), and a change
 * made in one is written to all three.
 */
const FIELD = {
  radar: { key: 'radarb_prefs', theme: 'theme', swipe: 'swipe', fullscreen: 'fullscreen', compact: 'compact' },
  marquee: { key: 'marquee_prefs', theme: 'theme', swipe: 'swipeEnabled', fullscreen: 'fullscreen', compact: 'compactList' },
  wanderlist: { key: 'wanderlist_view_prefs', swipe: 'swipe', fullscreen: 'fullscreen', compact: 'compact' },
}

export function setShared(name, value) {
  for (const f of Object.values(FIELD)) if (f[name]) writeJson(f.key, { ...(readJson(f.key, null) ?? {}), [f[name]]: value })
  if (name === 'theme') wanderlistTheme(value)
}
/** For an app that has never been told: what one of the others was. */
export function sharedElsewhere(name, not) {
  return Object.entries(FIELD).filter(([app, f]) => app !== not && f[name]).map(([, f]) => readJson(f.key, null)?.[f[name]]).find((v) => v !== undefined)
}

/** Read again when another tab wrote, or when Back brings this page out of the browser's memory. */
export function useSharedSettings(app, onChange) {
  useEffect(() => {
    const keys = [FIELD[app].key, ...(app === 'wanderlist' ? ['wanderlist_theme', WANDERLIST_AUTO] : [])]
    const storage = (e) => { if (e.key === null || keys.includes(e.key)) onChange() }
    const shown = (e) => { if (e.persisted) onChange() }
    window.addEventListener('storage', storage)
    window.addEventListener('pageshow', shown)
    return () => { window.removeEventListener('storage', storage); window.removeEventListener('pageshow', shown) }
  // `onChange` only re-reads storage; the listeners need attaching once.
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [app])
}
