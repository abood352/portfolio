import { createDarServer } from '@backend';
import { USE_MOCK } from '@pf/core/env';
import { useMockServer } from '@pf/core/http';
import { renderToString } from 'react-dom/server';
import { App, resolve } from './App';
import { homeRequests, setHomeSnapshot, type HomeSnapshot } from './homeData';

/** The home data as a first-time visitor gets it from the simulated backend. */
async function takeSnapshot(): Promise<HomeSnapshot | undefined> {
  if (!USE_MOCK) return undefined;
  useMockServer(createDarServer!());
  const [cities, deals, fresh] = await Promise.all([homeRequests.cities(), homeRequests.deals(), homeRequests.fresh()]);
  return { builtAt: Date.now(), cities, deals: deals.items, fresh: fresh.items };
}

/**
 * Build-time prerender of the first screen (scripts/prerender.mjs). The HTML is the home screen
 * with its first data, so the browser paints real content immediately and the client hydrates it
 * in place.
 */
export async function render(path = '/') {
  await resolve(path).page.preload();
  const snapshot = await takeSnapshot();
  if (snapshot) setHomeSnapshot(snapshot);
  return { app: renderToString(<App />), snapshot };
}
