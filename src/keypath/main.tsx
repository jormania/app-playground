import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import '../shared/fonts/inter.css'
import '../ds/tokens.css'
import './app/contrast.css'
import { Shell } from './app/Shell'
import { systemPrefersDark } from '../shared/theme'
import { watchInstalled } from '../shared/installFlag'
import { CrashScreen } from '../shared/CrashScreen'

watchInstalled('keypath-react.html')
// No full screen: Chrome's "to exit full screen" toast covers the keys, and the
// owner prefers the screen kept awake instead (KEYPATH_TUTOR.md, "Landscape").

// Scoped service worker, confined to this page like every other app's.
// Production only (CLAUDE.md, "Service workers & dev"). Navigations are
// network-first, so an installed KeyPath always opens the latest deploy
// when there's a connection, and yesterday's when there isn't.
if (import.meta.env.PROD && 'serviceWorker' in navigator) {
  window.addEventListener('load', () => {
    navigator.serviceWorker.register('/keypath-sw.js', { scope: '/keypath-react.html' }).catch(() => {})
  })
}

const applyTheme = () => {
  const dark = systemPrefersDark()
  document.documentElement.setAttribute('data-theme', dark ? 'dark' : 'light')
  document.querySelector('meta[name="theme-color"]')?.setAttribute('content', dark ? '#13152d' : '#eceef7')
}
applyTheme()
try {
  window.matchMedia('(prefers-color-scheme: dark)').addEventListener('change', applyTheme)
} catch {}

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <CrashScreen app="KeyPath">
      <Shell />
    </CrashScreen>
  </StrictMode>,
)
