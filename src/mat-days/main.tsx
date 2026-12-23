import '../shared/fonts/inter.css'
import '../shared/fonts/alegreya.css'
import '../ds/tokens.css'
import './styles/palette.css'
import './styles/app.css'
import App from './App.tsx'
import { BackCloses } from '../ds/components/backCloses'
import { startApp } from '../shared/startApp'

// Light/dark is applied by app/theme.ts (Settings → Appearance); the page sets it before first paint.

startApp({ app: 'Mat Days', page: '/mat-days-react.html', worker: '/mat-days-sw.js' },
  <BackCloses.Provider value>
    <App />
  </BackCloses.Provider>,
)
