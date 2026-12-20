import {createRoot} from 'react-dom/client';
import App from './App.tsx';
import './index.css';

if (
  'serviceWorker' in navigator &&
  window.location.protocol !== 'file:' &&
  (window.location.protocol === 'https:' ||
    window.location.hostname === 'localhost' ||
    window.location.hostname === '127.0.0.1')
) {
  window.addEventListener('load', () => {
    navigator.serviceWorker.register('/sw.js').catch(() => {
      // Silencia fallos si el navegador/vista previa restringe service workers
    });
  });
}

createRoot(document.getElementById('root')!).render(<App />);
