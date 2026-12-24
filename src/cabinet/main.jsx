import '../shared/fonts/inter.css'
import '../shared/fonts/anybody.css'
import '../ds/tokens.css'
import '../shared/ice.css'
import { ThemeProvider } from './lib/themeContext'
import App from './App'
import { startApp } from '../shared/startApp'

startApp({ app: 'The Cabinet', page: '/cabinet.html', worker: '/cabinet-sw.js' },
  <ThemeProvider>
    <App />
  </ThemeProvider>,
)
