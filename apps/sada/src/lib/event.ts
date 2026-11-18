import type { Category, EventStatus, EventSummary } from '../api/types';
import type { IconName } from '../components/Icon';
import { eventEnded } from './fmt';

export const CATEGORIES: Category[] = ['concert', 'football', 'comedy', 'theatre', 'family', 'esports', 'festival', 'heritage'];
export const CITIES = ['riyadh', 'jeddah', 'dammam', 'alula'] as const;

export const CAT_ICON: Record<Category, IconName> = {
  concert: 'sparkle',
  football: 'ball',
  comedy: 'chat',
  theatre: 'star',
  family: 'child',
  esports: 'tv',
  festival: 'tent',
  heritage: 'moonStar',
};

export type RibbonKind = 'ended' | 'cancelled' | 'sold_out' | 'coming_soon' | 'paused' | 'fast';
export interface Ribbon {
  kind: RibbonKind;
  tone: 'danger' | 'warn' | 'neutral' | 'accent';
  icon: IconName;
}

/** The label shown on a card: a status first, then "selling fast" for on-sale events more than 85% sold. */
export function ribbonOf(e: Pick<EventSummary, 'status' | 'freeShare' | 'startsAt' | 'durationMin' | 'ended'>, nowMs: number): Ribbon | null {
  if (e.status === 'cancelled') return { kind: 'cancelled', tone: 'danger', icon: 'x' };
  if (e.ended || eventEnded(e, nowMs)) return { kind: 'ended', tone: 'neutral', icon: 'clock' };
  if (e.status === 'sold_out') return { kind: 'sold_out', tone: 'danger', icon: 'lock' };
  if (e.status === 'coming_soon') return { kind: 'coming_soon', tone: 'accent', icon: 'bell' };
  if (e.status === 'paused') return { kind: 'paused', tone: 'warn', icon: 'pause' };
  if (e.freeShare < 0.15) return { kind: 'fast', tone: 'warn', icon: 'fire' };
  return null;
}

export const isOpen = (status: EventStatus) => status === 'on_sale';
