import '../shared/fonts/inter.css';
import '../shared/fonts/jetbrains-mono.css';
import '../shared/fonts/fraunces.css'; // Added for Sol Odyssey themes
import './styles/index.css'; // Replaces ds/tokens.css
import App from './App';
import { registerPeriodicSync } from '../shared/notify/periodicSync';
import { ThemeProvider } from './lib/themeContext';
import { ErrorBoundary } from './components/ErrorBoundary';
import { BackCloses } from '../ds/components/backCloses';
import { startApp } from '../shared/startApp';

// Preview notification query hook (?notify=1)
if ('serviceWorker' in navigator && new URL(window.location.href).searchParams.has('notify')) {
  navigator.serviceWorker.ready.then((reg) => {
    void reg.showNotification('Daily Stoic', {
      body: "Take a moment to reflect on today's principle.",
      tag: 'daily-stoic-nudge',
      icon: '/daily-stoic-logo.svg',
      badge: '/daily-stoic-logo.svg',
    });
  }).catch((err) => {
    console.error('Failed to trigger preview notification:', err);
  });
}

startApp({
  app: 'Daily Stoic',
  page: '/daily-stoic-react.html',
  worker: '/daily-stoic-sw.js',
  boundary: ErrorBoundary,
  onWorker: () => {
    // At most every 12 hours, for someone who had the reminders on.
    if (localStorage.getItem('daily-stoic:reminder-enabled') === 'true') void registerPeriodicSync('daily-stoic-reminders', 43200000);
  },
},
  <ThemeProvider>
    <BackCloses.Provider value>
      <App />
    </BackCloses.Provider>
  </ThemeProvider>,
);
