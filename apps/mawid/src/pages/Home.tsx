import { useI18n } from '@pf/core/react/i18n';
import { useQuery } from '@pf/core/react/query';
import { Link, navigate, usePageMeta } from '@pf/core/react/router';
import { useState } from 'react';
import { CITIES, SPECIALTIES, today } from '../api/clinic';
import { api } from '../api/services';
import { DoctorCard, DoctorCardSkeleton } from '../components/DoctorCard';
import { Icon } from '../components/Icon';
import { Button, SelectField } from '../components/ui';
import p from './pages.module.css';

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
      <section className={`container ${p.page}`}>
        <div>
          <h1 className={p.pageTitle}>{t('home.title')}</h1>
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

      <section className={`container ${p.section}`} aria-labelledby="h-today">
        <div className={p.sectionHead}>
          <h2 id="h-today">{todays.length || !soon.data ? t('home.today') : t('home.soonest')}</h2>
          <Link to="/doctors?sort=soonest" className={p.more}>
            {t('common.seeAll')} <Icon name="chevron-end" size={16} />
          </Link>
        </div>
        <div className={p.rows}>{soon.data ? list.map((d) => <DoctorCard key={d.id} d={d} />) : Array.from({ length: 4 }, (_, i) => <DoctorCardSkeleton key={i} />)}</div>
      </section>

      <section className={`container ${p.section}`} aria-labelledby="h-spec">
        <h2 id="h-spec">{t('home.specialties')}</h2>
        <ul className={p.specList}>
          {SPECIALTIES.map((s) => (
            <li key={s.id}>
              <Link to={`/doctors?specialty=${s.id}`}>{l(s.name)}</Link>
            </li>
          ))}
        </ul>
      </section>

      <p className={`container ${p.section} desk-link`}>
        <Link to="/login?as=reception" className={p.more}>
          {t('home.clinic.cta')}
        </Link>
      </p>
    </>
  );
}
