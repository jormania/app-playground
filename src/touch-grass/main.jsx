import '../shared/fonts/alegreya.css'
import './fonts.css'
import './touch-grass.css'
import App from './App.jsx'
import { WorldProvider } from './world.jsx'
import { startApp } from '../shared/startApp'

startApp({ app: 'Touch Grass', page: '/touch-grass-react.html', worker: '/sw.js' },
  <WorldProvider>
    <App />
  </WorldProvider>,
)
