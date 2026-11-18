import { useI18n } from '@pf/core/react/i18n';
import { useQuery } from '@pf/core/react/query';
import { useEffect, useMemo, useRef } from 'react';
import { DAYS_AHEAD, addDays, prayerBreak, today, toMin, weekday, type Prayer } from '../api/clinic';
import { api } from '../api/services';
import type { Schedule, Slot } from '../api/types';
import { dayNumber, hijriShort, time12, weekdayShort } from '../lib/fmt';
import { RadioGroup } from './Radio';
import { EmptyState, ErrorState, Skeleton } from './ui';
import s from './slots.module.css';

/** The next 14 days as a radiogroup; days the doctor doesn't work are disabled. */
export function DayStrip({ value, onChange, schedule, label }: { value: string; onChange: (d: string) => void; schedule: Schedule; label?: string }) {
  const { t, lang } = useI18n();
  const base = today();
  const days = useMemo(() => Array.from({ length: DAYS_AHEAD }, (_, i) => addDays(base, i)), [base]);
  const box = useRef<HTMLDivElement>(null);
  useEffect(() => {
    box.current?.querySelector<HTMLElement>('[aria-checked="true"]')?.scrollIntoView({ inline: 'center', block: 'nearest' });
  }, [value]);
  return (
    <div ref={box} className={s.strip}>
      <RadioGroup
        label={label ?? t('slots.day')}
        value={value}
        onChange={onChange}
        className={s.days}
        itemClass={s.day}
        options={days.map((d) => ({
          value: d,
          disabled: !schedule[weekday(d)],
          label: `${weekdayShort(d, lang)} ${dayNumber(d, lang)}${schedule[weekday(d)] ? '' : ` — ${t('slots.closed')}`}`,
          node: (
            <>
              <small>{d === base ? t('day.today') : weekdayShort(d, lang)}</small>
              <b className="num">{dayNumber(d, lang)}</b>
              <em className="num">{hijriShort(d, lang)}</em>
            </>
          ),
        }))}
      />
    </div>
  );
}

type Item = { kind: 'slot'; slot: Slot } | { kind: 'break'; prayer: Prayer; time: string };
const period = (time: string) => (toMin(time) < 12 * 60 ? 'morning' : toMin(time) < 17 * 60 ? 'noon' : 'evening');

export function SlotPicker({ doctorId, date, value, onChange, exceptAppt }: { doctorId: string; date: string; value: string | null; onChange: (time: string) => void; exceptAppt?: string }) {
  const { t, lang } = useI18n();
  const q = useQuery(`slots:${doctorId}:${date}${exceptAppt ? `:${exceptAppt}` : ''}`, () => api.directory.slots(doctorId, date, exceptAppt), { staleMs: 10_000, refetchMs: 30_000 });

  const groups = useMemo(() => {
    const out: Record<'morning' | 'noon' | 'evening', Item[]> = { morning: [], noon: [], evening: [] };
    for (const slot of q.data?.slots ?? []) {
      if (slot.reason === 'past') continue;
      const list = out[period(slot.time)];
      if (slot.reason === 'prayer') {
        const prayer = prayerBreak(slot.time);
        const last = list[list.length - 1];
        if (prayer && !(last?.kind === 'break' && last.prayer === prayer)) list.push({ kind: 'break', prayer, time: slot.time });
      } else list.push({ kind: 'slot', slot });
    }
    return out;
  }, [q.data]);

  if (q.status === 'error') return <ErrorState compact error={q.error} onRetry={q.refetch} />;
  if (!q.data)
    return (
      <div className={s.grid} aria-busy="true">
        {Array.from({ length: 8 }, (_, i) => (
          <Skeleton key={i} h={42} r={12} />
        ))}
      </div>
    );
  const free = q.data.slots.filter((x) => x.available).length;
  if (!q.data.open) return <EmptyState title={t('slots.closedDay')} />;
  if (!free && !q.data.slots.some((x) => x.reason === 'taken' || x.reason === 'closed')) return <EmptyState title={t('slots.none')} body={t('slots.noneBody')} />;

  return (
    <div className={s.slots} aria-busy={q.refreshing || undefined}>
      <p className={s.count} aria-live="polite">
        {t(free ? 'plural.slotsFree' : 'slots.none', { n: free })}
      </p>
      {(['morning', 'noon', 'evening'] as const).map((g) =>
        groups[g].length ? (
          <section key={g} aria-label={t(`slots.${g}`)}>
            <h4 className={s.period}>{t(`slots.${g}`)}</h4>
            <div className={s.grid}>
              {groups[g].map((it) =>
                it.kind === 'break' ? (
                  <p key={`b${it.time}`} className={s.break}>
                    <span>{t(`slots.break.${it.prayer}`)}</span>
                  </p>
                ) : (
                  <button
                    key={it.slot.time}
                    type="button"
                    className={`${s.slot} num`}
                    aria-pressed={it.slot.available ? value === it.slot.time : undefined}
                    disabled={!it.slot.available}
                    data-state={it.slot.available ? undefined : it.slot.reason}
                    title={it.slot.available ? undefined : it.slot.reason === 'closed' ? t('slots.blocked') : t('slots.taken')}
                    aria-label={it.slot.available ? undefined : t('slots.slotAria', { time: time12(it.slot.time, lang), reason: it.slot.reason === 'closed' ? t('slots.blocked') : t('slots.taken') })}
                    onClick={() => onChange(it.slot.time)}
                  >
                    {time12(it.slot.time, lang)}
                  </button>
                ),
              )}
            </div>
          </section>
        ) : null,
      )}
    </div>
  );
}
