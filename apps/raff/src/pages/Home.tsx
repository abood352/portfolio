import { number } from '@pf/core/format';
import { useI18n } from '@pf/core/react/i18n';
import { useQuery } from '@pf/core/react/query';
import { Link, navigate, usePageMeta } from '@pf/core/react/router';
import type { CSSProperties } from 'react';
import { api } from '../api/services';
import type { ArtKind } from '../api/types';
import { Icon, type IconName } from '../components/Icon';
import { ProductArt } from '../components/ProductArt';
import { ProductCard, ProductCardSkeleton } from '../components/ProductCard';
import { Button, ErrorState, SaduBand, Skeleton } from '../components/ui';
import artisans from '../mock/data/artisans.json';
import p from './pages.module.css';

const categoryArt: Record<string, [ArtKind, string]> = {
  pottery: ['vase', '#b4532c'],
  palm: ['basket', '#c9a66b'],
  sadu: ['cushion', '#9b2a24'],
  hospitality: ['dallah', '#b8893c'],
  scent: ['burner', '#3a3431'],
  light: ['lantern', '#b8893c'],
};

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
            ? res.data.items.map((prod, i) => <ProductCard key={prod.id} product={prod} index={i} />)
            : Array.from({ length: 4 }, (_, i) => <ProductCardSkeleton key={i} />)}
        </div>
      )}
    </section>
  );
}

export default function Home() {
  const { t, l, lang } = useI18n();
  usePageMeta('', `${t('app.name')} — ${t('app.tagline')}`);
  const cats = useQuery('categories', api.catalog.categories, { staleMs: 300_000 });

  const promises: [IconName, string, string][] = [
    ['truck', t('home.promise.ship'), t('home.promise.ship.sub')],
    ['split', t('home.promise.pay'), t('home.promise.pay.sub')],
    ['return', t('home.promise.return'), t('home.promise.return.sub')],
  ];

  return (
    <>
      <section className={p.hero}>
        <div className={`container ${p.heroGrid}`}>
          <div className={p.heroText}>
            <p className={p.eyebrow}>
              <Icon name="sparkle" size={14} /> {t('home.eyebrow')}
            </p>
            <h1 className={p.heroTitle}>
              {t('home.title')
                .split('\n')
                .map((line, i) => (
                  <span key={i} style={{ '--d': `${i * 120}ms` } as CSSProperties}>
                    {line}
                  </span>
                ))}
            </h1>
            <p className={p.heroLead}>{t('home.lead')}</p>
            <div className={p.heroCtas}>
              <Button size="lg" onClick={() => navigate('/shop')}>
                {t('home.cta')} <Icon name="arrow-end" size={18} />
              </Button>
              <Button size="lg" variant="outline" onClick={() => document.getElementById('makers')?.scrollIntoView({ behavior: 'smooth' })}>
                {t('home.cta2')}
              </Button>
            </div>
            <dl className={p.heroStats}>
              <div>
                <dt>{t('home.stat.artisans')}</dt>
                <dd className="num">{number(6, lang)}</dd>
              </div>
              <div>
                <dt>{t('home.stat.pieces')}</dt>
                <dd className="num">{number(35, lang)}+</dd>
              </div>
              <div>
                <dt>{t('home.stat.cities')}</dt>
                <dd className="num">{number(180, lang)}+</dd>
              </div>
            </dl>
          </div>
          <div className={p.heroStage} aria-hidden="true">
            <div className={p.heroArch} />
            <div className={p.heroShelf}>
              <ProductArt kind="vase" color="#b4532c" className={p.heroA} />
              <ProductArt kind="dallah" color="#b8893c" className={p.heroB} />
              <ProductArt kind="basket" color="#c9a66b" accent="#9b2a24" className={p.heroC} />
            </div>
            <div className={p.heroPlank} />
            <ProductArt kind="finjan" color="#efe6d4" accent="#2f4a6d" className={p.heroD} />
          </div>
        </div>
      </section>

      <section className={`container ${p.promises}`} aria-label={t('home.promise.ship')}>
        {promises.map(([icon, title, sub]) => (
          <div key={title} className={`${p.promise} reveal`}>
            <span>
              <Icon name={icon} size={22} />
            </span>
            <div>
              <b>{title}</b>
              <small>{sub}</small>
            </div>
          </div>
        ))}
      </section>

      <section className={`container ${p.section}`}>
        <header className={p.sectionHead}>
          <h2>{t('home.categories')}</h2>
        </header>
        <div className={p.cats}>
          {cats.data
            ? cats.data.map((c, i) => (
                <Link key={c.id} to={`/shop?category=${c.id}`} className={`${p.cat} reveal`} style={{ '--i': i } as CSSProperties}>
                  <span className={p.catArt}>
                    <ProductArt kind={categoryArt[c.id][0]} color={categoryArt[c.id][1]} />
                  </span>
                  <b>{l(c.name)}</b>
                  <small className="num">{t('shop.results', { n: c.count })}</small>
                </Link>
              ))
            : Array.from({ length: 6 }, (_, i) => <Skeleton key={i} h={190} r={22} />)}
        </div>
      </section>

      <Rail title={t('home.bestsellers')} query={{ tag: 'bestseller', limit: 4 }} to="/shop?sort=popular" />

      <section className={p.story} id="makers">
        <SaduBand />
        <div className={`container ${p.storyGrid}`}>
          <div className="reveal">
            <h2>{t('home.story.title')}</h2>
            <p>{t('home.story.body')}</p>
          </div>
          <ul className={p.makers}>
            {artisans.map((a, i) => (
              <li key={a.id} className="reveal" style={{ '--i': i } as CSSProperties}>
                <span className={p.makerMark}>{l(a.name).slice(0, 1)}</span>
                <div>
                  <b>{l(a.name)}</b>
                  <small>
                    <Icon name="pin" size={13} /> {l(a.city)} · {t('home.since', { year: a.since })}
                  </small>
                </div>
              </li>
            ))}
          </ul>
        </div>
        <SaduBand />
      </section>

      <Rail title={t('home.new')} query={{ sort: 'newest', limit: 4 }} to="/shop?sort=newest" />
    </>
  );
}
