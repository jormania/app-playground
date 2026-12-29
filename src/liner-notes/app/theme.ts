import { lightDark, type ThemeChoice } from '../../shared/lightDark'
import { THEME_KEY } from '../store/settings'

export type { ThemeChoice }
/** liner-notes-react.html has the same two colours. */
export const useTheme = lightDark(THEME_KEY, { light: '#f0f0f3', dark: '#0b0b0e' })
