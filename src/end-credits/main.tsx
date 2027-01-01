import '../shared/fonts/archivo.css'
import '../ds/tokens.css'
import '../collection/collection.css'
import './styles/palette.css'
import App from './App.tsx'
import { BackCloses } from '../ds/components/backCloses'
import { startApp } from '../shared/startApp'

startApp({ app: 'End Credits', page: '/end-credits-react.html', worker: '/end-credits-sw.js' },
  <BackCloses.Provider value>
    <App />
  </BackCloses.Provider>,
)
