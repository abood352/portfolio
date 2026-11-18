import { useI18n } from '@pf/core/react/i18n';
import { useQuery } from '@pf/core/react/query';
import { Link, navigate, usePageMeta } from '@pf/core/react/router';
import { useState } from 'react';
import { CITIES, INSURERS, SPECIALTIES, today } from '../api/clinic';
import { api } from '../api/services';
import { DoctorCard, DoctorCardSkeleton } from '../components/DoctorCard';
import { Icon, type IconName } from '../components/Icon';
import { SPECIALTY_ICON } from '../components/specialties';
import { Button, SelectField } from '../components/ui';
import p from './pages.module.css';

const STEPS: [IconName, string][] = [
  ['search', 'how.1'],
  ['calendar', 'how.2'],
  ['shield-check', 'how.3'],
  ['qr', 'how.4'],
];

export default function Home() {
  const { t, l } = useI18n();
  usePageMeta(t('app.tagline'), t('app.name'));
  const [specialty, setSpecialty] = useState('');
  const [city, setCity] = useState('');
  const [female, setFemale] = useState(false);

  const soon = useQuery('doctors:soonest', () => api.directory.doctors({ sort: 'soonest', limit: 24 }), { staleMs: 60_000 });
  const t0 = soon.data ? today() : '';
  const todays = soon.data?.items.filter((d) => d.nextAvailable?.startsWith(t0)) ?? [];
  const list = (todays.length ? todays : (soon.data?.items.filter((d) => d.nextAvailable) ?? [])).slice(0, 4);

  const search = () => {
    const q = new URLSearchParams();
    if (specialty) q.set('specialty', specialty);
    if (city) q.set('city', city);
    if (female) q.set('gender', 'female');
    const s = q.toString();
    navigate(`/doctors${s ? `?${s}` : ''}`);
  };

  return (
    <>
      <section className={p.hero}>
        <div className={`container ${p.heroInner}`}>
          <p className={p.eyebrow}>
            <Icon name="shield-check" size={16} /> {t('home.eyebrow')}
          </p>
          <h1>{t('home.title')}</h1>
          <p className={p.lead}>{t('home.lead')}</p>
          <form
            className={p.searchBar}
            role="search"
            aria-label={t('home.search')}
            onSubmit={(e) => {
              e.preventDefault();
              search();
            }}
          >
            <SelectField label={t('filter.specialty')} value={specialty} onChange={(e) => setSpecialty(e.target.value)}>
              <option value="">{t('common.any')}</option>
              {SPECIALTIES.map((s) => (
                <option key={s.id} value={s.id}>
                  {l(s.name)}
                </option>
              ))}
            </SelectField>
            <SelectField label={t('filter.city')} value={city} onChange={(e) => setCity(e.target.value)}>
              <option value="">{t('common.any')}</option>
              {CITIES.map((c) => (
                <option key={c.id} value={c.id}>
                  {l(c.name)}
                </option>
              ))}
            </SelectField>
            <button type="button" className={p.toggle} aria-pressed={female} onClick={() => setFemale((v) => !v)}>
              <Icon name={female ? 'check' : 'women'} size={18} /> {t('filter.female')}
            </button>
            <Button type="submit" size="lg">
              <Icon name="search" size={18} /> {t('home.searchBtn')}
            </Button>
          </form>
        </div>
      </section>

      <section className={`container ${p.section}`} aria-labelledby="h-spec">
        <h2 id="h-spec">{t('home.specialties')}</h2>
        <ul className={p.specGrid}>
          {SPECIALTIES.map((s, i) => (
            <li key={s.id} style={{ animationDelay: `${i * 40}ms` }}>
              <Link to={`/doctors?specialty=${s.id}`}>
                <span>
                  <Icon name={SPECIALTY_ICON[s.id]} size={24} />
                </span>
                <b>{l(s.name)}</b>
              </Link>
            </li>
          ))}
        </ul>
      </section>

      <section className={`container ${p.section}`} aria-labelledby="h-today">
        <div className={p.sectionHead}>
          <h2 id="h-today">{todays.length || !soon.data ? t('home.today') : t('home.soonest')}</h2>
          <Link to="/doctors?sort=soonest" className={p.more}>
            {t('common.seeAll')} <Icon name="chevron-end" size={16} />
          </Link>
        </div>
        <div className={p.grid4}>{soon.data ? list.map((d, i) => <DoctorCard key={d.id} d={d} index={i} />) : Array.from({ length: 4 }, (_, i) => <DoctorCardSkeleton key={i} />)}</div>
      </section>

      <section className={`container ${p.section}`} aria-labelledby="h-how">
        <h2 id="h-how">{t('home.how')}</h2>
        <ol className={p.steps}>
          {STEPS.map(([icon, key], i) => (
            <li key={key}>
              <span className={p.stepNum} aria-hidden="true">
                <Icon name={icon} size={22} />
              </span>
              <b>{t(`${key}.title`)}</b>
              <p>{t(`${key}.body`)}</p>
              <i className="num" aria-hidden="true">
                {i + 1}
              </i>
            </li>
          ))}
        </ol>
      </section>

      <section className={`container ${p.section}`} aria-labelledby="h-ins">
        <h2 id="h-ins" className={p.small}>
          {t('home.insurers')}
        </h2>
        <ul className={p.insurers}>
          {INSURERS.filter((i) => i.id !== 'none').map((i) => (
            <li key={i.id}>
              <Icon name="shield-check" size={16} /> {l(i.name)}
            </li>
          ))}
        </ul>
      </section>

      <section className={`container ${p.section}`}>
        <div className={p.callout}>
          <span className={p.calloutIcon}>
            <Icon name="columns" size={28} />
          </span>
          <div>
            <h2>{t('home.clinic.title')}</h2>
            <p>{t('home.clinic.body')}</p>
          </div>
          <Button variant="outline" onClick={() => navigate('/login?as=reception')}>
            {t('home.clinic.cta')} <Icon name="arrow-end" size={16} />
          </Button>
        </div>
      </section>
    </>
  );
}
