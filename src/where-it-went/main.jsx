import '../ds/tokens.css'
import './index.css'
import App from './App'
import { readJson } from './lib/storage'
import { registerPeriodicSync } from './lib/reminders'
import { BackCloses } from '../ds/components/backCloses'
import { startApp } from '../shared/startApp'

startApp({
  app: 'WhereItWent',
  page: '/where-it-went-react.html',
  worker: '/where-it-went-sw.js',
  // Re-arm Periodic Background Sync for anyone who already opted in: registrations don't survive
  // every browser restart, and without this reminders quietly stop working after one.
  onWorker: () => { if (readJson('whereItWent_reminders_enabled', false)) registerPeriodicSync() },
},
  <BackCloses.Provider value>
    <App />
  </BackCloses.Provider>,
)
