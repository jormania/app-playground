import '../ds/tokens.css'
import './styles/fonts.css'
import './styles/palette.css'
import App from './App'
import { askToKeepData } from './app/backup'
import { BackCloses } from '../ds/components/backCloses'
import { startApp } from '../shared/startApp'

// The journey lives only here: ask the browser to keep it rather than clear it when space runs short.
void askToKeepData()

startApp({ app: 'The Long Listen', page: '/long-listen-react.html', worker: '/long-listen-sw.js' },
  <BackCloses.Provider value>
    <App />
  </BackCloses.Provider>,
)
