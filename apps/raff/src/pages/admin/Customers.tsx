import { date } from '@pf/core/format';
import { useI18n } from '@pf/core/react/i18n';
import { useQuery } from '@pf/core/react/query';
import { setQuery, useLocation } from '@pf/core/react/router';
import { toast } from '@pf/core/react/toast';
import { useEffect, useState } from 'react';
import { api } from '../../api/services';
import { Icon } from '../../components/Icon';
import { Button, EmptyState, ErrorState, Money, Pagination, Skeleton } from '../../components/ui';
import { allPages, downloadCsv } from './Orders';
import a from './admin.module.css';

export default function Customers() {
  const { t, lang } = useI18n();
  const { query } = useLocation();
  const page = Number(query.get('page')) || 1;
  const q = query.get('q') ?? '';
  const sort = query.get('sort') === 'recent' ? 'recent' : 'spent';
  const [search, setSearch] = useState(q);
  const res = useQuery(`admin:customers:${q}:${sort}:${page}`, () => api.admin.customers({ q, sort, page }));

  useEffect(() => {
    const timer = setTimeout(() => search !== q && setQuery({ q: search || null, page: null }), 300);
    return () => clearTimeout(timer);
  }, [search, q]);

  return (
    <>
      <header className={a.head}>
        <h1>{t('admin.customers')}</h1>
        <button
          className={a.textAction}
          disabled={!res.data}
          onClick={async () => {
            try {
              const rows = await allPages((n) => api.admin.customers({ q, sort, page: n }));
              downloadCsv('raff-customers.csv', [['الاسم', 'البريد', 'الجوال', 'الطلبات', 'إجمالي الإنفاق', 'آخر طلب'], ...rows.map((c) => [c.name, c.email, c.phone, c.orders, c.spent, c.lastOrderAt?.slice(0, 10) ?? ''])]);
            } catch {
              toast(t('error.generic'), { tone: 'err' });
            }
          }}
        >
          <Icon name="download" size={16} /> {t('admin.exportCsv')}
        </button>
      </header>
      <div className={a.toolbar}>
        <label className={a.search}>
          <Icon name="search" size={16} />
          <input type="search" value={search} onChange={(e) => setSearch(e.target.value)} placeholder={t('admin.customers.search')} aria-label={t('admin.customers.search')} />
        </label>
        <div className={a.segment} role="radiogroup">
          {(['spent', 'recent'] as const).map((s) => (
            <button key={s} role="radio" aria-checked={sort === s} onClick={() => setQuery({ sort: s === 'spent' ? null : s, page: null })}>
              {t(`admin.customers.sort.${s}`)}
            </button>
          ))}
        </div>
      </div>
      {res.status === 'error' && !res.data ? (
        <ErrorState error={res.error} onRetry={res.refetch} />
      ) : !res.data ? (
        <div className={a.stack}>
          {Array.from({ length: 8 }, (_, i) => (
            <Skeleton key={i} h={52} r={10} />
          ))}
        </div>
      ) : res.data.items.length === 0 ? (
        <EmptyState title={t(q ? 'admin.customers.empty' : 'admin.customers.none')} action={q ? <Button onClick={() => (setSearch(''), setQuery({ q: null, page: null }))}>{t('admin.search.clear')}</Button> : undefined} />
      ) : (
        <>
          <div className={`${a.tableWrap} ${res.refreshing ? a.dim : ''}`}>
            <table className={a.table}>
              <thead>
                <tr>
                  <th>{t('admin.customers.col.name')}</th>
                  <th className={a.hideSm}>{t('admin.customers.col.city')}</th>
                  <th>{t('admin.customers.col.orders')}</th>
                  <th className={a.hideSm}>{t('admin.customers.col.last')}</th>
                  <th className={a.end}>{t('admin.customers.col.spent')}</th>
                </tr>
              </thead>
              <tbody>
                {res.data.items.map((c) => (
                  <tr key={c.id}>
                    <td>
                      <span className={a.productCell}>
                        <span className={a.avatar}>{c.name.slice(0, 1)}</span>
                        <span>
                          <span className={a.cellMain}>{c.name}</span>
                          <small className={`${a.cellSub} ltr`}>{c.email}</small>
                        </span>
                      </span>
                    </td>
                    <td className={a.hideSm}>{c.city ?? t('admin.customers.never')}</td>
                    <td className="num">{c.orders}</td>
                    <td className={a.hideSm}>{c.lastOrderAt ? date(c.lastOrderAt, lang) : t('admin.customers.never')}</td>
                    <td className={a.end}>
                      <Money value={c.spent} size="sm" />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <Pagination page={res.data.page} pages={res.data.pages} onPage={(n) => setQuery({ page: n === 1 ? null : n })} />
        </>
      )}
    </>
  );
}
