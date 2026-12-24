import { amount, sar } from '@pf/core/format';
import { useI18n } from '@pf/core/react/i18n';
import { useState } from 'react';
import { isPeak } from '../api/stay';
import type { Quote } from '../api/types';
import { Icon } from './Icon';
import s from './price.module.css';

/**
 * Nights grouped by price (weekday / weekend / custom), discounts, cleaning, VAT and the total,
 * with the refundable deposit shown apart because it is held, not charged.
 */
export function PriceBreakdown({ q, compact = false }: { q: Quote; compact?: boolean }) {
  const { t, lang } = useI18n();
  const [open, setOpen] = useState(false);
  const groups = new Map<string, { price: number; weekend: boolean; peak: boolean; n: number }>();
  for (const n of q.nights) {
    const peak = isPeak(n.date);
    const k = `${n.price}|${n.weekend}|${peak}`;
    const g = groups.get(k) ?? { price: n.price, weekend: n.weekend, peak, n: 0 };
    g.n++;
    groups.set(k, g);
  }
  return (
    <div className={s.box} data-compact={compact || undefined}>
      <dl>
        {[...groups.values()].map((g) => (
          <div key={`${g.price}${g.weekend}${g.peak}`}>
            <dt>
              <span className="num">
                {amount(g.price, lang)} × {t('trip.nights', { n: g.n })}
              </span>
              {(g.peak || g.weekend) && <em>{t(g.peak ? 'price.peak' : 'price.weekend')}</em>}
            </dt>
            <dd className="num">{amount(g.price * g.n, lang)}</dd>
          </div>
        ))}
        {q.discount > 0 && (
          <div className={s.save}>
            <dt>{t('price.weekly')}</dt>
            <dd className="num">−{amount(q.discount, lang)}</dd>
          </div>
        )}
        {q.coupon && q.coupon.amount > 0 && (
          <div className={s.save}>
            <dt>
              {t('price.coupon')} <code>{q.coupon.code}</code>
            </dt>
            <dd className="num">−{amount(q.coupon.amount, lang)}</dd>
          </div>
        )}
        <div>
          <dt>{t('price.cleaning')}</dt>
          <dd className="num">{amount(q.cleaning, lang)}</dd>
        </div>
        <div>
          <dt>{t('price.vat')}</dt>
          <dd className="num">{amount(q.vat, lang)}</dd>
        </div>
        <div className={s.total}>
          <dt>{t('price.total')}</dt>
          <dd className="num">{sar(q.total, lang)}</dd>
        </div>
      </dl>
      <p className={s.deposit}>
        <Icon name="shield" size={14} /> {t('price.deposit', { amount: sar(q.deposit, lang) })}
      </p>
      {!compact && q.nights.length > 1 && (
        <>
          <button type="button" className={s.toggle} onClick={() => setOpen(!open)} aria-expanded={open}>
            {open ? t('price.hideNights') : t('price.showNights')} <Icon name="chevron-down" size={14} />
          </button>
          {open && (
            <ol className={s.nights}>
              {q.nights.map((n) => (
                <li key={n.date} data-weekend={n.weekend || undefined}>
                  <span>{new Date(n.date + 'T12:00:00').toLocaleDateString(lang === 'ar' ? 'ar-SA-u-ca-gregory-nu-latn' : 'en-GB', { weekday: 'long', day: 'numeric', month: 'short' })}</span>
                  <b className="num">{amount(n.price, lang)}</b>
                </li>
              ))}
            </ol>
          )}
        </>
      )}
    </div>
  );
}
