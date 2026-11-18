import type { Localized } from '@pf/core/react/i18n';

/**
 * The four venues and their seat maps, generated procedurally and deterministically (pure: shared by the UI and the
 * mock server, nothing here touches storage or the clock). Building a venue is cheap (sections, rows, SVG paths);
 * individual seats are only expanded on demand by `seatsOf`.
 *
 * Seat identity: a seat is `<sectionId>.<row>-<n>` (the "ref", e.g. `orc.F-14`); `F-14` alone is only unique inside
 * its section. Seats inside a section are numbered by their position in `rows` (row by row, left to right in the
 * section's own drawing space), which is also their bit index in the server's sold-seat bitsets.
 *
 * Two coordinate spaces: the overview (`Section.path`, `Section.label`) lives in a 1000 x 700 viewBox; the seats
 * of one section live in that section's `view` (w x h) so the drill-down can draw every seat as a small rect.
 */
type L = Localized;

export type VenueKind = 'stadium' | 'theatre' | 'arena' | 'open_air';
export type City = 'riyadh' | 'jeddah' | 'dammam' | 'alula';
export type PriceTier = 1 | 2 | 3 | 4;

export interface RowDef {
  label: string;
  seats: number;
  /** horizontal shift in seat steps (centres short rows); may be fractional */
  offset: number;
}

export interface Section {
  id: string;
  name: L;
  /** seated rows, or a standing zone with a capacity and no seats */
  kind: 'seats' | 'ga';
  /** ring / level of the building: 1 lowest or closest, 3 highest */
  tier: number;
  /** which price class the section belongs to (1 = best); events price each class */
  priceTier: PriceTier;
  audience: 'families' | 'any';
  /** gate id this section is entered through */
  gate: string;
  /** lower = better (centre, close): the tiebreaker for best-available */
  rank: number;
  /** SVG path in the 1000 x 700 overview */
  path: string;
  label: { x: number; y: number };
  /** size of the section's own seat drawing space */
  view: { w: number; h: number };
  rows: RowDef[];
  /** seat count, or standing capacity for `ga` zones */
  capacity: number;
}

export interface Venue {
  id: string;
  name: L;
  city: City;
  kind: VenueKind;
  address: L;
  viewBox: [number, number];
  /** the pitch / stage / floor shown in the middle of the overview */
  focal: { x: number; y: number; w: number; h: number; label: L; round?: boolean };
  stage?: { x: number; y: number; w: number; h: number; label: L };
  gates: string[];
  sections: Section[];
  /** total seats + standing capacity */
  capacity: number;
}

export interface Seat {
  /** `A-12` */
  id: string;
  /** `orc.A-12` */
  ref: string;
  row: string;
  n: number;
  /** position in the section's seat order (bit index in the sold-seat bitset) */
  idx: number;
  /** centre in the section's drawing space */
  x: number;
  y: number;
  /** wheelchair space */
  acc: boolean;
  /** the seat next to a wheelchair space reserved for a companion */
  companion: boolean;
}

const STEP_X = 16;
const STEP_Y = 18;
const PAD = 12;
const letter = (i: number) => String.fromCharCode(65 + i);
const r1 = (n: number) => Math.round(n * 10) / 10;

const ACC_META = new Map<string, { curve: number; accRows: number[] }>();

interface SeatedSpec {
  id: string;
  name: L;
  tier: number;
  priceTier: PriceTier;
  audience?: 'families' | 'any';
  gate: string;
  rank: number;
  path: string;
  label: { x: number; y: number };
  /** first row letter index and the length of each row */
  firstRow: number;
  lens: number[];
  /** how far the rows bow toward the stage, in px of the section's own space */
  curve?: number;
  /** wheelchair spaces: row indexes whose end seats are wheelchair spaces (with companions) */
  accRows?: number[];
}

