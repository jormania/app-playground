import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import '../shared/fonts/inter.css'
import '../shared/fonts/jetbrains-mono.css'
import '../ds/tokens.css'
import App from './App'
import { ThemeProvider } from './lib/themeContext'
import { PreferencesProvider } from './lib/preferencesContext'
import { watchInstalled } from '../shared/installFlag'
import './tempo.css'
import { CrashScreen } from '../shared/CrashScreen'

watchInstalled('tempo-react.html')

// Scoped service worker (VitePWA generates tempo-sw.js), registered ourselves so
// it stays confined to Tempo's page — same pattern as Sol Odyssey. Production only
// (see CLAUDE.md "Service workers & dev").
if (import.meta.env.PROD && 'serviceWorker' in navigator) {
  window.addEventListener('load', () => {
    navigator.serviceWorker.register('/tempo-sw.js', { scope: '/tempo-react.html' }).catch(() => {})
  })
}

createRoot(document.getElementById('root')).render(
  <StrictMode>
    <CrashScreen app="Tempo">
      <ThemeProvider>
        <PreferencesProvider>
          <App />
        </PreferencesProvider>
      </ThemeProvider>
    </CrashScreen>
  </StrictMode>,
)
