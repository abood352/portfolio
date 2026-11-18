import { sar } from '@pf/core/format';
import { useI18n } from '@pf/core/react/i18n';
import { useQuery } from '@pf/core/react/query';
import { useState } from 'react';
import { api } from '../api/services';
import type { EventDetail, GaPick, Group } from '../api/types';
import { seatRef, type Section, type Venue } from '../api/venues';
import { Icon } from '../components/Icon';
import { GaPanel } from './GaPanel';
import p from './panels.module.css';

/**
 * Pick seats without the map: a section list, a row list and one button per seat. It is the alternative for screen
 * readers and low vision, and it also makes a handy keyboard shortcut. It reads the same live seat states as the map.
 */
export function ListPicker({
  event,
  venue,
  group,
  userId,
  selected,
  ga,
  onToggle,
  onSetGa,
}: {
  event: EventDetail;
  venue: Venue;
  group: Group;
  userId: string;
  selected: ReadonlySet<string>;
  ga: GaPick | null;
  onToggle: (ref: string, available: boolean) => void;
  onSetGa: (g: GaPick | null) => void;
}) {
  const { t, l, lang } = useI18n();
  const [open, setOpen] = useState(false);
  const sellable = venue.sections.filter((s) => event.tiers.some((x) => x.sections.includes(s.id)));
  const [secId, setSecId] = useState(() => sellable.find((s) => s.audience !== 'families' || group === 'families')?.id ?? sellable[0]?.id ?? '');
  const [row, setRow] = useState('');
  const sec: Section | undefined = sellable.find((s) => s.id === secId);
  const tier = sec && event.tiers.find((x) => x.sections.includes(sec.id));
  const blocked = !!sec && sec.audience === 'families' && group !== 'families';

  const av = useQuery(open && sec ? `avail:${event.id}:${sec.id}` : null, () => api.events.availability(event.id, sec!.id), { staleMs: 5000, refetchMs: 10000 });
  const states = useQuery(open && sec && sec.kind === 'seats' ? `seats:${event.id}:${sec.id}:${userId}` : null, () => api.events.seats(event.id, sec!.id), { staleMs: 0, refetchMs: 5000 });
  const rowDef = sec?.rows.find((r) => r.label === row) ?? sec?.rows[0];
  const rowIndex = sec && rowDef ? sec.rows.indexOf(rowDef) : 0;
  const base = sec ? sec.rows.slice(0, rowIndex).reduce((a, r) => a + r.seats, 0) : 0;

  return (
    <section className={p.card}>
      <h2>
        <button className={p.disclosure} aria-expanded={open} aria-controls="list-picker" onClick={() => setOpen((o) => !o)}>
          <Icon name="list" size={18} /> {t('list.title')}
          <Icon name="chevron-down" size={16} className={open ? p.up : ''} />
        </button>
      </h2>
      {open && (
        <div id="list-picker" className={p.listBody}>
          <p className={p.sub}>{t('list.sub')}</p>
          <label className={p.fieldBox}>
            <span>{t('list.section')}</span>
            <select
              value={secId}
              onChange={(e) => {
                setSecId(e.target.value);
                setRow('');
              }}
            >
              {sellable.map((s) => {
                const fam = s.audience === 'families' && group !== 'families';
                const price = event.tiers.find((x) => x.sections.includes(s.id))?.price ?? 0;
                return (
                  <option key={s.id} value={s.id} disabled={fam}>
                    {l(s.name)} · {sar(price, lang)}
                    {fam ? ` — ${t('map.familyOnly')}` : ''}
                  </option>
                );
              })}
            </select>
          </label>

          {sec && blocked && (
            <p className={`${p.note} ${p.noteWarn}`}>
              <Icon name="info" size={18} /> {t('map.familyOnly')}
            </p>
          )}

          {sec && !blocked && sec.kind === 'ga' && tier && <GaPanel event={event} sec={sec} tier={tier} free={av.data?.sections.find((x) => x.id === sec.id)?.free ?? sec.capacity} current={ga} onSet={onSetGa} embedded />}

          {sec && !blocked && sec.kind === 'seats' && (
            <>
              <label className={p.fieldBox}>
                <span>{t('list.row')}</span>
                <select value={rowDef?.label ?? ''} onChange={(e) => setRow(e.target.value)}>
                  {sec.rows.map((r) => {
                    const free = av.data?.rows?.find((x) => x.label === r.label)?.free;
                    return (
                      <option key={r.label} value={r.label}>
                        {t('seat.row', { row: r.label })}
                        {free !== undefined ? ` — ${t('unit.seats', { n: free })}` : ''}
                      </option>
                    );
                  })}
                </select>
              </label>
              <div role="group" aria-label={t('list.seats')} className={p.chipsGrid}>
                {rowDef &&
                  Array.from({ length: rowDef.seats }, (_, i) => {
                    const n = i + 1;
                    const ref = seatRef(sec.id, rowDef.label, n);
                    const c = states.data?.states[base + i] ?? 'f';
                    const mine = selected.has(ref);
                    const free = c === 'f' || c === 'm';
                    const state = mine ? 'm' : free ? 'f' : c === 'h' ? 'h' : 's';
                    return (
                      <button
                        key={ref}
                        className={`${p.seatChip} ${p['chip_' + state]}`}
                        aria-pressed={mine}
                        aria-disabled={!free && !mine ? true : undefined}
                        aria-label={`${t('seat.aria', { row: rowDef.label, n, state: t(`seat.state.${state}`) })}، ${sar(tier?.price ?? 0, lang)}`}
                        onClick={() => onToggle(ref, free || mine)}
                      >
                        <span className="num">{n}</span>
                        <i aria-hidden="true">{mine ? '✓' : state === 's' ? '×' : state === 'h' ? '≈' : ''}</i>
                      </button>
                    );
                  })}
              </div>
            </>
          )}
        </div>
      )}
    </section>
  );
}
