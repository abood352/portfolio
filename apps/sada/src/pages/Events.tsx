import { useI18n } from '@pf/core/react/i18n';
import { useQuery } from '@pf/core/react/query';
import { navigate, setQuery, useLocation, usePageMeta } from '@pf/core/react/router';
import { useEffect, useState } from 'react';
import { api, type EventQuery } from '../api/services';
import type { Category, City, EventStatus } from '../api/types';
import { isDate } from '../api/util';
import { EventCard, EventCardSkeleton } from '../components/EventCard';
import { Icon } from '../components/Icon';
import { Button, EmptyState, ErrorState, Pagination, SelectField } from '../components/ui';
import { CAT_ICON, CATEGORIES, CITIES } from '../lib/event';
import { useDebounced, useNow } from '../lib/hooks';
import p from './pages.module.css';
import e from './events.module.css';

const DATES = ['today', 'tomorrow', 'week'] as const;
const PRICES = [100, 200, 300, 500];
const STATUSES: EventStatus[] = ['on_sale', 'coming_soon', 'sold_out'];
const SORTS = ['recommended', 'date', 'price'] as const;
const LIMIT = 12;

const pick = <T extends string>(v: string | null, list: readonly T[]): T | undefined => (v && (list as readonly string[]).includes(v) ? (v as T) : undefined);

