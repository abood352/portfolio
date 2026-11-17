import { amount } from '@pf/core/format';
import { useI18n } from '@pf/core/react/i18n';
import { invalidate } from '@pf/core/react/query';
import { Link, navigate } from '@pf/core/react/router';
import { toast } from '@pf/core/react/toast';
import { useState, type CSSProperties } from 'react';
import { diffDays } from '../api/stay';
import { api } from '../api/services';
import type { UnitSummary } from '../api/types';
import { useUser } from '../state/session';
import { Icon } from './Icon';
import { Skeleton } from './ui';
import { UnitArt } from './UnitArt';
import s from './card.module.css';

export function Rating({ value, count }: { value: number; count?: number }) {
  const { t } = useI18n();
  return (
    <span className={s.rating}>
      <Icon name="star" size={14} />
      <b className="num">{value.toFixed(2)}</b>
      {count !== undefined && <span className="num">({t('unit.reviewsN', { n: count })})</span>}
    </span>
  );
}

export function FavButton({ u, className = '' }: { u: Pick<UnitSummary, 'id' | 'favorite'>; className?: string }) {
  const { t } = useI18n();
  const user = useUser();
  const [on, setOn] = useState(u.favorite);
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
          await (next ? api.me.like(u.id) : api.me.unlike(u.id));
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

export function UnitCard({ u, index = 0, stay, href }: { u: UnitSummary; index?: number; stay?: { checkIn: string; checkOut: string } | null; href?: string }) {
  const { t, l, lang } = useI18n();
  const nights = stay ? diffDays(stay.checkIn, stay.checkOut) : 0;
  return (
    <article className={s.card} style={{ '--i': index } as CSSProperties}>
      <div className={s.media}>
        <UnitArt category={u.category} palette={u.palette} seed={u.id} className={s.art} />
        <div className={s.badges}>
          {u.badges.includes('superhost') && (
            <span className={s.super}>
              <Icon name="star" size={12} /> {t('card.superhost')}
            </span>
          )}
          {u.badges.includes('new') && <span className={s.new}>{t('card.new')}</span>}
          {u.instantBook && (
            <span className={s.instant} title={t('card.instant')}>
              <Icon name="bolt" size={12} /> <span>{t('card.instant')}</span>
            </span>
          )}
        </div>
        <FavButton u={u} />
      </div>
      <div className={s.body}>
        <div className={s.top}>
          <span className={s.where}>
            {t(`cat.${u.category}`)} · {l(u.area)}، {l(u.cityName)}
          </span>
          <Rating value={u.rating} />
        </div>
        <h3>
          <Link to={href ?? `/stay/${u.slug}`}>{l(u.title)}</Link>
        </h3>
        <ul className={s.facts}>
          <li>
            <Icon name="users" size={14} /> <span className="num">{t('card.guests', { n: u.guests })}</span>
          </li>
          <li>
            <Icon name="bed" size={14} /> <span className="num">{t('card.bedrooms', { n: u.bedrooms })}</span>
          </li>
          {u.pool && (
            <li>
              <Icon name="pool" size={14} /> {t(`card.pool.${u.pool}`)}
            </li>
          )}
          {u.audience === 'families' && (
            <li>
              <Icon name="child" size={14} /> {t('aud.families')}
            </li>
          )}
        </ul>
        <p className={s.price}>
          {u.stayTotal !== null && nights ? (
            <>
              <b className="num">{amount(u.stayTotal, lang)}</b> <span>{t('common.sar')}</span> <small>{t('card.forNights', { n: nights })}</small>
            </>
          ) : (
            <>
              <small>{t('card.from')}</small> <b className="num">{amount(u.fromPrice, lang)}</b> <span>{t('common.sar')}</span> <small>{t('card.perNight')}</small>
            </>
          )}
        </p>
      </div>
    </article>
  );
}

export function UnitCardSkeleton() {
  return (
    <div className={s.card} aria-hidden="true">
      <Skeleton h={200} r={22} />
      <div className={s.body}>
        <Skeleton w="50%" h={12} />
        <Skeleton w="80%" h={18} />
        <Skeleton w="60%" h={12} />
        <Skeleton w="40%" h={18} />
      </div>
    </div>
  );
}