function seated(sp: SeatedSpec): Section {
  ACC_META.set(sp.id, { curve: sp.curve ?? 0, accRows: sp.accRows ?? [] });
  const max = Math.max(...sp.lens);
  const curve = sp.curve ?? 0;
  const rows: RowDef[] = sp.lens.map((seats, i) => ({ label: letter(sp.firstRow + i), seats, offset: (max - seats) / 2 }));
  return {
    id: sp.id,
    name: sp.name,
    kind: 'seats',
    tier: sp.tier,
    priceTier: sp.priceTier,
    audience: sp.audience ?? 'any',
    gate: sp.gate,
    rank: sp.rank,
    path: sp.path,
    label: sp.label,
    view: { w: PAD * 2 + max * STEP_X, h: PAD * 2 + curve + rows.length * STEP_Y },
    rows,
    capacity: sp.lens.reduce((a, b) => a + b, 0),
  };
}


function standing(id: string, name: L, priceTier: PriceTier, gate: string, rank: number, capacity: number, path: string, label: { x: number; y: number }, audience: 'families' | 'any' = 'any'): Section {
  return { id, name, kind: 'ga', tier: 1, priceTier, audience, gate, rank, path, label, view: { w: 0, h: 0 }, rows: [], capacity };
}

const poly = (pts: [number, number][]) => `M${pts.map((p) => p.join(' ')).join('L')}Z`;
const centroid = (pts: [number, number][]) => ({ x: Math.round(pts.reduce((a, p) => a + p[0], 0) / pts.length), y: Math.round(pts.reduce((a, p) => a + p[1], 0) / pts.length) });
/** a curved band: top edge bows up by `bulge`, bottom edge follows it */
const band = (x1: number, x2: number, yTop: number, yBot: number, bulge: number, inset = 0) =>
  `M${x1} ${yTop}Q${(x1 + x2) / 2} ${yTop - bulge} ${x2} ${yTop}L${x2 - inset} ${yBot}Q${(x1 + x2) / 2} ${yBot - bulge} ${x1 + inset} ${yBot}Z`;

/* ───────── v1 · Al-Ufuq Stadium: a bowl of 4 stands x 3 rings = 12 sections, ~6,000 seats ───────── */
function stadium(): Venue {
  const L0 = 300, R0 = 700, T0 = 250, B0 = 450;
  const stands = [
    { k: 'n', ar: 'الشمالي', en: 'North', gate: '1' },
    { k: 'e', ar: 'الشرقي', en: 'East', gate: '2' },
    { k: 's', ar: 'الجنوبي', en: 'South', gate: '3' },
    { k: 'w', ar: 'الغربي (العائلات)', en: 'West (Families)', gate: '4' },
  ];
  const rings = [
    { k: 'l', tier: 1, d0: 22, d1: 78, rows: 14, len: 30, ar: 'السفلي', en: 'Lower' },
    { k: 'm', tier: 2, d0: 84, d1: 140, rows: 16, len: 31, ar: 'الأوسط', en: 'Middle' },
    { k: 'u', tier: 3, d0: 146, d1: 202, rows: 18, len: 32, ar: 'العلوي', en: 'Upper' },
  ];
  const priceOf = (stand: string, ring: number): PriceTier => {
    if (ring === 1) return stand === 'n' || stand === 's' ? 1 : 2;
    if (ring === 2) return stand === 'n' || stand === 's' ? 2 : 3;
    return stand === 'n' || stand === 's' ? 3 : 4;
  };
  const sections: Section[] = [];
  for (const st of stands)
    for (const rg of rings) {
      const a = rg.d0, b = rg.d1;
      const pts: [number, number][] =
        st.k === 'n' ? [[L0 - a, T0 - a], [R0 + a, T0 - a], [R0 + b, T0 - b], [L0 - b, T0 - b]]
        : st.k === 's' ? [[L0 - a, B0 + a], [R0 + a, B0 + a], [R0 + b, B0 + b], [L0 - b, B0 + b]]
        : st.k === 'w' ? [[L0 - a, T0 - a], [L0 - a, B0 + a], [L0 - b, B0 + b], [L0 - b, T0 - b]]
        : [[R0 + a, T0 - a], [R0 + a, B0 + a], [R0 + b, B0 + b], [R0 + b, T0 - b]];
      const pt = priceOf(st.k, rg.tier);
      sections.push(
        seated({
          id: st.k + rg.k,
          name: { ar: `المدرج ${st.ar} — ${rg.ar}`, en: `${st.en} Stand — ${rg.en}` },
          tier: rg.tier,
          priceTier: pt,
          audience: st.k === 'w' ? 'families' : 'any',
          gate: st.gate,
          rank: pt * 10 + rg.tier,
          path: poly(pts),
          label: centroid(pts),
          firstRow: 0,
          lens: Array(rg.rows).fill(rg.len),
          curve: 0,
          accRows: rg.tier === 1 ? [0] : [],
        }),
      );
    }
  return {
    id: 'v1',
    name: { ar: 'ستاد الأفق', en: 'Al-Ufuq Stadium' },
    city: 'riyadh',
    kind: 'stadium',
    address: { ar: 'حي الملقا، الرياض', en: 'Al-Malqa district, Riyadh' },
    viewBox: [1000, 700],
    focal: { x: L0, y: T0, w: R0 - L0, h: B0 - T0, label: { ar: 'أرضية الملعب', en: 'Pitch' } },
    gates: ['1', '2', '3', '4'],
    sections,
    capacity: sections.reduce((a, s) => a + s.capacity, 0),
  };
}

