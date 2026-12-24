import { amount } from '@pf/core/format';
import { useI18n } from '@pf/core/react/i18n';
import { invalidate } from '@pf/core/react/query';
import { Link, navigate } from '@pf/core/react/router';
import { toast } from '@pf/core/react/toast';
import { useState } from 'react';
import { diffDays } from '../api/stay';
import { api } from '../api/services';
import type { UnitSummary } from '../api/types';
import { useUser } from '../state/session';
import { Icon } from './Icon';
import { NightStrip } from './NightStrip';
import { Skeleton } from './ui';
import { UnitArt } from './UnitArt';
import s from './card.module.css';

export function Rating({ value, count }: { value: number; count?: number }) {
  const { t } = useI18n();
  if (count === 0 || value === 0) return <span className={s.rating}>{t('card.new')}</span>;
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
    <article className={s.card} data-super={u.badges.includes('superhost') || undefined} data-index={index}>
      <div className={s.media}>
        <UnitArt category={u.category} palette={u.palette} seed={u.id} className={s.art} />
      </div>
      <div className={s.body}>
        <h3>
          <Link to={href ?? `/stay/${u.slug}`}>{l(u.title)}</Link>
        </h3>
        <p className={s.where}>
          {t(`cat.${u.category}`)}، {l(u.area)}، {l(u.cityName)}
          {u.badges.includes('superhost') && <b>{t('card.superhost')}</b>}
        </p>
        <p className={s.facts}>
          {[t('card.guests', { n: u.guests }), t('card.bedrooms', { n: u.bedrooms }), u.pool && t(`card.pool.${u.pool}`), u.audience === 'families' && t('aud.families'), u.instantBook && t('card.instant')].filter(Boolean).join('، ')}
        </p>
        <Rating value={u.rating} count={u.reviews} />
        <NightStrip weekday={u.weekday} weekend={u.weekend} />
      </div>
      <div className={s.end}>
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
        <FavButton u={u} />
      </div>
    </article>
  );
}

/** Same structure and line heights as UnitCard, so loaded cards take the skeleton's place without moving the page. */
export function UnitCardSkeleton() {
  return (
    <div className={s.card} aria-hidden="true">
      <div className={s.media}>
        <Skeleton h="100%" r={2} />
      </div>
      <div className={`${s.body} ${s.ghost}`}>
        <h3 className={s.line}>
          <span style={{ inlineSize: '50%' }} />
        </h3>
        <p className={`${s.where} ${s.line}`}>
          <span style={{ inlineSize: '40%' }} />
        </p>
        <p className={`${s.facts} ${s.line}`}>
          <span style={{ inlineSize: '70%' }} />
        </p>
        <span className={`${s.rating} ${s.line}`}>
          <span style={{ inlineSize: '30%' }} />
        </span>
        <NightStrip weekday={0} weekend={0} />
      </div>
      <div className={s.end}>
        <p className={`${s.price} ${s.line}`}>
          <span style={{ inlineSize: 96 }} />
        </p>
        <Skeleton w={44} h={44} />
      </div>
    </div>
  );
}
