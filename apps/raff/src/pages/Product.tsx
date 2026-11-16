import { amount, date } from '@pf/core/format';
import { useI18n } from '@pf/core/react/i18n';
import { invalidate, useMutation, useQuery } from '@pf/core/react/query';
import { Link, navigate, setQuery, useLocation, usePageMeta } from '@pf/core/react/router';
import { toast } from '@pf/core/react/toast';
import { useEffect, useRef, useState, type CSSProperties } from 'react';
import { api } from '../api/services';
import type { Product as P } from '../api/types';
import { flyToCart } from '../components/fly';
import { Icon } from '../components/Icon';
import { ProductArt } from '../components/ProductArt';
import { ProductCard } from '../components/ProductCard';
import { Badge, Button, EmptyState, ErrorState, Money, Qty, Skeleton, Stars, ui } from '../components/ui';
import { cart } from '../state/cart';
import { useUser } from '../state/session';
import { useWishlist, wishlist } from '../state/wishlist';
import NotFound from './NotFound';
import p from './pages.module.css';

function Gallery({ product, hex }: { product: P; hex: string }) {
  const { l } = useI18n();
  const [view, setView] = useState(0);
  const views = [
    <ProductArt key="a" kind={product.art} color={hex} arch title={l(product.name)} />,
    <ProductArt key="b" kind={product.art} color={hex} style={{ transform: 'scale(1.9) translateY(4%)' }} />,
    <svg key="c" viewBox="0 0 200 200" aria-hidden="true">
      <g transform="translate(-34 22) scale(.62)">
        <ProductArt kind="finjan" color="#efe6d4" />
      </g>
      <g transform="translate(42 -6) scale(.8)">
        <ProductArt kind={product.art} color={hex} />
      </g>
      <rect x="10" y="160" width="180" height="6" rx="3" fill="var(--shelf)" />
    </svg>,
  ];
  return (
    <div className={p.gallery}>
      <div className={p.galleryStage} style={{ viewTransitionName: 'product-art' } as CSSProperties}>
        <div className={p.galleryArt} key={view}>
          {views[view]}
        </div>
      </div>
      <div className={p.thumbs} role="tablist">
        {views.map((v, i) => (
          <button key={i} role="tab" aria-selected={view === i} onClick={() => setView(i)} aria-label={String(i + 1)}>
            <span>{v}</span>
          </button>
        ))}
      </div>
    </div>
  );
}

function Reviews({ product }: { product: P }) {
  const { t, lang } = useI18n();
  const user = useUser();
  const [page, setPage] = useState(1);
  const res = useQuery(`reviews:${product.slug}:${page}`, () => api.catalog.reviews(product.slug, page));
  const [rating, setRating] = useState(5);
  const [body, setBody] = useState('');
  const post = useMutation((b: { rating: number; body: string }) => api.catalog.addReview(product.slug, b));

  return (
    <section className={p.reviews} id="reviews" aria-labelledby="reviews-title">
      <h2 id="reviews-title">{t('product.reviews')}</h2>
      {res.status === 'error' ? (
        <ErrorState error={res.error} onRetry={res.refetch} compact />
      ) : !res.data ? (
        <div className={p.reviewGrid}>
          <Skeleton h={160} r={16} />
          <div>
            <Skeleton h={80} r={12} />
            <Skeleton h={80} r={12} />
          </div>
        </div>
      ) : (
        <div className={p.reviewGrid}>
          <div className={p.reviewSummary}>
            <b className="num">{res.data.rating.toFixed(1)}</b>
            <Stars value={res.data.rating} size={18} />
            <span className={p.muted}>{t('product.reviews.count', { n: res.data.reviewCount })}</span>
            <ul>
              {res.data.breakdown.map((b) => (
                <li key={b.star}>
                  <span className="num">{b.star}★</span>
                  <i>
                    <i style={{ width: `${res.data!.reviewCount ? (b.count / res.data!.reviewCount) * 100 : 0}%` }} />
                  </i>
                  <span className="num">{b.count}</span>
                </li>
              ))}
            </ul>
          </div>
          <div>
            {user ? (
              <form
                className={p.reviewForm}
                onSubmit={async (e) => {
                  e.preventDefault();
                  try {
                    await post.mutate({ rating, body });
                    setBody('');
                    setPage(1);
                    invalidate(`reviews:${product.slug}`);
                    invalidate(`product:${product.slug}`);
                    toast(t('product.reviews.thanks'));
                  } catch {
                    toast(t('error.generic'), { tone: 'err' });
                  }
                }}
              >
                <div className={p.starPick} role="radiogroup" aria-label={t('product.reviews.write')}>
                  {[1, 2, 3, 4, 5].map((n) => (
                    <button type="button" key={n} role="radio" aria-checked={rating === n} data-on={n <= rating || undefined} onClick={() => setRating(n)} aria-label={String(n)}>
                      ★
                    </button>
                  ))}
                </div>
                <textarea className={ui.textarea} value={body} onChange={(e) => setBody(e.target.value)} placeholder={t('product.reviews.placeholder')} required minLength={4} aria-label={t('product.reviews.write')} />
                <Button type="submit" size="sm" loading={post.pending} disabled={body.trim().length < 4}>
                  {t('product.reviews.submit')}
                </Button>
              </form>
            ) : (
              <p className={p.signinHint}>
                <Link to={`/login?next=${encodeURIComponent(`/p/${product.slug}`)}`}>{t('product.reviews.signin')}</Link>
              </p>
            )}
            {res.data.items.length === 0 ? (
              <EmptyState title={t('product.reviews.empty')} />
            ) : (
              <ul className={p.reviewList}>
                {res.data.items.map((r) => (
                  <li key={r.id}>
                    <header>
                      <b>{r.author}</b>
                      {r.verified && (
                        <Badge tone="green">
                          <Icon name="check" size={12} /> {t('product.reviews.verified')}
                        </Badge>
                      )}
                      <span className={p.muted}>
                        {r.city && `${r.city} · `}
                        {date(r.createdAt, lang)}
                      </span>
                    </header>
                    <Stars value={r.rating} size={13} />
                    <p>{r.body}</p>
                  </li>
                ))}
              </ul>
            )}
            {res.data.page < res.data.pages && (
              <Button variant="ghost" size="sm" onClick={() => setPage((n) => n + 1)}>
                {t('product.reviews.more')}
              </Button>
            )}
          </div>
        </div>
      )}
    </section>
  );
}

