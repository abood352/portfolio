import { amount, sar } from '@pf/core/format';
import type { ApiError } from '@pf/core/http';
import { useI18n } from '@pf/core/react/i18n';
import { invalidate, useQuery } from '@pf/core/react/query';
import { Link, navigate, usePageMeta, useLocation } from '@pf/core/react/router';
import { useEffect, useState } from 'react';
import { addDays, diffDays, isDate, parse, today } from '../api/stay';
import { api } from '../api/services';
import type { Payment } from '../api/types';
import { Icon } from '../components/Icon';
import { PriceBreakdown } from '../components/PriceBreakdown';
import { DatesLabel } from '../components/TripBar';
import { Button, EmptyState, ErrorState, Skeleton } from '../components/ui';
import { UnitArt } from '../components/UnitArt';
import { Rating } from '../components/UnitCard';
import { useUser } from '../state/session';
import p from './pages.module.css';

/**
 * Review and pay. Prices are always re-quoted by the API; the coupon is validated there too.
 * Instant-book places confirm on payment; others become a request the host answers (payment is
 * authorised, captured only on acceptance — see docs/architecture.md).
 */
export default function Checkout({ params }: { params: { slug: string } }) {
  const { t, l, lang } = useI18n();
  const { query } = useLocation();
  const user = useUser();
  const checkIn = query.get('checkIn');
  const checkOut = query.get('checkOut');
  const guests = Math.max(1, Number(query.get('guests')) || 2);
  const valid = isDate(checkIn) && isDate(checkOut) && checkIn >= today() && checkOut > checkIn;
  const [payment, setPayment] = useState<Payment>('mada');
  const [note, setNote] = useState('');
  const [couponInput, setCouponInput] = useState('');
  const [coupon, setCoupon] = useState<string | undefined>();
  const [couponErr, setCouponErr] = useState('');
  const [agree, setAgree] = useState(false);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');
  usePageMeta(t('book.title'), t('app.name'));

  useEffect(() => {
    if (!user) navigate(`/login?next=${encodeURIComponent(location.hash.slice(1))}`, { replace: true });
  }, [user]);

  const unit = useQuery(`unit:${params.slug}`, () => api.stays.unit(params.slug));
  const u = unit.data;
  const quote = useQuery(u && valid ? `quote:${u.id}:${checkIn}:${checkOut}:${guests}:${coupon ?? ''}` : null, () => api.stays.quote({ unitId: u!.id, checkIn: checkIn!, checkOut: checkOut!, guests, coupon }), { staleMs: 0 });

  useEffect(() => {
    const e = quote.error as ApiError | undefined;
    if (e?.code === 'COUPON_INVALID') {
      setCouponErr(t('book.couponInvalid'));
      setCoupon(undefined);
    }
  }, [quote.error, t]);

  if (!user) return null;
  if (!valid)
    return (
      <div className="container" style={{ paddingBlock: 48 }}>
        <EmptyState art={<Icon name="calendar" size={44} />} title={t('book.noDates')} action={<Button onClick={() => navigate(`/stay/${params.slug}`)}>{t('unit.checkDates')}</Button>} />
      </div>
    );
  if (unit.status === 'error') return <div className="container" style={{ paddingBlock: 48 }}><ErrorState error={unit.error} onRetry={unit.refetch} /></div>;

  const q = quote.data;
  const qErr = quote.error as ApiError | undefined;
  const taken = qErr?.code === 'DATES_TAKEN';
  // last day on which the policy's better refund still applies
  const cutoff = addDays(checkIn!, u?.policy === 'flexible' ? -1 : u?.policy === 'moderate' ? -5 : -7);
  const stayLink = `/stay/${params.slug}?checkIn=${checkIn}&checkOut=${checkOut}`;
  const quoteProblem =
    qErr && !taken && qErr.code !== 'COUPON_INVALID'
      ? qErr.details?.checkOut === 'MIN_NIGHTS'
        ? t('cal.minNights', { n: u?.rules.minNights ?? 2 })
        : qErr.details?.guests
          ? t('book.overCapacity', { n: u?.guests ?? 0 })
          : t('error.generic')
      : '';

  const submit = async () => {
    if (!u || !q) return;
    if (!agree) return setErr(t('book.agreeFirst'));
    setErr('');
    setBusy(true);
    try {
      // a short pause stands in for the payment sheet / 3-D Secure
      await new Promise((r) => setTimeout(r, payment === 'applepay' ? 900 : 1300));
      const b = await api.bookings.create({ unitId: u.id, checkIn: checkIn!, checkOut: checkOut!, guests, coupon, payment, note });
      invalidate('');
      navigate(`/trips/${b.id}?new=1`, { replace: true });
    } catch (e) {
      const ae = e as ApiError;
      setErr(ae.code === 'DATES_TAKEN' ? t('unit.DATES_TAKEN') : ae.code === 'OWN_UNIT' ? t('book.OWN_UNIT') : t('error.generic'));
      setBusy(false);
    }
  };

  return (
    <div className={`container ${p.checkout}`}>
      <Link to={`/stay/${params.slug}?checkIn=${checkIn}&checkOut=${checkOut}`} className={p.back}>
        <Icon name="chevron-start" size={16} className="flip" /> {t('common.back')}
      </Link>
      <h1 className={p.pageTitle}>{u?.instantBook === false ? t('book.titleRequest') : t('book.title')}</h1>

      <div className={p.checkoutGrid}>
        <div className={p.checkoutMain}>
          <section className={p.panel}>
            <h2>{t('book.trip')}</h2>
            <dl className={p.tripFacts}>
              <div>
                <dt>{t('trip.when')}</dt>
                <dd>
                  <DatesLabel checkIn={checkIn} checkOut={checkOut} />
                </dd>
              </div>
              <div>
                <dt>{t('trip.guests')}</dt>
                <dd className="num">{t('card.guests', { n: guests })}</dd>
              </div>
              {u && (
                <div>
                  <dt>{t('book.times')}</dt>
                  <dd className="num">{t('book.timesVal', { in: u.rules.checkIn, out: u.rules.checkOut })}</dd>
                </div>
              )}
            </dl>
            <Link to={`/stay/${params.slug}?checkIn=${checkIn}&checkOut=${checkOut}`} className={p.editLink}>
              {t('book.change')}
            </Link>
          </section>

          <section className={p.panel}>
            <h2>{t('book.pay')}</h2>
            <div className={p.payOptions} role="radiogroup" aria-label={t('book.pay')}>
              {(['mada', 'applepay', 'tabby'] as Payment[]).map((m) => (
                <label key={m} className={p.payOption} data-on={payment === m || undefined}>
                  <input type="radio" name="pay" value={m} checked={payment === m} onChange={() => setPayment(m)} />
                  <span className={p.payLogo} data-m={m} aria-hidden="true">
                    {m === 'mada' ? 'mada' : m === 'applepay' ? 'Apple Pay' : 'tabby'}
                  </span>
                  <span>
                    <b>{t(`pay.${m}`)}</b>
                    <small className="num">{m === 'mada' ? t('pay.mada.sub') : m === 'applepay' ? t('pay.applepay.sub') : q ? t('pay.tabby.sub', { n: sar(q.instalment, lang) }) : t('pay.tabby.subNo')}</small>
                  </span>
                </label>
              ))}
            </div>
            {payment === 'tabby' && q && (
              <ol className={p.schedule}>
                {[0, 1, 2, 3].map((i) => (
                  <li key={i}>
                    <span className={p.dot} data-first={i === 0 || undefined} />
                    <b className="num">{amount(i < 3 ? q.instalment : q.total - q.instalment * 3, lang)}</b>
                    <small>{i === 0 ? t('pay.today') : new Date(parse(today()).getTime() + i * 30 * 864e5).toLocaleDateString(lang === 'ar' ? 'ar-SA-u-ca-gregory-nu-latn' : 'en-GB', { day: 'numeric', month: 'short' })}</small>
                  </li>
                ))}
              </ol>
            )}
          </section>

          <section className={p.panel}>
            <h2>{t('book.extras')}</h2>
            <div className={p.couponRow}>
              <input
                value={couponInput}
                onChange={(e) => {
                  setCouponInput(e.target.value.toUpperCase());
                  setCouponErr('');
                }}
                placeholder={t('book.couponPh')}
                aria-label={t('book.coupon')}
                aria-invalid={!!couponErr || undefined}
                dir="ltr"
              />
              {coupon ? (
                <Button
                  variant="quiet"
                  onClick={() => {
                    setCoupon(undefined);
                    setCouponInput('');
                  }}
                >
                  {t('common.delete')}
                </Button>
              ) : (
                <Button variant="outline" onClick={() => couponInput.trim() && setCoupon(couponInput.trim())} disabled={!couponInput.trim()}>
                  {t('book.apply')}
                </Button>
              )}
            </div>
            {couponErr && (
              <p className={p.formError} role="alert">
                {couponErr}
              </p>
            )}
            {coupon && q?.coupon && <p className={p.couponOk}>{t('book.couponOk', { amount: sar(q.coupon.amount, lang) })}</p>}
            <label className={p.noteField}>
              <span>{t('book.note')}</span>
              <textarea rows={2} maxLength={300} value={note} onChange={(e) => setNote(e.target.value)} placeholder={t('book.notePh')} />
            </label>
          </section>

          <section className={p.panel}>
            <h2>{t('unit.policy')}</h2>
            {u && <p className={p.policyLine}>{t(`book.line.${u.policy}${cutoff < today() ? '.late' : ''}`, { date: new Date(cutoff + 'T12:00:00').toLocaleDateString(lang === 'ar' ? 'ar-SA-u-ca-gregory-nu-latn' : 'en-GB', { day: 'numeric', month: 'long' }) })}</p>}
            <label className={p.check}>
              <input type="checkbox" checked={agree} onChange={(e) => (setAgree(e.target.checked), setErr(''))} />
              <span>{t('book.agree')}</span>
            </label>
          </section>

          {err && (
            <p className={p.formError} role="alert">
              {err}
            </p>
          )}
          {quoteProblem && (
            <p className={p.formError} role="alert">
              {quoteProblem}{' '}
              <Link to={stayLink} className={p.editLink}>
                {t('book.edit')}
              </Link>
            </p>
          )}
          <Button size="lg" block loading={busy} onClick={submit} disabled={!q || taken || !!quoteProblem}>
            {payment === 'applepay' ? t('pay.applepay') : u?.instantBook === false ? t('book.sendRequest') : t('book.confirm')} {q && <span className="num">· {sar(payment === 'tabby' ? q.instalment : q.total, lang)}</span>}
          </Button>
          <p className={p.demoNote}>{t('book.demo')}</p>
        </div>

        <aside className={p.checkoutSide}>
          {u ? (
            <div className={p.summaryCard}>
              <div className={p.summaryHead}>
                <UnitArt category={u.category} palette={u.palette} seed={u.id} className={p.summaryArt} />
                <span>
                  <small>{t(`cat.${u.category}`)}</small>
                  <b>{l(u.title)}</b>
                  <Rating value={u.rating} count={u.reviews} />
                </span>
              </div>
              {taken ? (
                <p className={p.formError}>{t('unit.DATES_TAKEN')}</p>
              ) : quoteProblem ? (
                <div className="quote-error" role="alert">
                  <p className={p.formError}>{quoteProblem}</p>
                  <Link to={stayLink} className={p.editLink}>
                    {t('book.edit')}
                  </Link>
                  {!qErr?.details && (
                    <Button variant="quiet" onClick={quote.refetch}>
                      {t('common.retry')}
                    </Button>
                  )}
                </div>
              ) : q ? (
                <PriceBreakdown q={q} compact />
              ) : (
                <Skeleton h={200} r={12} />
              )}
              {q && <p className={p.hint}>{t('book.nightsLine', { n: diffDays(checkIn!, checkOut!) })}</p>}
            </div>
          ) : (
            <Skeleton h={320} r={22} />
          )}
        </aside>
      </div>
    </div>
  );
}
