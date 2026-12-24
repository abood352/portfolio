import { useI18n } from '@pf/core/react/i18n';
import { useQuery } from '@pf/core/react/query';
import { setQuery, useLocation, usePageMeta } from '@pf/core/react/router';
import { useEffect, useRef, useState } from 'react';
import { api, type ProductQuery } from '../api/services';
import type { Page, Product } from '../api/types';
import { Icon } from '../components/Icon';
import { ProductArt } from '../components/ProductArt';
import { ProductCard, ProductCardSkeleton } from '../components/ProductCard';
import { Button, EmptyState, ErrorState, Pagination, SelectField } from '../components/ui';
import colors from '../mock/data/colors.json';
import categories from '../mock/data/categories.json';
import p from './pages.module.css';

const SORTS = ['popular', 'newest', 'price_asc', 'price_desc', 'rating'] as const;
const PRICE_PRESETS: [number | null, number | null][] = [
  [null, 100],
  [100, 250],
  [250, null],
];

function Filters({ query, onDone }: { query: URLSearchParams; onDone?: () => void }) {
  const { t, l, lang } = useI18n();
  const cats = useQuery('categories', api.catalog.categories, { staleMs: 300_000 });
  const selectedCats = (query.get('category') ?? '').split(',').filter(Boolean);
  const selectedColors = (query.get('color') ?? '').split(',').filter(Boolean);
  const [min, setMin] = useState(query.get('min') ?? '');
  const [max, setMax] = useState(query.get('max') ?? '');

  const toggle = (key: 'category' | 'color', list: string[], value: string) => {
    const next = list.includes(value) ? list.filter((x) => x !== value) : [...list, value];
    setQuery({ [key]: next.join(',') || null, page: null });
  };

  return (
    <div className={p.filters}>
      <fieldset>
        <legend>{t('shop.category')}</legend>
        <div className={p.chips}>
          {cats.data?.map((c) => (
            <button key={c.id} aria-pressed={selectedCats.includes(c.id)} onClick={() => toggle('category', selectedCats, c.id)}>
              {l(c.name)} <span className="num">{c.count}</span>
            </button>
          ))}
        </div>
      </fieldset>
      <fieldset>
        <legend>{t('shop.price')}</legend>
        <div className={p.chips}>
          {PRICE_PRESETS.map(([a, b]) => {
            const on = (query.get('min') ?? '') === String(a ?? '') && (query.get('max') ?? '') === String(b ?? '');
            const label = a === null ? t('shop.price.under', { n: b! }) : b === null ? t('shop.price.over', { n: a }) : `${a}–${b}`;
            return (
              <button
                key={label}
                aria-pressed={on}
                onClick={() => {
                  setMin(on ? '' : String(a ?? ''));
                  setMax(on ? '' : String(b ?? ''));
                  setQuery({ min: on ? null : a, max: on ? null : b, page: null });
                }}
              >
                <span className="num">{label}</span> {t('common.sar')}
              </button>
            );
          })}
        </div>
        <form
          className={p.priceRow}
          onSubmit={(e) => {
            e.preventDefault();
            setQuery({ min: min || null, max: max || null, page: null });
          }}
        >
          <input inputMode="numeric" value={min} onChange={(e) => setMin(e.target.value.replace(/\D/g, ''))} placeholder={t('shop.price.min')} aria-label={t('shop.price.min')} />
          <span>—</span>
          <input inputMode="numeric" value={max} onChange={(e) => setMax(e.target.value.replace(/\D/g, ''))} placeholder={t('shop.price.max')} aria-label={t('shop.price.max')} />
          <button type="submit" aria-label={t('cart.coupon.apply')}>
            <Icon name="arrow-end" size={16} />
          </button>
        </form>
      </fieldset>
      <fieldset>
        <legend>{t('shop.color')}</legend>
        <div className={p.colorGrid}>
          {Object.entries(colors).map(([id, c]) => (
            <button key={id} aria-pressed={selectedColors.includes(id)} onClick={() => toggle('color', selectedColors, id)} title={c.name[lang]}>
              <i style={{ background: c.hex }} />
              <span>{c.name[lang]}</span>
            </button>
          ))}
        </div>
      </fieldset>
      <label className={p.switch}>
        <input type="checkbox" checked={query.get('stock') === '1'} onChange={(e) => setQuery({ stock: e.target.checked ? 1 : null, page: null })} />
        <span aria-hidden="true" />
        {t('shop.inStock')}
      </label>
      {onDone && (
        <Button block onClick={onDone}>
          {t('common.close')}
        </Button>
      )}
    </div>
  );
}

