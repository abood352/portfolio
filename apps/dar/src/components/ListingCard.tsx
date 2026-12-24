import { amount } from '@pf/core/format';
import { useI18n } from '@pf/core/react/i18n';
import { invalidate } from '@pf/core/react/query';
import { Link, navigate } from '@pf/core/react/router';
import { toast } from '@pf/core/react/toast';
import { useEffect, useState } from 'react';
import { api } from '../api/services';
import type { ListingSummary } from '../api/types';
import { compare, useCompare } from '../state/compare';
import { useUser } from '../state/session';
import { bedsLabel } from './format';
import { Icon } from './Icon';
import { PropertyArt } from './PropertyArt';
import { Skeleton } from './ui';
import s from './card.module.css';

export function Price({ l, size = 'md' }: { l: Pick<ListingSummary, 'price' | 'purpose'>; size?: 'md' | 'lg' }) {
  const { t, lang } = useI18n();
  return (
    <span className={`${s.price} ${size === 'lg' ? s.priceLg : ''}`}>
      <b className="num">{amount(l.price, lang)}</b> <small>{t('common.sar')}</small>
      {l.purpose === 'rent' && <small> {t('common.perYear')}</small>}
    </span>
  );
}

export function MarketBadge({ delta }: { delta: number }) {
  const { t } = useI18n();
  if (Math.abs(delta) < 4) return <span className={s.fair}>{t('card.fair')}</span>;
  return delta < 0 ? <span className={s.below}>↓ {t('card.below', { n: -delta })}</span> : <span className={s.above}>↑ {t('card.above', { n: delta })}</span>;
}

export function FavButton({ l, className = '' }: { l: ListingSummary; className?: string }) {
  const { t } = useI18n();
  const user = useUser();
  const [on, setOn] = useState(l.favorite);
  // the card can outlive its first data (home snapshot, then the signed-in answer)
  useEffect(() => setOn(l.favorite), [l.favorite]);
  return (
    <button
      className={`${s.fav} ${className}`}
      data-on={on || undefined}
      aria-pressed={on}
      aria-label={on ? t('card.unlike') : t('card.like')}
      onClick={async (e) => {
        e.preventDefault();
        e.stopPropagation();
        if (!user) return toast(t('card.likeLogin'), { tone: 'info', action: { label: t('nav.login'), run: () => navigate('/login') } });
        const next = !on;
        setOn(next);
        try {
          await (next ? api.me.like(l.id) : api.me.unlike(l.id));
          invalidate('favorites');
          toast(next ? t('card.liked') : t('card.unliked'), { tone: 'info' });
        } catch {
          setOn(!next);
          toast(t('error.generic'), { tone: 'err' });
        }
      }}
    >
      <Icon name="heart" size={18} />
    </button>
  );
}

export function CompareButton({ id }: { id: string }) {
  const { t } = useI18n();
  const { ids } = useCompare();
  const on = ids.includes(id);
  return (
    <button
      className={s.cmp}
      aria-pressed={on}
      onClick={(e) => {
        e.preventDefault();
        e.stopPropagation();
        if (compare.toggle(id) === 'full') toast(t('card.compareFull'), { tone: 'err' });
      }}
    >
      <Icon name={on ? 'check' : 'plus'} size={14} /> {on ? t('card.compared') : t('card.compare')}
    </button>
  );
}

export function ListingCard({ l, active, onHover }: { l: ListingSummary; active?: boolean; onHover?: (id: string | null) => void }) {
  const { t, l: tl, lang } = useI18n();
  const fresh = Date.now() - Date.parse(l.createdAt) < 7 * 864e5;
  return (
    <article className={s.card} data-active={active || undefined} data-closed={l.status !== 'active' || undefined} onPointerEnter={() => onHover?.(l.id)} onPointerLeave={() => onHover?.(null)}>
      <div className={s.media}>
        <PropertyArt type={l.type} palette={l.palette} seed={l.id} className={s.art} />
      </div>
      <div className={s.body}>
        <h3>
          <Link to={`/l/${l.id}`}>{tl(l.title)}</Link>
        </h3>
        <p className={s.meta}>
          {[
            tl(l.districtName),
            `${amount(l.area, lang)} ${t('common.m2')}`,
            l.type !== 'land' && bedsLabel(l.bedrooms, lang),
            t(`purpose.${l.purpose}`),
            l.status !== 'active' && t(`status.${l.status}`),
            l.featured && t('card.featured'),
            fresh && t('card.new'),
          ]
            .filter(Boolean)
            .join(' · ')}
        </p>
        <MarketBadge delta={l.marketDelta} />
      </div>
      <div className={s.end}>
        <Price l={l} />
        <span className="num">{t('l.ppm', { n: amount(Math.round(l.price / l.area), lang) })}</span>
        <div className={s.tools}>
          <CompareButton id={l.id} />
          <FavButton l={l} />
        </div>
      </div>
    </article>
  );
}

export function ListingCardSkeleton() {
  return (
    <div className={s.card} aria-hidden="true">
      <Skeleton w="100%" h={56} r={4} />
      <div className={s.body}>
        <Skeleton w="70%" h={14} />
        <Skeleton w="45%" h={12} />
      </div>
    </div>
  );
}
