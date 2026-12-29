import { lightDark, type ThemeChoice } from '../../shared/lightDark'
import { THEME_KEY } from '../store/settings'

export type { ThemeChoice }
/** marginalia-react.html has the same two colours: the cloth of the top bar. */
export const useTheme = lightDark(THEME_KEY, { light: '#1d4738', dark: '#143328' })
