import { sar } from '@pf/core/format';
import type { Availability, EventDetail, Group } from '../api/types';
import type { Venue } from '../api/venues';
import type { T } from '../lib/fmt';
import type { OverviewItem } from './VenueOverview';

type L = (v: { ar: string; en: string }) => string;

/** The overview model for a buyer: colour by price tier, strength by free seats, family sections gated by the group. */
export function buyerItems(ev: EventDetail, venue: Venue, av: Availability | undefined, group: Group | null, t: T, l: L, lang: 'ar' | 'en'): Record<string, OverviewItem> {
  const out: Record<string, OverviewItem> = {};
  for (const sec of venue.sections) {
    const tier = ev.tiers.find((x) => x.sections.includes(sec.id));
    const name = l(sec.name);
    if (!tier) {
      out[sec.id] = { tier: sec.priceTier, heat: 0, lines: [name], aria: `${name}، ${t('map.notOnSale')}`, disabled: t('map.notOnSale'), badge: undefined };
      continue;
    }
    const a = av?.sections.find((x) => x.id === sec.id);
    const free = a?.free ?? sec.capacity;
    const heat = sec.capacity ? free / sec.capacity : 0;
    const soldOut = !!av && free === 0;
    const famBlocked = sec.audience === 'families' && group !== 'families';
    const disabled = famBlocked ? t('map.familyOnly') : soldOut ? t('map.soldOutShort') : undefined;
    const price = sar(tier.price, lang);
    const unit = t(sec.kind === 'ga' ? 'unit.places' : 'unit.seats', { n: free });
    out[sec.id] = {
      tier: tier.n,
      heat,
      soldOut,
      badge: av ? (soldOut ? t('map.soldOutShort') : String(free)) : undefined,
      lines: [name, `${t('map.tierN', { n: tier.n })} · ${l(tier.name)}`, `${t('map.from')} ${price}`, av ? unit : ''].filter(Boolean),
      aria: `${name}، ${t('map.tierN', { n: tier.n })}، ${price}${av ? `، ${unit}` : ''}${disabled ? `، ${disabled}` : sec.audience === 'families' ? `، ${t('map.familyTag')}` : ''}`,
      disabled,
    };
  }
  return out;
}
