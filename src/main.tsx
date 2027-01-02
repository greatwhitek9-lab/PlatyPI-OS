import {createRoot} from 'react-dom/client';
import {registerSW} from 'virtual:pwa-register';
import App from './App.tsx';
import {TabErrorBoundary} from './components/TabErrorBoundary';
import './index.css';

if (typeof window !== 'undefined' && window.location.protocol !== 'file:') {
  let isEmbeddedIframe = false;
  try {
    isEmbeddedIframe = window.self !== window.top;
  } catch {
    isEmbeddedIframe = true;
  }

  let swContainer: ServiceWorkerContainer | null = null;
  try {
    if ('serviceWorker' in navigator) {
      swContainer = navigator.serviceWorker;
    }
  } catch {
    swContainer = null;
  }

  if (import.meta.env.PROD && !isEmbeddedIframe && swContainer) {
    try {
      registerSW({ immediate: true });
    } catch {
      // Ignore service worker registration errors in restricted browser contexts
    }
  } else {
    if (swContainer) {
      try {
        void swContainer
          .getRegistrations()
          .then((regs) => Promise.all(regs.map((r) => r.unregister())))
          .catch(() => {});
      } catch {
        // Ignore SecurityError when serviceWorker access is blocked
      }
    }
    try {
      if ('caches' in window && window.caches) {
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
    } catch {
      // Ignore SecurityError when CacheStorage is blocked in strict iframes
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
