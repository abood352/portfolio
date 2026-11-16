import { amount } from '@pf/core/format';
import { useI18n } from '@pf/core/react/i18n';
import { invalidate } from '@pf/core/react/query';
import { Link, navigate } from '@pf/core/react/router';
import { toast } from '@pf/core/react/toast';
import { useState, type CSSProperties } from 'react';
import { api } from '../api/services';
import type { RestaurantSummary } from '../api/types';
import { useUser } from '../state/session';
import { FoodArt, Logo } from './FoodArt';
import { Icon } from './Icon';
import { Skeleton } from './ui';
import s from './cards.module.css';

export function hourLabel(h: number, lang: 'ar' | 'en') {
  return new Intl.DateTimeFormat(lang === 'ar' ? 'ar-SA-u-nu-latn' : 'en-GB', { hour: 'numeric' }).format(new Date(2026, 0, 1, h % 24));
}

/** Heart with optimistic toggle; rolls back if the API refuses. */
export function FavButton({ r, className = '' }: { r: RestaurantSummary; className?: string }) {
  const { t } = useI18n();
  const user = useUser();
  const [on, setOn] = useState(r.favorite);
  return (
    <button
      className={`${s.fav} ${className}`}
      data-on={on || undefined}
      aria-pressed={on}
      aria-label={on ? t('r.unlike') : t('r.like')}
      onClick={async (e) => {
        e.preventDefault();
        e.stopPropagation();
        if (!user) {
          toast(t('r.likeLogin'), { tone: 'info', action: { label: t('nav.login'), run: () => navigate('/login') } });
          return;
        }
        const next = !on;
        setOn(next);
        try {
          await (next ? api.me.like(r.id) : api.me.unlike(r.id));
          invalidate('favorites');
          toast(next ? t('r.liked') : t('r.unliked'), { tone: 'info' });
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

export function RestaurantCard({ r, index = 0 }: { r: RestaurantSummary; index?: number }) {
  const { t, l, lang } = useI18n();
  return (
    <article className={s.card} data-closed={!r.open || undefined} style={{ '--i': index } as CSSProperties}>
      <div className={s.cover} style={{ background: `radial-gradient(120% 90% at 30% 20%, ${r.colors[1]}, ${r.colors[0]})` }}>
        <FoodArt kind={r.art} tint={r.colors[0]} className={s.coverArt} />
        <div className={s.badges}>
          {r.offer && (
            <span className={s.offer}>
              <Icon name="percent" size={13} /> {l(r.offer)}
            </span>
          )}
          {!r.offer && r.tags.includes('new') && <span className={s.newTag}>{t('r.new')}</span>}
        </div>
        <FavButton r={r} />
        {!r.open && <span className={s.closed}>{r.opensAt !== null ? t('r.opensAt', { h: hourLabel(r.opensAt, lang) }) : t('r.paused')}</span>}
      </div>
      <div className={s.body}>
        <Logo name={l(r.name)} colors={r.colors} size={46} />
        <div className={s.info}>
          <h3>
            <Link to={`/r/${r.slug}`}>{l(r.name)}</Link>
          </h3>
          <p className={s.meta}>
            <span className={s.rating}>
              <Icon name="star" size={13} /> <b className="num">{r.rating.toFixed(1)}</b> <span className="num">{t('r.reviews', { n: r.reviews > 999 ? `${(r.reviews / 1000).toFixed(1)}K` : r.reviews })}</span>
            </span>
            <span>·</span>
            <span>{l(r.cuisineName)}</span>
          </p>
          <p className={s.meta}>
            <span className="num">
              <Icon name="clock" size={13} /> {t('common.minRange', { a: r.eta[0], b: r.eta[1] })}
            </span>
            <span>·</span>
            {r.deliveryFee === 0 ? <b className={s.free}>{t('r.free')}</b> : <span className="num">{t('r.fee', { fee: `${amount(r.deliveryFee, lang)} ${t('common.sar')}` })}</span>}
          </p>
        </div>
      </div>
    </article>
  );
}

export function RestaurantCardSkeleton() {
  return (
    <div className={s.card} aria-hidden="true">
      <Skeleton h={150} r={22} />
      <div className={s.body}>
        <Skeleton w={46} h={46} r={14} />
        <div className={s.info}>
          <Skeleton w="60%" h={16} />
          <Skeleton w="80%" h={12} />
        </div>
      </div>
    </div>
  );
}