export default function Shop() {
  const { t } = useI18n();
  const { query } = useLocation();
  const [sheet, setSheet] = useState(false);
  const q = query.get('q') ?? '';
  const sort = (SORTS as readonly string[]).includes(query.get('sort') ?? '') ? (query.get('sort') as ProductQuery['sort']) : 'popular';
  const params: ProductQuery = {
    q: q || undefined,
    category: query.get('category') || undefined,
    color: query.get('color') || undefined,
    minPrice: Number(query.get('min')) || undefined,
    maxPrice: Number(query.get('max')) || undefined,
    inStock: query.get('stock') === '1' || undefined,
    tag: query.get('tag') || undefined,
    sort,
    page: Number(query.get('page')) || 1,
    limit: 12,
  };
  const key = `products:${JSON.stringify(params)}`;
  const res = useQuery(key, () => api.catalog.products(params));
  // keep the previous page visible (dimmed) while the next one loads
  const last = useRef<Page<Product> | undefined>(undefined);
  if (res.data) last.current = res.data;
  const data = res.data ?? last.current;
  const refreshing = res.status === 'loading' && !!last.current;
  const activeCount = ['category', 'color', 'min', 'max', 'stock', 'tag'].filter((k) => query.get(k)).length;

  usePageMeta(q ? t('shop.search', { q }) : t('shop.title'), t('app.name'));
  useEffect(() => {
    document.documentElement.style.overflow = sheet ? 'hidden' : '';
    return () => void (document.documentElement.style.overflow = '');
  }, [sheet]);

  return (
    <div className={`container ${p.shop}`}>
      <header className={p.shopHead}>
        <div>
          <h1>{q ? t('shop.search', { q }) : t('shop.title')}</h1>
          <p className={`${p.muted} num`} aria-live="polite">
            {data ? t('shop.results', { n: data.total }) : t('common.loading')}
          </p>
        </div>
        <div className={p.shopTools}>
          <button className={p.filterBtn} onClick={() => setSheet(true)} aria-expanded={sheet}>
            <Icon name="filter" size={18} /> {t('shop.filters')}
            {activeCount > 0 && <span className="num">{activeCount}</span>}
          </button>
          <SelectField label={t('shop.sort')} value={sort} onChange={(e) => setQuery({ sort: e.target.value === 'popular' ? null : e.target.value, page: null })} className={p.sortField}>
            {SORTS.map((s) => (
              <option key={s} value={s}>
                {t(`shop.sort.${s}`)}
              </option>
            ))}
          </SelectField>
        </div>
      </header>

      <nav className={p.catScroll} aria-label={t('home.categories')}>
        {[null, ...categories.map((c) => c.id)].map((id) => (
          <button key={id ?? 'all'} aria-pressed={(query.get('category') || null) === id} onClick={() => setQuery({ category: id, page: null })}>
            {id ? t(`cat.${id}`) : t('common.all')}
          </button>
        ))}
      </nav>

      <div className={p.shopBody}>
        <aside className={p.sidebar} aria-label={t('shop.filters')}>
          <div className={p.sidebarHead}>
            <h2>{t('shop.filters')}</h2>
            {activeCount > 0 && (
              <button className={p.link} onClick={() => setQuery({ category: null, color: null, min: null, max: null, stock: null, tag: null, page: null })}>
                {t('shop.filters.clear')}
              </button>
            )}
          </div>
          <Filters query={query} key={query.toString()} />
        </aside>

        <section aria-busy={res.status === 'loading'}>
          {res.status === 'error' && !data ? (
            <ErrorState error={res.error} onRetry={res.refetch} />
          ) : !data ? (
            <div className={p.productGrid}>
              {Array.from({ length: 6 }, (_, i) => (
                <ProductCardSkeleton key={i} />
              ))}
            </div>
          ) : data.items.length === 0 ? (
            <EmptyState
              art={<ProductArt kind="basket" color="#c9a66b" />}
              title={t('shop.empty.title')}
              body={t('shop.empty.body')}
              action={
                <Button variant="outline" onClick={() => setQuery({ q: null, category: null, color: null, min: null, max: null, stock: null, tag: null, page: null })}>
                  {t('shop.filters.clear')}
                </Button>
              }
            />
          ) : (
            <>
              <div className={`${p.productGrid} ${refreshing ? p.dim : ''}`} key={data.page + key}>
                {data.items.map((prod) => (
                  <ProductCard key={prod.id} product={prod} />
                ))}
              </div>
              <Pagination
                page={data.page}
                pages={data.pages}
                onPage={(n) => {
                  setQuery({ page: n === 1 ? null : n });
                  window.scrollTo({ top: 0, behavior: 'smooth' });
                }}
              />
            </>
          )}
        </section>
      </div>

      {sheet && (
        <div className={p.filterSheet} role="dialog" aria-modal="true" aria-label={t('shop.filters')}>
          <button className={p.sheetBackdrop} onClick={() => setSheet(false)} aria-label={t('common.close')} tabIndex={-1} />
          <div className={p.sheetBody}>
            <div className={p.sidebarHead}>
              <h2>{t('shop.filters')}</h2>
              <button className={p.link} onClick={() => setQuery({ category: null, color: null, min: null, max: null, stock: null, tag: null, page: null })}>
                {t('shop.filters.clear')}
              </button>
            </div>
            <Filters query={query} key={query.toString()} onDone={() => setSheet(false)} />
          </div>
        </div>
      )}
    </div>
  );
}
