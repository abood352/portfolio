import { date as fmtDate, sar } from '@pf/core/format';
import type { ApiError } from '@pf/core/http';
import { useI18n } from '@pf/core/react/i18n';
import { invalidate, useQuery } from '@pf/core/react/query';
import { Link, navigate, setQuery, usePageMeta, useLocation } from '@pf/core/react/router';
import { toast } from '@pf/core/react/toast';
import { useEffect, useState } from 'react';
import { diffDays, today } from '../api/stay';
import { api } from '../api/services';
import type { Booking } from '../api/types';
import { Icon } from '../components/Icon';
import { PriceBreakdown } from '../components/PriceBreakdown';
import { Badge, Button, Dialog, EmptyState, ErrorState, Skeleton } from '../components/ui';
import { UnitArt } from '../components/UnitArt';
import p from './pages.module.css';
import { STATUS_TONE, useRequireUser } from './Trips';

export default function Trip({ params }: { params: { id: string } }) {
  const { t, l, lang } = useI18n();
  const user = useRequireUser(`/trips/${params.id}`);
  const { query } = useLocation();
  const fresh = query.get('new') === '1';
  const q = useQuery(user ? `booking:${params.id}` : null, () => api.bookings.get(params.id), { refetchMs: 20_000 });
  const [cancel, setCancel] = useState(false);
  usePageMeta(q.data ? `${l(q.data.unit.title)} · ${q.data.code}` : t('trips.title'), t('app.name'));

  // the celebration plays once; the flag is removed so a reload doesn't replay it
  useEffect(() => {
    if (fresh) {
      const id = setTimeout(() => setQuery({ new: null }), 4000);
      return () => clearTimeout(id);
    }
  }, [fresh]);

  if (!user) return null;
  if (q.status === 'error')
    return (
      <div className="container" style={{ paddingBlock: 48 }}>
        {q.error?.status === 404 ? <EmptyState art={<Icon name="calendar" size={44} />} title={t('trips.notFound')} action={<Button onClick={() => navigate('/trips')}>{t('trips.title')}</Button>} /> : <ErrorState error={q.error} onRetry={q.refetch} />}
      </div>
    );
  const b = q.data;
  if (!b)
    return (
      <div className={`container ${p.page}`}>
        <Skeleton h={260} r={22} />
      </div>
    );

  const t0 = today();
  const open = b.status === 'pending' || b.status === 'confirmed';
  const live = b.status === 'confirmed' && b.checkIn <= t0 && b.checkOut >= t0;

  return (
    <div className={`container ${p.page} ${p.trip}`}>
      <Link to="/trips" className={p.back}>
        <Icon name="chevron-start" size={16} className="flip" /> {t('trips.title')}
      </Link>

      {fresh && (
        <div className={p.celebrate} role="status">
          <Confetti />
          <Icon name={b.status === 'pending' ? 'clock' : 'check'} size={28} />
          <div>
            <b>{b.status === 'pending' ? t('trip.sentTitle') : t('trip.bookedTitle')}</b>
            <p>{b.status === 'pending' ? t('trip.sentBody', { host: b.unit.hostName }) : t('trip.bookedBody')}</p>
          </div>
        </div>
      )}

      <div className={p.tripHero}>
        <UnitArt category={b.unit.category} palette={b.unit.palette} seed={b.unit.id} className={p.tripHeroArt} />
        <div className={p.tripHeroText}>
          <div className={p.tripTop}>
            <Badge tone={STATUS_TONE[b.status]}>{live ? t('trips.live') : t(`status.${b.status}`)}</Badge>
            <span className="num ltr">{b.code}</span>
          </div>
          <h1>{l(b.unit.title)}</h1>
          <p className={p.sub}>
            {l(b.unit.area)}، {l(b.unit.cityName)} · {t('unit.hostedBy', { name: b.unit.hostName })}
          </p>
        </div>
      </div>

      <div className={p.tripGrid}>
        <div className={p.tripMain}>
          <section className={p.panel}>
            <dl className={p.tripFacts}>
              <div>
                <dt>{t('trip.checkIn')}</dt>
                <dd>
                  {fmtDate(b.checkIn + 'T12:00:00', lang, { weekday: 'long', day: 'numeric', month: 'long' })}
                  <small className="num">{t('trip.from', { time: b.unit.checkInTime })}</small>
                </dd>
              </div>
              <div>
                <dt>{t('trip.checkOut')}</dt>
                <dd>
                  {fmtDate(b.checkOut + 'T12:00:00', lang, { weekday: 'long', day: 'numeric', month: 'long' })}
                  <small className="num">{t('trip.until', { time: b.unit.checkOutTime })}</small>
                </dd>
              </div>
              <div>
                <dt>{t('trip.guests')}</dt>
                <dd className="num">{t('card.guests', { n: b.guests })}</dd>
              </div>
            </dl>
          </section>

          {b.status === 'confirmed' && <AccessCard b={b} />}
          {b.status === 'pending' && (
            <section className={`${p.panel} ${p.waitingHost}`}>
              <Icon name="clock" size={22} />
              <div>
                <b>{t('trip.pendingTitle')}</b>
                <p>{t('trip.pendingBody')}</p>
              </div>
            </section>
          )}
          {(b.status === 'cancelled' || b.status === 'declined') && (
            <section className={p.panel}>
              <p>
                {b.status === 'declined' ? t('trip.declined') : t('trip.cancelled')} <b className="num">{sar(b.refund ?? 0, lang)}</b>
              </p>
            </section>
          )}
          {b.status === 'completed' && <ReviewBox b={b} />}

          {b.note && (
            <section className={p.panel}>
              <h2>{t('book.note')}</h2>
              <p className={p.sub}>“{b.note}”</p>
            </section>
          )}

          <div className={p.tripActions}>
            {open && !live && (
              <Button variant="outline" onClick={() => setCancel(true)}>
                {b.status === 'pending' ? t('trip.withdraw') : t('trip.cancel')}
              </Button>
            )}
            <Button variant="quiet" onClick={() => navigate(`/stay/${b.unit.slug}`)}>
              <Icon name="refresh" size={16} /> {t('trip.again')}
            </Button>
          </div>
        </div>

        <aside className={p.tripSideCol}>
          <section className={p.panel}>
            <h2>{t('trip.receipt')}</h2>
            <PriceBreakdown q={b.quote} />
            <p className={p.hint}>
              {t('trip.paidWith', { method: t(`pay.${b.payment}`) })} · {fmtDate(b.createdAt, lang)}
            </p>
          </section>
        </aside>
      </div>

      <CancelDialog b={b} open={cancel} onClose={() => setCancel(false)} />
    </div>
  );
}

