import { useI18n } from '@pf/core/react/i18n';
import { useQuery } from '@pf/core/react/query';
import { Link, navigate, usePageMeta } from '@pf/core/react/router';
import { useState, type FormEvent } from 'react';
import { api } from '../api/services';
import type { PropertyType, Purpose } from '../api/types';
import { Icon } from '../components/Icon';
import { ListingCard, ListingCardSkeleton } from '../components/ListingCard';
import { ErrorState } from '../components/ui';
import { CITY_IDS, toSearch } from '../state/query';
import p from './pages.module.css';

const TYPES: PropertyType[] = ['apartment', 'villa', 'floor', 'townhouse', 'land'];

/** Little skyline for the hero: drawn, not photographed, so it costs a few hundred bytes. */
function Skyline() {
  return (
    <svg className={p.skyline} viewBox="0 0 520 300" aria-hidden="true">
      <defs>
        <linearGradient id="dar-sky" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="var(--hero-sky-1)" />
          <stop offset="1" stopColor="var(--hero-sky-2)" />
        </linearGradient>
      </defs>
      <rect width="520" height="300" rx="22" fill="url(#dar-sky)" />
      <circle cx="420" cy="78" r="34" fill="var(--brass)" opacity="0.85" />
      <g fill="var(--hero-far)">
        <rect x="30" y="140" width="46" height="160" />
        <rect x="84" y="110" width="30" height="190" />
        <path d="M250 300V70l14-30 14 30v230z" />
        <rect x="300" y="128" width="54" height="172" />
        <rect x="370" y="160" width="40" height="140" />
        <rect x="452" y="120" width="44" height="180" />
      </g>
      <g fill="var(--hero-near)">
        <path d="M0 300V220h40v-12l8-8 8 8 8-8 8 8v12h50v80z" />
        <path d="M130 300v-96h120v96z" />
        <path d="M136 204l6-10 6 10 6-10 6 10 6-10 6 10 6-10 6 10 6-10 6 10 6-10 6 10 6-10 6 10 6-10 6 10 6-10 6 10" stroke="var(--hero-near)" strokeWidth="2" fill="none" />
        <path d="M270 300v-70h90v70zM380 300v-110h80v110zM470 300v-60h50v60z" />
      </g>
      <g fill="var(--hero-win)">
        {[150, 180, 210].map((x) => (
          <rect key={x} x={x} y="228" width="16" height="26" rx="8" />
        ))}
        {[396, 424].map((x) => [210, 246].map((y) => <rect key={`${x}${y}`} x={x} y={y} width="14" height="18" rx="2" />))}
      </g>
      <g className={p.heroPins}>
        {[
          [176, 176, '1.4 م'],
          [318, 108, '2.1 م'],
          [430, 158, '85 ألف'],
        ].map(([x, y, txt], i) => (
          <g key={i} transform={`translate(${x} ${y})`} style={{ animationDelay: `${300 + i * 160}ms` }}>
            <rect x="-34" y="-16" width="68" height="28" rx="14" fill="var(--surface)" />
            <path d="M-6 12 0 20 6 12z" fill="var(--surface)" />
            <text y="4" textAnchor="middle" fontSize="13" fontWeight="700" fill={i === 2 ? 'var(--green)' : 'var(--text)'}>
              {txt}
            </text>
          </g>
        ))}
      </g>
    </svg>
  );
}

