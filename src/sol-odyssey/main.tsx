import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import App from './App'
import { SettingsProvider } from './lib/settingsContext'
import { SyncProvider } from './lib/syncContext'
import { ThemeProvider } from './lib/themeContext'
import { loadSettings } from './lib/settings'
import { registerPeriodicSync } from './lib/reminders'
import './styles/index.css'
import { startApp } from '../shared/startApp'

const queryClient = new QueryClient({
  defaultOptions: { queries: { retry: false, refetchOnWindowFocus: false } },
})

startApp({
  app: 'Sol Odyssey',
  page: '/sol-odysseys-react.html',
  worker: '/sol-odyssey-sw.js',
  // Reminders opted into before: let the browser resume its periodic wakes after a reload.
  onWorker: () => { if (loadSettings().remindersEnabled) void registerPeriodicSync() },
},
  <QueryClientProvider client={queryClient}>
    <ThemeProvider>
      <SettingsProvider>
        <SyncProvider>
          <App />
        </SyncProvider>
      </SettingsProvider>
    </ThemeProvider>
  </QueryClientProvider>,
)
