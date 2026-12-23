import '../shared/fonts/inter.css'
import '../shared/fonts/alegreya.css'
import '../ds/tokens.css'
import './palette.css'
import '../city/city.css'
import './radar-b.css'
import App from './App.jsx'
import { startApp } from '../shared/startApp'

startApp({ app: 'Radar-B', page: '/radar-b-react.html', worker: '/radar-b-sw.js' }, <App />)
