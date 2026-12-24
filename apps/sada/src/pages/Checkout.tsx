import { saudiMobile, sar } from '@pf/core/format';
import type { ApiError } from '@pf/core/http';
import { useI18n } from '@pf/core/react/i18n';
import { invalidate, useQuery } from '@pf/core/react/query';
import { Link, navigate, usePageMeta } from '@pf/core/react/router';
import { useEffect, useMemo, useRef, useState } from 'react';
import { api } from '../api/services';
import type { PayMethod, Quote } from '../api/types';
import { getVenue, locateSeat, sectionOf } from '../api/venues';
import { Icon } from '../components/Icon';
import { HoldTimer } from '../components/Timers';
import { Button, EmptyState, ErrorState, Field, Money, Skeleton } from '../components/ui';
import { fmtExpiry, groupCard, validateCard, type CardErrors } from '../lib/card';
import { dateTime, errText } from '../lib/fmt';
import { checkout } from '../state/checkout';
import { useRequireUser } from '../state/guard';
import c from './checkout.module.css';
import p from './pages.module.css';

const METHODS: { id: PayMethod; icon: 'card' | 'phone'; card: boolean }[] = [
  { id: 'mada', icon: 'card', card: true },
  { id: 'applepay', icon: 'phone', card: false },
  { id: 'visa', icon: 'card', card: true },
];
const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));
const local = (phone: string) => phone.replace(/^\+966/, '0');

