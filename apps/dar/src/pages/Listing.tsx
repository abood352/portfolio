import { amount, date as fmtDate, sar } from '@pf/core/format';
import { useI18n } from '@pf/core/react/i18n';
import { useQuery } from '@pf/core/react/query';
import { Link, navigate, usePageMeta } from '@pf/core/react/router';
import { toast } from '@pf/core/react/toast';
import { useState } from 'react';
import { rentSplit } from '../api/finance';
import { api } from '../api/services';
import type { Listing as TListing } from '../api/types';
import { BookViewing } from '../components/BookViewing';
import { CityMap } from '../components/CityMap';
import { Icon, type IconName } from '../components/Icon';
import { CompareButton, FavButton, ListingCard, MarketBadge, Price } from '../components/ListingCard';
import { Mortgage } from '../components/Mortgage';
import { FloorPlan, PropertyArt } from '../components/PropertyArt';
import { Button, EmptyState, ErrorState, Skeleton } from '../components/ui';
import { useUser } from '../state/session';
import p from './pages.module.css';

type Shot = 'facade' | 'living' | 'bedroom' | 'plan';
const NEARBY_ICON: Record<TListing['nearby'][number]['kind'], IconName> = { mosque: 'building', school: 'users', mall: 'bag', hospital: 'plus', park: 'sparkle' };

