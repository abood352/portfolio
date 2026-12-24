import { date, sar, type Lang } from '@pf/core/format';
import type { Booking } from '../api/types';

type T = (key: string, vars?: Record<string, string | number>) => string;

/** Plain-text booking summary for pasting into a chat. The door code is included only once it is visible. */
export function bookingText(b: Booking, t: T, l: (v: Booking['unit']['title']) => string, lang: Lang) {
  const day = (d: string) => date(d + 'T12:00:00', lang, { weekday: 'long', day: 'numeric', month: 'long' });
  const codeVisible = b.status === 'confirmed' && !!b.accessCode && Date.now() >= new Date(b.accessFrom).getTime();
  return [
    `${l(b.unit.title)}، ${l(b.unit.area)}`,
    `${t('trip.checkIn')}: ${day(b.checkIn)} ${t('trip.from', { time: b.unit.checkInTime })}`,
    `${t('trip.checkOut')}: ${day(b.checkOut)} ${t('trip.until', { time: b.unit.checkOutTime })}`,
    `${t('price.total')}: ${sar(b.quote.total, lang)}`,
    b.paid ? `${t('ext.paid')}: ${sar(b.paid, lang)}` : '',
    `${t('share.deposit')}: ${sar(b.quote.deposit, lang)}`,
    `${t('share.code')}: ${b.code}`,
    codeVisible ? `${t('trip.code')}: ${b.accessCode}` : '',
  ]
    .filter(Boolean)
    .join('\n');
}
