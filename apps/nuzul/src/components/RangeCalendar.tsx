import { amount } from '@pf/core/format';
import { useI18n } from '@pf/core/react/i18n';
import { useMemo, useRef, useState, type KeyboardEvent } from 'react';
import { addDays, iso, isWeekendNight, nightsOf, parse, today } from '../api/stay';
import type { CalendarDay } from '../api/types';
import { Icon } from './Icon';
import s from './calendar.module.css';

/**
 * Two-month stay picker. Tap check-in, then check-out; nights in between must all be free.
 * A booked day can still be a check-out day (the previous guest leaves at noon).
 * Optional `days` adds nightly prices, weekend tint and availability. Arrow keys move
 * between days (roving focus), Enter/Space picks. Hijri months are shown under each title.
 */
const locale = (lang: 'ar' | 'en') => (lang === 'ar' ? 'ar-SA-u-ca-gregory-nu-latn' : 'en-GB');
const hijriLocale = (lang: 'ar' | 'en') => (lang === 'ar' ? 'ar-SA-u-ca-islamic-umalqura-nu-latn' : 'en-u-ca-islamic-umalqura');

export function monthStart(d: string) {
  return d.slice(0, 7) + '-01';
}
export function addMonths(m: string, n: number) {
  const d = parse(m);
  d.setDate(1);
  d.setMonth(d.getMonth() + n);
  return iso(d);
}
export function monthEnd(m: string) {
  return addDays(addMonths(m, 1), -1);
}

/** nightly price under the day number, in full (nearby nights differ by tens of riyals; 1.2k hides that) */
const short = (n: number, lang: 'ar' | 'en') => amount(n, lang);

interface Props {
  checkIn: string | null;
  checkOut: string | null;
  onChange: (checkIn: string | null, checkOut: string | null) => void;
  days?: Map<string, CalendarDay>;
  minNights?: number;
  month: string;
  onMonth: (m: string) => void;
  /** host mode: any range, including booked days, used for bulk edits */
  free?: boolean;
  label: string;
}

