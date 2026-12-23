import '../shared/fonts/inter.css'
import '../shared/fonts/alegreya.css'
import '../ds/tokens.css'
import './palette.css'
import '../city/city.css'
import './marquee.css'
import App from './App.jsx'
import { BackCloses } from '../ds'
import { startApp } from '../shared/startApp'

startApp({ app: 'Marquee', page: '/marquee-react.html', worker: '/marquee-sw.js' },
  // The phone's Back closes the dialog on top instead of leaving the app.
  <BackCloses.Provider value>
    <App />
  </BackCloses.Provider>,
)