/* ───────── v2 · Al-Waha Theatre: orchestra (3 blocks), mezzanine, balcony; rows A–R, ~900 seats ───────── */
function theatre(): Venue {
  const sections: Section[] = [
    seated({
      id: 'orc',
      name: { ar: 'الصالة — الوسط', en: 'Orchestra — Centre' },
      tier: 1, priceTier: 1, gate: 'A', rank: 10,
      path: poly([[350, 150], [650, 150], [680, 360], [320, 360]]),
      label: { x: 500, y: 255 },
      firstRow: 0,
      lens: Array.from({ length: 10 }, (_, i) => 20 + 2 * i),
      curve: 12,
      accRows: [0, 9],
    }),
    seated({
      id: 'orl',
      name: { ar: 'الصالة — الجانب الأيمن', en: 'Orchestra — Left' },
      tier: 1, priceTier: 3, gate: 'A', rank: 30,
      path: poly([[160, 160], [335, 150], [305, 360], [130, 360]]),
      label: { x: 232, y: 258 },
      firstRow: 0,
      lens: Array(10).fill(12),
      curve: 8,
    }),
    seated({
      id: 'orr',
      name: { ar: 'الصالة — الجانب الأيسر', en: 'Orchestra — Right' },
      tier: 1, priceTier: 3, gate: 'A', rank: 31,
      path: poly([[665, 150], [840, 160], [870, 360], [695, 360]]),
      label: { x: 768, y: 258 },
      firstRow: 0,
      lens: Array(10).fill(12),
      curve: 8,
    }),
    seated({
      id: 'mez',
      name: { ar: 'الميزانين', en: 'Mezzanine' },
      tier: 2, priceTier: 2, gate: 'B', rank: 20,
      path: band(130, 870, 405, 495, 28, 14),
      label: { x: 500, y: 445 },
      firstRow: 10,
      lens: Array(4).fill(44),
      curve: 10,
      accRows: [0],
    }),
    seated({
      id: 'bal',
      name: { ar: 'الشرفة', en: 'Balcony' },
      tier: 3, priceTier: 4, gate: 'C', rank: 40,
      path: band(100, 900, 525, 625, 30, 16),
      label: { x: 500, y: 575 },
      firstRow: 14,
      lens: Array(4).fill(48),
      curve: 10,
    }),
  ];
  return {
    id: 'v2',
    name: { ar: 'مسرح الواحة', en: 'Al-Waha Theatre' },
    city: 'jeddah',
    kind: 'theatre',
    address: { ar: 'كورنيش جدة، جدة', en: 'Jeddah Corniche, Jeddah' },
    viewBox: [1000, 700],
    focal: { x: 300, y: 40, w: 400, h: 70, label: { ar: 'المسرح', en: 'Stage' } },
    gates: ['A', 'B', 'C'],
    sections,
    capacity: sections.reduce((a, s) => a + s.capacity, 0),
  };
}

