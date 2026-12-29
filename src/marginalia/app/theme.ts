import { lightDark, type ThemeChoice } from '../../shared/lightDark'
import { THEME_KEY } from '../store/settings'

export type { ThemeChoice }
/** marginalia-react.html has the same two colours. */
export const useTheme = lightDark(THEME_KEY, { light: '#eef0f2', dark: '#12161f' })
