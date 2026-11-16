import { useI18n } from '@pf/core/react/i18n';
import { Link } from '@pf/core/react/router';
import { useRef, useState, type CSSProperties } from 'react';
import type { Product } from '../api/types';
import { cart } from '../state/cart';
import { useWishlist, wishlist } from '../state/wishlist';
import { flyToCart } from './fly';
import { Icon } from './Icon';
import { ProductArt } from './ProductArt';
import { Badge, Money, Skeleton, Stars } from './ui';
import s from './card.module.css';

export function ProductCard({ product, index = 0 }: { product: Product; index?: number }) {
  const { l, t } = useI18n();
  const liked = useWishlist().has(product.id);
  const firstInStock = product.variants.find((v) => v.stock > 0) ?? product.variants[0];
  const [variant, setVariant] = useState(firstInStock);
  const addRef = useRef<HTMLButtonElement>(null);
  const soldOut = product.variants.every((v) => v.stock === 0);
  const tag = product.tags.includes('sale') ? 'sale' : product.tags.includes('new') ? 'new' : product.tags.includes('bestseller') ? 'bestseller' : null;

  // shared-element transition: the art on the card morphs into the product page hero
  const markTransition = (e: React.MouseEvent) => {
    const art = (e.currentTarget as HTMLElement).closest('article')?.querySelector<HTMLElement>('[data-art]');
    if (art) art.style.viewTransitionName = 'product-art';
  };

  return (
    <article className={s.card} style={{ '--i': index } as CSSProperties} data-soldout={soldOut || undefined}>
      <div className={s.stageWrap}>
      <Link to={`/p/${product.slug}?v=${variant.id}`} className={s.stage} onClick={markTransition} tabIndex={-1} aria-hidden="true">
        <span className={s.art} data-art>
          <ProductArt kind={product.art} color={variant.hex} />
        </span>
        <span className={s.shelf} />
      </Link>
      <div className={s.topRow}>
        {tag && <Badge tone={tag === 'sale' ? 'accent' : tag === 'new' ? 'green' : 'neutral'}>{t(`tag.${tag}`)}</Badge>}
        {soldOut && <Badge tone="neutral">{t('stock.out')}</Badge>}
        <button
          className={s.like}
          data-on={liked || undefined}
          onClick={() => wishlist.toggle(product.id, { added: t('product.liked'), removed: t('product.unliked'), failed: t('product.likeFailed') })}
          aria-pressed={liked}
          aria-label={liked ? t('product.unlike') : t('product.like')}
        >
          <Icon name="heart" size={18} />
        </button>
      </div>
      <button
        ref={addRef}
        className={s.quickAdd}
        disabled={variant.stock === 0}
        onClick={() => {
          cart.add(product.id, variant.id);
          flyToCart(addRef.current, variant.hex);
        }}
        aria-label={`${t('product.add')} — ${l(product.name)}, ${l(variant.name)}`}
      >
        <Icon name="plus" size={18} />
      </button>
      </div>
      <div className={s.body}>
        <h3>
          <Link to={`/p/${product.slug}?v=${variant.id}`} onClick={markTransition}>
            {l(product.name)}
          </Link>
        </h3>
        <p className={s.maker}>
          {l(product.artisan.name)} · {l(product.artisan.city)}
        </p>
        <div className={s.swatches} role="radiogroup" aria-label={t('shop.color')}>
          {product.variants.map((v) => (
            <button
              key={v.id}
              role="radio"
              aria-checked={v.id === variant.id}
              aria-label={l(v.name)}
              title={l(v.name)}
              style={{ background: v.hex }}
              data-out={v.stock === 0 || undefined}
              onClick={() => setVariant(v)}
            />
          ))}
        </div>
        <div className={s.foot}>
          <Money value={product.price} compare={product.compareAt} />
          <span className={s.rating}>
            <Stars value={product.rating} size={12} /> <span className="num">({product.reviewCount})</span>
          </span>
        </div>
      </div>
    </article>
  );
}

export function ProductCardSkeleton() {
  return (
    <div className={s.card} aria-hidden="true">
      <div className={s.stage}>
        <Skeleton w="62%" h="62%" r={999} className={s.skelArt} />
      </div>
      <div className={s.body}>
        <Skeleton w="75%" h={16} />
        <Skeleton w="45%" h={12} />
        <Skeleton w="35%" h={18} />
      </div>
    </div>
  );
}
