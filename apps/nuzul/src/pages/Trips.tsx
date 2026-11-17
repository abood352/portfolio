import { useI18n } from '@pf/core/react/i18n';
import { useQuery } from '@pf/core/react/query';
import { Link, navigate, setQuery, usePageMeta, useLocation } from '@pf/core/react/router';
import { useEffect } from 'react';
import { diffDays, today } from '../api/stay';
import { api } from '../api/services';
import type { Booking } from '../api/types';
import { Icon } from '../components/Icon';
import { DatesLabel } from '../components/TripBar';
import { Badge, Button, EmptyState, ErrorState, Skeleton } from '../components/ui';
import { UnitArt } from '../components/UnitArt';
import { useUser } from '../state/session';
import p from './pages.module.css';

export function useRequireUser(next: string) {
  const user = useUser();
  useEffect(() => {
    if (!user) navigate(`/login?next=${encodeURIComponent(next)}`, { replace: true });
  }, [user, next]);
  return user;
}

export const STATUS_TONE: Record<Booking['status'], 'neutral' | 'accent' | 'green' | 'warn' | 'danger'> = {
  pending: 'warn',
  confirmed: 'green',
  declined: 'danger',
  cancelled: 'neutral',
  completed: 'accent',
};

const TABS = ['upcoming', 'past', 'cancelled'] as const;

export default function Trips() {
  const { t } = useI18n();
  usePageMeta(t('trips.title'), t('app.name'));
  const user = useRequireUser('/trips');
  const { query } = useLocation();
  const tab = (TABS as readonly string[]).includes(query.get('tab') ?? '') ? (query.get('tab') as (typeof TABS)[number]) : 'upcoming';
  const q = useQuery(user ? 'bookings' : null, api.bookings.mine, { refetchMs: 15_000 });
  if (!user) return null;

  const t0 = today();
  const groups = {
    upcoming: (q.data ?? []).filter((b) => (b.status === 'confirmed' || b.status === 'pending') && b.checkOut >= t0),
    past: (q.data ?? []).filter((b) => b.status === 'completed').reverse(),
    cancelled: (q.data ?? []).filter((b) => b.status === 'cancelled' || b.status === 'declined').reverse(),
  };
  const list = groups[tab];

  return (
    <div className={`container ${p.page}`}>
      <h1 className={p.pageTitle}>{t('trips.title')}</h1>
      <div className={p.tabs} role="tablist">
        {TABS.map((x) => (
          <button key={x} role="tab" aria-selected={tab === x} onClick={() => setQuery({ tab: x === 'upcoming' ? null : x })}>
            {t(`trips.${x}`)}
            {q.data && <span className="num">{groups[x].length}</span>}
          </button>
        ))}
      </div>
      {q.status === 'error' ? (
        <ErrorState error={q.error} onRetry={q.refetch} />
      ) : !q.data ? (
        <div className={p.tripList}>
          {Array.from({ length: 2 }, (_, i) => (
            <Skeleton key={i} h={130} r={22} />
          ))}
        </div>
      ) : !list.length ? (
        <EmptyState art={<Icon name="tent" size={44} />} title={t(`trips.empty.${tab}`)} body={tab === 'upcoming' ? t('trips.empty.body') : undefined} action={tab === 'upcoming' ? <Button onClick={() => navigate('/search')}>{t('error.404.cta')}</Button> : undefined} />
      ) : (
        <ul className={p.tripList}>
          {list.map((b, i) => (
            <TripRow key={b.id} b={b} index={i} />
          ))}
        </ul>
      )}
    </div>
  );
}

function TripRow({ b, index }: { b: Booking; index: number }) {
  const { t, l } = useI18n();
  const t0 = today();
  const live = b.status === 'confirmed' && b.checkIn <= t0 && b.checkOut >= t0;
  const days = diffDays(t0, b.checkIn);
  return (
    <li className={p.tripRow} style={{ animationDelay: `${index * 50}ms` }} data-live={live || undefined}>
      <UnitArt category={b.unit.category} palette={b.unit.palette} seed={b.unit.id} className={p.tripArt} />
      <div className={p.tripBody}>
        <div className={p.tripTop}>
          <Badge tone={STATUS_TONE[b.status]}>{live ? t('trips.live') : t(`status.${b.status}`)}</Badge>
          <span className="num ltr">{b.code}</span>
        </div>
        <h2>
          <Link to={`/trips/${b.id}`}>{l(b.unit.title)}</Link>
        </h2>
        <p className={p.sub}>
          {l(b.unit.area)}، {l(b.unit.cityName)}
        </p>
        <p className={p.tripDates}>
          <Icon name="calendar" size={15} /> <DatesLabel checkIn={b.checkIn} checkOut={b.checkOut} />
        </p>
      </div>
      <div className={p.tripSide}>
        {b.status === 'confirmed' && !live && days > 0 && <span className={p.countdown}>{t('trips.inDays', { n: days })}</span>}
        {live && b.accessCode && (
          <span className={p.codeChip}>
            <Icon name="key" size={14} /> <span className="num ltr">{b.accessCode}</span>
          </span>
        )}
        {b.status === 'completed' && !b.review && <span className={p.reviewNudge}>{t('trips.rate')}</span>}
        <Icon name="chevron-end" size={18} className="flip" />
      </div>
    </li>
  );
}
