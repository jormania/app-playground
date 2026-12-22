import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import '../shared/fonts/inter.css'
import '../shared/fonts/alegreya.css'
import '../ds/tokens.css'
import './styles/palette.css'
import './styles/app.css'
import App from './App.tsx'
import { watchInstalled } from '../shared/installFlag'
import { CrashScreen } from '../shared/CrashScreen'
import { BackCloses } from '../ds/components/backCloses'

watchInstalled('mat-days-react.html')

// Light/dark is applied by app/theme.ts (Settings → Appearance); the page sets it before first paint.

if (import.meta.env.PROD && 'serviceWorker' in navigator) {
  window.addEventListener('load', () => {
    navigator.serviceWorker
      .register('/mat-days-sw.js', { scope: '/mat-days-react.html' })
      .catch(() => {})
  })
}

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <CrashScreen app="Mat Days">
      <BackCloses.Provider value>
        <App />
      </BackCloses.Provider>
    </CrashScreen>
  </StrictMode>,
)