/** The listing. Every filter lives in the URL (`#/events?city=riyadh&category=concert&page=2`), so it can be shared and survives back/forward. */
export default function Events() {
  const { t } = useI18n();
  const { query } = useLocation();
  usePageMeta(t('events.title'), t('app.name'));
  const now = useNow(60_000);

  const rawDate = query.get('date');
  const f: EventQuery = {
    city: pick<City>(query.get('city'), CITIES),
    category: pick<Category>(query.get('category'), CATEGORIES),
    q: query.get('q') ?? undefined,
    date: rawDate && (DATES.includes(rawDate as (typeof DATES)[number]) || isDate(rawDate)) ? rawDate : undefined,
    priceMax: PRICES.includes(Number(query.get('priceMax'))) ? Number(query.get('priceMax')) : undefined,
    status: pick<EventStatus>(query.get('status'), STATUSES),
    sort: pick(query.get('sort'), SORTS),
    page: Math.max(1, Number(query.get('page')) || 1),
    limit: LIMIT,
  };

  const [text, setText] = useState(f.q ?? '');
  const debounced = useDebounced(text, 350);
  useEffect(() => setText(f.q ?? ''), [f.q]);
  useEffect(() => {
    if (debounced.trim() !== (f.q ?? '').trim()) setQuery({ q: debounced.trim() || null, page: null });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [debounced]);

  const key = `events:${query.toString()}`;
  const res = useQuery(key, () => api.events.list(f), { staleMs: 20_000 });
  const [open, setOpen] = useState(false);

  const set = (patch: Record<string, string | number | null>) => setQuery({ page: null, ...patch });
  const active = [f.city, f.category, f.date, f.priceMax, f.status].filter(Boolean).length + (f.q ? 1 : 0);
  const reset = () => navigate('/events', { replace: true, transition: false });

  const chips: [string, string, () => void][] = [];
  if (f.q) chips.push(['q', `“${f.q}”`, () => set({ q: null })]);
  if (f.city) chips.push(['city', t(`city.${f.city}`), () => set({ city: null })]);
  if (f.category) chips.push(['cat', t(`cat.${f.category}`), () => set({ category: null })]);
  if (f.date) chips.push(['date', isDate(f.date) ? f.date : t(`date.${f.date}`), () => set({ date: null })]);
  if (f.priceMax) chips.push(['price', t('events.priceUpTo', { n: f.priceMax }), () => set({ priceMax: null })]);
  if (f.status) chips.push(['status', t(`status.${f.status}`), () => set({ status: null })]);

  return (
    <div className={`container ${p.page}`}>
      <div className={p.head}>
        <h1>{t('events.title')}</h1>
        <p>{t('events.sub')}</p>
      </div>

      <div className={e.layout}>
        <aside className={e.filters} aria-label={t('events.filters')}>
          <div className={p.search}>
            <Icon name="search" size={18} />
            <input type="search" value={text} onChange={(ev) => setText(ev.target.value)} placeholder={t('events.search')} aria-label={t('events.search')} enterKeyHint="search" />
          </div>
          <button className={e.toggle} aria-expanded={open} aria-controls="ev-filters" onClick={() => setOpen((o) => !o)}>
            <Icon name="sliders" size={18} /> {t('events.filters')}
            {active > 0 && <span className={p.count}>{active}</span>}
            <Icon name="chevron-down" size={16} className={open ? e.flip : ''} />
          </button>
          <div id="ev-filters" className={`${e.panel} ${open ? e.open : ''}`}>
            <fieldset className={e.group}>
              <legend>{t('events.category')}</legend>
              <div className={p.chips}>
                <button className={p.chip} aria-pressed={!f.category} onClick={() => set({ category: null })}>
                  {t('common.any')}
                </button>
                {CATEGORIES.map((c) => (
                  <button key={c} className={p.chip} aria-pressed={f.category === c} onClick={() => set({ category: f.category === c ? null : c })}>
                    <Icon name={CAT_ICON[c]} size={16} /> {t(`cat.${c}`)}
                  </button>
                ))}
              </div>
            </fieldset>
            <fieldset className={e.group}>
              <legend>{t('events.when')}</legend>
              <div className={p.chips}>
                <button className={p.chip} aria-pressed={!f.date} onClick={() => set({ date: null })}>
                  {t('common.any')}
                </button>
                {DATES.map((d) => (
                  <button key={d} className={p.chip} aria-pressed={f.date === d} onClick={() => set({ date: f.date === d ? null : d })}>
                    {t(`date.${d}`)}
                  </button>
                ))}
              </div>
              <label className={e.dateField}>
                <span>{t('events.pickDate')}</span>
                <input type="date" value={f.date && isDate(f.date) ? f.date : ''} onChange={(ev) => set({ date: ev.target.value || null })} />
              </label>
            </fieldset>
            <div className={e.selects}>
              <SelectField label={t('events.city')} value={f.city ?? ''} onChange={(ev) => set({ city: ev.target.value || null })}>
                <option value="">{t('common.any')}</option>
                {CITIES.map((c) => (
                  <option key={c} value={c}>
                    {t(`city.${c}`)}
                  </option>
                ))}
              </SelectField>
              <SelectField label={t('events.price')} value={f.priceMax ?? ''} onChange={(ev) => set({ priceMax: ev.target.value || null })}>
                <option value="">{t('common.any')}</option>
                {PRICES.map((n) => (
                  <option key={n} value={n}>
                    {t('events.priceUpTo', { n })}
                  </option>
                ))}
              </SelectField>
              <SelectField label={t('events.status')} value={f.status ?? ''} onChange={(ev) => set({ status: ev.target.value || null })}>
                <option value="">{t('common.any')}</option>
                {STATUSES.map((s) => (
                  <option key={s} value={s}>
                    {t(`status.${s}`)}
                  </option>
                ))}
              </SelectField>
              <SelectField label={t('events.sort')} value={f.sort ?? 'recommended'} onChange={(ev) => setQuery({ sort: ev.target.value === 'recommended' ? null : ev.target.value, page: null })}>
                {SORTS.map((s) => (
                  <option key={s} value={s}>
                    {t(`sort.${s}`)}
                  </option>
                ))}
              </SelectField>
            </div>
            {active > 0 && (
              <Button variant="quiet" size="sm" onClick={reset}>
                <Icon name="x" size={16} /> {t('events.reset')}
              </Button>
            )}
          </div>
        </aside>

        <section className={e.results} aria-live="polite" aria-busy={res.status === 'loading'}>
          <div className={e.resHead}>
            <p className={e.count}>{res.data ? t('unit.events', { n: res.data.total }) : ' '}</p>
            {chips.length > 0 && (
              <ul className={e.active}>
                {chips.map(([k, label, rm]) => (
                  <li key={k}>
                    <button onClick={rm} aria-label={`${t('common.delete')}: ${label}`}>
                      {label} <Icon name="x" size={14} />
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </div>
          {res.status === 'error' ? (
            <ErrorState error={res.error} onRetry={res.refetch} />
          ) : res.status === 'loading' ? (
            <div className={e.grid}>
              {Array.from({ length: 6 }, (_, i) => (
                <EventCardSkeleton key={i} />
              ))}
            </div>
          ) : res.data!.items.length === 0 ? (
            <EmptyState
              art={<Icon name="search" size={64} />}
              title={t('events.empty.title')}
              body={t('events.empty.body')}
              action={
                <Button variant="outline" onClick={reset}>
                  {t('events.reset')}
                </Button>
              }
            />
          ) : (
            <>
              <div className={e.grid}>
                {res.data!.items.map((ev, i) => (
                  <EventCard key={ev.id} event={ev} index={i} now={now} />
                ))}
              </div>
              <Pagination
                page={res.data!.page}
                pages={res.data!.pages}
                onPage={(n) => {
                  setQuery({ page: n === 1 ? null : n });
                  window.scrollTo({ top: 0 });
                }}
              />
            </>
          )}
        </section>
      </div>
    </div>
  );
}
