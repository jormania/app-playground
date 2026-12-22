import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import '../shared/fonts/inter.css'
import '../shared/fonts/eb-garamond.css'
import '../ds/tokens.css'
import './palette.css'
import { ThemeProvider } from './lib/themeContext'
import { watchInstalled } from '../shared/installFlag'
import App from './App'
import { CrashScreen } from '../shared/CrashScreen'
import { BackCloses } from '../ds/components/backCloses'

watchInstalled('law-of-the-day-react.html')

// Scoped service worker, registered ourselves so it stays confined to this
// page — same pattern as Tempo. Production only (see CLAUDE.md "Service workers & dev").
if (import.meta.env.PROD && 'serviceWorker' in navigator) {
  window.addEventListener('load', () => {
    navigator.serviceWorker.register('/law-of-the-day-sw.js', { scope: '/law-of-the-day-react.html' }).catch(() => {})
  })
}

createRoot(document.getElementById('root')).render(
  <StrictMode>
    <CrashScreen app="Law of the Day">
      <ThemeProvider>
        <BackCloses.Provider value>
          <App />
        </BackCloses.Provider>
      </ThemeProvider>
    </CrashScreen>
  </StrictMode>,
)
