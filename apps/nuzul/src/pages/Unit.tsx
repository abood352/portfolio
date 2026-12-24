import { amount, relative, sar } from '@pf/core/format';
import type { ApiError } from '@pf/core/http';
import { useI18n } from '@pf/core/react/i18n';
import { useQuery } from '@pf/core/react/query';
import { Link, navigate, setQuery, usePageMeta, useLocation } from '@pf/core/react/router';
import { toast } from '@pf/core/react/toast';
import { useEffect, useMemo, useRef, useState } from 'react';
import { diffDays, isDate, today } from '../api/stay';
import { api } from '../api/services';
import type { Review, Unit as TUnit } from '../api/types';
import { Icon } from '../components/Icon';
import { NightStrip } from '../components/NightStrip';
import { PriceBreakdown } from '../components/PriceBreakdown';
import { addMonths, monthEnd, monthStart, RangeCalendar } from '../components/RangeCalendar';
import { DatesLabel, GuestStepper } from '../components/TripBar';
import { Button, Dialog, EmptyState, ErrorState, Skeleton } from '../components/ui';
import { UnitArt, type ArtView } from '../components/UnitArt';
import { FavButton, Rating } from '../components/UnitCard';
import { trip } from '../state/trip';
import p from './pages.module.css';

export default function Unit({ params }: { params: { slug: string } }) {
  const { t, l, lang } = useI18n();
  const { query } = useLocation();
  const qIn = query.get('checkIn');
  const qOut = query.get('checkOut');
  const fromUrl = isDate(qIn) && isDate(qOut) && qIn >= today() && qOut > qIn ? { checkIn: qIn, checkOut: qOut } : null;
  const initial = fromUrl ?? trip.valid();
  const [checkIn, setIn] = useState<string | null>(initial?.checkIn ?? null);
  const [checkOut, setOut] = useState<string | null>(initial?.checkOut ?? null);
  const [guests, setGuests] = useState(trip.get().guests);
  const [month, setMonth] = useState(monthStart(checkIn ?? today()));
  const [gallery, setGallery] = useState<ArtView | null>(null);
  const calRef = useRef<HTMLElement>(null);

  const unit = useQuery(`unit:${params.slug}`, () => api.stays.unit(params.slug));
  const u = unit.data;
  const cal = useQuery(u ? `cal:${u.id}:${month}` : null, () => api.stays.calendar(u!.id, month, monthEnd(addMonths(month, 1))), { staleMs: 10_000 });
  const days = useMemo(() => new Map((cal.data ?? []).map((d) => [d.date, d])), [cal.data]);
  const ready = !!(u && checkIn && checkOut);
  const quote = useQuery(ready ? `quote:${u!.id}:${checkIn}:${checkOut}:${guests}` : null, () => api.stays.quote({ unitId: u!.id, checkIn: checkIn!, checkOut: checkOut!, guests }), { staleMs: 5_000 });
  usePageMeta(u ? l(u.title) : t('common.loading'), t('app.name'));

  // keep the URL and the remembered trip in step with the picked dates
  useEffect(() => {
    if (checkIn && checkOut) {
      setQuery({ checkIn, checkOut });
      trip.set({ checkIn, checkOut });
    }
  }, [checkIn, checkOut]);
  useEffect(() => trip.set({ guests }), [guests]);
  // a remembered party bigger than this place fits is trimmed to its capacity
  useEffect(() => {
    if (u && guests > u.guests) setGuests(u.guests);
  }, [u, guests]);

  if (unit.status === 'error')
    return (
      <div className="container" style={{ paddingBlock: 48 }}>
        {unit.error?.status === 404 ? <EmptyState art={<Icon name="tent" size={44} />} title={t('error.404.title')} body={t('error.404.body')} action={<Button onClick={() => navigate('/search')}>{t('error.404.cta')}</Button>} /> : <ErrorState error={unit.error} onRetry={unit.refetch} />}
      </div>
    );
  if (!u) return <UnitSkeleton />;

  const views: ArtView[] = ['exterior', ...(u.pool ? (['pool'] as const) : []), 'majlis', 'bedroom'];
  const nights = checkIn && checkOut ? diffDays(checkIn, checkOut) : 0;
  const qErr = quote.error as ApiError | undefined;
  const reserve = () => {
    if (!checkIn || !checkOut) {
      calRef.current?.scrollIntoView({ behavior: 'smooth', block: 'center' });
      return toast(t('unit.pickDates'), { tone: 'info' });
    }
    navigate(`/book/${u.slug}?checkIn=${checkIn}&checkOut=${checkOut}&guests=${guests}`);
  };
  const pickDates = (a: string | null, b: string | null) => {
    setIn(a);
    setOut(b);
  };

  return (
    <article className={`container ${p.unit}`}>
      <nav className={p.crumbs} aria-label="breadcrumb">
        <Link to="/search">{t('nav.explore')}</Link>
        <Icon name="chevron-end" size={14} className="flip" />
        <Link to={`/search?city=${u.city}`}>{l(u.cityName)}</Link>
        <Icon name="chevron-end" size={14} className="flip" />
        <span>{l(u.title)}</span>
      </nav>

      <header className={p.unitHead}>
        <h1>{l(u.title)}</h1>
        <div className={p.unitMeta}>
          <Rating value={u.rating} count={u.reviews} />
          <span>
            <Icon name="pin" size={14} /> {l(u.area)}، {l(u.cityName)}
          </span>
          {u.host.superhost && (
            <span className={p.superTag}>
              <Icon name="star" size={13} /> {t('card.superhost')}
            </span>
          )}
          <span className={p.headActions}>
            <button
              className={p.share}
              onClick={async () => {
                try {
                  await navigator.clipboard.writeText(location.href);
                  toast(t('unit.copied'), { tone: 'info' });
                } catch {
                  /* clipboard blocked */
                }
              }}
            >
              <Icon name="share" size={16} /> {t('unit.share')}
            </button>
            <FavButton u={u} className={p.unitFav} />
          </span>
        </div>
      </header>

      <div className={p.mosaic} data-n={Math.min(4, views.length)}>
        {views.slice(0, 4).map((v, i) => (
          <button key={v} className={p.tile} data-main={i === 0 || undefined} onClick={() => setGallery(v)} aria-label={`${t(`unit.view.${v}`)}، ${t('unit.gallery')}`}>
            <UnitArt category={u.category} palette={u.palette} seed={u.id} view={v} />
            <span>{t(`unit.view.${v}`)}</span>
          </button>
        ))}
      </div>

      <div className={p.unitGrid}>
        <div className={p.unitMain}>
          <section className={p.hostRow}>
            <span className={p.hostAvatar} aria-hidden="true">
              {u.host.name.slice(0, 1)}
            </span>
            <div>
              <b>{t('unit.hostedBy', { name: u.host.name })}</b>
              <small>{t('unit.response', { n: u.host.responseMins < 60 ? t('unit.minutes', { n: u.host.responseMins }) : t('unit.hour') })}</small>
            </div>
          </section>

          <table className="table-wrap table">
            <tbody>
              <tr>
                <th scope="row">{t('unit.capacity')}</th>
                <td>{t('card.guests', { n: u.guests })}</td>
              </tr>
              <tr>
                <th scope="row">{t('card.bedrooms', { n: u.bedrooms })}</th>
                <td>
                  {t('unit.beds', { n: u.beds })}، {t('unit.baths', { n: u.baths })}
                </td>
              </tr>
              {u.pool && (
                <tr>
                  <th scope="row">{t(`card.pool.${u.pool}`)}</th>
                  <td>{u.amenities.includes('heatedPool') ? t('am.heatedPool') : ''}</td>
                </tr>
              )}
              <tr>
                <th scope="row">{u.instantBook ? t('card.instant') : t('unit.request')}</th>
                <td>{u.instantBook ? t('unit.instantSub') : t('unit.requestSub')}</td>
              </tr>
            </tbody>
          </table>

          <NightStrip weekday={u.weekday} weekend={u.weekend} />

          <section aria-labelledby="h-about">
            <h2 id="h-about" className={p.h3}>
              {t('unit.about')}
            </h2>
            <p className={p.desc}>{l(u.description)}</p>
          </section>

          <section aria-labelledby="h-am">
            <h2 id="h-am" className={p.h3}>
              {t('unit.amenities')}
            </h2>
            <table className="table-wrap table">
              <tbody>
                {u.amenities
                  .filter((_, i) => i % 2 === 0)
                  .map((a, i) => (
                    <tr key={a}>
                      <td>{t(`am.${a}`)}</td>
                      <td>{u.amenities[i * 2 + 1] ? t(`am.${u.amenities[i * 2 + 1]}`) : ''}</td>
                    </tr>
                  ))}
              </tbody>
            </table>
          </section>

          <section aria-labelledby="h-cal" ref={calRef} className={p.calSection}>
            <h2 id="h-cal" className={p.h3}>
              {nights ? t('unit.nightsIn', { n: nights, place: l(u.area) }) : t('unit.pick')}
            </h2>
            <p className={p.sub}>{checkIn ? <DatesLabel checkIn={checkIn} checkOut={checkOut} /> : t('unit.pickSub', { weekday: amount(u.weekday, lang), weekend: amount(u.weekend, lang) })}</p>
            <div className={p.calWrap} aria-busy={cal.status === 'loading' || undefined}>
              <RangeCalendar checkIn={checkIn} checkOut={checkOut} onChange={pickDates} days={days} minNights={u.rules.minNights} month={month} onMonth={setMonth} label={t('unit.pick')} />
            </div>
            {checkIn && (
              <button className={p.clearDates} onClick={() => pickDates(null, null)}>
                {t('unit.clearDates')}
              </button>
            )}
          </section>

          <section aria-labelledby="h-rules">
            <h2 id="h-rules" className={p.h3}>
              {t('unit.rules')}
            </h2>
            <ul className={p.rules}>
              <li>
                <Icon name="door" size={18} /> {t('unit.checkIn', { time: u.rules.checkIn })}
              </li>
              <li>
                <Icon name="logout" size={18} /> {t('unit.checkOut', { time: u.rules.checkOut })}
              </li>
              <li>
                <Icon name={u.audience === 'families' ? 'child' : 'users'} size={18} /> {t(`aud.rule.${u.audience}`)}
              </li>
              {u.rules.minNights > 1 && (
                <li>
                  <Icon name="moonStar" size={18} /> {t('cal.minNights', { n: u.rules.minNights })}
                </li>
              )}
              <li>
                <Icon name={u.rules.events ? 'gift' : 'x'} size={18} /> {u.rules.events ? t('unit.events.yes') : t('unit.events.no')}
              </li>
              <li>
                <Icon name="shield" size={18} /> {t('unit.depositRule', { amount: sar(u.deposit, lang) })}
              </li>
            </ul>
          </section>

          <section aria-labelledby="h-policy" className={p.policy}>
            <h2 id="h-policy" className={p.h3}>
              {t('unit.policy')}: {t(`policy.${u.policy}`)}
            </h2>
            <p>{t(`policy.${u.policy}.body`)}</p>
          </section>

          <Reviews u={u} />

          <p className={p.licence}>
            <Icon name="shield" size={14} /> {t('unit.licence')} <span className="num ltr">{u.licence}</span>
          </p>
        </div>

        <aside className={p.bookCard} aria-label={t('unit.book')}>
          <p className={p.bookPrice}>
            {quote.data ? (
              <>
                <b className="num">{amount(quote.data.total, lang)}</b> {t('common.sar')} <small>{t('card.forNights', { n: nights })}</small>
              </>
            ) : (
              <>
                <b className="num">{amount(u.fromPrice, lang)}</b> {t('common.sar')} <small>{t('card.perNight')}</small>
              </>
            )}
          </p>
          <button className={p.bookDates} onClick={() => calRef.current?.scrollIntoView({ behavior: 'smooth', block: 'center' })}>
            <span>
              <small>{t('trip.when')}</small>
              <b>
                <DatesLabel checkIn={checkIn} checkOut={checkOut} />
              </b>
            </span>
            <Icon name="calendar" size={18} />
          </button>
          <div className={p.bookGuests}>
            <span>
              <small>{t('trip.guests')}</small>
              <b className="num">{t('card.guests', { n: guests })}</b>
            </span>
            <GuestStepper value={guests} onChange={setGuests} max={u.guests} />
          </div>
          {quote.status === 'loading' && ready && <Skeleton h={120} r={12} />}
          {qErr && (
            <p className={p.formError} role="alert">
              {qErr.code === 'DATES_TAKEN' ? t('unit.DATES_TAKEN') : qErr.details?.checkOut === 'MIN_NIGHTS' ? t('cal.minNights', { n: u.rules.minNights }) : t('error.generic')}
            </p>
          )}
          {quote.data && <PriceBreakdown q={quote.data} />}
          <Button size="lg" block onClick={reserve} disabled={!!qErr}>
            {u.instantBook ? <Icon name="bolt" size={18} /> : null} {checkIn && checkOut ? (u.instantBook ? t('unit.bookNow') : t('unit.requestBook')) : t('unit.checkDates')}
          </Button>
          <p className={p.noCharge}>{u.instantBook ? t('unit.noChargeYet') : t('unit.requestNote')}</p>
        </aside>
      </div>

      <div className={p.mobileBook}>
        <p>
          {quote.data ? (
            <>
              <b className="num">{amount(quote.data.total, lang)}</b> {t('common.sar')}
              <small>
                <DatesLabel checkIn={checkIn} checkOut={checkOut} />
              </small>
            </>
          ) : (
            <>
              <b className="num">{amount(u.fromPrice, lang)}</b> {t('common.sar')} <small>{t('card.perNight')}</small>
            </>
          )}
        </p>
        <Button onClick={reserve}>{checkIn && checkOut ? (u.instantBook ? t('unit.bookNow') : t('unit.requestBook')) : t('unit.checkDates')}</Button>
      </div>

      <Dialog open={!!gallery} onClose={() => setGallery(null)} title={l(u.title)} wide>
        {gallery && (
          <div className={p.lightbox}>
            <UnitArt key={gallery} category={u.category} palette={u.palette} seed={u.id} view={gallery} className={p.lightboxArt} />
            <div className={p.lightboxThumbs} role="tablist">
              {views.map((v) => (
                <button key={v} role="tab" aria-selected={gallery === v} onClick={() => setGallery(v)}>
                  <UnitArt category={u.category} palette={u.palette} seed={u.id} view={v} />
                  <span>{t(`unit.view.${v}`)}</span>
                </button>
              ))}
            </div>
          </div>
        )}
      </Dialog>
    </article>
  );
}

