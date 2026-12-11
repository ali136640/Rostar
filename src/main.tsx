import '@fontsource/vazirmatn/400.css';
import '@fontsource/vazirmatn/500.css';
import '@fontsource/vazirmatn/600.css';
import '@fontsource/vazirmatn/700.css';
import '@fontsource/vazirmatn/800.css';
import '@fontsource/vazirmatn/900.css';
import { createRoot } from 'react-dom/client';
import { HelmetProvider } from 'react-helmet-async';
import App from './App.tsx';
import './index.css';
import { initApiBaseFromQueryAndInstallFetchBridge } from './utils/apiBase';
import { AppErrorBoundary } from './components/AppErrorBoundary';

initApiBaseFromQueryAndInstallFetchBridge();

// Globally prevent mouse wheel scroll from altering numeric input values anywhere in the app
if (typeof document !== 'undefined') {
  document.addEventListener(
    'wheel',
    (e) => {
      const target = e.target as HTMLElement | null;
      const active = document.activeElement as HTMLElement | null;
      if (
        active &&
        active.tagName === 'INPUT' &&
        (active as HTMLInputElement).type === 'number' &&
        (target === active || active.contains(target))
      ) {
        active.blur();
      } else if (target && target.tagName === 'INPUT' && (target as HTMLInputElement).type === 'number') {
        (target as HTMLInputElement).blur();
      }
    },
    { passive: true, capture: true }
  );
}

createRoot(document.getElementById('root')!).render(
  <AppErrorBoundary>
    <HelmetProvider>
      <App />
    </HelmetProvider>
  </AppErrorBoundary>
);
