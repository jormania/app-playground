import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import '../shared/fonts/alegreya.css'
import './fonts.css'
import './touch-grass.css'
import App from './App.jsx'
import { WorldProvider } from './world.jsx'
import { watchInstalled } from '../shared/installFlag'
import { CrashScreen } from '../shared/CrashScreen'

watchInstalled('touch-grass-react.html')

createRoot(document.getElementById('root')).render(
  <StrictMode>
    <CrashScreen app="Touch Grass">
      <WorldProvider>
        <App />
      </WorldProvider>
    </CrashScreen>
  </StrictMode>
)

// Production only — in `vite dev` the worker would cache-first the unhashed dev modules
// and serve stale code back on every reload (see CLAUDE.md "Service workers & dev").
if (import.meta.env.PROD && 'serviceWorker' in navigator) {
  window.addEventListener('load', () => {
    navigator.serviceWorker.register('/sw.js').catch(() => {})
  })
}
