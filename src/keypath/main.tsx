import '../shared/fonts/inter.css'
import '../ds/tokens.css'
import './app/contrast.css'
import { Shell } from './app/Shell'
import { systemPrefersDark } from '../shared/theme'
import { startApp } from '../shared/startApp'

// No full screen: Chrome's "to exit full screen" toast covers the keys, and the
// owner prefers the screen kept awake instead (KEYPATH_TUTOR.md, "Landscape").

const applyTheme = () => {
  const dark = systemPrefersDark()
  document.documentElement.setAttribute('data-theme', dark ? 'dark' : 'light')
  document.querySelector('meta[name="theme-color"]')?.setAttribute('content', dark ? '#13152d' : '#eceef7')
}
applyTheme()
try {
  window.matchMedia('(prefers-color-scheme: dark)').addEventListener('change', applyTheme)
} catch {}

startApp({ app: 'KeyPath', page: '/keypath-react.html', worker: '/keypath-sw.js' }, <Shell />)
