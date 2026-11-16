import { useI18n } from '@pf/core/react/i18n';
import { useQuery } from '@pf/core/react/query';
import { Link, navigate, setQuery, useLocation, usePageMeta } from '@pf/core/react/router';
import { useRef, type CSSProperties } from 'react';
import { api, type RestaurantQuery } from '../api/services';
import type { Page, RestaurantSummary } from '../api/types';
import { FoodArt, Logo } from '../components/FoodArt';
import { Icon } from '../components/Icon';
import { RestaurantCard, RestaurantCardSkeleton } from '../components/RestaurantCard';
import { Button, EmptyState, ErrorState, Skeleton } from '../components/ui';
import { useUser } from '../state/session';
import { toWhere, useWhere } from '../state/where';
import p from './pages.module.css';

const FILTERS = ['open', 'free_delivery', 'offer', 'top_rated'] as const;
const SORTS = ['recommended', 'eta', 'rating', 'fee'] as const;

function greeting(lang: 'ar' | 'en', name?: string) {
  const h = new Date().getHours();
  const ar = h < 12 ? 'صباح الخير' : 'مساء الخير';
  const en = h < 12 ? 'Good morning' : h < 18 ? 'Good afternoon' : 'Good evening';
  return lang === 'ar' ? `${ar}${name ? ` يا ${name}` : ''}` : `${en}${name ? `, ${name}` : ''}`;
}

export default function Home() {
  const { t, l, lang } = useI18n();
  const user = useUser();
  const w = useWhere();
  const { query } = useLocation();
  usePageMeta('', `${t('app.name')} — ${t('app.tagline')}`);
  const cuisine = query.get('cuisine') ?? undefined;
  const filter = (query.get('f') ?? '').split(',').filter(Boolean);
  const sort = (SORTS as readonly string[]).includes(query.get('sort') ?? '') ? (query.get('sort') as RestaurantQuery['sort']) : 'recommended';
  const params: RestaurantQuery = { ...toWhere(w), cuisine, filter, sort };
  const cuisines = useQuery('cuisines', api.discover.cuisines, { staleMs: 600_000 });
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
      <section className={p.hello}>
        <h1>{user ? greeting(lang, user.name.split(' ')[0]) : t('home.helloGuest')}</h1>
        <button className={p.fakeSearch} onClick={() => navigate('/search')}>
          <Icon name="search" size={20} />
          <span>{t('home.search')}</span>
        </button>
      </section>

      <section aria-label={t('home.cuisines')}>
        <div className={p.cuisines} role="group" aria-label={t('home.cuisines')}>
          {cuisines.data
            ? cuisines.data.map((c, i) => (
                <button key={c.id} className={p.cuisine} aria-pressed={cuisine === c.id} onClick={() => setQuery({ cuisine: cuisine === c.id ? null : c.id })} style={{ '--i': i } as CSSProperties}>
                  <span className={p.cuisineArt}>
                    <FoodArt kind={c.art} />
                  </span>
                  <b>{l(c.name)}</b>
                </button>
              ))
            : Array.from({ length: 8 }, (_, i) => <Skeleton key={i} w={84} h={104} r={22} />)}
        </div>
      </section>

      {!cuisine && filter.length === 0 && (
        <section className={p.promos} aria-label={t('home.promos')}>
          <div className={p.promo} data-tone="gold">
            <b>{t('home.promo1.title')}</b>
            <span>{t('home.promo1.body')}</span>
            <FoodArt kind="burger" className={p.promoArt} />
          </div>
          <div className={p.promo} data-tone="chili">
            <b>{t('home.promo2.title')}</b>
            <span>{t('home.promo2.body')}</span>
            <FoodArt kind="pizza" className={p.promoArt} />
          </div>
          <Link to="/partner" className={p.promo} data-tone="mint" target="_blank" rel="noopener">
            <b>{t('home.promo3.title')}</b>
            <span>{t('home.promo3.body')}</span>
            <Icon name="chef" size={64} className={p.promoIcon} />
          </Link>
        </section>
      )}

      {reorderable.length > 0 && !cuisine && filter.length === 0 && (
        <section className={p.section}>
          <h2>{t('home.reorder')}</h2>
          <div className={p.rail}>
            {reorderable.map((o) => (
              <Link key={o.id} to={`/track/${o.id}`} className={p.reorder}>
                <Logo name={l(o.restaurant.name)} colors={o.restaurant.colors} size={44} />
                <span>
                  <b>{l(o.restaurant.name)}</b>
                  <small>{o.lines.map((x) => l(x.name)).join('، ')}</small>
                </span>
              </Link>
            ))}
          </div>
        </section>
      )}

      {favs.data && favs.data.length > 0 && !cuisine && filter.length === 0 && (
        <section className={p.section}>
          <h2>{t('home.favorites')}</h2>
          <div className={p.rail}>
            {favs.data.map((r) => (
              <Link key={r.id} to={`/r/${r.slug}`} className={p.favChip}>
                <Logo name={l(r.name)} colors={r.colors} size={40} />
                <span>
                  <b>{l(r.name)}</b>
                  <small className="num">{t('common.minRange', { a: r.eta[0], b: r.eta[1] })}</small>
                </span>
              </Link>
            ))}
          </div>
        </section>
      )}

      <section className={p.section} aria-labelledby="nearby">
        <header className={p.listHead}>
          <div>
            <h2 id="nearby">{cuisine && cuisines.data ? l(cuisines.data.find((c) => c.id === cuisine)!.name) : t('home.nearby')}</h2>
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
            {Array.from({ length: 6 }, (_, i) => (
              <RestaurantCardSkeleton key={i} />
            ))}
          </div>
        ) : data.items.length === 0 ? (
          <EmptyState art={<FoodArt kind="rice" />} title={t('home.empty.title')} body={t('home.empty.body')} action={<Button variant="outline" onClick={() => setQuery({ cuisine: null, f: null })}>{t('home.clear')}</Button>} />
        ) : (
          <div className={`${p.grid} ${list.refreshing || (list.status === 'loading' && last.current) ? p.dim : ''}`}>
            {data.items.map((r, i) => (
              <RestaurantCard key={r.id} r={r} index={i} />
            ))}
          </div>
        )}
      </section>
    </div>
  );
}