export default function Checkout({ params }: { params: { holdId: string } }) {
  const { t, l, lang } = useI18n();
  const id = params.holdId;
  const user = useRequireUser(`/checkout/${id}`);
  usePageMeta(t('checkout.title'), t('app.name'));
  const holdQ = useQuery(user ? `hold:${id}` : null, () => api.holds.get(id), { staleMs: 0 });
  const hold = holdQ.data;
  const evQ = useQuery(hold ? `event:${hold.eventId}` : null, () => api.events.get(hold!.eventId), { staleMs: 30_000 });
  const event = evQ.data;
  const quoteQ = useQuery(hold ? `quote:${id}` : null, () => api.checkout.quote(id), { staleMs: 0 });
  const venue = useMemo(() => (event ? getVenue(event.venue.id) : undefined), [event]);

  const count = hold ? (hold.ga ? hold.ga.qty : hold.seats.length) : 0;
  const [holders, setHolders] = useState<{ name: string; idLast4: string }[]>([]);
  const [phone, setPhone] = useState('');
  const [pay, setPay] = useState<PayMethod>('mada');
  const [card, setCard] = useState({ number: '', expiry: '', cvv: '', name: '' });
  const [consent, setConsent] = useState({ named: false, refund: false });
  const [promo, setPromo] = useState('');
  const [applied, setApplied] = useState<Quote | null>(null);
  const [promoErr, setPromoErr] = useState('');
  const [promoBusy, setPromoBusy] = useState(false);
  const [errors, setErrors] = useState<{ holders: Record<number, { name?: boolean; id?: boolean }>; phone?: boolean; card: CardErrors; consent?: boolean }>({ holders: {}, card: {} });
  const [formErr, setFormErr] = useState('');
  const [expired, setExpired] = useState(false);
  const [taken, setTaken] = useState(false);
  const [step, setStep] = useState(-1);
  const summary = useRef<HTMLDivElement>(null);
  const inflight = useRef(false);

  useEffect(() => {
    if (count && holders.length !== count) setHolders(Array.from({ length: count }, () => ({ name: '', idLast4: '' })));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [count]);
  useEffect(() => {
    if (user && !phone) setPhone(local(user.phone));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [user]);
  useEffect(() => {
    if (holdQ.error?.code === 'HOLD_EXPIRED' || holdQ.error?.code === 'HOLD_NOT_FOUND' || holdQ.error?.status === 410) setExpired(true);
  }, [holdQ.error]);

  if (!user) return null;
  const draftEvent = checkout.get().eventId;
  const backToSeats = event ? `/events/${event.slug}/seats` : draftEvent ? `/events/${draftEvent}/seats` : '/events';

  if (expired || taken)
    return (
      <div className={`container ${p.page}`}>
        <EmptyState
          art={<Icon name={taken ? 'x' : 'clock'} size={64} />}
          title={taken ? t('checkout.taken.title') : t('checkout.expired.title')}
          body={taken ? t('checkout.taken.body') : t('checkout.expired.body')}
          action={
            <Button
              onClick={() => {
                checkout.set({ holdId: null });
                navigate(backToSeats, { replace: true });
              }}
            >
              <Icon name="map" size={18} /> {t('checkout.backSeats')}
            </Button>
          }
        />
      </div>
    );
  if (holdQ.status === 'error') return <div className={`container ${p.page}`}><ErrorState error={holdQ.error} onRetry={holdQ.refetch} /></div>;
  if (!hold || !event || !venue)
    return (
      <div className={`container ${c.page}`} aria-busy="true">
        <Skeleton h={64} r={16} />
        <Skeleton h={300} r={20} />
      </div>
    );

  const q = applied ?? quoteQ.data;
  const cardPay = METHODS.find((m) => m.id === pay)!.card;
  const seatName = (i: number) => {
    if (hold.ga) return l(sectionOf(venue, hold.ga.sectionId)?.name ?? { ar: '', en: '' });
    const loc = locateSeat(venue, hold.seats[i]);
    return loc ? `${l(loc.section.name)} · ${t('seat.rowSeat', { row: loc.row, n: loc.n })}` : hold.seats[i];
  };
  const setHolder = (i: number, patch: Partial<{ name: string; idLast4: string }>) => setHolders((hs) => hs.map((h, k) => (k === i ? { ...h, ...patch } : h)));

  const applyPromo = async () => {
    if (!promo.trim()) return;
    setPromoBusy(true);
    setPromoErr('');
    try {
      setApplied(await api.checkout.quote(id, promo));
    } catch (e) {
      setApplied(null);
      const err = e as ApiError;
      if (err.code === 'HOLD_EXPIRED') return setExpired(true);
      setPromoErr(err.code === 'PROMO_INVALID' ? t(`promo.${err.details?.promo ?? 'UNKNOWN'}`) : errText(err, t));
    } finally {
      setPromoBusy(false);
    }
  };

  const submit = async (e?: React.FormEvent) => {
    e?.preventDefault();
    if (inflight.current) return;
    const he: Record<number, { name?: boolean; id?: boolean }> = {};
    holders.forEach((h, i) => {
      const bad = { name: h.name.trim().length < 2, id: !/^\d{4}$/.test(h.idLast4) };
      if (bad.name || bad.id) he[i] = bad;
    });
    const mobile = saudiMobile(phone);
    const ce = cardPay ? validateCard(card) : {};
    const next = { holders: he, phone: !mobile, card: ce, consent: !(consent.named && consent.refund) };
    setErrors(next);
    if (Object.keys(he).length || !mobile || Object.keys(ce).length || next.consent) {
      setFormErr(t('checkout.fix'));
      requestAnimationFrame(() => document.querySelector<HTMLElement>('[aria-invalid="true"], [data-invalid="true"]')?.focus());
      return;
    }
    setFormErr('');
    inflight.current = true;
    setStep(0);
    try {
      const order = await api.checkout.order({ holdId: id, holders: holders.map((h) => ({ name: h.name.trim(), idLast4: h.idLast4 })), payment: pay, promo: applied?.promo ?? undefined, contactPhone: mobile! });
      // the processing steps only play out once the order really went through
      setStep(1);
      await wait(600);
      setStep(2);
      await wait(500);
      checkout.clear();
      invalidate('');
      navigate(`/orders/${order.id}?new=1`, { replace: true });
    } catch (e2) {
      inflight.current = false;
      setStep(-1);
      const err = e2 as ApiError;
      if (err.code === 'HOLD_EXPIRED' || err.code === 'HOLD_NOT_FOUND' || err.status === 410) return setExpired(true);
      if (err.code === 'SEAT_TAKEN') return setTaken(true);
      if (err.code === 'VALIDATION') {
        const d = err.details ?? {};
        setFormErr(d.holders ? t(`checkout.v.holders.${d.holders}`) : d.contactPhone ? t('v.phone') : t('checkout.fix'));
        if (d.contactPhone) setErrors((x) => ({ ...x, phone: true }));
        return;
      }
      if (err.code === 'PROMO_INVALID') return setPromoErr(t(`promo.${err.details?.promo ?? 'UNKNOWN'}`));
      setFormErr(errText(err, t));
    }
  };

  const total = q?.total ?? hold.subtotal;
  const busy = step >= 0;

  return (
    <form className={`container ${c.page}`} onSubmit={submit} noValidate>
      <div className={c.banner}>
        <HoldTimer expiresAt={hold.expiresAt} onExpire={() => setExpired(true)} size={60} />
        <div>
          <b>{t('checkout.held')}</b>
          <span>{t('checkout.heldBody')}</span>
        </div>
        <Link to={backToSeats} className={c.change}>
          <Icon name="edit" size={16} /> {t('checkout.change')}
        </Link>
      </div>

      <h1 className={c.title}>{t('checkout.title')}</h1>
      {formErr && (
        <p className={`${p.alert} ${p.alert_danger}`} role="alert">
          <Icon name="alert" size={20} />
          <span>{formErr}</span>
        </p>
      )}

      <div className={c.layout}>
        <div className={c.main}>
          <section className={p.card} aria-labelledby="co-holders">
            <h2 id="co-holders">
              <span className={c.num}>1</span> {t('checkout.holders')}
            </h2>
            <p className={p.muted}>{t('checkout.holders.sub')}</p>
            {holders.map((h, i) => (
              <fieldset key={i} className={c.holder}>
                <legend>
                  {t('checkout.ticketN', { n: i + 1 })} <small>{seatName(i)}</small>
                </legend>
                <Field label={t('checkout.holderName')} value={h.name} onChange={(e) => setHolder(i, { name: e.target.value })} autoComplete={i === 0 ? 'name' : 'off'} error={errors.holders[i]?.name ? t('v.REQUIRED') : undefined} />
                <Field
                  label={t('checkout.holderId')}
                  hint={t('checkout.holderId.hint')}
                  value={h.idLast4}
                  onChange={(e) => setHolder(i, { idLast4: e.target.value.replace(/\D/g, '').slice(0, 4) })}
                  inputMode="numeric"
                  dir="ltr"
                  error={errors.holders[i]?.id ? t('v.idLast4') : undefined}
                />
                {i === 0 && (
                  <button type="button" className={p.chip} onClick={() => setHolder(0, { name: user.name, idLast4: user.idLast4 ?? '' })}>
                    <Icon name="user" size={16} /> {t('checkout.sameAsMe')}
                  </button>
                )}
              </fieldset>
            ))}
          </section>

          <section className={p.card} aria-labelledby="co-contact">
            <h2 id="co-contact">
              <span className={c.num}>2</span> {t('checkout.contact')}
            </h2>
            <Field label={t('checkout.phone')} hint={t('checkout.phone.hint')} type="tel" inputMode="tel" dir="ltr" value={phone} onChange={(e) => setPhone(e.target.value.replace(/[^\d+\s]/g, ''))} autoComplete="tel" error={errors.phone ? t('v.phone') : undefined} />
          </section>

          <section className={p.card} aria-labelledby="co-pay">
            <h2 id="co-pay">
              <span className={c.num}>3</span> {t('checkout.payment')}
            </h2>
            <div className={c.methods} role="radiogroup" aria-label={t('checkout.payment')}>
              {METHODS.map((m) => (
                <label key={m.id} className={c.method}>
                  <input type="radio" name="pay" checked={pay === m.id} onChange={() => setPay(m.id)} />
                  <Icon name={m.icon} size={20} /> {t(`pay.${m.id}`)}
                </label>
              ))}
            </div>
            {cardPay ? (
              <div className={c.cardForm}>
                <Field
                  label={t('card.number')}
                  value={card.number}
                  onChange={(e) => setCard({ ...card, number: groupCard(e.target.value) })}
                  inputMode="numeric"
                  autoComplete="cc-number"
                  dir="ltr"
                  placeholder="0000 0000 0000 0000"
                  error={errors.card.number ? t(`card.err.${errors.card.number}`) : undefined}
                />
                <div className={c.two}>
                  <Field label={t('card.expiry')} value={card.expiry} onChange={(e) => setCard({ ...card, expiry: fmtExpiry(e.target.value) })} inputMode="numeric" autoComplete="cc-exp" dir="ltr" placeholder="MM/YY" error={errors.card.expiry ? t(`card.err.${errors.card.expiry}`) : undefined} />
                  <Field label={t('card.cvv')} value={card.cvv} onChange={(e) => setCard({ ...card, cvv: e.target.value.replace(/\D/g, '').slice(0, 4) })} inputMode="numeric" autoComplete="cc-csc" dir="ltr" placeholder="123" error={errors.card.cvv ? t('card.err.cvv') : undefined} />
                </div>
                <Field label={t('card.name')} value={card.name} onChange={(e) => setCard({ ...card, name: e.target.value })} autoComplete="cc-name" error={errors.card.name ? t('v.REQUIRED') : undefined} />
                <p className={p.muted}>
                  <Icon name="lock" size={14} style={{ display: 'inline', verticalAlign: '-2px' }} /> {t('card.demo')}
                </p>
              </div>
            ) : (
              <p className={p.muted}>{t('pay.applepay.note')}</p>
            )}
          </section>

          <section className={p.card} aria-labelledby="co-consent">
            <h2 id="co-consent">
              <span className={c.num}>4</span> {t('checkout.consent')}
            </h2>
            <label className={c.consent}>
              <input type="checkbox" checked={consent.named} onChange={(e) => setConsent({ ...consent, named: e.target.checked })} aria-invalid={errors.consent && !consent.named ? true : undefined} />
              <span>{t('consent.named')}</span>
            </label>
            <label className={c.consent}>
              <input type="checkbox" checked={consent.refund} onChange={(e) => setConsent({ ...consent, refund: e.target.checked })} aria-invalid={errors.consent && !consent.refund ? true : undefined} />
              <span>{t('consent.refund', { h: event.refundCutoffHours })}</span>
            </label>
            {errors.consent && <p className={p.formError}>{t('consent.required')}</p>}
          </section>
        </div>

        <aside className={c.side} ref={summary} aria-labelledby="co-sum">
          <div className={p.card}>
            <h2 id="co-sum">{t('checkout.summary')}</h2>
            <div className={c.evLine}>
              <b>{l(event.title)}</b>
              <small>
                {l(event.venue.name)} · <span className="num">{dateTime(event.startsAt, lang)}</span>
              </small>
            </div>
            <ul className={c.seats}>
              {(hold.ga ? [0] : hold.seats.map((_, i) => i)).map((i) => (
                <li key={i}>
                  <Icon name="qr" size={16} />
                  {hold.ga ? `${seatName(0)} · ${t('unit.places', { n: hold.ga.qty })}` : seatName(i)}
                </li>
              ))}
            </ul>
            <dl className={p.kv}>
              {(q?.lines ?? hold.lines).map((ln) => (
                <div key={ln.tierId}>
                  <dt>
                    {l(ln.tierName)} <span className="num">× {ln.count}</span>
                  </dt>
                  <dd>
                    <Money value={ln.amount} size="sm" />
                  </dd>
                </div>
              ))}
              {q && q.discount > 0 && (
                <div className={c.discount}>
                  <dt>
                    <Icon name="percent" size={14} /> {t('checkout.discount')} <span className="ltr">{q.promo}</span>
                  </dt>
                  <dd>
                    − <Money value={q.discount} size="sm" />
                  </dd>
                </div>
              )}
              {q && (
                <>
                  <div>
                    <dt>{t('checkout.fee', { n: q.feePct })}</dt>
                    <dd>
                      <Money value={q.fee} size="sm" />
                    </dd>
                  </div>
                  <div>
                    <dt>{t('checkout.feeVat', { n: q.vatPct })}</dt>
                    <dd>
                      <Money value={q.feeVat} size="sm" />
                    </dd>
                  </div>
                </>
              )}
              <div className={p.kvTotal}>
                <dt>{t('checkout.total')}</dt>
                <dd aria-live="polite">
                  <Money value={total} size="lg" />
                </dd>
              </div>
            </dl>
            {q && <p className={p.muted}>{t('checkout.vatIncluded', { amount: sar(q.vatIncluded, lang) })}</p>}

            <div className={c.promo}>
              <Field
                label={t('checkout.promo')}
                value={promo}
                onChange={(e) => {
                  setPromo(e.target.value.toUpperCase());
                  setPromoErr('');
                }}
                dir="ltr"
                autoCapitalize="characters"
                placeholder={t('checkout.promo')}
                error={promoErr || undefined}
                hint={applied?.promo ? t('promo.applied', { code: applied.promo }) : undefined}
              />
              <Button type="button" variant="outline" onClick={applyPromo} loading={promoBusy} disabled={!promo.trim()}>
                {t('checkout.promo.apply')}
              </Button>
              {applied && (
                <Button
                  type="button"
                  variant="quiet"
                  onClick={() => {
                    setApplied(null);
                    setPromo('');
                  }}
                >
                  {t('common.delete')}
                </Button>
              )}
            </div>
            <Button type="submit" size="lg" block loading={busy} className={c.confirmDesk}>
              <Icon name="lock" size={18} /> {t('checkout.confirm')} · {sar(total, lang)}
            </Button>
            <p className={p.muted}>{t('checkout.terms')}</p>
          </div>
        </aside>
      </div>

      <div className={c.bar}>
        <div>
          <small>{t('checkout.total')}</small>
          <Money value={total} />
        </div>
        <Button type="submit" size="md" loading={busy}>
          <Icon name="lock" size={18} /> {t('checkout.confirm.short')}
        </Button>
      </div>

      {busy && (
        <div className={c.processing} role="status" aria-live="polite">
          <div>
            <span className={c.spin} aria-hidden="true" />
            <b>{t(`checkout.step.${Math.min(step, 2)}`)}</b>
            <ol aria-hidden="true">
              {[0, 1, 2].map((i) => (
                <li key={i} data-on={step >= i} data-done={step > i}>
                  <Icon name="check" size={14} />
                  {t(`checkout.step.${i}`)}
                </li>
              ))}
            </ol>
          </div>
        </div>
      )}
    </form>
  );
}
