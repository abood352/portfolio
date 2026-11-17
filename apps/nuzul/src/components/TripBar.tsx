import { useI18n } from '@pf/core/react/i18n';
import { navigate } from '@pf/core/react/router';
import { useState, type FormEvent } from 'react';
import { diffDays, parse, today } from '../api/stay';
import { thisWeekend, trip } from '../state/trip';
import { Icon } from './Icon';
import { monthStart, RangeCalendar } from './RangeCalendar';
import { Button, Dialog } from './ui';
import s from './tripbar.module.css';

export const DEST_IDS = ['riyadh', 'jeddah', 'alula', 'abha', 'khobar'] as const;

export function shortDate(d: string, lang: 'ar' | 'en') {
  return parse(d).toLocaleDateString(lang === 'ar' ? 'ar-SA-u-ca-gregory-nu-latn' : 'en-GB', { weekday: 'short', day: 'numeric', month: 'short' });
}

export function DatesLabel({ checkIn, checkOut }: { checkIn: string | null; checkOut: string | null }) {
  const { t, lang } = useI18n();
  if (!checkIn) return <>{t('trip.anyDates')}</>;
  return (
    <>
      {shortDate(checkIn, lang)} {lang === 'ar' ? '←' : '→'} {checkOut ? shortDate(checkOut, lang) : '…'}
      {checkOut && <small className="num"> · {t('trip.nights', { n: diffDays(checkIn, checkOut) })}</small>}
    </>
  );
}

export function GuestStepper({ value, onChange, max = 60 }: { value: number; onChange: (n: number) => void; max?: number }) {
  const { t } = useI18n();
  return (
    <div className={s.stepper} role="group" aria-label={t('trip.guests')}>
      <button type="button" onClick={() => onChange(Math.max(1, value - 1))} disabled={value <= 1} aria-label={t('trip.fewer')}>
        <Icon name="minus" size={14} />
      </button>
      <output className="num" aria-live="polite">
        {value}
      </output>
      <button type="button" onClick={() => onChange(Math.min(max, value + 1))} disabled={value >= max} aria-label={t('trip.more')}>
        <Icon name="plus" size={14} />
      </button>
    </div>
  );
}

/**
 * Where · when · how many. The dates dialog is the same stay picker used on each place's page;
 * the chosen trip is remembered and carried into the results URL.
 */
export function TripBar({ city: initialCity = '', compact = false, onSearch }: { city?: string; compact?: boolean; onSearch?: (q: { city: string; checkIn: string | null; checkOut: string | null; guests: number }) => void }) {
  const { t } = useI18n();
  const saved = trip.get();
  const valid = trip.valid();
  const [city, setCity] = useState(initialCity);
  const [checkIn, setIn] = useState<string | null>(valid?.checkIn ?? null);
  const [checkOut, setOut] = useState<string | null>(valid?.checkOut ?? null);
  const [guests, setGuests] = useState(saved.guests);
  const [open, setOpen] = useState(false);
  const [month, setMonth] = useState(monthStart(checkIn ?? today()));

  const submit = (e?: FormEvent) => {
    e?.preventDefault();
    trip.set({ checkIn, checkOut: checkIn ? checkOut : null, guests });
    if (onSearch) return onSearch({ city, checkIn, checkOut, guests });
    const q = new URLSearchParams();
    if (city) q.set('city', city);
    if (checkIn && checkOut) {
      q.set('checkIn', checkIn);
      q.set('checkOut', checkOut);
    }
    q.set('guests', String(guests));
    navigate('/search?' + q.toString());
  };

  return (
    <form className={s.bar} data-compact={compact || undefined} onSubmit={submit} role="search">
      <label className={s.field}>
        <span>
          <Icon name="pin" size={14} /> {t('trip.where')}
        </span>
        <select value={city} onChange={(e) => setCity(e.target.value)}>
          <option value="">{t('trip.anywhere')}</option>
          {DEST_IDS.map((c) => (
            <option key={c} value={c}>
              {t(`city.${c}`)}
            </option>
          ))}
        </select>
      </label>
      <button type="button" className={s.field} onClick={() => setOpen(true)} aria-haspopup="dialog">
        <span>
          <Icon name="calendar" size={14} /> {t('trip.when')}
        </span>
        <b>
          <DatesLabel checkIn={checkIn} checkOut={checkOut} />
        </b>
      </button>
      <div className={s.field}>
        <span>
          <Icon name="users" size={14} /> {t('trip.guests')}
        </span>
        <GuestStepper value={guests} onChange={setGuests} />
      </div>
      <button type="submit" className={s.go}>
        <Icon name="search" size={20} /> <span>{t('trip.search')}</span>
      </button>

      <Dialog open={open} onClose={() => setOpen(false)} title={t('trip.when')} wide>
        <div className={s.quick}>
          <button
            type="button"
            onClick={() => {
              const w = thisWeekend();
              setIn(w.checkIn);
              setOut(w.checkOut);
              setMonth(monthStart(w.checkIn));
            }}
          >
            <Icon name="moonStar" size={16} /> {t('trip.thisWeekend')}
          </button>
          <button
            type="button"
            onClick={() => {
              setIn(null);
              setOut(null);
            }}
          >
            {t('trip.anyDates')}
          </button>
        </div>
        <RangeCalendar
          checkIn={checkIn}
          checkOut={checkOut}
          onChange={(a, b) => {
            setIn(a);
            setOut(b);
          }}
          month={month}
          onMonth={setMonth}
          label={t('trip.when')}
        />
        <div className={s.dialogFoot}>
          <p>
            <DatesLabel checkIn={checkIn} checkOut={checkOut} />
          </p>
          <Button type="button" onClick={() => setOpen(false)} disabled={!!checkIn && !checkOut}>
            {t('common.done')}
          </Button>
        </div>
      </Dialog>
    </form>
  );
}
