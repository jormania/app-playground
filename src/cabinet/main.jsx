import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import '../shared/fonts/inter.css'
import '../ds/tokens.css'
import { ThemeProvider } from './lib/themeContext'
import App from './App'
import { CrashScreen } from '../shared/CrashScreen'

// Scoped service worker, registered ourselves so it stays confined to this
// page — same pattern as Law of the Day. Production only (see CLAUDE.md "Service workers & dev").
if (import.meta.env.PROD && 'serviceWorker' in navigator) {
  window.addEventListener('load', () => {
    navigator.serviceWorker.register('/cabinet-sw.js', { scope: '/cabinet.html' }).catch(() => {})
  })
}

createRoot(document.getElementById('root')).render(
  <StrictMode>
    <CrashScreen app="The Cabinet">
      <ThemeProvider>
        <App />
      </ThemeProvider>
    </CrashScreen>
  </StrictMode>,
)
