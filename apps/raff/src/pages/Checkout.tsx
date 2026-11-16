import { amount, isShortAddress, saudiMobile } from '@pf/core/format';
import { ApiError } from '@pf/core/http';
import { useI18n } from '@pf/core/react/i18n';
import { invalidate, useQuery } from '@pf/core/react/query';
import { Link, navigate, useLocation, usePageMeta } from '@pf/core/react/router';
import { toast } from '@pf/core/react/toast';
import { useEffect, useState, type FormEvent, type ReactNode } from 'react';
import { api } from '../api/services';
import type { Address, PaymentMethod, ShippingMethod } from '../api/types';
import { CartLines, Totals } from '../components/CartDrawer';
import { Icon, type IconName } from '../components/Icon';
import { ProductArt } from '../components/ProductArt';
import { Button, Dialog, EmptyState, ErrorState, Field, SelectField, Skeleton } from '../components/ui';
import { cart, useCart } from '../state/cart';
import { useQuote } from '../state/quote';
import { useUser } from '../state/session';
import p from './pages.module.css';

const CITIES = ['الرياض', 'جدة', 'الدمام', 'الخبر', 'مكة المكرمة', 'المدينة المنورة', 'الطائف', 'أبها', 'بريدة', 'حائل', 'الأحساء', 'تبوك', 'جازان', 'نجران', 'ينبع'];
const EXPRESS = ['الرياض', 'جدة', 'الدمام', 'الخبر'];
const STEPS = ['address', 'shipping', 'payment'] as const;
type Step = (typeof STEPS)[number];
type AddressForm = Omit<Address, 'id' | 'label'>;

const emptyAddress: AddressForm = { name: '', phone: '', city: 'الرياض', district: '', street: '', building: '', postal: '', shortCode: '' };

const luhn = (num: string) => {
  let sum = 0;
  let dbl = false;
  for (let i = num.length - 1; i >= 0; i--) {
    let d = +num[i];
    if (dbl && (d *= 2) > 9) d -= 9;
    sum += d;
    dbl = !dbl;
  }
  return num.length >= 15 && sum % 10 === 0;
};

function useDraft<T>(key: string, initial: T) {
  const [v, setV] = useState<T>(() => {
    try {
      const raw = sessionStorage.getItem(key);
      return raw ? { ...initial, ...JSON.parse(raw) } : initial;
    } catch {
      return initial;
    }
  });
  useEffect(() => {
    try {
      sessionStorage.setItem(key, JSON.stringify(v));
    } catch {
      /* ignore */
    }
  }, [key, v]);
  return [v, setV] as const;
}

function Stepper({ step }: { step: Step }) {
  const { t } = useI18n();
  const at = STEPS.indexOf(step);
  return (
    <ol className={p.stepper} aria-label={t('checkout.title')}>
      {STEPS.map((s, i) => (
        <li key={s} data-state={i < at ? 'done' : i === at ? 'current' : 'todo'} aria-current={i === at ? 'step' : undefined}>
          <span className="num">{i < at ? <Icon name="check" size={14} /> : i + 1}</span>
          {t(`checkout.step.${s}`)}
        </li>
      ))}
    </ol>
  );
}

function Option({ checked, onChange, icon, title, sub, aside, disabled, children, name }: { checked: boolean; onChange: () => void; icon: IconName | ReactNode; title: string; sub?: string; aside?: ReactNode; disabled?: boolean; children?: ReactNode; name: string }) {
  return (
    <div className={p.option} data-checked={checked || undefined} data-disabled={disabled || undefined}>
      <label className={p.optionRow}>
        <input type="radio" name={name} checked={checked} onChange={onChange} disabled={disabled} />
        <span className={p.optionIcon}>{typeof icon === 'string' ? <Icon name={icon as IconName} size={22} /> : icon}</span>
        <span className={p.optionText}>
          <b>{title}</b>
          {sub && <small>{sub}</small>}
        </span>
        {aside && <span className={p.optionAside}>{aside}</span>}
      </label>
      {/* outside the <label>: its own fields must not toggle the radio or be hidden with it */}
      {checked && children && <div className={p.optionBody}>{children}</div>}
    </div>
  );
}

