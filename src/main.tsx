import {createRoot} from 'react-dom/client';
import App from './App.tsx';
import {ErrorBoundary} from './components/ErrorBoundary.tsx';
import {PopoutPanelHost} from './components/PopoutPanelHost.tsx';
import {getPopoutPanelFromUrl} from './platform/popoutSync.ts';
import './index.css';

const popoutPanelId = getPopoutPanelFromUrl();

if (!popoutPanelId && typeof window !== 'undefined' && 'serviceWorker' in navigator) {
  window.addEventListener('load', () => {
    const isSecure = window.location.protocol === 'https:' || window.location.hostname === 'localhost' || window.location.hostname === '127.0.0.1';
    if (!isSecure) return;
    if (import.meta.env.PROD) {
      navigator.serviceWorker.register('./sw.js').catch(() => {
        // Service worker registration may be restricted inside some preview sandboxes
      });
    } else {
      navigator.serviceWorker.getRegistrations()
        .then((regs) => Promise.all(regs.map((r) => r.unregister())))
        .catch(() => {});
      if ('caches' in window) {
        window.caches.keys()
          .then((keys) => Promise.all(keys.filter((k) => k.startsWith('vector-master-')).map((k) => window.caches.delete(k))))
          .catch(() => {});
      }
    }
  });
}

createRoot(document.getElementById('root')!).render(
  <ErrorBoundary>
    {popoutPanelId ? <PopoutPanelHost panelId={popoutPanelId} /> : <App />}
  </ErrorBoundary>
);
