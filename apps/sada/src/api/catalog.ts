import type { Category, EventStatus, GaPick, HoldLine, L, PriceTier, Tier } from './types';
import { round2 } from './util';
import { getVenue, locateSeat, type Section, type Venue, type VenueKind } from './venues';

/** The stored shape of an event (the wire shape is EventSummary / EventDetail, see the server). */
export interface EventRecord {
  id: string;
  slug: string;
  title: L;
  category: Category;
  venueId: string;
  organizerId: string;
  startsAt: string;
  doorsAt: string;
  durationMin: number;
  performers: L[];
  description: L;
  ageRule: 'all' | '12+' | '18+';
  languages: ('ar' | 'en')[];
  palette: [string, string];
  /** the stored status; the effective one is derived (see the server's `statusOf`) */
  status: EventStatus;
  onSaleAt: string;
  hot: boolean;
  maxPerOrder: number;
  /** SAR (VAT included) per price class: index 0 = class 1; 0 = that class is not sold */
  prices: [number, number, number, number];
  serviceFeePct: number;
  /** tickets sold before today, per day for the last 14 days, oldest first (organizer chart baseline) */
  presoldByDay: number[];
}

const TIER_NAMES: Record<VenueKind, [L, L, L, L]> = {
  stadium: [
    { ar: 'الفئة الذهبية', en: 'Gold' },
    { ar: 'الفئة الفضية', en: 'Silver' },
    { ar: 'الفئة القياسية', en: 'Standard' },
    { ar: 'الفئة الاقتصادية', en: 'Economy' },
  ],
  theatre: [
    { ar: 'الصالة المميّزة', en: 'Premium orchestra' },
    { ar: 'الميزانين', en: 'Mezzanine' },
    { ar: 'الصالة الجانبية', en: 'Side orchestra' },
    { ar: 'الشرفة', en: 'Balcony' },
  ],
  arena: [
    { ar: 'الأرضية (وقوف)', en: 'Floor (standing)' },
    { ar: 'المدرجات المميّزة', en: 'Premium stands' },
    { ar: 'المدرجات', en: 'Stands' },
    { ar: 'المدرجات الجانبية', en: 'End stands' },
  ],
  open_air: [
    { ar: 'VIP', en: 'VIP' },
    { ar: 'الحلبة الأمامية', en: 'Front pit' },
    { ar: 'الدخول العام', en: 'General admission' },
    { ar: 'الدخول العام', en: 'General admission' },
  ],
};

export const tierId = (n: number) => `t${n}`;
export const tierNum = (id: string) => Number(id.slice(1)) as PriceTier;

/** the price classes an event sells at a venue: only classes that have sections and a price */
export function eventTiers(ev: EventRecord, venue: Venue): Omit<Tier, 'free'>[] {
  const out: Omit<Tier, 'free'>[] = [];
  for (const n of [1, 2, 3, 4] as PriceTier[]) {
    const sections = venue.sections.filter((s) => s.priceTier === n);
    if (!sections.length || !ev.prices[n - 1]) continue;
    out.push({
      id: tierId(n),
      n,
      name: TIER_NAMES[venue.kind][n - 1],
      price: ev.prices[n - 1],
      sections: sections.map((s) => s.id),
      capacity: sections.reduce((a, s) => a + s.capacity, 0),
    });
  }
  return out;
}

export const priceOf = (ev: Pick<EventRecord, 'prices'>, section: Section) => ev.prices[section.priceTier - 1];
export const tierNameOf = (venue: Venue, n: number) => TIER_NAMES[venue.kind][n - 1];
export const venueOf = (ev: Pick<EventRecord, 'venueId'>) => getVenue(ev.venueId)!;

/** the order/quote lines (one per price class) for a set of seats or a standing-zone pick */
export function holdLines(ev: Pick<EventRecord, 'venueId' | 'prices'>, seats: string[], ga: GaPick | null): HoldLine[] {
  const venue = venueOf(ev);
  const counts = new Map<number, number>();
  for (const ref of seats) {
    const loc = locateSeat(venue, ref);
    if (loc) counts.set(loc.section.priceTier, (counts.get(loc.section.priceTier) ?? 0) + 1);
  }
  if (ga) {
    const sec = venue.sections.find((s) => s.id === ga.sectionId);
    if (sec) counts.set(sec.priceTier, (counts.get(sec.priceTier) ?? 0) + ga.qty);
  }
  return [...counts.entries()]
    .sort((a, b) => a[0] - b[0])
    .map(([n, count]) => ({ tierId: tierId(n), tierName: tierNameOf(venue, n), count, unit: ev.prices[n - 1], amount: round2(count * ev.prices[n - 1]) }));
}
