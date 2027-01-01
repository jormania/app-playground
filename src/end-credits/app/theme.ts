import { lightDark, type ThemeChoice } from '../../shared/lightDark'
import { THEME_KEY } from '../store/settings'

export type { ThemeChoice }
/** end-credits-react.html has the same two colours: the page itself. */
export const useTheme = lightDark(THEME_KEY, { light: '#f0f4f1', dark: '#090d0b' })
