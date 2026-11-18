import { number } from '@pf/core/format';
import type { ApiError } from '@pf/core/http';
import { useI18n } from '@pf/core/react/i18n';
import { useQuery } from '@pf/core/react/query';
import { Link, navigate, usePageMeta } from '@pf/core/react/router';
import { useEffect, useRef, useState } from 'react';
import { api } from '../api/services';
import type { QueueState } from '../api/types';
import { Icon } from '../components/Icon';
import { Poster } from '../components/Poster';
import { Ring } from '../components/Timers';
import { Button, EmptyState, ErrorState, Skeleton } from '../components/ui';
import { clock, errText } from '../lib/fmt';
import { useNow, useTween } from '../lib/hooks';
import { useRequireUser } from '../state/guard';
import p from './pages.module.css';
import e from './queue.module.css';

const WINDOW_MS = 10 * 60e3;

/** The virtual waiting room of a hot event: a ticket number, a position that counts down, then a 10-minute window to buy. */
export default function Queue({ params }: { params: { slug: string } }) {
  const { t, l, lang } = useI18n();
  const user = useRequireUser(`/events/${params.slug}/queue`);
  const ev = useQuery(`event:${params.slug}`, () => api.events.get(params.slug), { staleMs: 15_000 });
  const event = ev.data;
  usePageMeta(t('queue.title'), t('app.name'));

  const [joined, setJoined] = useState<QueueState | null>(null);
  const [err, setErr] = useState<ApiError | null>(null);
  const [tries, setTries] = useState(0);
  const start = useRef(0);
  const askedFor = useRef(-1);
  const settled = useRef(false);

  const canJoin = !!user && user.role === 'fan' && !!event && event.hot && event.status === 'on_sale' && !event.ended;
  useEffect(() => {
    if (!canJoin || askedFor.current === tries) return;
    askedFor.current = tries;
    api.events
      .joinQueue(event!.id)
      .then((s) => {
        setErr(null);
        setJoined(s);
      })
      .catch((x: ApiError) => setErr(x));
  }, [canJoin, event, tries]);

  const poll = useQuery(joined && event ? `queue:${event.id}:${tries}` : null, () => api.events.queue(event!.id), { staleMs: 0, refetchMs: settled.current ? undefined : 3000 });
  const state = poll.data && (!joined || poll.data.ticket === joined.ticket) ? poll.data : joined;
  const now = useNow(1000);
  // once ready or expired the countdown is local: no more polling
  settled.current = !!state && state.status !== 'waiting';
  const shown = useTween(state?.position ?? 0);
  if (state && state.position > start.current) start.current = state.position;
  const progress = state && start.current ? 1 - state.position / start.current : 0;

  // events without a queue go straight to the seat map
  useEffect(() => {
    if (event && !event.hot) navigate(`/events/${params.slug}/seats`, { replace: true });
  }, [event, params.slug]);

  if (!user) return null;
  if (user.role !== 'fan')
    return (
      <div className={`container ${p.page}`}>
        <EmptyState art={<Icon name="users" size={64} />} title={t('seats.fanOnly.title')} body={t('seats.fanOnly.body')} action={<Button onClick={() => navigate('/account')}>{t('nav.account')}</Button>} />
      </div>
    );
  if (ev.status === 'error') return <div className={`container ${p.page}`}><ErrorState error={ev.error} onRetry={ev.refetch} /></div>;
  if (!event)
    return (
      <div className={`container ${e.page}`} aria-busy="true">
        <Skeleton h={320} r={24} />
      </div>
    );
  if (event.status !== 'on_sale' || event.ended)
    return (
      <div className={`container ${p.page}`}>
        <EmptyState art={<Icon name="lock" size={64} />} title={t(`status.${event.status}`)} body={t('queue.notOpen')} action={<Button onClick={() => navigate(`/events/${event.slug}`)}>{t('queue.backEvent')}</Button>} />
      </div>
    );

  const leftWindow = state?.status === 'ready' && state.readyUntil ? state.readyUntil - now : 0;
  // a ready turn whose window has run out counts as expired at once, without waiting for the server to say so
  const expired = state?.status === 'expired' || (state?.status === 'ready' && !!state.readyUntil && leftWindow <= 0);
  const ready = state?.status === 'ready' && !expired;
  const eta = state ? Math.ceil(state.etaSeconds / 60) : 0;
  const live = ready ? t('queue.live.ready') : expired ? t('queue.live.expired') : state ? t('queue.live.waiting', { n: Math.max(1, eta) }) : '';

  return (
    <div className={`container ${e.page}`}>
      <Link to={`/events/${event.slug}`} className={p.back}>
        <Icon name="chevron-start" size={18} /> {l(event.title)}
      </Link>
      <div className={e.room}>
        <div className={e.art}>
          <Poster event={event} variant="card" />
        </div>
        <div className={e.panel}>
          <p className={e.eyebrow}>
            <Icon name="users" size={16} /> {t('queue.title')}
          </p>
          <h1>{ready ? t('queue.ready.title') : expired ? t('queue.expired.title') : t('queue.waiting.title')}</h1>

          {err && !state ? (
            <>
              <p className={p.alert + ' ' + p.alert_danger} role="alert">
                <Icon name="alert" size={20} />
                <span>{errText(err, t)}</span>
              </p>
              <Button variant="outline" onClick={() => setTries((n) => n + 1)}>
                <Icon name="refresh" size={16} /> {t('common.retry')}
              </Button>
            </>
          ) : !state ? (
            <div aria-busy="true" style={{ display: 'grid', gap: 12 }}>
              <Skeleton h={90} r={18} />
              <Skeleton h={14} />
            </div>
          ) : (
            <>
              <div className={e.stub}>
                <div>
                  <small>{t('queue.ticket')}</small>
                  <b className="num">#{number(state.ticket, lang)}</b>
                </div>
                {ready ? (
                  <Ring value={leftWindow / WINDOW_MS} size={72} stroke={6} tone={leftWindow < 60_000 ? 'warn' : 'green'}>
                    <b className="num">{clock(leftWindow)}</b>
                  </Ring>
                ) : expired ? (
                  <span className={e.badgeOff}>
                    <Icon name="clock" size={18} /> {t('queue.expired.badge')}
                  </span>
                ) : (
                  <div>
                    <small>{t('queue.position')}</small>
                    <b className={`num ${e.pos}`}>{number(shown, lang)}</b>
                  </div>
                )}
              </div>

              {!ready && !expired && (
                <>
                  <div className={e.bar} role="progressbar" aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(progress * 100)} aria-label={t('queue.progress')}>
                    <i style={{ transform: `scaleX(${Math.max(0.04, progress)})` }} />
                  </div>
                  <p className={e.eta}>
                    <Icon name="clock" size={18} /> {t('queue.eta')}: <b>{eta <= 1 ? t('queue.eta.lt1') : t('unit.minutes', { n: eta })}</b>
                  </p>
                  <p className={e.note}>
                    <Icon name="info" size={18} /> {t('queue.dontRefresh')}
                  </p>
                </>
              )}
              {ready && (
                <>
                  <p className={e.eta}>{t('queue.ready.body')}</p>
                  <Button size="lg" block onClick={() => navigate(`/events/${event.slug}/seats`)}>
                    <Icon name="map" size={20} /> {t('queue.ready.cta')}
                  </Button>
                </>
              )}
              {expired && (
                <>
                  <p className={e.eta}>{t('queue.expired.body')}</p>
                  <Button
                    size="lg"
                    block
                    onClick={() => {
                      start.current = 0;
                      setJoined(null);
                      setTries((n) => n + 1);
                    }}
                  >
                    <Icon name="refresh" size={20} /> {t('queue.rejoin')}
                  </Button>
                </>
              )}
            </>
          )}
          <span className="sr-only" role="status" aria-live="polite">
            {live}
          </span>
        </div>
      </div>
    </div>
  );
}
