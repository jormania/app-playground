import { App } from './App'
import './styles/theme.css'
import { startApp } from '../shared/startApp'

startApp({ app: 'Click Deck', page: '/click-deck-react.html', worker: '/click-deck-sw.js' }, <App />)
