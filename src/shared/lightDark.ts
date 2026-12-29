import { systemPrefersDark, useSystemThemeFollow, useThemeSync } from './theme'
import { readJson, writeJson } from './storage'

export type ThemeChoice = 'system' | 'light' | 'dark'
/**
 * An app's light or dark, or whichever the device is in: kept under `key` as a JSON string, set on the page as
 * `data-theme`, and in step with the Cabinet. `paper` is the page's own colour, for the browser's bars; the app's
 * HTML has the same two, and sets them before the first paint.
 */
export function lightDark(key: string, paper: { light: string; dark: string }) {
  const load = (): ThemeChoice => { const t = readJson<unknown>(key, 'system'); return t === 'light' || t === 'dark' ? t : 'system' }
  function apply(choice: ThemeChoice) {
    const t = choice === 'system' ? (systemPrefersDark() ? 'dark' : 'light') : choice
    document.documentElement.setAttribute('data-theme', t)
    document.querySelector('meta[name="theme-color"]')?.setAttribute('content', paper[t])
  }
  return function useTheme() {
    const [theme, setTheme] = useThemeSync<ThemeChoice>(key, { load, save: (t) => { writeJson(key, t) }, apply })
    useSystemThemeFollow(theme === 'system', () => apply('system'))
    return [theme, setTheme] as const
  }
}
