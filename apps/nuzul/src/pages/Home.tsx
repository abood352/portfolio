import { useI18n } from '@pf/core/react/i18n';
import { useQuery } from '@pf/core/react/query';
import { Link, usePageMeta } from '@pf/core/react/router';
import { useEffect, useState } from 'react';
import { api } from '../api/services';
import type { Category } from '../api/types';
import { Icon } from '../components/Icon';
import { DatesLabel, DEST_IDS, TripBar } from '../components/TripBar';
import { ErrorState } from '../components/ui';
import { UnitArt, CATEGORY_ICON } from '../components/UnitArt';
import { UnitCard, UnitCardSkeleton } from '../components/UnitCard';
import { thisWeekend } from '../state/trip';
import p from './pages.module.css';

const CATS: Category[] = ['chalet', 'resthouse', 'camp', 'farm', 'apartment'];
const DEST_ART: Record<string, { category: Category; palette: [string, string] }> = {
  riyadh: { category: 'resthouse', palette: ['#1f8a70', '#d9a441'] },
  jeddah: { category: 'chalet', palette: ['#3d8bd8', '#f2b84b'] },
  alula: { category: 'camp', palette: ['#2a9d8f', '#e2643a'] },
  abha: { category: 'apartment', palette: ['#5b6ee1', '#f08a5d'] },
  khobar: { category: 'chalet', palette: ['#14919b', '#ffb4a2'] },
};

export default function Home() {
  const { t, l } = useI18n();
  usePageMeta(t('app.tagline'), t('app.name'));
  const weekend = thisWeekend();
  const dests = useQuery('destinations', api.stays.destinations, { staleMs: 300_000 });
  const free = useQuery(`home:weekend:${weekend.checkIn}`, () => api.stays.units({ ...weekend, sort: 'recommended', limit: 4 }));
  const top = useQuery('home:top', () => api.stays.units({ sort: 'rating', limit: 4 }));
  // the destination scenes are below the fold and heavy SVG: drawn after hydration, not prerendered
  const [mounted, setMounted] = useState(false);
  useEffect(() => setMounted(true), []);

  return (
    <>
      <section className={p.hero}>
        <svg className={p.heroDunes} viewBox="0 0 1440 220" preserveAspectRatio="none" aria-hidden="true">
          <path d="M0 120C240 60 420 150 720 100S1200 40 1440 90V220H0z" fill="var(--dune-2)" opacity="0.55" />
          <path d="M0 160C300 110 520 190 860 140S1260 120 1440 150V220H0z" fill="var(--dune-1)" opacity="0.7" />
        </svg>
        <div className={`container ${p.heroInner}`}>
          <p className={p.eyebrow}>
            <Icon name="moonStar" size={16} /> {t('home.eyebrow')}
          </p>
          <h1>{t('home.title')}</h1>
          <p className={p.lead}>{t('home.lead')}</p>
          <TripBar />
        </div>
      </section>

      <section className="container" aria-labelledby="h-cats">
        <h2 id="h-cats" className="sr-only">
          {t('home.cats')}
        </h2>
        <div className={p.cats}>
          {CATS.map((c, i) => (
            <Link key={c} to={`/search?category=${c}`} className={p.cat} style={{ animationDelay: `${i * 60}ms` }}>
              <span>
                <Icon name={CATEGORY_ICON[c]} size={24} />
              </span>
              <b>{t(`cat.${c}s`)}</b>
            </Link>
          ))}
        </div>
      </section>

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

      <section className="container" aria-labelledby="h-dest">
        <h2 id="h-dest" className={p.h2}>
          {t('home.destinations')}
        </h2>
        <div className={p.dests}>
          {DEST_IDS.map((id, i) => {
            const d = dests.data?.find((x) => x.id === id);
            return (
              <Link key={id} to={`/search?city=${id}`} className={p.dest} data-big={i === 0 || undefined}>
                {mounted && <UnitArt category={DEST_ART[id].category} palette={DEST_ART[id].palette} seed={'dest' + id} className={p.destArt} />}
                <span className={p.destText}>
                  <b>{t(`city.${id}`)}</b>
                  <small>{d ? l(d.blurb) : ' '}</small>
                  <em className="num">{d ? t('home.places', { n: d.count }) : ' '}</em>
                </span>
              </Link>
            );
          })}
        </div>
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

      <section className="container">
        <div className={p.hostBand}>
          <div>
            <h2>{t('home.host.title')}</h2>
            <p>{t('home.host.body')}</p>
          </div>
          <Link to="/login?as=host" className={p.hostBtn}>
            <Icon name="key" size={18} /> {t('home.host.cta')}
          </Link>
        </div>
      </section>
    </>
  );
}
