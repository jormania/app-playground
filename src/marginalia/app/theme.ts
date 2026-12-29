import { lightDark, type ThemeChoice } from '../../shared/lightDark'
import { THEME_KEY } from '../store/settings'

export type { ThemeChoice }
/** marginalia-react.html has the same two colours: the page itself. */
export const useTheme = lightDark(THEME_KEY, { light: '#f7f5f0', dark: '#14110e' })
