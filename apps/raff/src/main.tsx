// Two weights per family, Arabic + Latin subsets only (unicode-range loads Latin only when digits/Latin appear).
// 500 renders with 400 and 700 with 600 by the browser's weight matching.
import '@fontsource/reem-kufi/arabic-600.css';
import '@fontsource/reem-kufi/latin-600.css';
import '@fontsource/ibm-plex-sans-arabic/arabic-400.css';
import '@fontsource/ibm-plex-sans-arabic/arabic-600.css';
import '@fontsource/ibm-plex-sans-arabic/latin-400.css';
import '@fontsource/ibm-plex-sans-arabic/latin-600.css';
import './styles/tokens.css';
import './styles/base.css';

import { configureTokenKey } from '@pf/core/auth';
import { USE_MOCK } from '@pf/core/env';
import { useMockServer } from '@pf/core/http';
import { StrictMode } from 'react';
import { createRoot, hydrateRoot } from 'react-dom/client';
import { App, resolve } from './App';

configureTokenKey('raff-token');

async function start() {
  // The mock backend is its own chunk (preloaded in index.html, absent from real-API builds).
  // Its database seeds while the first page renders; early requests just wait for it.
  if (USE_MOCK) useMockServer(import('@backend').then((m) => m.createRaffServer!()));
  // the first screen's chunk is loaded before the first render, so there is no fallback flash
  const path = location.hash.replace(/^#/, '').split('?')[0] || '/';
  await resolve(path).page.preload();
  const root = document.getElementById('root')!;
  const app = (
    <StrictMode>
      <App />
    </StrictMode>
  );
  // The prerendered Arabic home screen is reused (hydrated) when it matches what the client
  // would render; for other routes or English, theme.js hid it and it is replaced instead.
  if (root.firstElementChild && !document.documentElement.hasAttribute('data-noboot')) {
    document.documentElement.setAttribute('data-booted', '');
    hydrateRoot(root, app);
  } else {
    root.textContent = '';
    document.documentElement.removeAttribute('data-noboot');
    createRoot(root).render(app);
  }
}

start();
