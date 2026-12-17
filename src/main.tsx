import {createRoot} from 'react-dom/client';
import {registerSW} from 'virtual:pwa-register';
import App from './App.tsx';
import {TabErrorBoundary} from './components/TabErrorBoundary';
import './index.css';

if (typeof window !== 'undefined' && window.location.protocol !== 'file:' && 'serviceWorker' in navigator) {
  if (import.meta.env.PROD) {
    registerSW({ immediate: true });
  } else {
    void navigator.serviceWorker
      .getRegistrations()
      .then((regs) => Promise.all(regs.map((r) => r.unregister())))
      .catch(() => {});
    if ('caches' in window) {
      void window.caches
        .keys()
        .then((keys) =>
          Promise.all(
            keys
              .filter((k) => /workbox|vite-pwa|precache/i.test(k))
              .map((k) => window.caches.delete(k))
          )
        )
        .catch(() => {});
    }
  }
}

const rootEl = document.getElementById('root');
if (rootEl) {
  try {
    createRoot(rootEl).render(
      <TabErrorBoundary tabLabel="PlatyPi Companion">
        <App />
      </TabErrorBoundary>
    );
    (window as unknown as { __PLATYPI_REACT_MOUNTED__?: boolean }).__PLATYPI_REACT_MOUNTED__ = true;
  } catch (err) {
    const msg = err instanceof Error ? err.stack || err.message : String(err);
    rootEl.textContent = `PlatyPi startup error: ${msg}`;
  }
}