function AccessCard({ b }: { b: Booking }) {
  const { t, lang } = useI18n();
  const [, tick] = useState(0);
  useEffect(() => {
    const id = setInterval(() => tick((n) => n + 1), 30_000);
    return () => clearInterval(id);
  }, []);
  const days = diffDays(today(), b.checkIn);
  return (
    <section className={p.access} data-on={!!b.accessCode || undefined}>
      <Icon name="key" size={26} />
      {b.accessCode ? (
        <div>
          <small>{t('trip.code')}</small>
          <b className="num ltr" aria-label={b.accessCode.split('').join(' ')}>
            {b.accessCode.split('').map((d, i) => (
              <span key={i} style={{ animationDelay: `${i * 90}ms` }}>
                {d}
              </span>
            ))}
          </b>
          <p>{t('trip.codeHint', { time: b.unit.checkInTime })}</p>
        </div>
      ) : (
        <div>
          <small>{t('trip.code')}</small>
          <p>{t('trip.codeLater', { when: days <= 0 ? t('trip.todayNoon') : fmtDate(b.checkIn + 'T12:00:00', lang, { weekday: 'long', day: 'numeric', month: 'long' }) })}</p>
          {days > 0 && <span className={p.countdown}>{t('trips.inDays', { n: days })}</span>}
        </div>
      )}
    </section>
  );
}

