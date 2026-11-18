import { sar } from '@pf/core/format';
import { useI18n } from '@pf/core/react/i18n';
import { useQuery } from '@pf/core/react/query';
import { Link, navigate, usePageMeta } from '@pf/core/react/router';
import { toast } from '@pf/core/react/toast';
import { useMemo, useState } from 'react';
import { api } from '../api/services';
import type { EventDetail, Tier } from '../api/types';
import { getVenue } from '../api/venues';
import { Icon } from '../components/Icon';
import { Poster } from '../components/Poster';
import { Countdown } from '../components/Timers';
import { Button, EmptyState, ErrorState, Money, Skeleton } from '../components/ui';
import { eventEnded, eventHijri, eventLong, eventTime } from '../lib/fmt';
import { useNow } from '../lib/hooks';
import { buyerItems } from '../seatmap/items';
import { VenueMini } from '../seatmap/VenueOverview';
import { useUser } from '../state/session';
import e from './event.module.css';
import p from './pages.module.css';

type Cta =
  | { kind: 'seats' | 'queue' | 'notify'; label: string }
  | { kind: 'none'; label: string; reason: string };

function ctaOf(ev: EventDetail, ended: boolean, t: (k: string) => string): Cta {
  if (ev.status === 'cancelled') return { kind: 'none', label: t('cta.cancelled'), reason: t('cta.cancelled.why') };
  if (ended) return { kind: 'none', label: t('cta.ended'), reason: t('cta.ended.why') };
  if (ev.status === 'sold_out') return { kind: 'none', label: t('cta.soldOut'), reason: t('cta.soldOut.why') };
  if (ev.status === 'paused') return { kind: 'none', label: t('cta.paused'), reason: t('cta.paused.why') };
  if (ev.status === 'coming_soon') return { kind: 'notify', label: t('cta.notify') };
  return ev.hot ? { kind: 'queue', label: t('cta.queue') } : { kind: 'seats', label: t('cta.seats') };
}

function Availability({ tier }: { tier: Tier }) {
  const { t } = useI18n();
  const share = tier.capacity ? tier.free / tier.capacity : 0;
  const k = tier.free === 0 ? 'out' : share < 0.05 ? 'last' : share < 0.3 ? 'few' : 'ok';
  return (
    <span className={`${e.avail} ${e['a_' + k]}`}>
      <i aria-hidden="true" />
      {t(`avail.${k}`)}
    </span>
  );
}