function Reviews({ u }: { u: TUnit }) {
  const { t, l, lang } = useI18n();
  const [page, setPage] = useState(1);
  const [items, setItems] = useState<Review[]>([]);
  const q = useQuery(`reviews:${u.id}:${page}`, () => api.stays.reviews(u.id, page));
  useEffect(() => {
    if (q.data) setItems((old) => (page === 1 ? q.data!.items : [...old, ...q.data!.items.filter((x) => !old.some((o) => o.id === x.id))]));
  }, [q.data, page]);
  const bars: [string, number][] = [
    [t('unit.r.cleanliness'), u.ratingBreakdown.cleanliness],
    [t('unit.r.accuracy'), u.ratingBreakdown.accuracy],
    [t('unit.r.location'), u.ratingBreakdown.location],
    [t('unit.r.value'), u.ratingBreakdown.value],
  ];
  return (
    <section aria-labelledby="h-rev" className={p.reviews}>
      <h2 id="h-rev" className={p.h3}>
        <Icon name="star" size={20} className={p.goldStar} /> {u.reviews ? (
          <>
            <span className="num">{u.rating.toFixed(2)}</span> · <span className="num">{t('unit.reviewsN', { n: u.reviews })}</span>
          </>
        ) : (
          t('card.new')
        )}
      </h2>
      <dl className={p.bars} hidden={!u.reviews}>
        {bars.map(([k, v]) => (
          <div key={k}>
            <dt>{k}</dt>
            <dd>
                            <b className="num">{v.toFixed(1)}</b>
            </dd>
          </div>
        ))}
      </dl>
      <ul className={p.reviewList}>
        {items.map((r) => (
          <li key={r.id}>
            <div>
              <span className={p.revAvatar} aria-hidden="true">
                {r.name.slice(0, 1)}
              </span>
              <span>
                <b>{r.name}</b>
                <small>
                  {relative(r.at, lang)} · {l(r.stay)}
                </small>
              </span>
              <span className={p.revStars} aria-label={t('unit.stars', { n: r.rating })}>
                {'★'.repeat(r.rating)}
                <i>{'★'.repeat(5 - r.rating)}</i>
              </span>
            </div>
            {r.text.ar && <p>{l(r.text)}</p>}
          </li>
        ))}
        {!items.length && q.status === 'loading' && Array.from({ length: 2 }, (_, i) => <Skeleton key={i} h={80} r={12} />)}
      </ul>
      {q.data && q.data.page < q.data.pages && (
        <Button variant="outline" loading={q.status === 'loading' || q.refreshing} onClick={() => setPage(page + 1)}>
          {t('unit.moreReviews')}
        </Button>
      )}
    </section>
  );
}

function UnitSkeleton() {
  return (
    <div className={`container ${p.unit}`} aria-busy="true">
      <Skeleton w="50%" h={36} />
      <Skeleton h={360} r={22} />
      <div className={p.unitGrid}>
        <div style={{ display: 'grid', gap: 12 }}>
          <Skeleton w="40%" h={18} />
          <Skeleton h={90} r={14} />
          <Skeleton h={160} r={14} />
        </div>
        <Skeleton h={300} r={22} />
      </div>
    </div>
  );
}
