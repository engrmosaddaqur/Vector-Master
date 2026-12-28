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
    navigator.serviceWorker.register('./sw.js').catch(() => {
      // Service worker registration may be restricted inside some preview sandboxes
    });
  });
}

createRoot(document.getElementById('root')!).render(
  <ErrorBoundary>
    {popoutPanelId ? <PopoutPanelHost panelId={popoutPanelId} /> : <App />}
  </ErrorBoundary>
);