export default function Event({ params }: { params: { slug: string } }) {
  const { t, l, lang } = useI18n();
  const user = useUser();
  const q = useQuery(`event:${params.slug}`, () => api.events.get(params.slug), { staleMs: 15_000, refetchMs: 20_000 });
  const ev = q.data;
  const av = useQuery(ev ? `avail:${ev.id}` : null, () => api.events.availability(ev!.id), { staleMs: 10_000, refetchMs: 15_000 });
  const now = useNow(1000);
  const [notified, setNotified] = useState(false);
  usePageMeta(ev ? l(ev.title) : t('events.title'), t('app.name'));

  const venue = useMemo(() => (ev ? getVenue(ev.venue.id) : undefined), [ev]);
  const items = useMemo(() => (ev && venue ? buyerItems(ev, venue, av.data, null, t, l, lang) : {}), [ev, venue, av.data, t, l, lang]);

  if (q.status === 'error')
    return (
      <div className={`container ${p.page}`}>
        {q.error?.status === 404 ? (
          <EmptyState art={<Icon name="search" size={64} />} title={t('event.notFound')} body={t('event.notFound.body')} action={<Button onClick={() => navigate('/events')}>{t('event.backToList')}</Button>} />
        ) : (
          <ErrorState error={q.error} onRetry={q.refetch} />
        )}
      </div>
    );
  if (!ev || !venue)
    return (
      <div className={`container ${p.page}`} aria-busy="true">
        <Skeleton h={340} r={20} />
        <Skeleton w="50%" h={32} />
        <Skeleton h={160} r={16} />
      </div>
    );

  const ended = !!ev.ended || eventEnded(ev, now);
  const cta = ctaOf(ev, ended, t);
  const startsMs = Date.parse(ev.startsAt);
  const go = () => {
    if (cta.kind === 'notify') {
      setNotified(true);
      return toast(t('cta.notify.done'), { tone: 'info' });
    }
    if (cta.kind === 'none') return;
    const target = `/events/${ev.slug}/${cta.kind === 'queue' ? 'queue' : 'seats'}`;
    navigate(user ? target : `/login?next=${encodeURIComponent(target)}`);
  };

  const ctaButton = (block = true, size: 'md' | 'lg' = 'lg') => (
    <Button size={size} block={block} onClick={go} disabled={cta.kind === 'none' || (cta.kind === 'notify' && notified)} aria-describedby={cta.kind === 'none' ? 'cta-why' : undefined}>
      <Icon name={cta.kind === 'queue' ? 'users' : cta.kind === 'notify' ? 'bell' : cta.kind === 'none' ? 'lock' : 'map'} size={20} />
      {cta.kind === 'notify' && notified ? t('cta.notify.on') : cta.label}
    </Button>
  );

  return (
    <div className={`container ${e.page}`}>
      <Link to="/events" className={p.back}>
        <Icon name="chevron-start" size={18} /> {t('event.backToList')}
      </Link>
      <h1 className="sr-only">{l(ev.title)}</h1>
      <div className={e.hero}>
        <Poster event={ev} variant="hero" />
        {ev.hot && (
          <span className={e.heroTag}>
            <Icon name="fire" size={15} /> {t('card.queue')}
          </span>
        )}
      </div>

      <div className={e.layout}>
        <div className={e.main}>
          <section className={p.card} aria-label={t('event.info')}>
            <dl className={e.facts}>
              <div>
                <dt>
                  <Icon name="calendar" size={18} /> {t('event.date')}
                </dt>
                <dd>
                  {eventLong(ev.startsAt, lang)}
                  <small className="num">{eventHijri(ev.startsAt, lang)}</small>
                </dd>
              </div>
              <div>
                <dt>
                  <Icon name="clock" size={18} /> {t('event.time')}
                </dt>
                <dd>
                  <span className="num">{eventTime(ev.startsAt, lang)}</span>
                  <small>
                    {t('event.doors')} <span className="num">{eventTime(ev.doorsAt, lang)}</span>
                  </small>
                </dd>
              </div>
              <div>
                <dt>
                  <Icon name="clock-check" size={18} /> {t('event.duration')}
                </dt>
                <dd className="num">{t('unit.minutes', { n: ev.durationMin })}</dd>
              </div>
              <div>
                <dt>
                  <Icon name="shield" size={18} /> {t('event.age')}
                </dt>
                <dd>{t(`age.${ev.ageRule}`)}</dd>
              </div>
              <div>
                <dt>
                  <Icon name="pin" size={18} /> {t('event.venue')}
                </dt>
                <dd>
                  {l(ev.venue.name)}
                  <small>
                    {t(`city.${ev.city}`)} · {l(venue.address)}
                  </small>
                </dd>
              </div>
              <div>
                <dt>
                  <Icon name="star" size={18} /> {t('event.performers')}
                </dt>
                <dd>{ev.performers.map((x) => l(x)).join(lang === 'ar' ? '، ' : ', ')}</dd>
              </div>
            </dl>
          </section>

          <section className={p.card} aria-labelledby="ev-about">
            <h2 id="ev-about">{t('event.about')}</h2>
            <p className={e.desc}>{l(ev.description)}</p>
            <p className={p.muted}>
              {t('event.by')} {l(ev.organizerName)} · {t('event.lang')}: {ev.languages.map((x) => t(`lang.${x}`)).join(' / ')}
            </p>
          </section>

          <section className={p.card} aria-labelledby="ev-tiers">
            <h2 id="ev-tiers">{t('event.tiers')}</h2>
            <div className={e.tableWrap}>
              <table className={e.table}>
                <thead>
                  <tr>
                    <th scope="col">{t('event.tier')}</th>
                    <th scope="col">{t('event.price')}</th>
                    <th scope="col">{t('event.availability')}</th>
                  </tr>
                </thead>
                <tbody>
                  {ev.tiers.map((tr) => (
                    <tr key={tr.id}>
                      <th scope="row">
                        <span className={e.tierChip} style={{ ['--tc' as string]: `var(--tier-${tr.n})` }}>
                          {tr.n}
                        </span>
                        {l(tr.name)}
                        {tr.sections.some((id) => venue.sections.find((s) => s.id === id)?.audience === 'families') && <small>{t('map.familyTag')}</small>}
                      </th>
                      <td>
                        <Money value={tr.price} />
                      </td>
                      <td>
                        <Availability tier={tr} />
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <p className={p.muted}>{t('event.vatNote', { fee: ev.serviceFeePct, vat: ev.vatPct })}</p>
          </section>

          <section className={p.card} aria-labelledby="ev-map">
            <h2 id="ev-map">{t('event.map')}</h2>
            <VenueMini venue={venue} items={items} label={`${t('event.map')} — ${l(ev.venue.name)}`} />
            <ul className={e.legend} aria-label={t('map.legend')}>
              {ev.tiers.map((tr) => (
                <li key={tr.id}>
                  <span className={e.tierChip} style={{ ['--tc' as string]: `var(--tier-${tr.n})` }}>
                    {tr.n}
                  </span>
                  {l(tr.name)} · <span className="num">{sar(tr.price, lang)}</span>
                </li>
              ))}
            </ul>
            <p className={p.muted}>{t('event.map.hint')}</p>
          </section>

          <section className={`${p.card} ${e.policy}`} aria-labelledby="ev-policy">
            <h2 id="ev-policy">{t('event.policy')}</h2>
            <ul>
              <li>
                <Icon name="shield-check" size={20} />
                <span>{t('policy.named')}</span>
              </li>
              <li>
                <Icon name="return" size={20} />
                <span>{t('policy.refund', { h: ev.refundCutoffHours })}</span>
              </li>
              <li>
                <Icon name="repeat" size={20} />
                <span>{t('policy.transfer')}</span>
              </li>
              <li>
                <Icon name="child" size={20} />
                <span>{t('policy.family')}</span>
              </li>
              <li>
                <Icon name="qr" size={20} />
                <span>{t('policy.qr')}</span>
              </li>
            </ul>
          </section>
        </div>

        <aside className={e.side} aria-label={t('event.buy')}>
          <div className={`${p.card} ${e.buy}`}>
            {ev.minPrice > 0 && (
              <div>
                <span className={p.muted}>{t('card.from')}</span>
                <Money value={ev.minPrice} size="lg" />
              </div>
            )}
            {ev.status === 'coming_soon' && (
              <div className={e.cd}>
                <span>{t('soon.opens')}</span>
                <Countdown to={Date.parse(ev.onSaleAt)} now={now} />
              </div>
            )}
            {ev.hot && cta.kind === 'queue' && <p className={e.note}>{t('event.hotNote')}</p>}
            {ctaButton()}
            {cta.kind === 'none' && (
              <p id="cta-why" className={e.why}>
                <Icon name="info" size={16} /> {cta.reason}
              </p>
            )}
            {ev.status === 'on_sale' && !ended && startsMs - now < 3 * 3600e3 && <p className={e.note}>{t('event.soon')}</p>}
          </div>
        </aside>
      </div>

      <div className={e.bar}>
        <div className={e.barInfo}>
          {ev.minPrice > 0 ? (
            <>
              <small>{t('card.from')}</small>
              <Money value={ev.minPrice} />
            </>
          ) : null}
        </div>
        {ctaButton(false, 'md')}
        {cta.kind === 'none' && <span className="sr-only">{cta.reason}</span>}
      </div>
    </div>
  );
}
