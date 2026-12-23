import '../shared/fonts/inter.css'
import '../ds/tokens.css'
import './index.css'
import App from './App.tsx'
import { BackCloses } from '../ds/components/backCloses'
import { startApp } from '../shared/startApp'

startApp({ app: 'Fit Check', page: '/fit-check-react.html', worker: '/fit-check-sw.js' },
  // The phone's Back closes the dialog on top instead of leaving the app.
  <BackCloses.Provider value>
    <App />
  </BackCloses.Provider>,
)
