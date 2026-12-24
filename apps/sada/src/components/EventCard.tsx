import { useI18n } from '@pf/core/react/i18n';
import { Link } from '@pf/core/react/router';
import type { EventSummary } from '../api/types';
import { dayNum, eventTime, monthShort } from '../lib/fmt';
import { ribbonOf } from '../lib/event';
import { Icon } from './Icon';
import { Money } from './ui';
import s from './eventcard.module.css';

/** One listing line: date block, title and venue, time, price, status. */
export function EventCard({ event: e, now }: { event: EventSummary; now: number }) {
  const { t, l, lang } = useI18n();
  const ribbon = ribbonOf(e, now);
  return (
    <Link to={`/events/${e.slug}`} className={s.row}>
      <span className={s.date}>
        <b className="num">{dayNum(e.startsAt, lang)}</b>
        <small>{monthShort(e.startsAt, lang)}</small>
      </span>
      <span className={s.main}>
        <h3>{l(e.title)}</h3>
        <span>
          {l(e.venue.name)} · {t(`city.${e.city}`)}
        </span>
      </span>
      <span className={`num ${s.time}`}>{eventTime(e.startsAt, lang)}</span>
      <span className={s.price}>
        {e.minPrice > 0 && (
          <>
            <small>{t('card.from')}</small> <Money value={e.minPrice} size="md" />
          </>
        )}
      </span>
      <span className={s.status}>
        {ribbon && (
          <span className={s['r_' + ribbon.tone]}>
            <Icon name={ribbon.icon} size={14} /> {t(`ribbon.${ribbon.kind}`)}
          </span>
        )}
        {e.hot && (
          <span>
            <Icon name="users" size={14} /> {t('card.queue')}
          </span>
        )}
      </span>
    </Link>
  );
}

export function EventCardSkeleton() {
  return <div className={s.skel} aria-hidden="true" />;
}
