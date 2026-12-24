import { amount } from '@pf/core/format';
import { useI18n } from '@pf/core/react/i18n';
import { invalidate } from '@pf/core/react/query';
import { Link, navigate } from '@pf/core/react/router';
import { toast } from '@pf/core/react/toast';
import { useState } from 'react';
import { api } from '../api/services';
import type { RestaurantSummary } from '../api/types';
import { useUser } from '../state/session';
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

export function RestaurantCard({ r }: { r: RestaurantSummary }) {
  const { t, l, lang } = useI18n();
  const note = !r.open ? (r.opensAt !== null ? t('r.opensAt', { h: hourLabel(r.opensAt, lang) }) : t('r.paused')) : r.offer ? l(r.offer) : r.tags.includes('new') ? t('r.new') : '';
  return (
    <article className={s.card} data-closed={!r.open || undefined}>
      <div className={s.info}>
        <h3>
          <Link to={`/r/${r.slug}`}>{l(r.name)}</Link>
        </h3>
        <p className={s.meta}>
          <span>{l(r.cuisineName)}</span>
          <span className="num">
            <b>{r.rating.toFixed(1)}</b> {t('r.reviews', { n: r.reviews })}
          </span>
          <span className="num">{t('common.minRange', { a: r.eta[0], b: r.eta[1] })}</span>
          {r.deliveryFee === 0 ? <span className={s.free}>{t('r.free')}</span> : <span className="num">{t('r.fee', { fee: `${amount(r.deliveryFee, lang)} ${t('common.sar')}` })}</span>}
        </p>
        {note && <p className={s.note}>{note}</p>}
      </div>
      <FavButton r={r} />
    </article>
  );
}

export function RestaurantCardSkeleton() {
  return (
    <div className={`${s.card} ${s.ghost}`} aria-hidden="true">
      <div className={s.info}>
        <Skeleton w="50%" h={18} />
        <Skeleton w="80%" h={12} />
      </div>
    </div>
  );
}
