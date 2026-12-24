import { api } from './api/services';
import type { City, ListingSummary } from './api/types';

/**
 * The home screen's first data. The build takes a snapshot with the same requests the page makes,
 * prerenders with it and ships it as JSON next to the markup, so the prerendered HTML, the first
 * client render and the loaded page share the same boxes. Live data replaces it when it arrives.
 */
export const homeRequests = {
  cities: api.market.cities,
  deals: () => api.market.listings({ city: 'riyadh', purpose: 'sale', sort: 'deal', limit: 4 }),
  fresh: () => api.market.listings({ city: 'jeddah', purpose: 'rent', sort: 'newest', limit: 4 }),
};

export interface HomeSnapshot {
  builtAt: number;
  cities: City[];
  deals: ListingSummary[];
  fresh: ListingSummary[];
}

export const SNAPSHOT_ID = 'dar-home';

/** Listing ages stay what they were at build time, as they are for a first visit. */
function read(): HomeSnapshot | undefined {
  const json = typeof document === 'undefined' ? undefined : document.getElementById(SNAPSHOT_ID)?.textContent;
  if (!json) return undefined;
  const data = JSON.parse(json) as HomeSnapshot;
  const age = Date.now() - data.builtAt;
  const shift = (list: ListingSummary[]) => list.map((l) => ({ ...l, createdAt: new Date(Date.parse(l.createdAt) + age).toISOString() }));
  return { ...data, deals: shift(data.deals), fresh: shift(data.fresh) };
}

let snapshot = read();

/** Used by the prerender, which has no document to read from. */
export function setHomeSnapshot(data: HomeSnapshot) {
  snapshot = data;
}

/** Undefined in a build without a snapshot (real API): the page shows its loading state. */
export const homeSnapshot = () => snapshot;
