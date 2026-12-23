import '../shared/fonts/inter.css'
import '../shared/fonts/eb-garamond.css'
import '../ds/tokens.css'
import './palette.css'
import { ThemeProvider } from './lib/themeContext'
import App from './App'
import { BackCloses } from '../ds/components/backCloses'
import { startApp } from '../shared/startApp'

startApp({ app: 'Law of the Day', page: '/law-of-the-day-react.html', worker: '/law-of-the-day-sw.js' },
  <ThemeProvider>
    <BackCloses.Provider value>
      <App />
    </BackCloses.Provider>
  </ThemeProvider>,
)
