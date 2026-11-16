import { amount } from '@pf/core/format';
import type { ApiError } from '@pf/core/http';
import { useI18n } from '@pf/core/react/i18n';
import { invalidate } from '@pf/core/react/query';
import { Link, navigate, usePageMeta } from '@pf/core/react/router';
import { toast } from '@pf/core/react/toast';
import { useState } from 'react';
import { api } from '../api/services';
import type { PaymentMethod, Quote } from '../api/types';
import { FoodArt } from '../components/FoodArt';
import { Icon, type IconName } from '../components/Icon';
import { LocationSheet } from '../components/Shell';
import { Button, Dialog, EmptyState, ErrorState, Money, Qty, Skeleton } from '../components/ui';
import { cart, useCart } from '../state/cart';
import { useQuote } from '../state/quote';
import { useUser } from '../state/session';
import { useWhere } from '../state/where';
import p from './pages.module.css';

const TIPS = [0, 5, 10, 15];

export function Totals({ q }: { q: Pick<Quote, 'subtotal' | 'deliveryFee' | 'serviceFee' | 'discount' | 'tip' | 'total' | 'vat'> & { coupon?: Quote['coupon'] } }) {
  const { t, lang } = useI18n();
  return (
    <dl className={p.totals}>
      <div>
        <dt>{t('cart.subtotal')}</dt>
        <dd>
          <Money value={q.subtotal} size="sm" />
        </dd>
      </div>
      <div>
        <dt>{t('cart.delivery')}</dt>
        <dd>{q.deliveryFee === 0 ? <b className={p.free}>{t('cart.free')}</b> : <Money value={q.deliveryFee} size="sm" />}</dd>
      </div>
      <div>
        <dt>{t('cart.service')}</dt>
        <dd>
          <Money value={q.serviceFee} size="sm" />
        </dd>
      </div>
      {q.discount > 0 && (
        <div className={p.good}>
          <dt>
            {t('cart.discount')} {q.coupon && <code className="ltr">{q.coupon.code}</code>}
          </dt>
          <dd>
            − <Money value={q.discount} size="sm" />
          </dd>
        </div>
      )}
      {q.tip > 0 && (
        <div>
          <dt>{t('cart.tip')}</dt>
          <dd>
            <Money value={q.tip} size="sm" />
          </dd>
        </div>
      )}
      <div className={p.grand}>
        <dt>{t('cart.total')}</dt>
        <dd>
          <Money value={q.total} />
        </dd>
      </div>
      <p className={p.vat}>{t('cart.vat', { amount: `${amount(q.vat, lang)} ${t('common.sar')}` })}</p>
    </dl>
  );
}

