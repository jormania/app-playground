import '../shared/fonts/archivo.css'
import '../shared/fonts/eb-garamond.css'
import '../shared/fonts/literata.css'
import '../ds/tokens.css'
import '../collection/collection.css'
import './styles/palette.css'
import App from './App.tsx'
import { BackCloses } from '../ds/components/backCloses'
import { startApp } from '../shared/startApp'

startApp({ app: 'Marginalia', page: '/marginalia-react.html', worker: '/marginalia-sw.js' },
  <BackCloses.Provider value>
    <App />
  </BackCloses.Provider>,
)
