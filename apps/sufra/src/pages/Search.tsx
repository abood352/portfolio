import { amount } from '@pf/core/format';
import { useI18n } from '@pf/core/react/i18n';
import { useQuery } from '@pf/core/react/query';
import { Link, setQuery, useLocation, usePageMeta } from '@pf/core/react/router';
import { useEffect, useRef, useState } from 'react';
import { api } from '../api/services';
import { Icon } from '../components/Icon';
import { RestaurantCard } from '../components/RestaurantCard';
import { EmptyState, ErrorState, Skeleton } from '../components/ui';
import { toWhere, useWhere } from '../state/where';
import p from './pages.module.css';

const SUGGEST = { ar: ['كبسة', 'برجر', 'شاورما', 'كنافة', 'سبانش لاتيه', 'سوشي'], en: ['kabsa', 'burger', 'shawarma', 'kunafa', 'latte', 'sushi'] };

export default function Search() {
  const { t, l, lang } = useI18n();
  const { query } = useLocation();
  const w = useWhere();
  const [q, setQ] = useState(query.get('q') ?? '');
  const input = useRef<HTMLInputElement>(null);
  const term = query.get('q') ?? '';
  const res = useQuery(term.trim().length >= 2 ? `search:${term}:${JSON.stringify(toWhere(w))}` : null, () => api.discover.search(term, toWhere(w)));
  usePageMeta(t('nav.search'), t('app.name'));

  useEffect(() => input.current?.focus(), []);
  useEffect(() => {
    const id = setTimeout(() => q !== term && setQuery({ q: q || null }), 250);
    return () => clearTimeout(id);
  }, [q, term]);

  return (
    <div className={`container ${p.search}`}>
      <form className={p.searchBox} role="search" onSubmit={(e) => e.preventDefault()}>
        <Icon name="search" size={22} />
        <input ref={input} type="search" value={q} onChange={(e) => setQ(e.target.value)} placeholder={t('home.search')} aria-label={t('nav.search')} />
      </form>

      {term.trim().length < 2 ? (
        <div className={p.suggest}>
          {SUGGEST[lang].map((s) => (
            <button key={s} onClick={() => setQ(s)}>
              {s}
            </button>
          ))}
        </div>
      ) : res.status === 'error' ? (
        <ErrorState error={res.error} onRetry={res.refetch} />
      ) : !res.data ? (
        <div className={p.stack}>
          <Skeleton h={90} />
          <Skeleton h={90} />
        </div>
      ) : res.data.restaurants.length + res.data.dishes.length === 0 ? (
        <EmptyState title={t('home.empty.title')} body={t('home.empty.body')} />
      ) : (
        <>
          {res.data.restaurants.length > 0 && (
            <section className={p.section}>
              <h2>{t('home.nearby')}</h2>
              <div className={p.grid}>
                {res.data.restaurants.map((r) => (
                  <RestaurantCard key={r.id} r={r} />
                ))}
              </div>
            </section>
          )}
          {res.data.dishes.length > 0 && (
            <section className={p.section}>
              <h2>{t('search.dishes')}</h2>
              <ul className={p.dishList}>
                {res.data.dishes.map(({ item, restaurant }) => (
                  <li key={item.id}>
                    <Link to={`/r/${restaurant.slug}`}>
                      <span>
                        <b>{l(item.name)}</b>
                        <span className="leader" aria-hidden="true" />
                        <b className="num">
                          {amount(item.price, lang)} <small>{t('common.sar')}</small>
                        </b>
                      </span>
                      <small>{l(restaurant.name)}</small>
                    </Link>
                  </li>
                ))}
              </ul>
            </section>
          )}
        </>
      )}
    </div>
  );
}
