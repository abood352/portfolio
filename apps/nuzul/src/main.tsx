import './boot';
// One family, Rubik 400/700: rounded and friendly for a holiday product, and light (17 KB Arabic subset).
// Lalezar (52 KB) and Almarai (31 KB) were tried and pushed mobile LCP to 2.8–3.1 s. Arabic + Latin only.
import '@fontsource/rubik/arabic-400.css';
import '@fontsource/rubik/arabic-700.css';
import '@fontsource/rubik/latin-400.css';
import '@fontsource/rubik/latin-700.css';
import './styles/tokens.css';
import './styles/base.css';

import { USE_MOCK } from '@pf/core/env';
import { useMockServer } from '@pf/core/http';
import { StrictMode } from 'react';
import { createRoot, hydrateRoot } from 'react-dom/client';
import { App, resolve } from './App';


async function start() {
  // The mock backend is its own chunk (preloaded in index.html, absent from real-API builds).
  // Its database seeds while the first page renders; early requests just wait for it.
  if (USE_MOCK) useMockServer(import('@backend').then((m) => m.createNuzulServer!()));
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
