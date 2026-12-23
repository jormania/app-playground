import '../shared/fonts/inter.css'
import '../shared/fonts/fraunces.css'
import '../ds/tokens.css'
import './styles/palette.css'
import App from './App.tsx'
import { startApp } from '../shared/startApp'

startApp({ app: 'Silva', page: '/silva-react.html', worker: '/silva-sw.js' }, <App />)
