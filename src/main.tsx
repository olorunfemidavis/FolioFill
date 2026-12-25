import {createRoot} from 'react-dom/client';
import App from './App.tsx';
import './index.css';

// Keeps a copy of the app on the device, so it opens without a connection
if (import.meta.env.PROD && 'serviceWorker' in navigator) {
  window.addEventListener('load', () => {
    navigator.serviceWorker.register('/sw.js').catch((err) => console.error(err));
  });
}

createRoot(document.getElementById('root')!).render(<App />);
