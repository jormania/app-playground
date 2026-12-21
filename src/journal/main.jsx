import React from 'react'
import { createRoot } from 'react-dom/client'
import App from './App.jsx'
import { getRemindersEnabled } from './store.js'
import { registerPeriodicSync } from './reminders.js'
import { watchInstalled } from '../shared/installFlag'
import { CrashScreen } from '../shared/CrashScreen'

watchInstalled('journal-of-delights-react.html')

createRoot(document.getElementById('root')).render(
  <React.StrictMode>
    <CrashScreen app="Journal of Delights">
      <App />
    </CrashScreen>
  </React.StrictMode>
)

// Register the app's own service worker (scoped to this page, distinct filename so it never
// collides with Touch Grass's root-scope /sw.js). Best-effort; failure is non-fatal.
// Production only (see CLAUDE.md "Service workers & dev").
if (import.meta.env.PROD && 'serviceWorker' in navigator) {
  window.addEventListener('load', () => {
    navigator.serviceWorker
      .register('/journal-sw.js', { scope: '/journal-of-delights-react.html' })
      // If reminders were opted into before, let the browser resume periodic wakes after a reload.
      .then(() => { if (getRemindersEnabled()) void registerPeriodicSync() })
      .catch(() => {})
  })
}
