import '../shared/fonts/archivo.css'
import '../ds/tokens.css'
import '../collection/collection.css'
import './styles/palette.css'
import App from './App.tsx'
import { BackCloses } from '../ds/components/backCloses'
import { startApp } from '../shared/startApp'

startApp({ app: 'Liner Notes', page: '/liner-notes-react.html', worker: '/liner-notes-sw.js' },
  <BackCloses.Provider value>
    <App />
  </BackCloses.Provider>,
)
