import '../shared/fonts/inter.css'
import '../ds/tokens.css'
import './styles/palette.css'
import App from './App.tsx'
import { BackCloses } from '../ds/components/backCloses'
import { startApp } from '../shared/startApp'

startApp({ app: 'InFlow', page: '/inflow-react.html', worker: '/inflow-sw.js' },
  <BackCloses.Provider value>
    <App />
  </BackCloses.Provider>,
)
