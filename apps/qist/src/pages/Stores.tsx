import { useI18n } from '@pf/core/react/i18n';
import { useQuery } from '@pf/core/react/query';
import { Link, setQuery, useLocation, usePageMeta } from '@pf/core/react/router';
import { useState } from 'react';
import { api } from '../api/services';
import type { StoreCategory } from '../api/types';
import { normalize } from '../api/util';
import { Icon } from '../components/Icon';
import { StoreLogo } from '../components/Qist';
import { EmptyState, ErrorState, Skeleton } from '../components/ui';
import { useDebounced } from '../lib/hooks';
import p from './pages.module.css';

export const CATEGORIES: StoreCategory[] = ['fashion', 'electronics', 'home', 'beauty', 'kids', 'travel'];

type StoreRow = Awaited<ReturnType<typeof api.stores.list>>[number];

export function StoreTable({ stores }: { stores: StoreRow[] }) {
  const { t, l } = useI18n();
  return (
    <div className="sheet-wrap">
      <table className="sheet">
        <thead>
          <tr>
            <th scope="col">{t('col.store')}</th>
            <th scope="col">{t('col.category')}</th>
            <th scope="col" className="end">
              {t('col.products')}
            </th>
          </tr>
        </thead>
        <tbody>
          {stores.map((s) => (
            <tr key={s.id}>
              <th scope="row">
                <Link to={`/stores/${s.id}`} className="cell-link">
                  <StoreLogo store={s} />
                  {l(s.name)}
                </Link>
              </th>
              <td>{s.categories.map((c) => t(`cat.${c}`)).join('، ')}</td>
              <td className="end">{s.products}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

export default function Stores() {
  const { t } = useI18n();
  const { query } = useLocation();
  const cat = (CATEGORIES as string[]).includes(query.get('cat') ?? '') ? (query.get('cat') as StoreCategory) : undefined;
  const [text, setText] = useState(query.get('q') ?? '');
  const needle = useDebounced(text, 200);
  usePageMeta(t('stores.title'), t('app.name'));
  const res = useQuery(`stores:${cat ?? 'all'}`, () => api.stores.list(cat), { staleMs: 120_000 });
  const tokens = normalize(needle).split(' ').filter(Boolean);
  const list = (res.data ?? []).filter((s) => {
    if (!tokens.length) return true;
    const hay = normalize([s.name.ar, s.name.en, s.tagline.ar, s.tagline.en].join(' '));
    return tokens.every((x) => hay.includes(x));
  });

  return (
    <div className={`container ${p.page}`}>
      <div className={p.head}>
        <h1>{t('stores.title')}</h1>
      </div>
      <div className={p.toolbar}>
        <label className={p.search}>
          <span className="sr-only">{t('stores.search')}</span>
          <Icon name="search" size={18} />
          <input
            type="search"
            value={text}
            placeholder={t('stores.search')}
            onChange={(e) => {
              setText(e.target.value);
              setQuery({ q: e.target.value || null });
            }}
          />
        </label>
        <label>
          <span className="sr-only">{t('stores.categories')}</span>
          <select className={p.select} value={cat ?? ''} onChange={(e) => setQuery({ cat: e.target.value || null })}>
            <option value="">{t('common.any')}</option>
            {CATEGORIES.map((c) => (
              <option key={c} value={c}>
                {t(`cat.${c}`)}
              </option>
            ))}
          </select>
        </label>
      </div>
      <div aria-live="polite" className="sr-only">
        {res.data ? t('plural.stores', { n: list.length }) : ''}
      </div>
      {res.status === 'error' ? (
        <ErrorState error={res.error} onRetry={res.refetch} />
      ) : res.status === 'loading' ? (
        <Skeleton h={320} />
            ) : list.length === 0 ? (
        <EmptyState art={<Icon name="search" size={64} />} title={t('stores.empty.title')} body={t('stores.empty.body')} />
      ) : (
        <StoreTable stores={list} />
      )}
    </div>
  );
}
