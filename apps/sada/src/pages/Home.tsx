import { useI18n } from '@pf/core/react/i18n';
import { navigate, usePageMeta } from '@pf/core/react/router';
import { lazy, Suspense, useEffect, useState } from 'react';
import { Icon } from '../components/Icon';
import { Skeleton } from '../components/ui';
import { CITIES } from '../lib/event';
import h from './home.module.css';

// everything below the first screen (posters, carousels, live countdowns) is its own chunk
const HomeSections = lazy(() => import('./HomeSections'));

/** Reserves the height of each real section (see home.module.css) so the page does not jump when they arrive. */
function SectionsPlaceholder() {
  return (
    <div className={`container ${h.sections}`} aria-hidden="true">
      {[h.phTonight, h.phFeat, h.phCats, h.phSoon, h.phHow, h.phOrg].map((c) => (
        <Skeleton key={c} h="auto" r={20} className={`${h.ph} ${c}`} />
      ))}
    </div>
  );
}

const DATES =['today', 'tomorrow', 'week'] as const;

/** The first screen: hero text, a light-beam animation in pure CSS and the search bar. Nothing here needs data. */
export default function Home() {
  const [mounted, setMounted] = useState(false);
  useEffect(() => setMounted(true), []);
  const { t } = useI18n();
  usePageMeta(t('app.name'), t('app.tagline'));
  const [q, setQ] = useState('');
  const [city, setCity] = useState('');
  const [date, setDate] = useState<(typeof DATES)[number] | ''>('');

  const go = (e: React.FormEvent) => {
    e.preventDefault();
    const p = new URLSearchParams();
    if (q.trim()) p.set('q', q.trim());
    if (city) p.set('city', city);
    if (date) p.set('date', date);
    const s = p.toString();
    navigate(`/events${s ? '?' + s : ''}`);
  };

  return (
    <>
      <section className={h.hero} aria-labelledby="home-title">
        <div className={h.beams} aria-hidden="true">
          <i />
          <i />
          <i />
          <i />
          <i />
        </div>
        <div className={`container ${h.heroInner}`}>
          <p className={h.eyebrow}>
            <Icon name="sparkle" size={16} /> {t('home.eyebrow')}
          </p>
          <h1 id="home-title">{t('home.title')}</h1>
          <p className={h.lead}>{t('home.lead')}</p>
          <form className={h.search} role="search" onSubmit={go} aria-label={t('home.search.label')}>
            <label className={h.searchField}>
              <Icon name="search" size={20} />
              <span className="sr-only">{t('home.search.q')}</span>
              <input type="search" value={q} onChange={(e) => setQ(e.target.value)} placeholder={t('home.search.q')} enterKeyHint="search" autoComplete="off" />
            </label>
            <label className={h.searchCity}>
              <Icon name="pin" size={18} />
              <span className="sr-only">{t('home.search.city')}</span>
              <select value={city} onChange={(e) => setCity(e.target.value)}>
                <option value="">{t('home.search.anyCity')}</option>
                {CITIES.map((c) => (
                  <option key={c} value={c}>
                    {t(`city.${c}`)}
                  </option>
                ))}
              </select>
            </label>
            <button type="submit" className={h.go}>
              {t('home.search.go')}
            </button>
            <div className={h.dates} role="group" aria-label={t('home.search.when')}>
              {DATES.map((d) => (
                <button key={d} type="button" aria-pressed={date === d} onClick={() => setDate(date === d ? '' : d)}>
                  {t(`date.${d}`)}
                </button>
              ))}
            </div>
          </form>
        </div>
      </section>
      {/* below-the-fold sections are lazy: rendered after mount so the prerendered HTML never contains a suspended boundary */}
      {mounted ? (
        <Suspense fallback={<SectionsPlaceholder />}>
          <HomeSections />
        </Suspense>
      ) : (
        <SectionsPlaceholder />
      )}
    </>
  );
}
