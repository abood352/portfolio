import { useI18n } from '@pf/core/react/i18n';
import { useQuery } from '@pf/core/react/query';
import { Link, usePageMeta } from '@pf/core/react/router';
import { api } from '../api/services';
import { Icon } from '../components/Icon';
import { ProductCard, ProductCardSkeleton } from '../components/ProductCard';
import { ErrorState, Skeleton } from '../components/ui';
import artisans from '../mock/data/artisans.json';
import p from './pages.module.css';

function Rail({ title, query, to }: { title: string; query: Parameters<typeof api.catalog.products>[0]; to: string }) {
  const { t } = useI18n();
  const res = useQuery(`products:${JSON.stringify(query)}`, () => api.catalog.products(query));
  return (
    <section className={`container ${p.section}`}>
      <header className={p.sectionHead}>
        <h2>{title}</h2>
        <Link to={to} className={p.more}>
          {t('common.seeAll')} <Icon name="arrow-end" size={16} />
        </Link>
      </header>
      {res.status === 'error' ? (
        <ErrorState error={res.error} onRetry={res.refetch} />
      ) : (
        <div className={p.productGrid}>
          {res.data
            ? res.data.items.map((prod) => <ProductCard key={prod.id} product={prod} />)
            : Array.from({ length: 4 }, (_, i) => <ProductCardSkeleton key={i} />)}
        </div>
      )}
    </section>
  );
}

export default function Home() {
  const { t, l } = useI18n();
  usePageMeta('', `${t('app.name')} · ${t('app.tagline')}`);
  const cats = useQuery('categories', api.catalog.categories, { staleMs: 300_000 });

  return (
    <>
      <div className={`container ${p.home}`}>
        <h1 className="sr-only">{t('app.tagline')}</h1>
        <nav className={p.cats} aria-label={t('home.categories')}>
          {cats.data
            ? cats.data.map((c) => (
                <Link key={c.id} to={`/shop?category=${c.id}`} className={p.cat}>
                  <b>{l(c.name)}</b>
                  <small className="num">{t('shop.results', { n: c.count })}</small>
                </Link>
              ))
            : Array.from({ length: 6 }, (_, i) => <Skeleton key={i} h={72} r={12} />)}
        </nav>
      </div>

      <Rail title={t('home.bestsellers')} query={{ tag: 'bestseller', limit: 4 }} to="/shop?sort=popular" />

      <p className={`container ${p.promiseLine}`}>{t('home.promises')}</p>

      <Rail title={t('home.new')} query={{ sort: 'newest', limit: 4 }} to="/shop?sort=newest" />

      <section className={`container ${p.section}`} id="makers">
        <header className={p.sectionHead}>
          <h2>{t('home.story.title')}</h2>
        </header>
        <ul className={p.makers}>
          {artisans.map((a) => (
            <li key={a.id}>
              <b>{l(a.name)}</b>
              <small>
                {l(a.city)} · {t('home.since', { year: a.since })}
              </small>
            </li>
          ))}
        </ul>
      </section>
    </>
  );
}
