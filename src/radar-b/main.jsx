import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import '../shared/fonts/inter.css'
import '../shared/fonts/alegreya.css'
import '../ds/tokens.css'
import './palette.css'
import '../city/city.css'
import './radar-b.css'
import { watchInstalled } from '../shared/installFlag'
import App from './App.jsx'
import { CrashScreen } from '../shared/CrashScreen'

watchInstalled('radar-b-react.html')

// Scoped service worker, registered ourselves so it stays confined to this page.
// Production only — a cache-first worker under `vite dev` serves back the first
// unhashed copy of every asset forever (see CLAUDE.md "Service workers & dev").
if (import.meta.env.PROD && 'serviceWorker' in navigator) {
  window.addEventListener('load', () => {
    navigator.serviceWorker.register('/radar-b-sw.js', { scope: '/radar-b-react.html' }).catch(() => {})
  })
}

createRoot(document.getElementById('root')).render(
  <StrictMode>
    <CrashScreen app="Radar-B">
      <App />
    </CrashScreen>
  </StrictMode>,
)
