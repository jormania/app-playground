// Theme (light / dark only). One dedicated localStorage key so the Cabinet's
// choice doesn't collide with any sub-app's own theme storage. Keep in step
// with the inline FOUC script in cabinet.html.

export const THEME_KEY = 'cabinet:theme'

// Browser-chrome colour per theme — --color-bg in src/shared/ice.css. The front page uses it too.
const THEME_COLOR = { light: '#e6f0f8', dark: '#06111e' }

export function loadThemePref() {
  try {
    return localStorage.getItem(THEME_KEY) === 'dark' ? 'dark' : 'light'
  } catch {
    return 'light'
  }
}

export function saveThemePref(theme) {
  try {
    localStorage.setItem(THEME_KEY, theme)
  } catch {
    // quota / private mode
  }
}

export function toggleTheme(theme) {
  return theme === 'dark' ? 'light' : 'dark'
}

export function applyTheme(theme) {
  if (typeof document === 'undefined') return
  document.documentElement.setAttribute('data-theme', theme)
  const meta = document.querySelector('meta[name="theme-color"]')
  if (meta) meta.setAttribute('content', THEME_COLOR[theme])
}

/** Runs `change` as a wipe that spreads from the middle of `from` (src/shared/ice.css), where the browser can. */
export function wipe(from, change) {
  const root = document.documentElement
  if (!from || !document.startViewTransition || matchMedia('(prefers-reduced-motion: reduce)').matches) return change()
  const box = from.getBoundingClientRect()
  root.style.setProperty('--wipe-x', `${box.left + box.width / 2}px`)
  root.style.setProperty('--wipe-y', `${box.top + box.height / 2}px`)
  root.dataset.wipe = ''
  const mine = (wipe.last = document.startViewTransition(change))
  // A second press skips the first wipe, which then rejects: the theme itself has changed either way.
  mine.ready.catch(() => {})
  mine.finished.catch(() => {}).then(() => { if (wipe.last === mine) delete root.dataset.wipe })
}