export default function Home() {
  const { t, l } = useI18n();
  usePageMeta(t('app.tagline'), t('app.name'));
  const [purpose, setPurpose] = useState<Purpose>('sale');
  const [city, setCity] = useState<string>('riyadh');
  const [type, setType] = useState<PropertyType | ''>('');
  const cities = useQuery('cities', api.market.cities, { staleMs: 300_000 });
  const deals = useQuery('home:deals', () => api.market.listings({ city: 'riyadh', purpose: 'sale', sort: 'deal', limit: 4 }));
  const fresh = useQuery('home:new', () => api.market.listings({ city: 'jeddah', purpose: 'rent', sort: 'newest', limit: 4 }));

  const submit = (e: FormEvent) => {
    e.preventDefault();
    navigate(`/search?${toSearch({ purpose, city, type: type ? [type] : undefined })}`);
  };

  return (
    <>
      <section className={p.hero}>
        <div className={`container ${p.heroRow}`}>
          <div className={p.heroText}>
            <p className={p.eyebrow}>
              <Icon name="shield" size={16} /> {t('home.eyebrow')}
            </p>
            <h1>
              {t('home.title')
                .split('\n')
                .map((line, i) => (
                  <span key={i}>{line}</span>
                ))}
            </h1>
            <p className={p.lead}>{t('home.lead')}</p>
            <form className={p.searchBox} onSubmit={submit} role="search">
              <div className={p.seg} role="radiogroup" aria-label={t('wz.purpose')}>
                {(['sale', 'rent'] as Purpose[]).map((x) => (
                  <button key={x} type="button" role="radio" aria-checked={purpose === x} onClick={() => setPurpose(x)}>
                    {t(x === 'sale' ? 'nav.buy' : 'nav.rent')}
                  </button>
                ))}
              </div>
              <div className={p.searchFields}>
                <label>
                  <span>{t('home.where')}</span>
                  <select value={city} onChange={(e) => setCity(e.target.value)}>
                    {CITY_IDS.map((c) => (
                      <option key={c} value={c}>
                        {t(`city.${c}`)}
                      </option>
                    ))}
                  </select>
                </label>
                <label>
                  <span>{t('home.what')}</span>
                  <select value={type} onChange={(e) => setType(e.target.value as PropertyType | '')}>
                    <option value="">{t('common.any')}</option>
                    {TYPES.filter((x) => !(purpose === 'rent' && x === 'land')).map((x) => (
                      <option key={x} value={x}>
                        {t(`type.${x}`)}
                      </option>
                    ))}
                  </select>
                </label>
                <button className={p.searchGo} type="submit">
                  <Icon name="search" size={20} /> <span>{t('home.search')}</span>
                </button>
              </div>
            </form>
          </div>
          <Skyline />
        </div>
      </section>

      <section className="container" aria-labelledby="h-cities">
        <h2 id="h-cities" className={p.h2}>
          {t('home.cities')}
        </h2>
        <div className={p.cities}>
          {CITY_IDS.map((c, i) => {
            const data = cities.data?.find((x) => x.id === c);
            return (
              <Link key={c} to={`/search?purpose=sale&city=${c}`} className={p.city} data-c={i}>
                <b>{t(`city.${c}`)}</b>
                <span className="num">{data ? t('home.listings', { n: data.count }) : ' '}</span>
                <small>{data ? data.districts.slice(0, 3).map((d) => l(d.name)).join(' · ') : ' '}</small>
                <Icon name="chevron-end" size={18} className={p.cityGo} />
              </Link>
            );
          })}
        </div>
      </section>

      <section className="container" aria-labelledby="h-deals">
        <div className={p.sectionHead}>
          <h2 id="h-deals" className={p.h2}>
            {t('home.deals')}
          </h2>
          <Link to="/search?purpose=sale&city=riyadh&sort=deal">
            {t('common.seeAll')} <Icon name="chevron-end" size={16} />
          </Link>
        </div>
        {deals.status === 'error' ? (
          <ErrorState error={deals.error} onRetry={deals.refetch} />
        ) : (
          <div className={p.grid}>
            {deals.data ? deals.data.items.map((x, i) => <ListingCard key={x.id} l={x} index={i} />) : Array.from({ length: 3 }, (_, i) => <ListingCardSkeleton key={i} />)}
          </div>
        )}
      </section>

      <section className={`container ${p.why}`} aria-labelledby="h-why">
        <h2 id="h-why" className={p.h2}>
          {t('home.why.title')}
        </h2>
        <ol>
          {(['shield', 'trending', 'calendar'] as const).map((icon, i) => (
            <li key={icon}>
              <span className={p.whyIcon}>
                <Icon name={icon} size={22} />
              </span>
              <h3>{t(`home.why.${i + 1}.t`)}</h3>
              <p>{t(`home.why.${i + 1}.b`)}</p>
            </li>
          ))}
        </ol>
      </section>

      <section className="container" aria-labelledby="h-new">
        <div className={p.sectionHead}>
          <h2 id="h-new" className={p.h2}>
            {t('home.newRent')}
          </h2>
          <Link to="/search?purpose=rent&city=jeddah">
            {t('common.seeAll')} <Icon name="chevron-end" size={16} />
          </Link>
        </div>
        {fresh.status === 'error' ? (
          <ErrorState error={fresh.error} onRetry={fresh.refetch} />
        ) : (
          <div className={p.grid}>
            {fresh.data ? fresh.data.items.map((x, i) => <ListingCard key={x.id} l={x} index={i} />) : Array.from({ length: 3 }, (_, i) => <ListingCardSkeleton key={i} />)}
          </div>
        )}
      </section>
    </>
  );
}
