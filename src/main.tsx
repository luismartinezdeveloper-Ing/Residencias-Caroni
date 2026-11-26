import {StrictMode} from 'react';
import {createRoot} from 'react-dom/client';
import { MotionConfig } from 'motion/react';
import App from './App.tsx';
import './index.css';
import { registerServiceWorker } from './utils/registerServiceWorker';
import { GlobalErrorBoundary } from './components/ui/GlobalErrorBoundary';
import { initAnalytics } from './services/analyticsService';

// Google Maps Platform Tier 1 client-side quota defense (auto-provisioned key)
if (typeof window !== 'undefined') {
  (window as unknown as { gm_authFailure?: () => void }).gm_authFailure = () => {
    window.dispatchEvent(new CustomEvent('gmp-quota-exceeded'));
  };
  const origConsoleError = console.error;
  console.error = (...args: unknown[]) => {
    origConsoleError.apply(console, args);
    const msg = args.map((a) => String(a)).join(' ');
    if (msg.includes('OverQuotaMapError') || msg.includes('QuotaExceededError')) {
      window.dispatchEvent(new CustomEvent('gmp-quota-exceeded'));
    }
  };
}

// Initialize Sentry error monitoring lazily only when VITE_SENTRY_DSN is configured
if (import.meta.env.VITE_SENTRY_DSN) {
  void import('./services/errorMonitoring')
    .then((m) => m.initErrorMonitoring())
    .catch(() => {});
}
initAnalytics();

// Register Service Worker for offline PWA consultation
registerServiceWorker();

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <GlobalErrorBoundary>
      {/* Respeta "reducir movimiento" del sistema: sin transformaciones, solo cambios de opacidad */}
      <MotionConfig reducedMotion="user">
        <App />
      </MotionConfig>
    </GlobalErrorBoundary>
  </StrictMode>,
);
