import App from './App.jsx';
import { startApp } from '../shared/startApp';

startApp({ app: 'Kettlebell Training', page: '/kettlebell-training-react.html', worker: '/kettlebell-training-sw.js' }, <App />);
