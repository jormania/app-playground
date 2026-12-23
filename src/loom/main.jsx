import '../shared/fonts/inter.css'
// Cinzel is declared by hand in ./fonts.css — woff2 only, both latin subsets,
// fontsource's own unicode-ranges. See that file's header for why the
// per-subset entry points CLAUDE.md recommends are the wrong fix here (R-016).
import './fonts.css'
import '../shared/fonts/alegreya.css'
import '../ds/tokens.css'
import './loom.css'
import { ThemeProvider } from './lib/themeContext'
import { LexiconProvider } from './lib/lexiconContext'
import App from './App.jsx'
import { BackCloses } from '../ds/components/backCloses'
import { startApp } from '../shared/startApp'

startApp({ app: 'Loom', page: '/loom-react.html', worker: '/loom-sw.js' },
  <ThemeProvider>
    <LexiconProvider>
      <BackCloses.Provider value>
        <App />
      </BackCloses.Provider>
    </LexiconProvider>
  </ThemeProvider>,
)
