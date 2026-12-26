import { systemPrefersDark } from '../../shared/theme'
import type { ThemeChoice } from './settings'

/**
 * Light, dark or follow the device. The palette itself swaps in CSS
 * (styles/palette.css, keyed off `data-theme`); this only decides which, and
 * tints the browser chrome to match. Keep the two colours here in step with
 * the inline script in long-listen-react.html, which paints before React loads.
 */
export const CHROME = { light: '#f5efe3', dark: '#16130f' } as const
/** The side room's (app/room.ts, styles/palette.css `data-line="side"`): its paper and its night. */
export const SIDE_CHROME = { light: '#ecf0f0', dark: '#0e1418' } as const

/** The back room's (styles/palette.css `data-line="back"`): its newsprint and its violet night. */
export const BACK_CHROME = { light: '#eeece7', dark: '#121015' } as const

const lineNow = () => (typeof document === 'undefined' ? undefined : document.documentElement.dataset.line)
/** The chrome for a theme, in the room the app is in. */
export function chromeFor(t: 'light' | 'dark'): string {
  const line = lineNow()
  return line === 'side' ? SIDE_CHROME[t] : line === 'back' ? BACK_CHROME[t] : CHROME[t]
}

export function resolveTheme(choice: ThemeChoice): 'light' | 'dark' {
  if (choice === 'light' || choice === 'dark') return choice
  return systemPrefersDark() ? 'dark' : 'light'
}

export function applyTheme(choice: ThemeChoice): void {
  if (typeof document === 'undefined') return
  const t = resolveTheme(choice)
  document.documentElement.dataset.theme = t
  document.querySelector('meta[name="theme-color"]')?.setAttribute('content', chromeFor(t))
}

/**
 * Put the listening view in its room's night, whatever the theme or the hour (palette.css,
 * `data-listening`). Returns the way out: the chosen theme's chrome colour comes back.
 */
export function applyDusk(): () => void {
  if (typeof document === 'undefined') return () => {}
  const root = document.documentElement
  const meta = document.querySelector('meta[name="theme-color"]')
  root.dataset.listening = 'on'
  meta?.setAttribute('content', chromeFor('dark'))
  return () => {
    delete root.dataset.listening
    const t = root.dataset.theme === 'dark' ? 'dark' : 'light'
    meta?.setAttribute('content', chromeFor(t))
  }
}
