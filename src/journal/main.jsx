import App from './App.jsx'
import { getRemindersEnabled } from './store.js'
import { registerPeriodicSync } from './reminders.js'
import { startApp } from '../shared/startApp'

startApp({
  app: 'Journal of Delights',
  page: '/journal-of-delights-react.html',
  worker: '/journal-sw.js',
  // Reminders opted into before: let the browser resume its periodic wakes after a reload.
  onWorker: () => { if (getRemindersEnabled()) void registerPeriodicSync() },
}, <App />)
