import type { Point } from './types';

/**
 * The schematic district map shared by the mock server and the UI.
 * 1000 × 700 map units ≈ 10 × 7 km. Streets form a grid every 100 units with two
 * diagonal boulevards; routes follow streets (Manhattan path through the grid).
 */
export const MAP = { w: 1000, h: 700, block: 100, kmPerUnit: 0.01 } as const;

export const districts: { name: { ar: string; en: string }; at: Point }[] = [
  { name: { ar: 'الملقا', en: 'Al Malqa' }, at: { x: 230, y: 150 } },
  { name: { ar: 'الياسمين', en: 'Al Yasmin' }, at: { x: 560, y: 120 } },
  { name: { ar: 'النرجس', en: 'An Narjis' }, at: { x: 860, y: 140 } },
  { name: { ar: 'حطين', en: 'Hittin' }, at: { x: 160, y: 430 } },
  { name: { ar: 'الصحافة', en: 'As Sahafah' }, at: { x: 520, y: 380 } },
  { name: { ar: 'العقيق', en: 'Al Aqiq' }, at: { x: 850, y: 420 } },
  { name: { ar: 'الغدير', en: 'Al Ghadir' }, at: { x: 330, y: 620 } },
  { name: { ar: 'الربيع', en: 'Ar Rabi' }, at: { x: 700, y: 630 } },
];

export const dist = (a: Point, b: Point) => Math.hypot(a.x - b.x, a.y - b.y);

const snap = (v: number) => Math.round(v / MAP.block) * MAP.block;

/** Street route: leave the door to the nearest street, go along the grid, arrive at the door. */
export function route(from: Point, to: Point): Point[] {
  const a = { x: from.x, y: snap(from.y) };
  const b = { x: to.x, y: snap(to.y) };
  const midX = snap((a.x + b.x) / 2);
  const pts = [from, a, { x: midX, y: a.y }, { x: midX, y: b.y }, b, to];
  return pts.filter((p, i) => i === 0 || p.x !== pts[i - 1].x || p.y !== pts[i - 1].y);
}

export function routeLength(pts: Point[]) {
  let len = 0;
  for (let i = 1; i < pts.length; i++) len += dist(pts[i - 1], pts[i]);
  return len;
}

/** Position at fraction t (0..1) along the route, plus heading in degrees. */
export function along(pts: Point[], t: number): { p: Point; angle: number } {
  const total = routeLength(pts);
  let target = Math.max(0, Math.min(1, t)) * total;
  for (let i = 1; i < pts.length; i++) {
    const seg = dist(pts[i - 1], pts[i]);
    if (target <= seg || i === pts.length - 1) {
      const f = seg === 0 ? 0 : Math.min(1, target / seg);
      const a = pts[i - 1];
      const b = pts[i];
      return { p: { x: a.x + (b.x - a.x) * f, y: a.y + (b.y - a.y) * f }, angle: (Math.atan2(b.y - a.y, b.x - a.x) * 180) / Math.PI };
    }
    target -= seg;
  }
  return { p: pts[pts.length - 1], angle: 0 };
}

/** Delivery pricing and timing from distance (same rules on server and client). */
export function deliveryTerms(from: Point, to: Point, prep: number, free: boolean) {
  const km = routeLength(route(from, to)) * MAP.kmPerUnit;
  const travel = Math.round(6 + km * 2.4);
  const fee = free ? 0 : Math.min(19, Math.max(5, Math.round(4 + km * 1.6)));
  return { km: Math.round(km * 10) / 10, fee, eta: [prep + travel - 3, prep + travel + 7] as [number, number], travel };
}

/** Restaurants keep hours like 11 → 3 (past midnight). */
export function isOpen(hours: [number, number], at = new Date()) {
  const h = at.getHours() + at.getMinutes() / 60;
  const [o, c] = hours;
  if (o === 0 && c === 24) return true;
  return o < c ? h >= o && h < c : h >= o || h < c;
}
