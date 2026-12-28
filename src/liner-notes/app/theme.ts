import { systemPrefersDark, useSystemThemeFollow, useThemeSync } from '../../shared/theme'
import { readJson, writeJson } from '../../shared/storage'
import { THEME_KEY } from '../store/settings'

export type ThemeChoice = 'system' | 'light' | 'dark'
/** The page's own colour, for the browser's bars; liner-notes-react.html has the same two. */
const PAPER = { light: '#f3f3f3', dark: '#121212' }
const load = (): ThemeChoice => { const t = readJson<unknown>(THEME_KEY, 'system'); return t === 'light' || t === 'dark' ? t : 'system' }
function apply(choice: ThemeChoice) {
  const t = choice === 'system' ? (systemPrefersDark() ? 'dark' : 'light') : choice
  document.documentElement.setAttribute('data-theme', t)
  document.querySelector('meta[name="theme-color"]')?.setAttribute('content', PAPER[t])
}
export function useTheme() {
  const [theme, setTheme] = useThemeSync<ThemeChoice>(THEME_KEY, { load, save: (t) => { writeJson(THEME_KEY, t) }, apply })
  useSystemThemeFollow(theme === 'system', () => apply('system'))
  return [theme, setTheme] as const
}
