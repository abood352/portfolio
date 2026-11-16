import { date, time } from '@pf/core/format';
import { useI18n } from '@pf/core/react/i18n';
import { invalidate, useMutation, useQuery } from '@pf/core/react/query';
import { navigate, useLocation, usePageMeta } from '@pf/core/react/router';
import { toast } from '@pf/core/react/toast';
import { useEffect, useState } from 'react';
import { api } from '../api/services';
import type { Order, OrderStatus } from '../api/types';
import { FoodArt, Logo } from '../components/FoodArt';
import { Icon } from '../components/Icon';
import { MapView } from '../components/MapView';
import { Button, ErrorState, Skeleton } from '../components/ui';
import { cart } from '../state/cart';
import { useUser } from '../state/session';
import { Totals } from './Cart';
import NotFound from './NotFound';
import p from './pages.module.css';

const STEPS: OrderStatus[] = ['placed', 'preparing', 'picked_up', 'delivered'];
const rank: Record<OrderStatus, number> = { placed: 0, accepted: 1, preparing: 1, ready: 1.5, picked_up: 2, delivered: 3, cancelled: -1, rejected: -1 };
const LIVE: OrderStatus[] = ['placed', 'accepted', 'preparing', 'ready', 'picked_up'];

function useNow(active: boolean) {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    if (!active) return;
    const id = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(id);
  }, [active]);
  return now;
}

function Stars({ value, onChange, label }: { value: number; onChange: (n: number) => void; label: string }) {
  return (
    <div className={p.stars} role="radiogroup" aria-label={label}>
      {[1, 2, 3, 4, 5].map((n) => (
        <button key={n} type="button" role="radio" aria-checked={value === n} data-on={n <= value || undefined} onClick={() => onChange(n)} aria-label={String(n)}>
          <Icon name="star" size={30} />
        </button>
      ))}
    </div>
  );
}

function RateForm({ o }: { o: Order }) {
  const { t } = useI18n();
  const [food, setFood] = useState(5);
  const [ride, setRide] = useState(5);
  const [comment, setComment] = useState('');
  const m = useMutation((b: { restaurant: number; courier: number; comment: string }) => api.orders.rate(o.id, b));
  return (
    <form
      className={p.rate}
      onSubmit={async (e) => {
        e.preventDefault();
        try {
          await m.mutate({ restaurant: food, courier: ride, comment });
          invalidate(`order:${o.id}`);
          toast(t('track.rate.thanks'));
        } catch {
          toast(t('error.generic'), { tone: 'err' });
        }
      }}
    >
      <h2>{t('track.rate.title')}</h2>
      <label>
        <span>{t('track.rate.restaurant')}</span>
        <Stars value={food} onChange={setFood} label={t('track.rate.restaurant')} />
      </label>
      <label>
        <span>{t('track.rate.courier')}</span>
        <Stars value={ride} onChange={setRide} label={t('track.rate.courier')} />
      </label>
      <input className={p.input} value={comment} onChange={(e) => setComment(e.target.value)} placeholder={t('track.rate.comment')} aria-label={t('track.rate.comment')} />
      <Button type="submit" loading={m.pending}>
        {t('track.rate.submit')}
      </Button>
    </form>
  );
}

