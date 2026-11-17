import { hijri } from '@pf/core/format';
import { useI18n } from '@pf/core/react/i18n';
import { invalidate, useQuery } from '@pf/core/react/query';
import { navigate } from '@pf/core/react/router';
import { toast } from '@pf/core/react/toast';
import { useMemo, useState } from 'react';
import { api } from '../api/services';
import type { Listing } from '../api/types';
import { Button, Dialog, Skeleton } from './ui';
import s from './book.module.css';

/** Riyadh-local YYYY-MM-DD for the next `n` days. */
export function nextDays(n: number) {
  const out: string[] = [];
  const now = new Date();
  for (let i = 0; i < n; i++) {
    const d = new Date(now.getFullYear(), now.getMonth(), now.getDate() + i);
    out.push(`${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`);
  }
  return out;
}

/** "17:30" → "5:30 م" / "5:30 PM" */
export function slotLabel(slot: string, lang: 'ar' | 'en') {
  const [h, m] = slot.split(':').map(Number);
  const hh = ((h + 11) % 12) + 1;
  return `${hh}:${String(m).padStart(2, '0')} ${h >= 12 ? (lang === 'ar' ? 'م' : 'PM') : lang === 'ar' ? 'ص' : 'AM'}`;
}

export function DayPicker({ days, value, onChange }: { days: string[]; value: string; onChange: (d: string) => void }) {
  const { lang } = useI18n();
  const loc = lang === 'ar' ? 'ar-SA-u-ca-gregory-nu-latn' : 'en-GB';
  return (
    <div className={s.days} role="radiogroup">
      {days.map((d) => {
        const dt = new Date(d + 'T12:00:00');
        return (
          <button key={d} type="button" role="radio" aria-checked={value === d} onClick={() => onChange(d)} data-fri={dt.getDay() === 5 || undefined}>
            <small>{dt.toLocaleDateString(loc, { weekday: 'short' })}</small>
            <b className="num">{dt.getDate()}</b>
            <small>{dt.toLocaleDateString(loc, { month: 'short' })}</small>
          </button>
        );
      })}
    </div>
  );
}

export function SlotPicker({ listingId, date, value, onChange }: { listingId: string; date: string; value: string | null; onChange: (s: string) => void }) {
  const { t, lang } = useI18n();
  const slots = useQuery(`slots:${listingId}:${date}`, () => api.market.slots(listingId, date), { staleMs: 0 });
  if (!slots.data) return <div className={s.slots}>{Array.from({ length: 8 }, (_, i) => <Skeleton key={i} h={40} r={10} />)}</div>;
  if (!slots.data.some((x) => x.available)) return <p className={s.none}>{t('book.none')}</p>;
  return (
    <div className={s.slots} role="radiogroup" aria-label={t('book.time')}>
      {slots.data.map((x) => (
        <button key={x.slot} type="button" role="radio" aria-checked={value === x.slot} disabled={!x.available} onClick={() => onChange(x.slot)} className="num">
          {slotLabel(x.slot, lang)}
        </button>
      ))}
    </div>
  );
}

export function BookViewing({ listing, open, onClose }: { listing: Listing; open: boolean; onClose: () => void }) {
  const { t, l, lang } = useI18n();
  const days = useMemo(() => nextDays(10), []);
  const [date, setDate] = useState(days[1]);
  const [slot, setSlot] = useState<string | null>(null);
  const [note, setNote] = useState('');
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string>();
  const isFriday = new Date(date + 'T12:00:00').getDay() === 5;

  return (
    <Dialog open={open} onClose={onClose} title={t('book.title')}>
      <form
        className={s.form}
        onSubmit={async (e) => {
          e.preventDefault();
          if (!slot) return setErr(t('v.REQUIRED'));
          setBusy(true);
          setErr(undefined);
          try {
            await api.viewings.book({ listingId: listing.id, date, slot, note });
            invalidate('viewings');
            invalidate(`slots:${listing.id}`);
            toast(t('book.sent'), { action: { label: t('nav.viewings'), run: () => navigate('/viewings') } });
            onClose();
          } catch (x) {
            const code = (x as { code?: string }).code ?? '';
            if (code === 'SLOT_TAKEN') {
              setSlot(null);
              invalidate(`slots:${listing.id}:${date}`);
            }
            setErr(['SLOT_TAKEN', 'ALREADY_BOOKED'].includes(code) ? t(`book.${code}`) : t('error.generic'));
          } finally {
            setBusy(false);
          }
        }}
      >
        <p className={s.who}>
          <b>{l(listing.title)}</b>
          <span>
            {t('l.agent')}: {l(listing.agency.agent)} · {l(listing.agency.name)}
          </span>
        </p>
        <fieldset>
          <legend>{t('book.date')}</legend>
          <DayPicker
            days={days}
            value={date}
            onChange={(d) => {
              setDate(d);
              setSlot(null);
            }}
          />
          <p className={s.hijri}>
            {hijri(date + 'T12:00:00', lang)}
            {isFriday && <span> · {t('book.friday')}</span>}
          </p>
        </fieldset>
        <fieldset>
          <legend>{t('book.time')}</legend>
          <SlotPicker listingId={listing.id} date={date} value={slot} onChange={(x) => (setSlot(x), setErr(undefined))} />
        </fieldset>
        <label className={s.note}>
          <span>
            {t('book.note')} <small>({t('common.optional')})</small>
          </span>
          <textarea rows={2} maxLength={300} value={note} onChange={(e) => setNote(e.target.value)} placeholder={t('book.notePh')} />
        </label>
        {err && (
          <p className={s.err} role="alert">
            {err}
          </p>
        )}
        <Button type="submit" loading={busy} block size="lg">
          {t('book.submit')}
        </Button>
      </form>
    </Dialog>
  );
}
