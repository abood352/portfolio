import { useI18n } from '@pf/core/react/i18n';
import { useQuery } from '@pf/core/react/query';
import { Link, usePageMeta } from '@pf/core/react/router';
import { api } from '../api/services';
import type { Category } from '../api/types';
import { Icon } from '../components/Icon';
import { DatesLabel, DEST_IDS, TripBar } from '../components/TripBar';
import { ErrorState } from '../components/ui';
import { UnitCard, UnitCardSkeleton } from '../components/UnitCard';
import { thisWeekend } from '../state/trip';
import p from './pages.module.css';

const CATS: Category[] = ['chalet', 'resthouse', 'camp', 'farm', 'apartment'];
export default function Home() {
  const { t } = useI18n();
  usePageMeta(t('app.tagline'), t('app.name'));
  const weekend = thisWeekend();
  const dests = useQuery('destinations', api.stays.destinations, { staleMs: 300_000 });
  const free = useQuery(`home:weekend:${weekend.checkIn}`, () => api.stays.units({ ...weekend, sort: 'recommended', limit: 4 }));
  const top = useQuery('home:top', () => api.stays.units({ sort: 'rating', limit: 4 }));

  return (
    <>
      <div className={`container ${p.homeHead}`}>
        <h1>{t('home.title')}</h1>
        <TripBar />
        <nav className={p.index} aria-label={t('home.destinations')}>
          <b>{t('home.destinations')}</b>
          {DEST_IDS.map((id) => {
            const d = dests.data?.find((x) => x.id === id);
            return (
              <Link key={id} to={`/search?city=${id}`}>
                {t(`city.${id}`)}
                {/* the slot exists before the count arrives, so the links never re-wrap */}
                <span className={`num ${p.count}`}>{d ? ` (${d.count})` : null}</span>
              </Link>
            );
          })}
        </nav>
        <nav className={p.index} aria-label={t('home.cats')}>
          <b>{t('home.cats')}</b>
          {CATS.map((c) => (
            <Link key={c} to={`/search?category=${c}`}>
              {t(`cat.${c}s`)}
            </Link>
          ))}
        </nav>
      </div>

      <section className="container" aria-labelledby="h-weekend">
        <div className={p.sectionHead}>
          <div>
            <h2 id="h-weekend" className={p.h2}>
              {t('home.weekend')}
            </h2>
            <p className={p.sub}>
              <DatesLabel checkIn={weekend.checkIn} checkOut={weekend.checkOut} />
            </p>
          </div>
          <Link to={`/search?checkIn=${weekend.checkIn}&checkOut=${weekend.checkOut}`}>
            {t('common.seeAll')} <Icon name="chevron-end" size={16} />
          </Link>
        </div>
        {free.status === 'error' ? (
          <ErrorState error={free.error} onRetry={free.refetch} />
        ) : (
          <div className={p.grid}>
            {free.data ? free.data.items.map((u, i) => <UnitCard key={u.id} u={u} index={i} stay={weekend} href={`/stay/${u.slug}?checkIn=${weekend.checkIn}&checkOut=${weekend.checkOut}`} />) : Array.from({ length: 4 }, (_, i) => <UnitCardSkeleton key={i} />)}
          </div>
        )}
      </section>

      <section className="container" aria-labelledby="h-top">
        <div className={p.sectionHead}>
          <h2 id="h-top" className={p.h2}>
            {t('home.top')}
          </h2>
          <Link to="/search?sort=rating">
            {t('common.seeAll')} <Icon name="chevron-end" size={16} />
          </Link>
        </div>
        {top.status === 'error' ? (
          <ErrorState error={top.error} onRetry={top.refetch} />
        ) : (
          <div className={p.grid}>{top.data ? top.data.items.map((u, i) => <UnitCard key={u.id} u={u} index={i} />) : Array.from({ length: 4 }, (_, i) => <UnitCardSkeleton key={i} />)}</div>
        )}
      </section>

      <p className={`container ${p.hostLine}`}>
        {t('home.host.title')} <Link to="/login?as=host">{t('home.host.cta')}</Link>
      </p>
    </>
  );
}