export function RangeCalendar({ checkIn, checkOut, onChange, days, minNights = 1, month, onMonth, free = false, label }: Props) {
  const { t, lang } = useI18n();
  const [hover, setHover] = useState<string | null>(null);
  const [focus, setFocus] = useState<string>(checkIn ?? today());
  const grid = useRef<HTMLDivElement>(null);
  const t0 = today();
  const minMonth = monthStart(t0);

  const nightOk = (d: string) => free || (d >= t0 && (days ? days.get(d)?.available !== false : true));
  const rangeOk = (a: string, b: string) => free || nightsOf(a, b).every(nightOk);

  const pick = (d: string) => {
    // past nights can't be booked or edited
    if (d < t0) return;
    if (!checkIn || checkOut || d <= checkIn) {
      if (nightOk(d)) onChange(d, null);
      return;
    }
    const n = nightsOf(checkIn, d).length;
    if (rangeOk(checkIn, d) && n >= minNights) onChange(checkIn, d);
    else if (nightOk(d)) onChange(d, null);
  };

  const months = [month, addMonths(month, 1)];
  const weekdays = useMemo(() => {
    const base = parse('2026-11-15'); // a Sunday
    return Array.from({ length: 7 }, (_, i) => new Date(base.getTime() + i * 864e5).toLocaleDateString(locale(lang), { weekday: 'narrow' }));
  }, [lang]);

  const onKey = (e: KeyboardEvent) => {
    const rtl = lang === 'ar';
    const map: Record<string, number> = { ArrowLeft: rtl ? 1 : -1, ArrowRight: rtl ? -1 : 1, ArrowUp: -7, ArrowDown: 7 };
    if (map[e.key] === undefined) return;
    e.preventDefault();
    const next = addDays(focus, map[e.key]);
    if (next < t0) return;
    setFocus(next);
    if (next >= addMonths(month, 2)) onMonth(addMonths(month, 1));
    if (next < month) onMonth(addMonths(month, -1));
    requestAnimationFrame(() => grid.current?.querySelector<HTMLButtonElement>(`[data-date="${next}"]`)?.focus());
  };

  const previewEnd = checkIn && !checkOut && hover && hover > checkIn && rangeOk(checkIn, hover) ? hover : null;

  return (
    <div className={s.cal} role="group" aria-label={label} ref={grid} onKeyDown={onKey}>
      <div className={s.nav}>
        <button type="button" onClick={() => onMonth(addMonths(month, -1))} disabled={month <= minMonth} aria-label={t('cal.prev')}>
          <Icon name="chevron-start" size={18} />
        </button>
        <button type="button" onClick={() => onMonth(addMonths(month, 1))} aria-label={t('cal.next')}>
          <Icon name="chevron-end" size={18} />
        </button>
      </div>
      <div className={s.months}>
        {months.map((m, mi) => {
          const first = parse(m);
          const lead = first.getDay();
          const count = parse(monthEnd(m)).getDate();
          const h1 = new Date(first).toLocaleDateString(hijriLocale(lang), { month: 'long' });
          const h2 = parse(monthEnd(m)).toLocaleDateString(hijriLocale(lang), { month: 'long', year: 'numeric' });
          return (
            <div key={m} className={s.month} data-second={mi === 1 || undefined}>
              <h3>
                {first.toLocaleDateString(locale(lang), { month: 'long', year: 'numeric' })}
                <small>{h1 === h2.split(' ')[0] ? h2 : `${h1} – ${h2}`}</small>
              </h3>
              <div className={s.grid} role="grid">
                {weekdays.map((w, i) => (
                  <span key={i} className={s.wd} aria-hidden="true">
                    {w}
                  </span>
                ))}
                {Array.from({ length: lead }, (_, i) => (
                  <span key={'e' + i} />
                ))}
                {Array.from({ length: count }, (_, i) => {
                  const d = `${m.slice(0, 8)}${String(i + 1).padStart(2, '0')}`;
                  const info = days?.get(d);
                  const past = d < t0;
                  const isIn = d === checkIn;
                  const isOut = d === checkOut;
                  const end = checkOut ?? previewEnd;
                  const inRange = !!checkIn && !!end && d > checkIn && d < end;
                  // a booked night can still be someone's check-out morning
                  const canOut = !!checkIn && !checkOut && d > checkIn && rangeOk(checkIn, d);
                  const disabled = past || (!free && !nightOk(d) && !canOut);
                  const weekend = info?.weekend ?? isWeekendNight(d);
                  return (
                    <button
                      key={d}
                      type="button"
                      data-date={d}
                      tabIndex={d === focus ? 0 : -1}
                      className={s.day}
                      data-in={isIn || undefined}
                      data-out={isOut || undefined}
                      data-range={inRange || undefined}
                      data-preview={(!checkOut && inRange) || undefined}
                      data-weekend={weekend || undefined}
                      data-taken={(info && !info.available && !past) || undefined}
                      data-reason={info?.reason}
                      data-custom={info?.custom || undefined}
                      data-today={d === t0 || undefined}
                      disabled={disabled}
                      aria-pressed={isIn || isOut || inRange}
                      aria-label={`${parse(d).toLocaleDateString(locale(lang), { weekday: 'long', day: 'numeric', month: 'long' })}${info ? ` — ${info.available ? `${info.price} ${t('common.sar')}` : t(`cal.${info.reason ?? 'booked'}`)}` : ''}`}
                      onClick={() => {
                        setFocus(d);
                        pick(d);
                      }}
                      onPointerEnter={() => setHover(d)}
                      onPointerLeave={() => setHover(null)}
                    >
                      <b className="num">{i + 1}</b>
                      {info && !past && <small className="num">{info.available || free ? short(info.price, lang) : '—'}</small>}
                    </button>
                  );
                })}
              </div>
            </div>
          );
        })}
      </div>
      {days && (
        <p className={s.legend}>
          <span>
            <i data-k="weekend" /> {t('cal.weekend')}
          </span>
          <span>
            <i data-k="taken" /> {t('cal.booked')}
          </span>
          {minNights > 1 && <span>{t('cal.minNights', { n: minNights })}</span>}
        </p>
      )}
    </div>
  );
}