export default function Track({ params }: { params: { id: string } }) {
  const { t, l, lang } = useI18n();
  const user = useUser();
  const { query } = useLocation();
  const res = useQuery(user ? `order:${params.id}` : null, () => api.orders.get(params.id), { refetchMs: 2500, staleMs: 0 });
  const o = res.data;
  const live = !!o && LIVE.includes(o.status);
  const now = useNow(live);
  const cancel = useMutation(() => api.orders.cancel(params.id));
  usePageMeta(o ? t('track.title', { number: o.number }) : '', t('app.name'));

  useEffect(() => {
    if (!user) navigate(`/login?next=${encodeURIComponent('/track/' + params.id)}`, { replace: true });
  }, [user, params.id]);
  // tab title shows the live status, like the big apps do
  useEffect(() => {
    if (o) document.title = `${t(`track.s.${o.status === 'accepted' ? 'preparing' : o.status}`)} · ${t('app.name')}`;
  }, [o, t]);

  if (!user) return null;
  if (res.status === 'error' && res.error?.status === 404) return <NotFound />;
  if (res.status === 'error' && !o)
    return (
      <div className="container" style={{ paddingTop: 24 }}>
        <ErrorState error={res.error} onRetry={res.refetch} />
      </div>
    );
  if (!o)
    return (
      <div className={`container ${p.track}`} aria-busy="true">
        <Skeleton h={120} r={24} />
        <Skeleton h={320} r={24} />
      </div>
    );

  const status = o.status === 'accepted' ? 'preparing' : o.status;
  const minutesLeft = Math.max(0, Math.ceil(((Date.parse(o.etaAt) - now) * o.speed) / 60000));
  const picked = o.timeline.picked_up ? Date.parse(o.timeline.picked_up) : null;
  const tCourier = o.status === 'delivered' ? 1 : picked ? Math.min(1, (now - picked) / Math.max(1, Date.parse(o.etaAt) - picked)) : 0;
  const showCourier = o.status === 'picked_up' || o.status === 'delivered';
  const failed = o.status === 'cancelled' || o.status === 'rejected';
  const reorder = () => {
    o.lines.forEach((x) => cart.add({ id: o.restaurant.id, slug: o.restaurant.slug, name: o.restaurant.name }, { itemId: x.itemId, qty: x.qty, selections: x.selections, note: x.note }, true));
    toast(t('track.reordered'));
    navigate('/cart');
  };

  return (
    <div className={`container ${p.track}`}>
      <section className={p.trackHead} data-state={failed ? 'failed' : o.status === 'delivered' ? 'done' : 'live'}>
        <div className={p.trackTitle}>
          {live && (
            <span className={p.livePill}>
              <i /> {t('track.live')}
            </span>
          )}
          <h1 key={status}>{t(`track.s.${status}`)}</h1>
          <p>
            {status === 'preparing'
              ? t('track.s.preparing.sub', { n: o.prepMinutes })
              : status === 'rejected'
                ? t('track.s.rejected.sub', { reason: t(`track.reason.${o.rejectReason ?? 'busy'}`) })
                : t(`track.s.${status}.sub`)}
          </p>
        </div>
        {live && (
          <div className={p.eta} aria-live="polite">
            <small>{t('track.eta')}</small>
            <b className="num">{minutesLeft > 0 ? minutesLeft : '—'}</b>
            <small>{minutesLeft > 0 ? t('track.minutes') : t('track.arrivingNow')}</small>
          </div>
        )}
        {o.status === 'delivered' && (
          <span className={p.doneSeal} aria-hidden="true">
            <Icon name="check" size={36} />
          </span>
        )}
      </section>

      {!failed && (
        <ol className={p.steps} aria-label={t('track.title', { number: o.number })}>
          {STEPS.map((s, i) => {
            const r = rank[o.status];
            const state = r > i || o.status === 'delivered' ? 'done' : Math.floor(r) === i ? 'now' : 'todo';
            return (
              <li key={s} data-state={state}>
                <span>{state === 'done' ? <Icon name="check" size={14} /> : <span className="num">{i + 1}</span>}</span>
                {t(`track.step.${s}`)}
              </li>
            );
          })}
        </ol>
      )}

      {o.status === 'placed' && o.restaurant.id === 'r1' && (
        <p className={p.hint}>
          <Icon name="chef" size={18} /> {t('track.partnerHint')}{' '}
          <a href="#/partner" target="_blank" rel="noopener" className={p.link}>
            {t('track.openPartner')} ↗
          </a>
        </p>
      )}

      <div className={p.trackGrid}>
        <MapView
          className={p.trackMap}
          label={t('track.title', { number: o.number })}
          route={o.route}
          courier={showCourier ? { t: tCourier, moving: o.status === 'picked_up' } : null}
          pins={[
            { at: o.restaurant.location, kind: 'restaurant', color: o.restaurant.colors[0] },
            { at: o.address.location, kind: 'home' },
          ]}
          focus={[o.restaurant.location, o.address.location]}
        />
        <div className={p.trackSide}>
          {o.courier && !failed && (
            <div className={p.courier}>
              <span className={p.courierAvatar}>{o.courier.name.slice(0, 1)}</span>
              <span>
                <small>{t('track.courier')}</small>
                <b>{o.courier.name}</b>
                <small>
                  {l(o.courier.vehicle)} · <span className="num">{o.courier.plate}</span> · ★ <span className="num">{o.courier.rating}</span>
                </small>
              </span>
              <button className={p.callBtn} onClick={() => toast(t('track.callDemo'), { tone: 'info' })} aria-label={t('track.call')}>
                <Icon name="phone" size={20} />
              </button>
            </div>
          )}

          {o.status === 'placed' && (
            <div className={p.cancelBox}>
              <p className={p.muted}>{t('track.cancelHint')}</p>
              <Button
                variant="danger"
                size="sm"
                loading={cancel.pending}
                onClick={async () => {
                  if (!confirm(t('track.cancelConfirm'))) return;
                  try {
                    await cancel.mutate(undefined);
                    invalidate(`order:${o.id}`);
                    toast(t('track.cancelled'));
                  } catch {
                    toast(t('error.generic'), { tone: 'err' });
                    res.refetch();
                  }
                }}
              >
                {t('track.cancel')}
              </Button>
            </div>
          )}

          {o.status === 'delivered' && !o.rating && <RateForm o={o} />}
          {o.status === 'delivered' && o.rating && (
            <p className={p.rated}>
              ★ <span className="num">{o.rating.restaurant}</span> · {t('track.rated')}
            </p>
          )}
          {(o.status === 'delivered' || failed) && (
            <Button variant="outline" onClick={reorder}>
              <Icon name="refresh" size={16} /> {t('track.reorder')}
            </Button>
          )}

          <details className={p.details} open={query.get('new') === '1' ? false : undefined}>
            <summary>
              <Logo name={l(o.restaurant.name)} colors={o.restaurant.colors} size={36} />
              <span>
                <b>{l(o.restaurant.name)}</b>
                <small className="num">
                  {o.number} · {date(o.createdAt, lang, { day: 'numeric', month: 'short' })} {time(o.createdAt, lang)}
                </small>
              </span>
            </summary>
            <ul className={p.detailLines}>
              {o.lines.map((x) => (
                <li key={x.key}>
                  <span className={p.lineArt}>
                    <FoodArt kind={x.art} />
                  </span>
                  <span>
                    <span className="num">{x.qty}× </span>
                    {l(x.name)}
                    {x.optionNames.length > 0 && <small> — {x.optionNames.map(l).join('، ')}</small>}
                  </span>
                </li>
              ))}
            </ul>
            <Totals q={o.totals} />
            <p className={p.muted}>
              <b>{t('track.address')}:</b> {o.address.label} — {o.address.district}، {o.address.street}
              <br />
              <b>{t('track.payment')}:</b> {t(`cart.pay.${o.payment.method}`)}
            </p>
          </details>
          {live && <p className={p.clockNote}>{t('common.demoClock')}</p>}
        </div>
      </div>
    </div>
  );
}
