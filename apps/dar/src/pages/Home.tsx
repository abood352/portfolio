import { useI18n } from '@pf/core/react/i18n';
import { useQuery } from '@pf/core/react/query';
import { Link, navigate, usePageMeta } from '@pf/core/react/router';
import { useState, type FormEvent } from 'react';
import type { PropertyType, Purpose } from '../api/types';
import { propsLabel } from '../components/format';
import { Icon } from '../components/Icon';
import { amount } from '@pf/core/format';
import { ListingCard, ListingCardSkeleton } from '../components/ListingCard';
import { ErrorState } from '../components/ui';
import { homeRequests, homeSnapshot } from '../homeData';
import { CITY_IDS, toSearch } from '../state/query';
import p from './pages.module.css';

const TYPES: PropertyType[] = ['apartment', 'villa', 'floor', 'townhouse', 'land'];

export default function Home() {
  const { t, l, lang } = useI18n();
  usePageMeta(t('app.tagline'), t('app.name'));
  const [purpose, setPurpose] = useState<Purpose>('sale');
  const [city, setCity] = useState<string>('riyadh');
  const [type, setType] = useState<PropertyType | ''>('');
  const cities = useQuery('cities', homeRequests.cities, { staleMs: 300_000 });
  const deals = useQuery('home:deals', homeRequests.deals);
  const fresh = useQuery('home:new', homeRequests.fresh);
  // until the requests answer, show what the page was prerendered with
  const snapshot = homeSnapshot();
  const cityList = cities.data ?? snapshot?.cities;
  const dealList = deals.data?.items ?? snapshot?.deals;
  const freshList = fresh.data?.items ?? snapshot?.fresh;

  const submit = (e: FormEvent) => {
    e.preventDefault();
    navigate(`/search?${toSearch({ purpose, city, type: type ? [type] : undefined })}`);
  };

  const price = (n: number) => (n ? amount(n, lang) : '-');

  return (
    <div className={p.home}>
      <section className="container">
        <h1 className="sr-only">{t('home.title')}</h1>
        <form className={p.searchBox} onSubmit={submit} role="search">
          <select aria-label={t('wz.purpose')} value={purpose} onChange={(e) => (setPurpose(e.target.value as Purpose), setType(''))}>
            <option value="sale">{t('nav.buy')}</option>
            <option value="rent">{t('nav.rent')}</option>
          </select>
          <select data-hotkey-search aria-label={t('home.where')} value={city} onChange={(e) => setCity(e.target.value)}>
            {CITY_IDS.map((c) => (
              <option key={c} value={c}>
                {t(`city.${c}`)}
              </option>
            ))}
          </select>
          <select aria-label={t('home.what')} value={type} onChange={(e) => setType(e.target.value as PropertyType | '')}>
            <option value="">{t('common.any')}</option>
            {TYPES.filter((x) => !(purpose === 'rent' && x === 'land')).map((x) => (
              <option key={x} value={x}>
                {t(`type.${x}`)}
              </option>
            ))}
          </select>
          <button className={p.searchGo} type="submit">
            <Icon name="search" size={16} /> {t('home.search')} <kbd>/</kbd>
          </button>
        </form>
      </section>

      <section className="container" aria-labelledby="h-cities">
        <h2 id="h-cities" className={p.h2}>
          {t('home.cities')}
        </h2>
        {cities.status === 'error' ? (
          <ErrorState error={cities.error} onRetry={cities.refetch} />
        ) : (
          <div className={p.priceWrap}>
            <table className={p.priceTable} aria-busy={!cityList || undefined}>
              <caption>{t('home.medianNote')}</caption>
              <thead>
                <tr>
                  <th scope="col">{t('search.district')}</th>
                  <th scope="col">{t('home.col.sale')}</th>
                  <th scope="col">{t('home.col.rent')}</th>
                  <th scope="col">{t('home.col.land')}</th>
                </tr>
              </thead>
              {cityList ? (
                CITY_IDS.map((c) => {
                  const data = cityList.find((x) => x.id === c);
                  if (!data) return null;
                  return (
                    <tbody key={c}>
                      <tr className={p.cityRow}>
                        <th colSpan={4} scope="colgroup">
                          <Link to={`/search?purpose=sale&city=${c}`}>{t(`city.${c}`)}</Link> <span className="num">{propsLabel(data.count, lang)}</span>
                        </th>
                      </tr>
                      {data.districts.map((d) => (
                        <tr key={d.id}>
                          <th scope="row">
                            <Link to={`/search?purpose=sale&city=${c}&district=${d.id}`}>{l(d.name)}</Link>
                          </th>
                          <td>{price(d.sale)}</td>
                          <td>{price(d.rent)}</td>
                          <td>{price(d.land)}</td>
                        </tr>
                      ))}
                    </tbody>
                  );
                })
              ) : (
                <tbody>
                  <tr>
                    <td colSpan={4}>{t('common.loading')}</td>
                  </tr>
                </tbody>
              )}
            </table>
          </div>
        )}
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
            {dealList ? dealList.map((x) => <ListingCard key={x.id} l={x} />) : Array.from({ length: 3 }, (_, i) => <ListingCardSkeleton key={i} />)}
          </div>
        )}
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
            {freshList ? freshList.map((x) => <ListingCard key={x.id} l={x} />) : Array.from({ length: 3 }, (_, i) => <ListingCardSkeleton key={i} />)}
          </div>
        )}
      </section>
    </div>
  );
}
