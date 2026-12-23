import '../shared/fonts/inter.css'
import '../ds/tokens.css'
import './palette.css'
import App from './App'
import { ThemeProvider } from './lib/themeContext'
import { PreferencesProvider } from './lib/preferencesContext'
import './tempo.css'
import { BackCloses } from '../ds/components/backCloses'
import { startApp } from '../shared/startApp'

startApp({ app: 'Tempo', page: '/tempo-react.html', worker: '/tempo-sw.js' },
  <ThemeProvider>
    <PreferencesProvider>
      <BackCloses.Provider value>
        <App />
      </BackCloses.Provider>
    </PreferencesProvider>
  </ThemeProvider>,
)