export default function Product({ params }: { params: { slug: string } }) {
  const { t, l, lang } = useI18n();
  const { query } = useLocation();
  const res = useQuery(`product:${params.slug}`, () => api.catalog.product(params.slug));
  const related = useQuery(`related:${params.slug}`, () => api.catalog.related(params.slug));
  const product = res.data;
  const variant = product?.variants.find((v) => v.id === query.get('v')) ?? product?.variants.find((v) => v.stock > 0) ?? product?.variants[0];
  const [qty, setQty] = useState(1);
  const liked = useWishlist().has(product?.id ?? '');
  const addRef = useRef<HTMLButtonElement>(null);
  const [sticky, setSticky] = useState(false);
  const buyRef = useRef<HTMLDivElement>(null);

  usePageMeta(product ? l(product.name) : '', t('app.name'));
  useEffect(() => setQty(1), [variant?.id]);
  useEffect(() => {
    const el = buyRef.current;
    if (!el) return;
    const io = new IntersectionObserver(([e]) => setSticky(!e.isIntersecting && e.boundingClientRect.top < 0));
    io.observe(el);
    return () => io.disconnect();
  }, [product]);

  if (res.status === 'error' && res.error?.status === 404) return <NotFound />;
  if (res.status === 'error')
    return (
      <div className="container" style={{ paddingTop: 32 }}>
        <ErrorState error={res.error} onRetry={res.refetch} />
      </div>
    );

  if (!product || !variant)
    return (
      <div className={`container ${p.productPage}`} aria-busy="true">
        <Skeleton h={520} r={28} />
        <div className={p.buyBox}>
          <Skeleton w="40%" />
          <Skeleton w="80%" h={38} />
          <Skeleton w="30%" h={28} />
          <Skeleton h={120} r={16} />
          <Skeleton h={54} r={999} />
        </div>
      </div>
    );

  const add = (thenCheckout = false) => {
    cart.add(product.id, variant.id, qty);
    flyToCart(addRef.current, variant.hex);
    if (thenCheckout) navigate('/checkout');
    else toast(t('product.added'), { action: { label: t('nav.cart'), run: () => cart.open() } });
  };
  const share = async () => {
    const url = location.href;
    try {
      if (navigator.share) await navigator.share({ title: l(product.name), url });
      else {
        await navigator.clipboard.writeText(url);
        toast(t('product.copied'), { tone: 'info' });
      }
    } catch {
      /* user cancelled */
    }
  };
  const low = variant.stock > 0 && variant.stock <= 5;

  return (
    <>
      <nav className={`container ${p.crumbs}`} aria-label="breadcrumb">
        <Link to="/shop">{t('nav.shop')}</Link>
        <Icon name="chevron-end" size={14} />
        <Link to={`/shop?category=${product.category}`}>{t(`cat.${product.category}`)}</Link>
        <Icon name="chevron-end" size={14} />
        <span aria-current="page">{l(product.name)}</span>
      </nav>

      <div className={`container ${p.productPage}`}>
        <Gallery product={product} hex={variant.hex} />

        <div className={p.buyBox}>
          <p className={p.eyebrow}>
            {t('product.made', { name: l(product.artisan.name), city: l(product.artisan.city) })}
          </p>
          <h1 className={p.productTitle}>{l(product.name)}</h1>
          <a href="#reviews" className={p.ratingLink} onClick={(e) => (e.preventDefault(), document.getElementById('reviews')?.scrollIntoView({ behavior: 'smooth' }))}>
            <Stars value={product.rating} /> <span className="num">{product.rating.toFixed(1)}</span> · {t('product.reviews.count', { n: product.reviewCount })}
          </a>
          <p className={p.blurb}>{l(product.blurb)}</p>

          <div className={p.priceBlock}>
            <Money value={product.price} compare={product.compareAt} size="lg" />
            {product.compareAt && <Badge tone="accent">−{Math.round((1 - product.price / product.compareAt) * 100)}%</Badge>}
          </div>
          <p className={p.installments}>
            <Icon name="split" size={16} /> {t('product.installments', { amount: `${amount(+(product.price / 4).toFixed(2), lang)} ${t('common.sar')}` })}
          </p>

          <fieldset className={p.variantPick}>
            <legend>{t('product.color', { name: l(variant.name) })}</legend>
            <div role="radiogroup">
              {product.variants.map((v) => (
                <button
                  key={v.id}
                  role="radio"
                  aria-checked={v.id === variant.id}
                  aria-label={`${l(v.name)}${v.stock === 0 ? ` — ${t('stock.out')}` : ''}`}
                  data-out={v.stock === 0 || undefined}
                  onClick={() => setQuery({ v: v.id })}
                  style={{ '--c': v.hex } as CSSProperties}
                >
                  <i />
                </button>
              ))}
            </div>
          </fieldset>

          <p className={`${p.stock} ${variant.stock === 0 ? p.stockOut : low ? p.stockLow : ''}`} aria-live="polite">
            <i />
            {variant.stock === 0 ? t('product.outOfStock') : low ? t('stock.low', { n: variant.stock }) : t('stock.in')}
          </p>

          <div className={p.buyRow} ref={buyRef}>
            <Qty value={qty} onChange={setQty} max={Math.max(1, Math.min(10, variant.stock))} />
            <Button ref={addRef} size="lg" className={p.grow} disabled={variant.stock === 0} onClick={() => add()}>
              <Icon name="bag" size={18} /> {t('product.add')}
            </Button>
            <button
              className={p.roundBtn}
              data-on={liked || undefined}
              aria-pressed={liked}
              aria-label={liked ? t('product.unlike') : t('product.like')}
              onClick={() => wishlist.toggle(product.id, { added: t('product.liked'), removed: t('product.unliked'), failed: t('product.likeFailed') })}
            >
              <Icon name="heart" />
            </button>
            <button className={p.roundBtn} onClick={share} aria-label={t('product.share')}>
              <Icon name="share" />
            </button>
          </div>
          <Button variant="outline" block disabled={variant.stock === 0} onClick={() => add(true)}>
            {t('product.buyNow')}
          </Button>

          <dl className={p.specs}>
            <div>
              <dt>{t('product.material')}</dt>
              <dd>{l(product.material)}</dd>
            </div>
            <div>
              <dt>{t('product.size')}</dt>
              <dd>{l(product.size)}</dd>
            </div>
            <div>
              <dt>
                <Icon name="truck" size={16} /> {t('product.ship')}
              </dt>
              <dd>{t('product.ship.body')}</dd>
            </div>
          </dl>
        </div>
      </div>

      <div className="container">
        <Reviews product={product} />
        {related.data && related.data.length > 0 && (
          <section className={p.section}>
            <header className={p.sectionHead}>
              <h2>{t('product.related')}</h2>
            </header>
            <div className={p.productGrid}>
              {related.data.map((r, i) => (
                <ProductCard key={r.id} product={r} index={i} />
              ))}
            </div>
          </section>
        )}
      </div>

      <div className={p.stickyBuy} data-show={sticky || undefined} aria-hidden={!sticky}>
        <span className={p.stickyArt}>
          <ProductArt kind={product.art} color={variant.hex} />
        </span>
        <div>
          <b>{l(product.name)}</b>
          <Money value={product.price} size="sm" />
        </div>
        <Button size="md" disabled={variant.stock === 0} onClick={() => add()} tabIndex={sticky ? 0 : -1}>
          {t('product.add')}
        </Button>
      </div>
    </>
  );
}