export default function Checkout() {
  const { t, lang } = useI18n();
  const user = useUser();
  const { lines, coupon } = useCart();
  const { query } = useLocation();
  const step: Step = (STEPS as readonly string[]).includes(query.get('step') ?? '') ? (query.get('step') as Step) : 'address';

  const [email, setEmail] = useDraft('raff-co-email', { v: user?.email ?? '' });
  const [address, setAddress] = useDraft<AddressForm>('raff-co-address', { ...emptyAddress, name: user?.name ?? '', phone: user?.phone ? '0' + user.phone.slice(4) : '' });
  const [shipping, setShipping] = useDraft<{ v: ShippingMethod }>('raff-co-ship', { v: 'standard' });
  const [payment, setPayment] = useState<PaymentMethod>('mada');
  const [saveAddress, setSaveAddress] = useState(true);
  const [card, setCard] = useState({ number: '', expiry: '', cvc: '', name: '' });
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [placing, setPlacing] = useState(false);
  const [threeDs, setThreeDs] = useState<{ paymentId: string; number: string; email: string } | null>(null);
  const [otp, setOtp] = useState('');
  const [otpError, setOtpError] = useState('');
  const [confirming, setConfirming] = useState(false);
  const [applePay, setApplePay] = useState(false);
  const [couponInput, setCouponInput] = useState(coupon);

  const saved = useQuery(user ? 'addresses' : null, api.me.addresses);
  const { quote, loading, updating, error, refetch } = useQuote({ shipping: shipping.v, payment, city: address.city });
  usePageMeta(t('checkout.title'), t('app.name'));

  useEffect(() => {
    if (user && !email.v) setEmail({ v: user.email });
  }, [user, email.v, setEmail]);
  useEffect(() => {
    if (shipping.v === 'express' && !EXPRESS.includes(address.city)) setShipping({ v: 'standard' });
  }, [address.city, shipping.v, setShipping]);

  const go = (s: Step) => navigate(`/checkout${s === 'address' ? '' : `?step=${s}`}`, { transition: false });

  // a deep link to a later step (or the back button) never skips an incomplete address
  const addressReady = /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.v) && !!address.name.trim() && !!saudiMobile(address.phone) && !!address.district.trim() && !!address.street.trim() && !!address.building.trim();
  useEffect(() => {
    if (step !== 'address' && !addressReady) navigate('/checkout', { replace: true, transition: false });
  }, [step, addressReady]);

  const validateAddress = () => {
    const e: Record<string, string> = {};
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.v)) e.email = t('v.email');
    if (!address.name.trim()) e.name = t('v.REQUIRED');
    if (!saudiMobile(address.phone)) e.phone = t('v.phone');
    for (const k of ['district', 'street', 'building'] as const) if (!address[k].trim()) e[k] = t('v.REQUIRED');
    if (address.postal && !/^\d{5}$/.test(address.postal)) e.postal = t('v.postal');
    if (address.shortCode && !isShortAddress(address.shortCode)) e.shortCode = t('v.shortCode');
    setErrors(e);
    if (Object.keys(e).length) {
      requestAnimationFrame(() => document.querySelector<HTMLInputElement>('[aria-invalid="true"]')?.focus());
      return false;
    }
    return true;
  };

  const validateCard = () => {
    if (payment !== 'mada' && payment !== 'card') return true;
    const e: Record<string, string> = {};
    const digits = card.number.replace(/\s/g, '');
    if (!luhn(digits)) e.number = t('v.card');
    const [mm, yy] = card.expiry.split('/').map(Number);
    const exp = new Date(2000 + (yy || 0), mm || 0, 0);
    if (!mm || mm > 12 || !yy || exp < new Date()) e.expiry = t('v.expiry');
    if (!/^\d{3,4}$/.test(card.cvc)) e.cvc = t('v.cvc');
    if (!card.name.trim()) e.cardName = t('v.REQUIRED');
    setErrors(e);
    return !Object.keys(e).length;
  };

  const finish = (number: string, mail: string) => {
    cart.clear();
    invalidate('products:');
    invalidate('product:');
    invalidate('addresses');
    try {
      sessionStorage.removeItem('raff-co-ship');
    } catch {
      /* ignore */
    }
    navigate(`/order/${number}?new=1&email=${encodeURIComponent(mail)}`);
  };

  const place = async () => {
    if (!validateCard()) return;
    if (payment === 'applepay' && !applePay) return setApplePay(true);
    setPlacing(true);
    try {
      const digits = card.number.replace(/\s/g, '');
      const res = await api.checkout.place({
        items: lines,
        coupon: coupon || undefined,
        email: email.v,
        address: { ...address, phone: saudiMobile(address.phone)!, shortCode: address.shortCode?.toUpperCase() || undefined },
        shipping: shipping.v,
        payment,
        card: payment === 'mada' || payment === 'card' ? { last4: digits.slice(-4), brand: payment === 'mada' ? 'mada' : digits.startsWith('5') ? 'mastercard' : 'visa' } : undefined,
        saveAddress: !!user && saveAddress,
      });
      setApplePay(false);
      if (res.nextAction) setThreeDs({ paymentId: res.nextAction.paymentId, number: res.order.number, email: res.order.email });
      else finish(res.order.number, res.order.email);
    } catch (e) {
      const err = e as ApiError;
      setApplePay(false);
      if (err.code === 'STOCK_CHANGED') {
        toast(t('checkout.stockChanged'), { tone: 'err' });
        refetch();
        cart.open();
      } else if (err.status === 422 && err.details) {
        const mapped: Record<string, string> = {};
        for (const [k, v] of Object.entries(err.details)) mapped[k] = t(`v.${v}`);
        setErrors(mapped);
        go('address');
      } else toast(err.code?.startsWith('COUPON') ? t(`coupon.${err.code}`) : `${t('error.generic')} (${err.code})`, { tone: 'err' });
    } finally {
      setPlacing(false);
    }
  };

  const confirmOtp = async (e: FormEvent) => {
    e.preventDefault();
    if (!threeDs) return;
    setConfirming(true);
    setOtpError('');
    try {
      await api.checkout.confirm3ds(threeDs.paymentId, otp);
      finish(threeDs.number, threeDs.email);
    } catch (err) {
      if ((err as ApiError).code === 'PAYMENT_DECLINED') {
        setOtpError(t('checkout.3ds.declined'));
        invalidate('quote:');
        setTimeout(() => {
          setThreeDs(null);
          setOtp('');
          setOtpError('');
        }, 2600);
      } else setOtpError(t('error.generic'));
    } finally {
      setConfirming(false);
    }
  };

  if (!lines.length && !threeDs)
    return (
      <div className="container" style={{ paddingBlock: 48 }}>
        <EmptyState
          art={<ProductArt kind="basket" color="#c9a66b" />}
          title={t('checkout.empty')}
          body={t('cart.empty.body')}
          action={<Button onClick={() => navigate('/shop')}>{t('cart.empty.cta')}</Button>}
        />
      </div>
    );

  const set = (k: keyof AddressForm) => (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement>) => {
    setAddress({ ...address, [k]: e.target.value });
    if (errors[k]) setErrors({ ...errors, [k]: '' });
  };
  const total = quote?.total ?? 0;

  return (
    <div className={`container ${p.checkout}`}>
      <div className={p.checkoutMain}>
        <header className={p.checkoutHead}>
          <h1>{t('checkout.title')}</h1>
          <span className={p.secure}>
            <Icon name="lock" size={14} /> {t('checkout.secure')}
          </span>
        </header>
        <Stepper step={step} />

        {step === 'address' && (
          <form
            className={p.panel}
            noValidate
            onSubmit={(e) => {
              e.preventDefault();
              if (validateAddress()) go('shipping');
            }}
          >
            <h2>{t('checkout.contact')}</h2>
            <Field label={t('checkout.email')} type="email" autoComplete="email" value={email.v} onChange={(e) => setEmail({ v: e.target.value })} error={errors.email || undefined} dir="ltr" />
            {!user && (
              <p className={p.muted}>
                {t('checkout.guest')} <Link to="/login?next=%2Fcheckout">{t('checkout.signin')}</Link>
              </p>
            )}

            <h2>{t('checkout.address')}</h2>
            {user && saved.data && saved.data.length > 0 && (
              <div className={p.savedAddresses} role="radiogroup" aria-label={t('checkout.savedAddresses')}>
                {saved.data.map((a) => {
                  const on = a.building === address.building && a.street === address.street;
                  return (
                    <button
                      type="button"
                      key={a.id}
                      role="radio"
                      aria-checked={on}
                      onClick={() => {
                        const { id: _id, label: _label, ...rest } = a;
                        setAddress({ ...emptyAddress, ...rest, phone: '0' + a.phone.replace(/^\+966/, ''), shortCode: a.shortCode ?? '' });
                        setErrors({});
                      }}
                    >
                      <Icon name="pin" size={18} />
                      <span>
                        <b>{a.label}</b>
                        <small>
                          {a.district}، {a.city}
                        </small>
                      </span>
                    </button>
                  );
                })}
              </div>
            )}
            <div className={p.formGrid}>
              <Field label={t('checkout.name')} autoComplete="name" value={address.name} onChange={set('name')} error={errors.name || undefined} className={p.span2} />
              <Field label={t('checkout.phone')} type="tel" inputMode="tel" autoComplete="tel" placeholder={t('checkout.phone.hint')} value={address.phone} onChange={set('phone')} error={errors.phone || undefined} dir="ltr" />
              <SelectField label={t('checkout.city')} value={address.city} onChange={set('city')}>
                {CITIES.map((c) => (
                  <option key={c}>{c}</option>
                ))}
              </SelectField>
              <Field label={t('checkout.district')} value={address.district} onChange={set('district')} error={errors.district || undefined} />
              <Field label={t('checkout.street')} autoComplete="address-line1" value={address.street} onChange={set('street')} error={errors.street || undefined} />
              <Field label={t('checkout.building')} inputMode="numeric" value={address.building} onChange={set('building')} error={errors.building || undefined} />
              <Field label={`${t('checkout.postal')} (${t('common.optional')})`} inputMode="numeric" autoComplete="postal-code" maxLength={5} value={address.postal} onChange={set('postal')} error={errors.postal || undefined} dir="ltr" />
              <Field
                label={`${t('checkout.shortCode')} (${t('common.optional')})`}
                placeholder={t('checkout.shortCode.hint')}
                maxLength={8}
                value={address.shortCode}
                onChange={(e) => setAddress({ ...address, shortCode: e.target.value.toUpperCase() })}
                error={errors.shortCode || undefined}
                dir="ltr"
                className={p.span2}
              />
            </div>
            {user && (
              <label className={p.check}>
                <input type="checkbox" checked={saveAddress} onChange={(e) => setSaveAddress(e.target.checked)} /> {t('checkout.saveAddress')}
              </label>
            )}
            <Button size="lg" type="submit" className={p.stepNext}>
              {t('checkout.continue')} <Icon name="arrow-end" size={18} />
            </Button>
          </form>
        )}

        {step === 'shipping' && (
          <div className={p.panel}>
            <div className={p.recap}>
              <Icon name="pin" size={18} />
              <span>
                {address.name} · <span dir="ltr">{address.phone}</span>
                <br />
                {address.street} {address.building}، {address.district}، {address.city}
              </span>
              <button className={p.link} onClick={() => go('address')}>
                {t('checkout.edit')}
              </button>
            </div>
            <h2>{t('checkout.step.shipping')}</h2>
            <div className={p.options}>
              {(['standard', 'express', 'pickup'] as const).map((m) => {
                const unavailable = m === 'express' && !EXPRESS.includes(address.city);
                const fee = m === 'standard' ? (quote && quote.subtotal >= quote.freeShippingFrom ? 0 : 25) : m === 'express' ? 45 : 0;
                return (
                  <Option
                    key={m}
                    name="ship"
                    checked={shipping.v === m}
                    onChange={() => setShipping({ v: m })}
                    disabled={unavailable}
                    icon={m === 'pickup' ? 'store' : m === 'express' ? 'clock' : 'truck'}
                    title={t(`checkout.ship.${m}`)}
                    sub={unavailable ? t('checkout.ship.expressUnavailable', { city: address.city }) : t(`checkout.ship.${m}.eta`)}
                    aside={fee === 0 ? <b className={p.freeText}>{t('cart.shipping.free')}</b> : <span className="num">{amount(fee, lang)} {t('common.sar')}</span>}
                  />
                );
              })}
            </div>
            <div className={p.stepNav}>
              <Button variant="quiet" onClick={() => go('address')}>
                <Icon name="arrow-start" size={18} /> {t('common.back')}
              </Button>
              <Button size="lg" onClick={() => go('payment')}>
                {t('checkout.continue')} <Icon name="arrow-end" size={18} />
              </Button>
            </div>
          </div>
        )}

        {step === 'payment' && (
          <div className={p.panel}>
            <h2>{t('checkout.step.payment')}</h2>
            <div className={p.options}>
              <Option name="pay" checked={payment === 'mada'} onChange={() => setPayment('mada')} icon={<span className={p.madaMark}>mada</span>} title={t('checkout.pay.mada')}>
                <CardForm card={card} setCard={setCard} errors={errors} />
              </Option>
              <Option name="pay" checked={payment === 'card'} onChange={() => setPayment('card')} icon="card" title={t('checkout.pay.card')} sub="Visa · Mastercard">
                <CardForm card={card} setCard={setCard} errors={errors} />
              </Option>
              <Option name="pay" checked={payment === 'applepay'} onChange={() => setPayment('applepay')} icon="phone" title={t('checkout.pay.applepay')} />
              <Option
                name="pay"
                checked={payment === 'installments'}
                onChange={() => setPayment('installments')}
                icon="split"
                title={t('checkout.pay.installments')}
                sub={t('checkout.pay.installments.sub', { amount: `${amount(+(total / 4).toFixed(2), lang)} ${t('common.sar')}` })}
                disabled={total < 100}
              >
                <ol className={p.schedule}>
                  {[0, 1, 2, 3].map((i) => (
                    <li key={i} data-now={i === 0 || undefined}>
                      <i />
                      <b className="num">
                        {amount(+(total / 4).toFixed(2), lang)} {t('common.sar')}
                      </b>
                      <small>{i === 0 ? t('done.paidToday') : `+${i * 30}d`}</small>
                    </li>
                  ))}
                </ol>
              </Option>
              <Option name="pay" checked={payment === 'cod'} onChange={() => setPayment('cod')} icon="cash" title={t('checkout.pay.cod')} sub={t('checkout.pay.cod.sub')} />
            </div>
            <p className={p.testNote}>
              <Icon name="alert" size={16} /> {t('checkout.card.test')}
            </p>
            <div className={p.stepNav}>
              <Button variant="quiet" onClick={() => go('shipping')}>
                <Icon name="arrow-start" size={18} /> {t('common.back')}
              </Button>
              <Button size="lg" loading={placing} disabled={!quote || updating || (quote?.issues.length ?? 0) > 0} onClick={place} className={p.payBtn}>
                <Icon name="lock" size={16} /> {payment === 'cod' ? t('checkout.placeCod') : t('checkout.place', { amount: `${amount(total, lang)} ${t('common.sar')}` })}
              </Button>
            </div>
          </div>
        )}
      </div>

      <aside className={p.summary} aria-label={t('checkout.summary')}>
        <details open className={p.summaryInner}>
          <summary>
            <h2>{t('checkout.summary')}</h2>
            {quote && <span className="num">{amount(quote.total, lang)} {t('common.sar')}</span>}
          </summary>
          {loading ? (
            <div style={{ display: 'grid', gap: 12 }}>
              <Skeleton h={72} r={12} />
              <Skeleton h={72} r={12} />
              <Skeleton h={120} r={12} />
            </div>
          ) : error && !quote ? (
            <ErrorState error={error} onRetry={refetch} compact />
          ) : quote ? (
            <div className={updating ? p.dim : ''}>
              <CartLines quote={quote} compact />
              <form
                className={p.coupon}
                onSubmit={(e) => {
                  e.preventDefault();
                  cart.setCoupon(couponInput.trim().toUpperCase());
                }}
              >
                <Field
                  label={t('cart.coupon')}
                  value={couponInput}
                  onChange={(e) => setCouponInput(e.target.value.toUpperCase())}
                  placeholder={t('cart.coupon.hint')}
                  dir="ltr"
                  error={coupon && quote.couponError ? t(`coupon.${quote.couponError}`) : undefined}
                  hint={quote.coupon ? `✓ ${quote.coupon.label[lang]}` : undefined}
                />
                {quote.coupon ? (
                  <Button
                    type="button"
                    variant="ghost"
                    size="sm"
                    onClick={() => {
                      cart.setCoupon('');
                      setCouponInput('');
                    }}
                  >
                    {t('cart.coupon.remove')}
                  </Button>
                ) : (
                  <Button type="submit" variant="outline" size="sm" disabled={!couponInput.trim()}>
                    {t('cart.coupon.apply')}
                  </Button>
                )}
              </form>
              <Totals quote={quote} />
            </div>
          ) : null}
        </details>
      </aside>

      <Dialog open={!!threeDs} onClose={() => !confirming && setThreeDs(null)} title={t('checkout.3ds.title')}>
        <form onSubmit={confirmOtp} className={p.otp}>
          <div className={p.bankMark}>
            <Icon name="lock" size={22} />
            <span>3-D Secure</span>
          </div>
          <p>{t('checkout.3ds.body', { last: (address.phone || '0000').slice(-4) })}</p>
          <input
            className={p.otpInput}
            inputMode="numeric"
            autoComplete="one-time-code"
            maxLength={4}
            value={otp}
            onChange={(e) => setOtp(e.target.value.replace(/\D/g, ''))}
            aria-label="OTP"
            autoFocus
            dir="ltr"
            aria-invalid={!!otpError || undefined}
          />
          {otpError ? <p className={p.otpError} role="alert">{otpError}</p> : <p className={p.testNote}>{t('checkout.3ds.hint')}</p>}
          <Button type="submit" block size="lg" loading={confirming} disabled={otp.length !== 4 || !!otpError}>
            {t('checkout.3ds.confirm')}
          </Button>
        </form>
      </Dialog>

      <Dialog open={applePay} onClose={() => !placing && setApplePay(false)} title={t('checkout.applepay.title')}>
        <div className={p.applePay}>
          <span className={p.faceId} aria-hidden="true" data-busy={placing || undefined}>
            <Icon name="user" size={34} />
          </span>
          <p>{t('checkout.applepay.body')}</p>
          <b className="num">
            {amount(total, lang)} {t('common.sar')}
          </b>
          <Button block size="lg" loading={placing} onClick={place} className={p.appleBtn}>
            {t('checkout.applepay.confirm')}
          </Button>
        </div>
      </Dialog>
    </div>
  );
}