/* ───────── v3 · Al-Rimal Arena: standing floor + 10 side sections (~2,500 seats) ───────── */
function arena(): Venue {
  const sections: Section[] = [
    standing('floor', { ar: 'الأرضية (وقوف)', en: 'Floor (standing)' }, 1, '4', 5, 1500, poly([[330, 230], [670, 230], [670, 470], [330, 470]]), { x: 535, y: 350 }),
  ];
  const side = (id: string, ar: string, en: string, pts: [number, number][], pt: PriceTier, gate: string, rank: number, accRows: number[]) =>
    sections.push(
      seated({ id, name: { ar, en }, tier: 1, priceTier: pt, gate, rank, path: poly(pts), label: centroid(pts), firstRow: 0, lens: Array(10).fill(25), curve: 0, accRows }),
    );
  for (let i = 0; i < 4; i++) {
    const x = 230 + i * 135;
    const mid = i === 1 || i === 2;
    side(`n${i + 1}`, `الشمال ${i + 1}`, `North ${i + 1}`, [[x, 110], [x + 131, 110], [x + 131, 210], [x, 210]], mid ? 2 : 3, '1', mid ? 20 : 30, mid ? [0] : []);
    side(`s${i + 1}`, `الجنوب ${i + 1}`, `South ${i + 1}`, [[x, 490], [x + 131, 490], [x + 131, 590], [x, 590]], mid ? 2 : 3, '2', mid ? 21 : 31, mid ? [0] : []);
  }
  side('w1', 'الغرب', 'West end', [[100, 230], [310, 230], [310, 470], [100, 470]], 4, '3', 40, []);
  side('e1', 'الشرق', 'East end', [[690, 230], [900, 230], [900, 470], [690, 470]], 4, '3', 41, []);
  return {
    id: 'v3',
    name: { ar: 'قاعة الرمال', en: 'Al-Rimal Arena' },
    city: 'dammam',
    kind: 'arena',
    address: { ar: 'واجهة الدمام، الدمام', en: 'Dammam Waterfront, Dammam' },
    viewBox: [1000, 700],
    focal: { x: 330, y: 230, w: 340, h: 240, label: { ar: 'الأرضية', en: 'Floor' } },
    stage: { x: 330, y: 300, w: 60, h: 100, label: { ar: 'المنصة', en: 'Stage' } },
    gates: ['1', '2', '3', '4'],
    sections,
    capacity: sections.reduce((a, s) => a + s.capacity, 0),
  };
}

/* ───────── v4 · Al-Nakheel Grounds: open-air festival, standing zones only ───────── */
function festival(): Venue {
  const sections: Section[] = [
    standing('vip', { ar: 'منطقة VIP', en: 'VIP lounge' }, 1, '3', 10, 800, poly([[90, 150], [290, 150], [290, 340], [90, 340]]), { x: 190, y: 245 }),
    standing('fan', { ar: 'الحلبة الأمامية', en: 'Front pit' }, 2, '2', 20, 1500, poly([[310, 140], [690, 140], [720, 270], [280, 270]]), { x: 500, y: 205 }),
    standing('ga1', { ar: 'الدخول العام', en: 'General admission' }, 3, '1', 30, 8000, poly([[280, 290], [720, 290], [760, 610], [240, 610]]), { x: 500, y: 450 }),
    standing('fam', { ar: 'منطقة العائلات', en: 'Family area' }, 3, '4', 31, 1500, poly([[740, 150], [910, 150], [910, 440], [780, 440]]), { x: 835, y: 295 }, 'families'),
  ];
  return {
    id: 'v4',
    name: { ar: 'ساحة النخيل', en: 'Al-Nakheel Grounds' },
    city: 'alula',
    kind: 'open_air',
    address: { ar: 'وادي العلا، العلا', en: 'Al-Ula Valley, Al-Ula' },
    viewBox: [1000, 700],
    focal: { x: 300, y: 40, w: 400, h: 70, label: { ar: 'المسرح الرئيسي', en: 'Main stage' } },
    gates: ['1', '2', '3', '4'],
    sections,
    capacity: sections.reduce((a, s) => a + s.capacity, 0),
  };
}

const builders: Record<string, () => Venue> = { v1: stadium, v2: theatre, v3: arena, v4: festival };
const venueCache = new Map<string, Venue>();

