import '../shared/fonts/alegreya.css'
import '../shared/fonts/inter.css'
import App from './App.jsx'
import { startApp } from '../shared/startApp'

startApp({ app: 'Wanderlist', page: '/wanderlist-react.html', worker: '/wanderlist-sw.js' }, <App />)
