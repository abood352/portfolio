import { useI18n } from '@pf/core/react/i18n';
import { Link } from '@pf/core/react/router';
import type { EventSummary } from '../api/types';
import { dayNum, eventTime, monthShort } from '../lib/fmt';
import { ribbonOf } from '../lib/event';
import { Icon } from './Icon';
import { Poster } from './Poster';
import { Money } from './ui';
import s from './eventcard.module.css';

export function EventCard({ event: e, index = 0, now }: { event: EventSummary; index?: number; now: number }) {
  const { t, l, lang } = useI18n();
  const ribbon = ribbonOf(e, now);
  return (
    <Link to={`/events/${e.slug}`} className={s.card} style={{ ['--i' as string]: Math.min(index, 9) }}>
      <div className={s.art}>
        <Poster event={e} variant="card" />
        {ribbon && (
          <span className={`${s.ribbon} ${s['r_' + ribbon.tone]}`}>
            <Icon name={ribbon.icon} size={14} /> {t(`ribbon.${ribbon.kind}`)}
          </span>
        )}
        <span className={s.date} aria-hidden="true">
          <b className="num">{dayNum(e.startsAt, lang)}</b>
          <small>{monthShort(e.startsAt, lang)}</small>
        </span>
      </div>
      <div className={s.body}>
        <h3>{l(e.title)}</h3>
        <p className={s.meta}>
          <Icon name="pin" size={15} /> {l(e.venue.name)} · {t(`city.${e.city}`)}
        </p>
        <p className={s.meta}>
          <Icon name="clock" size={15} /> <span className="num">{eventTime(e.startsAt, lang)}</span>
          <span className="sr-only">{`${t('card.date')}: ${dayNum(e.startsAt, lang)} ${monthShort(e.startsAt, lang)}`}</span>
        </p>
        <div className={s.foot}>
          {e.minPrice > 0 ? (
            <span className={s.price}>
              {t('card.from')} <Money value={e.minPrice} size="md" />
            </span>
          ) : (
            <span />
          )}
          {e.hot && (
            <span className={s.hot}>
              <Icon name="users" size={14} /> {t('card.queue')}
            </span>
          )}
        </div>
      </div>
    </Link>
  );
}

export function EventCardSkeleton() {
  return <div className={s.skel} aria-hidden="true" />;
}