function CancelDialog({ b, open, onClose }: { b: Booking; open: boolean; onClose: () => void }) {
  const { t, lang } = useI18n();
  const refund = useQuery(open ? `refund:${b.id}` : null, () => api.bookings.refund(b.id), { staleMs: 0 });
  const [busy, setBusy] = useState(false);
  return (
    <Dialog open={open} onClose={onClose} title={b.status === 'pending' ? t('trip.withdraw') : t('trip.cancel')}>
      <div className={p.form}>
        <p>{t(`policy.${b.unit.policy}.body`)}</p>
        {refund.data ? (
          <div className={p.refundBox}>
            <span>{t('trip.refundYou')}</span>
            <b className="num">{sar(refund.data.amount, lang)}</b>
            <small className="num">{t('trip.refundOf', { total: sar(refund.data.total, lang) })}</small>
          </div>
        ) : refund.status === 'error' ? (
          <ErrorState compact error={refund.error} onRetry={refund.refetch} />
        ) : (
          <Skeleton h={80} r={14} />
        )}
        <Button
          variant="danger"
          block
          loading={busy}
          disabled={!refund.data}
          onClick={async () => {
            setBusy(true);
            try {
              await api.bookings.cancel(b.id);
              invalidate('');
              toast(t('trip.cancelledToast'), { tone: 'info' });
              onClose();
            } catch (e) {
              toast((e as ApiError).code === 'STAY_STARTED' ? t('trip.STAY_STARTED') : t('error.generic'), { tone: 'err' });
            } finally {
              setBusy(false);
            }
          }}
        >
          {t('trip.confirmCancel')}
        </Button>
        <Button variant="quiet" block onClick={onClose}>
          {t('trip.keep')}
        </Button>
      </div>
    </Dialog>
  );
}

function ReviewBox({ b }: { b: Booking }) {
  const { t } = useI18n();
  const [rating, setRating] = useState(0);
  const [hover, setHover] = useState(0);
  const [text, setText] = useState('');
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');
  if (b.review)
    return (
      <section className={p.panel}>
        <h2>{t('trip.yourReview')}</h2>
        <p className={p.revStarsBig}>{'★'.repeat(b.review.rating)}</p>
        <p>{b.review.text}</p>
      </section>
    );
  return (
    <section className={`${p.panel} ${p.reviewForm}`}>
      <h2>{t('trip.rateTitle')}</h2>
      <div className={p.starPick} role="radiogroup" aria-label={t('trip.rateTitle')} onPointerLeave={() => setHover(0)}>
        {[1, 2, 3, 4, 5].map((n) => (
          <button key={n} role="radio" aria-checked={rating === n} aria-label={t('unit.stars', { n })} data-on={(hover || rating) >= n || undefined} onPointerEnter={() => setHover(n)} onClick={() => (setRating(n), setErr(''))}>
            ★
          </button>
        ))}
        {(hover || rating) > 0 && <span>{t(`trip.rate.${hover || rating}`)}</span>}
      </div>
      <textarea rows={3} value={text} onChange={(e) => (setText(e.target.value), setErr(''))} placeholder={t('trip.reviewPh')} maxLength={600} aria-label={t('trip.rateTitle')} />
      {err && (
        <p className={p.formError} role="alert">
          {err}
        </p>
      )}
      <Button
        loading={busy}
        onClick={async () => {
          if (!rating) return setErr(t('trip.pickStars'));
          if (text.trim().length < 10) return setErr(t('trip.tooShort'));
          setBusy(true);
          try {
            await api.bookings.review(b.id, { rating, text });
            invalidate('');
            toast(t('trip.thanks'));
          } catch {
            setErr(t('error.generic'));
          } finally {
            setBusy(false);
          }
        }}
      >
        {t('trip.sendReview')}
      </Button>
    </section>
  );
}

/** a small burst of dune-coloured confetti, CSS-only (reduced motion: static) */
function Confetti() {
  const colors = ['var(--coral)', 'var(--accent)', 'var(--gold)', '#7fe0d6'];
  return (
    <span className={p.confetti} aria-hidden="true">
      {Array.from({ length: 18 }, (_, i) => (
        <i key={i} style={{ ['--x' as string]: `${(i * 37) % 100}%`, ['--d' as string]: `${(i % 6) * 80}ms`, ['--r' as string]: `${(i * 47) % 360}deg`, background: colors[i % 4] }} />
      ))}
    </span>
  );
}
