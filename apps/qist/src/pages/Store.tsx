import { useI18n } from '@pf/core/react/i18n';
import { useQuery } from '@pf/core/react/query';
import { Link, setQuery, useLocation, usePageMeta } from '@pf/core/react/router';
import { useState } from 'react';
import { schedule } from '../api/plans';
import { api } from '../api/services';
import type { ProductListItem } from '../api/types';
import { Icon } from '../components/Icon';
import { StoreLogo } from '../components/Qist';
import { EmptyState, ErrorState, Pagination, Skeleton } from '../components/ui';
import { useDebounced } from '../lib/hooks';
import { amount, hasPay4 } from '../lib/fmt';
import p from './pages.module.css';

const LIMIT = 6;

export function ProductRow({ product }: { product: ProductListItem }) {
  const { l, lang } = useI18n();
  // amounts only (dates are irrelevant here), so a fixed start date keeps this free of "today"
  const first = hasPay4(product.price) ? schedule('pay4', product.price, '2000-01-01')[0].amount : null;
  return (
    <tr>
      <th scope="row">
        <Link to={`/pay/${product.id}`} className="cell-link">
          {l(product.title)}
        </Link>
      </th>
      <td className="end">{amount(product.price, lang)}</td>
      <td className="end">{first === null ? <span className="muted">-</span> : amount(first, lang)}</td>
    </tr>
  );
}

export default function Store({ params }: { params: { id: string } }) {
  const { t, l } = useI18n();
  const { query } = useLocation();
  const sort = query.get('sort') === 'price_asc' ? 'price_asc' : query.get('sort') === 'price_desc' ? 'price_desc' : undefined;
  const page = Math.max(1, Number(query.get('page')) || 1);
  const [text, setText] = useState(query.get('q') ?? '');
  const needle = useDebounced(text, 250);
  const store = useQuery(`store:${params.id}`, () => api.stores.get(params.id), { staleMs: 120_000 });
  const products = useQuery(`products:${params.id}:${sort ?? ''}:${page}:${needle}`, () => api.stores.products({ store: params.id, sort, page, limit: LIMIT, q: needle }));
  usePageMeta(store.data ? l(store.data.name) : t('nav.stores'), t('app.name'));

  if (store.status === 'error')
    return (
      <div className={`container ${p.page}`}>
        {store.error?.code === 'STORE_NOT_FOUND' ? (
          <EmptyState art={<Icon name="store" size={64} />} title={t('store.notFound')} action={<Link to="/stores" className={p.back}>{t('store.all')}</Link>} />
        ) : (
          <ErrorState error={store.error} onRetry={store.refetch} />
        )}
      </div>
    );

  const s = store.data;
  return (
    <div className={`container ${p.page}`}>
      <Link to="/stores" className={p.back}>
        <Icon name="chevron-start" size={18} /> {t('store.all')}
      </Link>
      {s ? (
        <header className={p.row}>
          <StoreLogo store={s} size={32} />
          <h1>{l(s.name)}</h1>
          <span className={p.muted}>{l(s.tagline)}</span>
        </header>
      ) : (
        <Skeleton h={40} />
      )}
      <div className={p.toolbar}>
        <label className={p.search}>
          <span className="sr-only">{t('store.search')}</span>
          <Icon name="search" size={18} />
          <input
            type="search"
            value={text}
            placeholder={t('store.search')}
            onChange={(e) => {
              setText(e.target.value);
              setQuery({ q: e.target.value || null, page: null });
            }}
          />
        </label>
        <label>
          <span className="sr-only">{t('store.sort')}</span>
          <select className={p.select} value={sort ?? ''} onChange={(e) => setQuery({ sort: e.target.value || null, page: null })}>
            <option value="">{t('store.sort.default')}</option>
            <option value="price_asc">{t('store.sort.asc')}</option>
            <option value="price_desc">{t('store.sort.desc')}</option>
          </select>
        </label>
      </div>
      {products.status === 'error' ? (
        <ErrorState error={products.error} onRetry={products.refetch} />
      ) : products.status === 'loading' || !s ? (
        <Skeleton h={260} />
            ) : products.data!.items.length === 0 ? (
        <EmptyState art={<Icon name="search" size={64} />} title={t('store.empty.title')} body={t('store.empty.body')} />
      ) : (
        <>
          <div className="sheet-wrap">
            <table className="sheet" aria-live="polite">
              <thead>
                <tr>
                  <th scope="col">{t('col.product')}</th>
                  <th scope="col" className="end">
                    {t('col.price')} ({t('common.sar')})
                  </th>
                  <th scope="col" className="end">
                    {t('col.first')}
                  </th>
                </tr>
              </thead>
              <tbody>
                {products.data!.items.map((x) => (
                  <ProductRow key={x.id} product={x} />
                ))}
              </tbody>
            </table>
          </div>
          <Pagination page={products.data!.page} pages={products.data!.pages} onPage={(n) => setQuery({ page: n })} />
        </>
      )}
    </div>
  );
}
