import type { ApiError } from '@pf/core/http';
import { useI18n } from '@pf/core/react/i18n';
import { invalidate } from '@pf/core/react/query';
import { useId, useState, type FormEvent, type ReactNode } from 'react';
import { api } from '../api/services';
import { brandOf, digitsOnly, validateCard } from '../api/cards';
import type { Card, CardBrand, PaymentStatus, PayMethodRef, Store, StoreRef } from '../api/types';
import { amount, dateShort, errText } from '../lib/fmt';
import { Icon } from './Icon';
import { Badge, Button, Field } from './ui';
import q from './qist.module.css';

/* ───────── brand mark ───────── */

/** The Qist mark: a sheet of four coupons, the first one already torn off. */
export function QistMark({ size = 28 }: { size?: number }) {
  return (
    <svg viewBox="0 0 40 40" width={size} height={size} aria-hidden="true">
      <rect width="40" height="40" rx="2" fill="var(--accent)" />
      <path d="M8 12h24v16H8zM14 12v16M20 12v16M26 12v16" fill="none" stroke="#fff" strokeWidth="2" />
      <rect x="26" y="12" width="6" height="16" fill="#fff" />
    </svg>
  );
}

/* ───────── store logo ───────── */

export function inkOn(hex: string) {
  const n = parseInt(hex.slice(1), 16);
  const [r, g, b] = [(n >> 16) & 255, (n >> 8) & 255, n & 255].map((v) => {
    const c = v / 255;
    return c <= 0.03928 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4);
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b > 0.24 ? '#161616' : '#ffffff';
}

/** Flat monogram in the store's colour. */
export function StoreLogo({ store, size = 24 }: { store: Pick<Store | StoreRef, 'name' | 'palette'>; size?: number }) {
  const { lang } = useI18n();
  const [c1] = store.palette;
  const letter = [...store.name[lang].replace(/^(ال|The\s+)/i, '')][0] ?? '?';
  return (
    <svg viewBox="0 0 48 48" width={size} height={size} className={q.logo} aria-hidden="true">
      <rect width="48" height="48" rx="2" fill={c1} />
      <text x="24" y="33" textAnchor="middle" fontSize="26" fontWeight="600" fill={inkOn(c1)} fontFamily="'Noto Kufi Arabic', system-ui, sans-serif">
        {letter.toUpperCase()}
      </text>
    </svg>
  );
}

/* ───────── status ───────── */

const TONE: Record<PaymentStatus, 'green' | 'warn' | 'danger' | 'neutral' | 'accent'> = { paid: 'green', due: 'warn', late: 'danger', upcoming: 'neutral', refunded: 'accent' };
export function StatusChip({ status }: { status: PaymentStatus }) {
  const { t } = useI18n();
  return <Badge tone={TONE[status]}>{t(`status.${status}`)}</Badge>;
}

export interface Coupon {
  n: number;
  dueDate: string;
  amount: number;
  status?: PaymentStatus;
}

/** Instalment coupon strip: one torn-off stub per payment with its number, date, amount and state. */
export function SegBar({ payments, label, dateOf }: { payments: Coupon[]; label?: string; dateOf?: (d: string) => string | null }) {
  const { t, lang } = useI18n();
  return (
    <ol className={q.coupons} aria-label={label}>
      {payments.map((p) => (
        <li key={p.n} className={`${q.coupon} ${p.status ? q['c_' + p.status] : ''}`}>
          <small>{t('col.pay', { n: p.n })}</small>
          <span>{dateOf ? dateOf(p.dueDate) : dateShort(p.dueDate, lang)}</span>
          <b>{amount(p.amount, lang)}</b>
          {p.status && <em>{t('coupon.' + p.status)}</em>}
        </li>
      ))}
    </ol>
  );
}

/* ───────── payment method pieces ───────── */

export const BRAND_LABEL: Record<CardBrand | 'applepay', string> = { mada: 'mada', visa: 'VISA', mastercard: 'Mastercard', applepay: 'Apple Pay' };

export function BrandTag({ brand }: { brand: CardBrand | 'applepay' }) {
  return <span className={`${q.brand} ${q['brand_' + brand]} ltr`}>{BRAND_LABEL[brand]}</span>;
}

export function MethodLabel({ method }: { method?: PayMethodRef }) {
  const { t } = useI18n();
  if (!method) return <>{t('pay.method.none')}</>;
  return (
    <span className={q.methodLabel}>
      <BrandTag brand={method.type} />
      {method.last4 && <span className="num ltr">•••• {method.last4}</span>}
    </span>
  );
}

/** Radiogroup of saved cards (+ Apple Pay, + "new card"). `value` is a card id, 'applepay' or 'new'. */
export function MethodPicker({ cards, value, onChange, applePay = true, allowNew = true, legend }: { cards: Card[]; value: string | null; onChange: (v: string) => void; applePay?: boolean; allowNew?: boolean; legend: string }) {
  const { t } = useI18n();
  const name = useId();
  const opt = (id: string, body: ReactNode, extra?: string) => (
    <label key={id} className={`${q.opt} ${value === id ? q.optOn : ''}`}>
      <input type="radio" name={name} checked={value === id} onChange={() => onChange(id)} />
      <span className={q.optBody}>{body}</span>
      {extra && <small>{extra}</small>}
      <span className={q.optDot} aria-hidden="true" />
    </label>
  );
  return (
    <fieldset className={q.methods} role="radiogroup">
      <legend>{legend}</legend>
      {cards.map((c) =>
        opt(
          c.id,
          <>
            <BrandTag brand={c.brand} />
            <b className="num ltr">•••• {c.last4}</b>
            <span className={`${q.exp} num`}>{c.expiry}</span>
          </>,
          c.default ? t('wallet.default') : undefined,
        ),
      )}
      {applePay && opt('applepay', <BrandTag brand="applepay" />)}
      {allowNew &&
        opt(
          'new',
          <>
            <Icon name="plus" size={16} /> {t('pay.newCard')}
          </>,
        )}
    </fieldset>
  );
}

/** Live-validated card form: brand, Luhn and expiry are checked as you type. The number is never stored. */
export function CardForm({ onAdded, onCancel, autoFocus }: { onAdded: (c: Card) => void; onCancel?: () => void; autoFocus?: boolean }) {
  const { t } = useI18n();
  const [number, setNumber] = useState('');
  const [expiry, setExpiry] = useState('');
  const [touched, setTouched] = useState({ number: false, expiry: false });
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const digits = digitsOnly(number);
  const brand = digits.length >= 4 ? brandOf(digits) : null;
  const v = validateCard(number, expiry);
  const errors = v.ok ? {} : v.errors;
  const numErr = touched.number || digits.length >= 13 ? errors.number : undefined;
  const expErr = touched.expiry || expiry.length === 5 ? errors.expiry : undefined;

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    setTouched({ number: true, expiry: true });
    if (!v.ok) return;
    setBusy(true);
    setError('');
    try {
      const card = await api.me.addCard({ number: digits, expiry });
      invalidate('cards');
      onAdded(card);
    } catch (err) {
      setError((err as ApiError).code === 'VALIDATION' ? t('card.err.check') : errText(err, t));
    } finally {
      setBusy(false);
    }
  };

  return (
    <form className={q.cardForm} onSubmit={submit} noValidate>
      <Field
        label={t('card.number')}
        value={number}
        inputMode="numeric"
        autoComplete="cc-number"
        placeholder="1234 5678 9012 3456"
        dir="ltr"
        autoFocus={autoFocus}
        onBlur={() => setTouched((x) => ({ ...x, number: true }))}
        onChange={(e) => setNumber(digitsOnly(e.target.value).slice(0, 19).replace(/(.{4})/g, '$1 ').trim())}
        error={numErr ? t(`card.err.${numErr}`) : undefined}
        hint={brand ? t('card.detected', { brand: BRAND_LABEL[brand] }) : undefined}
      />
      <details className="demo-data">
        <summary>{t('demo.data')}</summary>
        <p>{t('card.testHint')}</p>
      </details>
      <Field
        label={t('card.expiry')}
        value={expiry}
        inputMode="numeric"
        autoComplete="cc-exp"
        placeholder="MM/YY"
        dir="ltr"
        onBlur={() => setTouched((x) => ({ ...x, expiry: true }))}
        onChange={(e) => {
          const d = digitsOnly(e.target.value).slice(0, 4);
          setExpiry(d.length > 2 ? `${d.slice(0, 2)}/${d.slice(2)}` : d);
        }}
        error={expErr ? t(`card.err.${expErr}`) : undefined}
      />
      <p className={q.cardNote}>
        <Icon name="lock" size={14} /> {t('card.secure')}
      </p>
      {error && (
        <p className={q.formError} role="alert">
          {error}
        </p>
      )}
      <div className={q.cardActions}>
        <Button type="submit" loading={busy}>
          {t('card.add')}
        </Button>
        {onCancel && (
          <Button type="button" variant="quiet" onClick={onCancel}>
            {t('common.cancel')}
          </Button>
        )}
      </div>
    </form>
  );
}

/* ───────── small shared pieces ───────── */


/** The method that is effectively selected: the chosen one if still valid, else the default card, else "new". */
export function resolveMethod(cards: Card[] | undefined, chosen: string | null, applePay = true): string | null {
  if (!cards) return null;
  if (chosen && (chosen === 'new' || (applePay && chosen === 'applepay') || cards.some((c) => c.id === chosen))) return chosen;
  return cards.find((c) => c.default)?.id ?? cards[0]?.id ?? (applePay ? 'applepay' : 'new');
}

/** Method picker plus the inline new-card form (used in dialogs and the wallet). */
export function MethodSelect({ cards, value, onChange, legend, applePay = true }: { cards: Card[]; value: string | null; onChange: (v: string) => void; legend: string; applePay?: boolean }) {
  return (
    <>
      <MethodPicker cards={cards} value={value} onChange={onChange} legend={legend} applePay={applePay} allowNew={cards.length < 5} />
      {value === 'new' && <CardForm autoFocus onAdded={(c) => onChange(c.id)} onCancel={cards.length ? () => onChange(cards.find((x) => x.default)?.id ?? cards[0].id) : undefined} />}
    </>
  );
}