export default function Listing({ params }: { params: { id: string } }) {
  const { t, l, lang } = useI18n();
  const user = useUser();
  const q = useQuery(`listing:${params.id}`, () => api.market.listing(params.id));
  const cities = useQuery('cities', api.market.cities, { staleMs: 300_000 });
  const similar = useQuery(q.data ? `similar:${params.id}` : null, () => api.market.similar(params.id));
  const [shot, setShot] = useState<Shot>('facade');
  const [book, setBook] = useState(false);
  usePageMeta(q.data ? `${l(q.data.title)} — ${sar(q.data.price, lang)}` : t('common.loading'), t('app.name'));

  if (q.status === 'error') {
    return (
      <div className="container" style={{ paddingBlock: 48 }}>
        {q.error?.status === 404 ? (
          <EmptyState art={<Icon name="home" size={44} />} title={t('error.404.title')} body={t('error.404.body')} action={<Button onClick={() => navigate('/search?purpose=sale')}>{t('error.404.cta')}</Button>} />
        ) : (
          <ErrorState error={q.error} onRetry={q.refetch} />
        )}
      </div>
    );
  }
  const x = q.data;
  if (!x) return <ListingSkeleton />;

  const city = cities.data?.find((c) => c.id === x.city);
  const district = city?.districts.find((d) => d.id === x.district);
  const median = district ? (x.type === 'land' ? district.land : x.purpose === 'sale' ? district.sale : district.rent) : null;
  const ppm = Math.round(x.price / x.area);
  const closed = x.status !== 'active';
  const shots: Shot[] = x.type === 'land' ? ['facade'] : ['facade', 'living', 'bedroom', 'plan'];
  const first = x.priceHistory[0]?.price;
  const drop = first && first > x.price ? Math.round((1 - x.price / first) * 100) : 0;

  const facts: [string, string][] = [
    [t('l.area'), `${amount(x.area, lang)} ${t('common.m2')}`],
    ...(x.landArea ? ([[t('l.landArea'), `${amount(x.landArea, lang)} ${t('common.m2')}`]] as [string, string][]) : []),
    ...(x.type !== 'land'
      ? ([
          [t('l.bedrooms'), String(x.bedrooms)],
          [t('l.bathrooms'), String(x.bathrooms)],
          [t('l.living'), String(x.livingRooms)],
          [x.floor !== null ? t('l.floor') : t('l.floors'), String(x.floor ?? x.floors ?? 1)],
          [t('l.age'), x.age === 0 ? t('l.ageNew') : t('l.ageYears', { n: x.age })],
        ] as [string, string][])
      : []),
    [t('l.facing'), t(`facing.${x.facing}`)],
    [t('l.street'), t('l.streetM', { n: x.streetWidth })],
  ];

  return (
    <article className={`container ${p.listing}`}>
      <nav className={p.crumbs} aria-label="breadcrumb">
        <Link to={`/search?purpose=${x.purpose}&city=${x.city}`}>{t(`city.${x.city}`)}</Link>
        <Icon name="chevron-end" size={14} />
        <Link to={`/search?purpose=${x.purpose}&city=${x.city}&district=${x.district}`}>{l(x.districtName)}</Link>
        <Icon name="chevron-end" size={14} />
        <span className="num">{x.ref}</span>
      </nav>

      <div className={p.gallery}>
        <div className={p.stage} data-closed={closed || undefined}>
          {shot === 'plan' ? <FloorPlan bedrooms={x.bedrooms} area={x.area} className={p.plan} /> : <PropertyArt key={shot} type={x.type} palette={x.palette} seed={x.id} view={shot} className={p.stageArt} />}
          {closed && <span className={p.closedBanner}>{t(`status.${x.status}`)}</span>}
          <FavButton l={x} className={p.stageFav} />
        </div>
        {shots.length > 1 && (
          <div className={p.thumbs} role="tablist" aria-label={t('l.facts')}>
            {shots.map((sh) => (
              <button key={sh} role="tab" aria-selected={shot === sh} onClick={() => setShot(sh)}>
                {sh === 'plan' ? <FloorPlan bedrooms={x.bedrooms} area={x.area} /> : <PropertyArt type={x.type} palette={x.palette} seed={x.id} view={sh} />}
                <span>{t(`l.gallery.${sh}`)}</span>
              </button>
            ))}
          </div>
        )}
      </div>

      <div className={p.listingGrid}>
        <div className={p.listingMain}>
          <header className={p.listingHead}>
            <div className={p.tags}>
              <span data-p={x.purpose}>{t(`purpose.${x.purpose}`)}</span>
              <span>{t(`type.${x.type}`)}</span>
              {x.featured && <span data-featured>{t('card.featured')}</span>}
            </div>
            <h1>{l(x.title)}</h1>
            <p className={p.where}>
              <Icon name="pin" size={16} /> {l(x.districtName)}، {t(`city.${x.city}`)}
            </p>
            <div className={p.priceRow}>
              <Price l={x} size="lg" />
              <MarketBadge delta={x.marketDelta} />
            </div>
            <p className={p.ppm}>
              <span className="num">{t('l.ppm', { n: amount(ppm, lang) })}</span>
              {x.purpose === 'rent' && x.rentPayments && (
                <span>
                  {' · '}
                  {t('l.payments')}: {x.rentPayments.map((n) => (n === 1 ? t('l.payments.1') : t('l.payments.n', { n }))).join('، ')}
                </span>
              )}
            </p>
            <div className={p.headActions}>
              <CompareButton id={x.id} />
              <button
                className={p.share}
                onClick={async () => {
                  try {
                    await navigator.clipboard.writeText(location.href);
                    toast(t('l.copied'), { tone: 'info' });
                  } catch {
                    /* clipboard blocked */
                  }
                }}
              >
                <Icon name="share" size={16} /> {t('l.share')}
              </button>
              <span className={p.views}>
                <Icon name="eye" size={16} /> <span className="num">{t('l.views', { n: amount(x.views, lang) })}</span>
              </span>
            </div>
          </header>

          <section aria-labelledby="h-facts">
            <h2 id="h-facts" className={p.h3}>
              {t('l.facts')}
            </h2>
            <dl className={p.facts}>
              {facts.map(([k, v]) => (
                <div key={k}>
                  <dt>{k}</dt>
                  <dd className="num">{v}</dd>
                </div>
              ))}
            </dl>
          </section>

          <section aria-labelledby="h-desc">
            <h2 id="h-desc" className={p.h3}>
              {t('l.description')}
            </h2>
            <p className={p.desc}>{l(x.description)}</p>
            {x.features.length > 0 && (
              <ul className={p.featureList} aria-label={t('l.features')}>
                {x.features.map((f) => (
                  <li key={f}>
                    <Icon name="check" size={16} /> {t(`feature.${f}`)}
                  </li>
                ))}
              </ul>
            )}
          </section>

          {median && district && (
            <section aria-labelledby="h-market" className={p.market}>
              <h2 id="h-market" className={p.h3}>
                {t('l.market')}
              </h2>
              <p>{t('l.marketBody', { district: l(district.name), median: `${amount(median, lang)} ${t('common.sar')} / ${t('common.m2')}` })}</p>
              <MarketBar value={ppm} median={median} />
            </section>
          )}

          {x.priceHistory.length > 1 && (
            <section aria-labelledby="h-hist">
              <h2 id="h-hist" className={p.h3}>
                {t('l.history')}
              </h2>
              {drop > 0 && <p className={p.drop}>↓ {t('l.history.drop', { n: drop })}</p>}
              <ol className={p.history}>
                {x.priceHistory.map((h, i) => (
                  <li key={i}>
                    <span>{fmtDate(h.at, lang)}</span>
                    <b className="num">{sar(h.price, lang)}</b>
                  </li>
                ))}
              </ol>
            </section>
          )}

          <section aria-labelledby="h-near">
            <h2 id="h-near" className={p.h3}>
              {t('l.nearby')}
            </h2>
            <div className={p.nearWrap}>
              {city && <CityMap className={p.miniMap} districts={city.districts} pins={[{ id: x.id, at: x.location, price: x.price, purpose: x.purpose }]} active={x.id} focus={x.location} highlight={[x.district]} label={`${l(x.districtName)} — ${t('search.map')}`} />}
              <ul className={p.nearby}>
                {x.nearby.map((n, i) => (
                  <li key={i}>
                    <span className={p.nearIcon}>
                      <Icon name={NEARBY_ICON[n.kind]} size={16} />
                    </span>
                    <span>
                      <b>{l(n.name)}</b>
                      <small>{t(`nearby.${n.kind}`)}</small>
                    </span>
                    <span className="num">{n.meters >= 1000 ? t('l.km', { n: (n.meters / 1000).toFixed(1) }) : t('l.meters', { n: n.meters })}</span>
                  </li>
                ))}
              </ul>
            </div>
          </section>

          {x.purpose === 'sale' && !closed && x.type !== 'land' && <Mortgage price={x.price} />}
        </div>

        <aside className={p.side}>
          <div className={p.agentCard}>
            <div className={p.agency}>
              <span className={p.agencyLogo} style={{ background: `linear-gradient(135deg, ${x.agency.colors[0]}, ${x.agency.colors[1]})` }} aria-hidden="true">
                {l(x.agency.name).slice(0, 1)}
              </span>
              <span>
                <b>{l(x.agency.name)}</b>
                <small>
                  {t('l.agent')}: {l(x.agency.agent)}
                </small>
              </span>
            </div>
            {closed ? (
              <p className={p.closedNote}>{t('l.closed')}</p>
            ) : (
              <Button block size="lg" onClick={() => (user ? setBook(true) : (toast(t('book.signin'), { tone: 'info' }), navigate(`/login?next=${encodeURIComponent('/l/' + x.id)}`)))}>
                <Icon name="calendar" size={18} /> {t('l.book')}
              </Button>
            )}
            {x.purpose === 'rent' && x.rentPayments && !closed && (
              <ul className={p.rentSplit}>
                {x.rentPayments.map((n) => (
                  <li key={n}>
                    <span>{n === 1 ? t('l.payments.1') : t('l.payments.n', { n })}</span>
                    <b className="num">{t('l.payments.each', { amount: sar(rentSplit(x.price, n), lang) })}</b>
                  </li>
                ))}
              </ul>
            )}
            <div className={p.contact}>
              <Button variant="outline" onClick={() => toast(t('l.contactDemo'), { tone: 'info' })}>
                <Icon name="phone" size={16} /> {t('l.call')}
              </Button>
              <Button variant="outline" onClick={() => toast(t('l.contactDemo'), { tone: 'info' })}>
                <Icon name="chat" size={16} /> {t('l.whatsapp')}
              </Button>
            </div>
            <dl className={p.licences}>
              <div>
                <dt>
                  <Icon name="shield" size={14} /> {t('l.license')}
                </dt>
                <dd className="num ltr">{x.adLicense}</dd>
              </div>
              <div>
                <dt>{t('l.fal')}</dt>
                <dd className="num ltr">{x.agency.fal}</dd>
              </div>
              <div>
                <dt>{t('l.ref')}</dt>
                <dd className="num ltr">{x.ref}</dd>
              </div>
            </dl>
          </div>
        </aside>
      </div>

      {similar.data && similar.data.length > 0 && (
        <section aria-labelledby="h-sim" className={p.similar}>
          <h2 id="h-sim" className={p.h2}>
            {t('l.similar')}
          </h2>
          <div className={p.grid}>
            {similar.data.slice(0, 3).map((s, i) => (
              <ListingCard key={s.id} l={s} index={i} />
            ))}
          </div>
        </section>
      )}

      {user && <BookViewing listing={x} open={book} onClose={() => setBook(false)} />}
    </article>
  );
}

