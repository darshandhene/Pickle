import { StrictMode, useEffect, useState } from 'react';
import { createRoot } from 'react-dom/client';
import { BrowserRouter } from 'react-router-dom';
import { MotionConfig } from 'framer-motion';
import App from './App.jsx';
import { checkBackendHealth } from './lib/api.js';
import { waitForBackend } from './lib/backendReady.js';
import { AuthProvider } from './lib/auth.jsx';
import { ToastProvider } from './lib/toast.jsx';
// Type: Cormorant Garamond (headlines), Playfair Display italic (accents), Manrope (body), Jost (small labels).
import '@fontsource/cormorant-garamond/500.css';
import '@fontsource/cormorant-garamond/600.css';
import '@fontsource/cormorant-garamond/500-italic.css';
import '@fontsource/playfair-display/400-italic.css';
import '@fontsource/playfair-display/500-italic.css';
import '@fontsource-variable/manrope';
import '@fontsource-variable/jost';
import './index.css';

function PickleApp() {
  const [backend, setBackend] = useState('starting');
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    const controller = new AbortController();
    waitForBackend(checkBackendHealth, controller.signal).then((ready) => {
      if (!controller.signal.aborted) setBackend(ready ? 'ready' : 'unavailable');
    });
    return () => controller.abort();
  }, [attempt]);

  function retry() {
    setBackend('starting');
    setAttempt((previous) => previous + 1);
  }

  return (
    <AuthProvider backendReady={backend === 'ready'}>
      <ToastProvider>
        <App backend={backend} retryBackend={retry} />
      </ToastProvider>
    </AuthProvider>
  );
}

createRoot(document.getElementById('root')).render(
  <StrictMode>
    <BrowserRouter>
      <MotionConfig reducedMotion="user">
        <PickleApp />
      </MotionConfig>
    </BrowserRouter>
  </StrictMode>,
);
