import { useI18n } from '@pf/core/react/i18n';
import { useQuery } from '@pf/core/react/query';
import { Link, navigate, setQuery, useLocation, usePageMeta } from '@pf/core/react/router';
import { useRef } from 'react';
import { api, type RestaurantQuery } from '../api/services';
import type { Cuisine, Page, RestaurantSummary } from '../api/types';
import { Icon } from '../components/Icon';
import { RestaurantCard, RestaurantCardSkeleton } from '../components/RestaurantCard';
import { Button, EmptyState, ErrorState, Skeleton } from '../components/ui';
import { useUser } from '../state/session';
import { toWhere, useWhere } from '../state/where';
import p from './pages.module.css';

const FILTERS = ['open', 'free_delivery', 'offer', 'top_rated'] as const;
const SORTS = ['recommended', 'eta', 'rating', 'fee'] as const;

/** Enough placeholders to fill the first screen, so the footer does not move when the list arrives. */
const SKELETONS = 12;
/** Replaced at build time (vite.config.ts). */
declare const __SEED_CUISINES__: Pick<Cuisine, 'id' | 'name'>[] | null;

export default function Home() {
  const { t, l } = useI18n();
  const user = useUser();
  const w = useWhere();
  const { query } = useLocation();
  usePageMeta('', `${t('app.name')} · ${t('app.tagline')}`);
  const cuisine = query.get('cuisine') ?? undefined;
  const filter = (query.get('f') ?? '').split(',').filter(Boolean);
  const sort = (SORTS as readonly string[]).includes(query.get('sort') ?? '') ? (query.get('sort') as RestaurantQuery['sort']) : 'recommended';
  const params: RestaurantQuery = { ...toWhere(w), cuisine, filter, sort };
  const cuisines = useQuery('cuisines', api.discover.cuisines, { staleMs: 600_000 });
  const chips = cuisines.data ?? __SEED_CUISINES__;
  const active = chips?.find((c) => c.id === cuisine);
  const list = useQuery(`restaurants:${JSON.stringify(params)}`, () => api.discover.restaurants(params));
  const favs = useQuery(user ? `favorites:${JSON.stringify(toWhere(w))}` : null, () => api.me.favorites(toWhere(w)));
  const past = useQuery(user ? 'orders:1' : null, () => api.orders.mine(1));
  const last = useRef<Page<RestaurantSummary> | undefined>(undefined);
  if (list.data) last.current = list.data;
  const data = list.data ?? last.current;

  const toggle = (f: string) => setQuery({ f: (filter.includes(f) ? filter.filter((x) => x !== f) : [...filter, f]).join(',') || null });
  const reorderable = past.data?.items.filter((o) => o.status === 'delivered').slice(0, 6) ?? [];

  return (
    <div className={`container ${p.home}`}>
      <h1 className="sr-only">{t('app.tagline')}</h1>
      <button className={p.fakeSearch} onClick={() => navigate('/search')}>
        <Icon name="search" size={20} />
        <span>{t('home.search')}</span>
      </button>

      <div className={p.cuisines} role="group" aria-label={t('home.cuisines')}>
        {chips ? (
          chips.map((c) => (
            <button key={c.id} className={p.cuisine} aria-pressed={cuisine === c.id} onClick={() => setQuery({ cuisine: cuisine === c.id ? null : c.id })}>
              {l(c.name)}
            </button>
          ))
        ) : (
          <Skeleton w="100%" h={44} />
        )}
      </div>
      <p className={p.codes}>{t('home.codes')}</p>

      {reorderable.length > 0 && !cuisine && filter.length === 0 && (
        <section className={p.section}>
          <h2>{t('home.reorder')}</h2>
          <ul className={p.rows}>
            {reorderable.map((o) => (
              <li key={o.id}>
                <Link to={`/track/${o.id}`}>
                  <b>{l(o.restaurant.name)}</b>
                  <small>{o.lines.map((x) => l(x.name)).join('، ')}</small>
                </Link>
              </li>
            ))}
          </ul>
        </section>
      )}

      {favs.data && favs.data.length > 0 && !cuisine && filter.length === 0 && (
        <section className={p.section}>
          <h2>{t('home.favorites')}</h2>
          <ul className={p.rows}>
            {favs.data.map((r) => (
              <li key={r.id}>
                <Link to={`/r/${r.slug}`}>
                  <b>{l(r.name)}</b>
                  <small className="num">{t('common.minRange', { a: r.eta[0], b: r.eta[1] })}</small>
                </Link>
              </li>
            ))}
          </ul>
        </section>
      )}

      <section className={p.section} aria-labelledby="nearby">
        <header className={p.listHead}>
          <div>
            <h2 id="nearby">{active ? l(active.name) : t('home.nearby')}</h2>
            <p className={`${p.muted} num`} aria-live="polite">
              {data ? t('home.results', { n: data.total }) : t('common.loading')}
            </p>
          </div>
          <label className={p.sort}>
            <span className="sr-only">{t('sort.label')}</span>
            <Icon name="sliders" size={16} />
            <select value={sort} onChange={(e) => setQuery({ sort: e.target.value === 'recommended' ? null : e.target.value })}>
              {SORTS.map((x) => (
                <option key={x} value={x}>
                  {t(`sort.${x}`)}
                </option>
              ))}
            </select>
          </label>
        </header>
        <div className={p.chips} role="group" aria-label={t('sort.label')}>
          {FILTERS.map((f) => (
            <button key={f} aria-pressed={filter.includes(f)} onClick={() => toggle(f)}>
              {filter.includes(f) && <Icon name="check" size={14} />} {t(`filter.${f}`)}
            </button>
          ))}
        </div>
        {list.status === 'error' && !data ? (
          <ErrorState error={list.error} onRetry={list.refetch} />
        ) : !data ? (
          <div className={p.grid}>
            {Array.from({ length: SKELETONS }, (_, i) => (
              <RestaurantCardSkeleton key={i} />
            ))}
          </div>
        ) : data.items.length === 0 ? (
          <EmptyState title={t('home.empty.title')} body={t('home.empty.body')} action={<Button variant="outline" onClick={() => setQuery({ cuisine: null, f: null })}>{t('home.clear')}</Button>} />
        ) : (
          <div className={`${p.grid} ${list.refreshing || (list.status === 'loading' && last.current) ? p.dim : ''}`}>
            {data.items.map((r) => (
              <RestaurantCard key={r.id} r={r} />
            ))}
          </div>
        )}
      </section>
    </div>
  );
}