/** Where this listing's price per m² sits between 60% and 140% of the district median. */
function MarketBar({ value, median }: { value: number; median: number }) {
  const { t, lang } = useI18n();
  const pos = Math.max(2, Math.min(98, ((value / median - 0.6) / 0.8) * 100));
  return (
    <div className={p.mbar}>
      <div className={p.mbarTrack} aria-hidden="true">
        <span className={p.mbarMedian} />
        <span className={p.mbarDot} style={{ insetInlineStart: `${pos}%` }} />
      </div>
      <div className={p.mbarLabels}>
        <span>{t('l.market.low')}</span>
        <span className="num">
          {amount(median, lang)} {t('common.sar')}
        </span>
        <span>{t('l.market.high')}</span>
      </div>
    </div>
  );
}

function ListingSkeleton() {
  return (
    <div className={`container ${p.listing}`} aria-busy="true">
      <Skeleton w={220} h={14} />
      <Skeleton h={360} r={18} />
      <div className={p.listingGrid}>
        <div style={{ display: 'grid', gap: 12 }}>
          <Skeleton w="30%" h={16} />
          <Skeleton w="70%" h={32} />
          <Skeleton w="40%" h={28} />
          <Skeleton h={120} r={12} />
        </div>
        <Skeleton h={260} r={18} />
      </div>
    </div>
  );
}
