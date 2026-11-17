import { amount } from '@pf/core/format';
import { useI18n } from '@pf/core/react/i18n';
import { invalidate } from '@pf/core/react/query';
import { Link, navigate } from '@pf/core/react/router';
import { toast } from '@pf/core/react/toast';
import { useState, type CSSProperties } from 'react';
import { api } from '../api/services';
import type { ListingSummary } from '../api/types';
import { compare, useCompare } from '../state/compare';
import { useUser } from '../state/session';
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

export function ListingCard({ l, index = 0, active, onHover }: { l: ListingSummary; index?: number; active?: boolean; onHover?: (id: string | null) => void }) {
  const { t, l: tl, lang } = useI18n();
  const fresh = Date.now() - Date.parse(l.createdAt) < 7 * 864e5;
  return (
    <article className={s.card} data-active={active || undefined} data-closed={l.status !== 'active' || undefined} style={{ '--i': index } as CSSProperties} onPointerEnter={() => onHover?.(l.id)} onPointerLeave={() => onHover?.(null)}>
      <div className={s.media}>
        <PropertyArt type={l.type} palette={l.palette} seed={l.id} className={s.art} />
        <div className={s.badges}>
          {l.featured && <span className={s.featured}>{t('card.featured')}</span>}
          {fresh && <span className={s.new}>{t('card.new')}</span>}
          <span className={s.purpose} data-p={l.purpose}>
            {t(`purpose.${l.purpose}`)}
          </span>
        </div>
        <FavButton l={l} />
        {l.status !== 'active' && <span className={s.closedTag}>{t(`status.${l.status}`)}</span>}
      </div>
      <div className={s.body}>
        <Price l={l} />
        <h3>
          <Link to={`/l/${l.id}`}>{tl(l.title)}</Link>
        </h3>
        <p className={s.meta}>
          <Icon name="pin" size={14} /> {tl(l.districtName)}
        </p>
        <ul className={s.facts}>
          {l.type !== 'land' && (
            <>
              <li>
                <Icon name="bed" size={15} /> <span className="num">{l.bedrooms}</span>
              </li>
              <li>
                <Icon name="bath" size={15} /> <span className="num">{l.bathrooms}</span>
              </li>
            </>
          )}
          <li>
            <Icon name="ruler" size={15} /> <span className="num">{amount(l.area, lang)}</span> {t('common.m2')}
          </li>
        </ul>
        <div className={s.foot}>
          <MarketBadge delta={l.marketDelta} />
          <CompareButton id={l.id} />
        </div>
      </div>
    </article>
  );
}

export function ListingCardSkeleton() {
  return (
    <div className={s.card} aria-hidden="true">
      <Skeleton h={180} r={14} />
      <div className={s.body}>
        <Skeleton w="45%" h={20} />
        <Skeleton w="85%" h={14} />
        <Skeleton w="60%" h={12} />
      </div>
    </div>
  );
}
