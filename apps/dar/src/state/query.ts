import type { Feature, ListingQuery, PropertyType, Purpose } from '../api/types';

/** The search lives in the URL, so every result page is shareable and a saved search is just its query. */
export const CITY_IDS = ['riyadh', 'jeddah', 'eastern'] as const;

const num = (v: string | null) => (v && !Number.isNaN(+v) ? +v : undefined);
const list = <T extends string>(v: string | null) => (v ? (v.split(',').filter(Boolean) as T[]) : undefined);

export function readQuery(q: URLSearchParams): ListingQuery & { city: string; purpose: Purpose } {
  const bbox = q.get('bbox')?.split(',').map(Number);
  return {
    city: q.get('city') || 'riyadh',
    purpose: q.get('purpose') === 'rent' ? 'rent' : 'sale',
    type: list<PropertyType>(q.get('type')),
    district: list<string>(q.get('district')),
    minPrice: num(q.get('minPrice')),
    maxPrice: num(q.get('maxPrice')),
    beds: num(q.get('beds')),
    baths: num(q.get('baths')),
    minArea: num(q.get('minArea')),
    maxArea: num(q.get('maxArea')),
    features: list<Feature>(q.get('features')),
    sort: (q.get('sort') as ListingQuery['sort']) || undefined,
    bbox: bbox?.length === 4 && bbox.every((n) => !Number.isNaN(n)) ? (bbox as [number, number, number, number]) : undefined,
    page: num(q.get('page')) ?? 1,
  };
}

export function toSearch(q: ListingQuery) {
  const out = new URLSearchParams();
  const put = (k: string, v: unknown) => {
    if (v === undefined || v === null || v === '' || (Array.isArray(v) && !v.length)) return;
    out.set(k, Array.isArray(v) ? v.map((x) => (typeof x === 'number' ? Math.round(x) : x)).join(',') : String(v));
  };
  put('purpose', q.purpose);
  put('city', q.city);
  put('type', q.type);
  put('district', q.district);
  put('minPrice', q.minPrice);
  put('maxPrice', q.maxPrice);
  put('beds', q.beds);
  put('baths', q.baths);
  put('minArea', q.minArea);
  put('maxArea', q.maxArea);
  put('features', q.features);
  put('sort', q.sort);
  put('bbox', q.bbox);
  if (q.page && q.page > 1) put('page', q.page);
  return out.toString();
}

/** How many refinements are on (for the filter button badge). */
export function filterCount(q: ListingQuery) {
  return [q.type?.length, q.district?.length, q.minPrice || q.maxPrice, q.beds, q.baths, q.minArea || q.maxArea, q.features?.length].filter(Boolean).length;
}