export default function Cart() {
  const { t, l, lang } = useI18n();
  const c = useCart();
  const user = useUser();
  const w = useWhere();
  const [payment, setPayment] = useState<PaymentMethod>('card');
  const { quote, loading, updating, error, refetch } = useQuote(payment);
  const [coupon, setCoupon] = useState(c.coupon);
  const [locOpen, setLocOpen] = useState(false);
  const [apple, setApple] = useState(false);
  const [placing, setPlacing] = useState(false);
  usePageMeta(t('cart.title'), t('app.name'));

  if (!c.lines.length)
    return (
      <div className="container" style={{ paddingBlock: 40 }}>
        <EmptyState art={<FoodArt kind="bowl" />} title={t('cart.empty.title')} body={t('cart.empty.body')} action={<Button onClick={() => navigate('/')}>{t('cart.empty.cta')}</Button>} />
      </div>
    );

  const place = async () => {
    if (!user) return navigate('/login?next=%2Fcart');
    if (!w.addressId) return setLocOpen(true);
    if (payment === 'applepay' && !apple) return setApple(true);
    setPlacing(true);
    try {
      const order = await api.orders.place({ restaurantId: c.restaurantId!, items: c.lines, coupon: c.coupon || undefined, tip: c.tip, addressId: w.addressId, payment });
      cart.clear();
      invalidate('orders');
      navigate(`/track/${order.id}?new=1`);
    } catch (e) {
      const err = e as ApiError;
      toast(err.code === 'RESTAURANT_CLOSED' ? t('cart.issue.CLOSED') : err.code?.startsWith('COUPON') ? t(`coupon.${err.code}`) : `${t('error.generic')} (${err.code})`, { tone: 'err' });
      refetch();
    } finally {
      setPlacing(false);
      setApple(false);
    }
  };

  const blocked = !quote || updating || quote.issues.length > 0 || quote.belowMinimum;
  const pays: [PaymentMethod, IconName, string, string?][] = [
    ['card', 'card', t('cart.pay.card'), t('cart.pay.card.sub')],
    ['applepay', 'phone', t('cart.pay.applepay')],
    ['cash', 'cash', t('cart.pay.cash'), t('cart.pay.cash.sub')],
  ];

  return (
    <div className={`container ${p.cart}`}>
      <div className={p.cartMain}>
        <header className={p.cartHead}>
          <h1>{t('cart.title')}</h1>
          {c.restaurantName && (
            <Link to={`/r/${c.restaurantSlug}`} className={p.link}>
              {t('cart.from', { name: l(c.restaurantName) })} · {t('cart.addMore')}
            </Link>
          )}
        </header>

        {loading ? (
          <div className={p.stack}>
            {c.lines.map((x) => (
              <Skeleton key={x.key} h={84} r={18} />
            ))}
          </div>
        ) : error && !quote ? (
          <ErrorState error={error} onRetry={refetch} />
        ) : quote ? (
          <ul className={`${p.lines} ${updating ? p.dim : ''}`}>
            {quote.lines.map((x) => {
              const issue = quote.issues.find((i) => i.key === x.key);
              return (
                <li key={x.key} data-issue={issue ? true : undefined}>
                  <span className={p.lineArt}>
                    <FoodArt kind={x.art} />
                  </span>
                  <div className={p.lineBody}>
                    <b>{l(x.name)}</b>
                    {x.optionNames.length > 0 && <small>{x.optionNames.map(l).join('، ')}</small>}
                    {x.note && <small>“{x.note}”</small>}
                    {issue && <small className={p.issue}>{t(`cart.issue.${issue.code}`)}</small>}
                    <Money value={x.lineTotal} size="sm" />
                  </div>
                  <Qty small value={x.qty} onChange={(n) => cart.setQty(x.key, n)} max={20} />
                </li>
              );
            })}
          </ul>
        ) : null}

        <section className={p.panel}>
          <h2>{t('cart.deliverTo')}</h2>
          <button className={p.addrCard} onClick={() => (user ? setLocOpen(true) : navigate('/login?next=%2Fcart'))}>
            <Icon name="pin" size={22} />
            <span>
              <b>{w.label || w.district}</b>
              <small>{quote ? t('cart.eta', { range: t('common.minRange', { a: quote.eta[0], b: quote.eta[1] }) }) : '…'}</small>
            </span>
            <span className={p.link}>{t('cart.change')}</span>
          </button>
        </section>

        <section className={p.panel}>
          <h2>{t('cart.tip')}</h2>
          <div className={p.tips} role="radiogroup" aria-label={t('cart.tip')}>
            {TIPS.map((n) => (
              <button key={n} role="radio" aria-checked={c.tip === n} onClick={() => cart.setTip(n)}>
                {n === 0 ? t('cart.noTip') : <span className="num">{amount(n, lang)} {t('common.sar')}</span>}
              </button>
            ))}
          </div>
          <p className={p.muted}>{t('cart.tipNote')}</p>
        </section>

        <section className={p.panel}>
          <h2>{t('cart.pay')}</h2>
          <div className={p.pays} role="radiogroup" aria-label={t('cart.pay')}>
            {pays.map(([id, icon, title, sub]) => (
              <button key={id} role="radio" aria-checked={payment === id} onClick={() => setPayment(id)}>
                <Icon name={icon} size={22} />
                <span>
                  <b>{title}</b>
                  {sub && <small>{sub}</small>}
                </span>
                <i aria-hidden="true" />
              </button>
            ))}
          </div>
        </section>
      </div>

      <aside className={p.cartSide}>
        <form
          className={p.coupon}
          onSubmit={(e) => {
            e.preventDefault();
            cart.setCoupon(coupon.trim().toUpperCase());
          }}
        >
          <label className="sr-only" htmlFor="coupon">
            {t('cart.coupon')}
          </label>
          <Icon name="percent" size={18} />
          <input id="coupon" value={coupon} onChange={(e) => setCoupon(e.target.value.toUpperCase())} placeholder={t('cart.coupon.hint')} dir="ltr" />
          {c.coupon ? (
            <button
              type="button"
              onClick={() => {
                cart.setCoupon('');
                setCoupon('');
              }}
            >
              {t('cart.coupon.remove')}
            </button>
          ) : (
            <button type="submit" disabled={!coupon.trim()}>
              {t('cart.coupon.apply')}
            </button>
          )}
        </form>
        {quote?.couponError && c.coupon && <p className={p.issue}>{t(`coupon.${quote.couponError}`)}</p>}
        {quote?.coupon && <p className={p.goodNote}>✓ {l(quote.coupon.label)}</p>}
        {quote && <Totals q={quote} />}
        {quote?.belowMinimum && <p className={p.issue}>{t('cart.min', { amount: `${amount(quote.minOrder - quote.subtotal, lang)} ${t('common.sar')}` })}</p>}
        <div className={p.placeBar}>
          <Button size="lg" block loading={placing} disabled={!!user && blocked} onClick={place}>
            {!user ? t('cart.signin') : t('cart.place', { amount: quote ? `${amount(quote.total, lang)} ${t('common.sar')}` : '' })}
          </Button>
        </div>
      </aside>

      <LocationSheet open={locOpen} onClose={() => setLocOpen(false)} />
      <Dialog open={apple} onClose={() => !placing && setApple(false)} title={t('cart.applepay.title')}>
        <div className={p.apple}>
          <span className={p.faceId} data-busy={placing || undefined} aria-hidden="true">
            <Icon name="user" size={34} />
          </span>
          <p>{t('cart.applepay.body')}</p>
          {quote && <Money value={quote.total} size="lg" />}
          <Button block size="lg" loading={placing} onClick={place} className={p.appleBtn}>
            {t('cart.applepay.confirm')}
          </Button>
        </div>
      </Dialog>
    </div>
  );
}