function CardForm({ card, setCard, errors }: { card: { number: string; expiry: string; cvc: string; name: string }; setCard: (c: { number: string; expiry: string; cvc: string; name: string }) => void; errors: Record<string, string> }) {
  const { t } = useI18n();
  return (
    <div className={p.cardForm} dir="ltr">
      <Field
        label={t('checkout.card.number')}
        inputMode="numeric"
        autoComplete="cc-number"
        placeholder="0000 0000 0000 0000"
        value={card.number}
        maxLength={19}
        onChange={(e) =>
          setCard({
            ...card,
            number: e.target.value
              .replace(/\D/g, '')
              .slice(0, 16)
              .replace(/(\d{4})(?=\d)/g, '$1 '),
          })
        }
        error={errors.number || undefined}
        className={p.span2}
      />
      <Field
        label={t('checkout.card.expiry')}
        inputMode="numeric"
        autoComplete="cc-exp"
        placeholder="MM/YY"
        maxLength={5}
        value={card.expiry}
        onChange={(e) => {
          const d = e.target.value.replace(/\D/g, '').slice(0, 4);
          setCard({ ...card, expiry: d.length > 2 ? `${d.slice(0, 2)}/${d.slice(2)}` : d });
        }}
        error={errors.expiry || undefined}
      />
      <Field label={t('checkout.card.cvc')} inputMode="numeric" autoComplete="cc-csc" placeholder="123" maxLength={4} value={card.cvc} onChange={(e) => setCard({ ...card, cvc: e.target.value.replace(/\D/g, '') })} error={errors.cvc || undefined} />
      <Field label={t('checkout.card.name')} autoComplete="cc-name" value={card.name} onChange={(e) => setCard({ ...card, name: e.target.value })} error={errors.cardName || undefined} className={p.span2} />
    </div>
  );
}