export const VENUE_IDS = ['v1', 'v2', 'v3', 'v4'] as const;

/** a venue (built once, then cached); `undefined` for an unknown id */
export function getVenue(id: string): Venue | undefined {
  let v = venueCache.get(id);
  if (!v && builders[id]) {
    v = builders[id]();
    venueCache.set(id, v);
  }
  return v;
}
export const allVenues = () => VENUE_IDS.map((id) => getVenue(id)!);
export const sectionOf = (venue: Venue, id: string) => venue.sections.find((s) => s.id === id);

/* ───────── seats ───────── */

const startsCache = new WeakMap<Section, number[]>();
/** index of the first seat of each row */
export function rowStarts(sec: Section): number[] {
  let st = startsCache.get(sec);
  if (!st) {
    st = [];
    let acc = 0;
    for (const r of sec.rows) {
      st.push(acc);
      acc += r.seats;
    }
    startsCache.set(sec, st);
  }
  return st;
}

export const seatRef = (sectionId: string, row: string, n: number) => `${sectionId}.${row}-${n}`;

export interface ParsedRef {
  sectionId: string;
  row: string;
  n: number;
}
export function parseRef(ref: string): ParsedRef | null {
  const m = /^([a-z0-9]+)\.([A-Z]+)-(\d{1,3})$/.exec(ref);
  return m ? { sectionId: m[1], row: m[2], n: Number(m[3]) } : null;
}

/** resolves a ref against a venue; null when the section, row or number does not exist */
export function locateSeat(venue: Venue, ref: string): { section: Section; rowIndex: number; idx: number; n: number; row: string } | null {
  const p = parseRef(ref);
  if (!p) return null;
  const section = sectionOf(venue, p.sectionId);
  if (!section || section.kind !== 'seats') return null;
  const rowIndex = section.rows.findIndex((r) => r.label === p.row);
  if (rowIndex < 0 || p.n < 1 || p.n > section.rows[rowIndex].seats) return null;
  return { section, rowIndex, idx: rowStarts(section)[rowIndex] + p.n - 1, n: p.n, row: p.row };
}

/** is this seat a wheelchair space, or the companion seat reserved beside one? (end seats of the flagged rows) */
function flags(sectionId: string, rowIndex: number, n: number, len: number) {
  const meta = ACC_META.get(sectionId);
  if (!meta || !meta.accRows.includes(rowIndex)) return { acc: false, companion: false };
  return { acc: n === 1 || n === len, companion: n === 2 || n === len - 1 };
}

const seatCache = new Map<string, Seat[]>();
/** every seat of a section with its drawing position (memoised; call only when a section is opened) */
export function seatsOf(venue: Venue, sectionId: string): Seat[] {
  const key = `${venue.id}.${sectionId}`;
  const hit = seatCache.get(key);
  if (hit) return hit;
  const sec = sectionOf(venue, sectionId);
  if (!sec || sec.kind !== 'seats') return [];
  const curve = ACC_META.get(sec.id)?.curve ?? 0;
  const out: Seat[] = [];
  let idx = 0;
  sec.rows.forEach((row, ri) => {
    for (let i = 0; i < row.seats; i++) {
      const t = row.seats > 1 ? (i - (row.seats - 1) / 2) / (row.seats / 2) : 0;
      const f = flags(sec.id, ri, i + 1, row.seats);
      out.push({
        id: `${row.label}-${i + 1}`,
        ref: seatRef(sec.id, row.label, i + 1),
        row: row.label,
        n: i + 1,
        idx: idx++,
        x: r1(PAD + (row.offset + i + 0.5) * STEP_X),
        y: r1(PAD + curve + (ri + 0.5) * STEP_Y - curve * t * t),
        acc: f.acc,
        companion: f.companion,
      });
    }
  });
  seatCache.set(key, out);
  return out;
}

/** seat lookup by index without expanding the whole section: flags only */
export function seatFlags(venue: Venue, sectionId: string, rowIndex: number, n: number) {
  const sec = sectionOf(venue, sectionId)!;
  return flags(sectionId, rowIndex, n, sec.rows[rowIndex].seats);
}

export const SEAT_STEP = { x: STEP_X, y: STEP_Y };
