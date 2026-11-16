import { amount } from '@pf/core/format';
import { useI18n } from '@pf/core/react/i18n';
import { Link, navigate } from '@pf/core/react/router';
import { toast } from '@pf/core/react/toast';
import { useEffect, useRef } from 'react';
import type { Quote } from '../api/types';
import { cart, useCart } from '../state/cart';
import { useQuote } from '../state/quote';
import { Icon } from './Icon';
import { ProductArt } from './ProductArt';
import { Button, EmptyState, ErrorState, Money, Qty, Skeleton } from './ui';
import s from './layout.module.css';

export function FreeShippingBar({ quote }: { quote: Quote }) {
  const { t, lang } = useI18n();
  const left = Math.max(0, quote.freeShippingFrom - quote.subtotal);
  const pct = Math.min(100, (quote.subtotal / quote.freeShippingFrom) * 100);
  return (
    <div className={s.freeBar} data-done={left === 0 || undefined}>
      <p>
        {left === 0 ? (
          <>
            <Icon name="truck" size={16} /> {t('cart.free.done')}
          </>
        ) : (
          t('cart.free.progress', { amount: `${amount(left, lang)} ${t('common.sar')}` })
        )}
      </p>
      <span className={s.freeTrack}>
        <span style={{ width: `${pct}%` }} />
      </span>
    </div>
  );
}

export function Totals({ quote }: { quote: Quote }) {
  const { t, lang } = useI18n();
  return (
    <dl className={s.totals}>
      <div>
        <dt>{t('cart.subtotal')}</dt>
        <dd>
          <Money value={quote.subtotal} size="sm" />
        </dd>
      </div>
      {quote.discount > 0 && (
        <div className={s.totalsGood}>
          <dt>
            {t('cart.discount')} <code className="ltr">{quote.coupon?.code}</code>
          </dt>
          <dd>
            − <Money value={quote.discount} size="sm" />
          </dd>
        </div>
      )}
      <div>
        <dt>{t('cart.shipping')}</dt>
        <dd>{quote.shipping === 0 ? <span className={s.free}>{t('cart.shipping.free')}</span> : <Money value={quote.shipping} size="sm" />}</dd>
      </div>
      {quote.codFee > 0 && (
        <div>
          <dt>{t('cart.cod')}</dt>
          <dd>
            <Money value={quote.codFee} size="sm" />
          </dd>
        </div>
      )}
      <div className={s.totalsGrand}>
        <dt>{t('cart.total')}</dt>
        <dd>
          <Money value={quote.total} />
        </dd>
      </div>
      <p className={s.vat}>{t('cart.vat', { amount: `${amount(quote.vat, lang)} ${t('common.sar')}` })}</p>
    </dl>
  );
}

export function CartLines({ quote, compact }: { quote: Quote; compact?: boolean }) {
  const { t, l } = useI18n();
  const remove = (variantId: string) => {
    const undo = cart.remove(variantId);
    toast(t('cart.removed'), { tone: 'info', action: { label: t('common.undo'), run: undo } });
  };
  return (
    <ul className={s.lines}>
      {quote.lines.map((line) => {
        const issue = quote.issues.find((i) => i.variantId === line.variantId);
        return (
          <li key={line.variantId} className={s.line} data-issue={issue ? true : undefined}>
            <Link to={`/p/${line.slug}?v=${line.variantId}`} className={s.lineArt} tabIndex={-1} aria-hidden="true">
              <ProductArt kind={line.art} color={line.hex} />
            </Link>
            <div className={s.lineBody}>
              <Link to={`/p/${line.slug}?v=${line.variantId}`} className={s.lineName}>
                {l(line.name)}
              </Link>
              <span className={s.lineMeta}>
                <i style={{ background: line.hex }} /> {l(line.variantName)}
              </span>
              {issue && <span className={s.lineIssue}>{t(`cart.issue.${issue.code}`, { n: issue.available })}</span>}
              {!compact && (
                <div className={s.lineActions}>
                  <Qty small value={line.qty} max={Math.max(1, Math.min(10, line.available))} onChange={(n) => (n <= 0 ? remove(line.variantId) : cart.setQty(line.variantId, n))} />
                  <button className={s.textBtn} onClick={() => remove(line.variantId)}>
                    {t('cart.remove')}
                  </button>
                </div>
              )}
              {compact && <span className={`${s.lineMeta} num`}>× {line.qty}</span>}
            </div>
            <Money value={line.lineTotal} size="sm" className={s.linePrice} />
          </li>
        );
      })}
    </ul>
  );
}

export function CartDrawer() {
  const { t } = useI18n();
  const { open, lines } = useCart();
  const { quote, loading, updating, error, refetch } = useQuote();
  const panel = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    const prev = document.activeElement as HTMLElement | null;
    document.documentElement.style.overflow = 'hidden';
    panel.current?.querySelector<HTMLElement>('button')?.focus();
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && cart.close();
    window.addEventListener('keydown', onKey);
    return () => {
      document.documentElement.style.overflow = '';
      window.removeEventListener('keydown', onKey);
      prev?.focus?.();
    };
  }, [open]);

  if (!open) return null;
  return (
    <div className={s.drawer} role="dialog" aria-modal="true" aria-label={t('cart.title')}>
      <button className={s.drawerBackdrop} onClick={() => cart.close()} aria-label={t('common.close')} tabIndex={-1} />
      <div className={s.drawerPanel} ref={panel}>
        <header className={s.drawerHead}>
          <h2>
            {t('cart.title')} {lines.length > 0 && <span className="num">({lines.reduce((n, l) => n + l.qty, 0)})</span>}
          </h2>
          <button className={s.iconBtn} onClick={() => cart.close()} aria-label={t('common.close')}>
            <Icon name="x" />
          </button>
        </header>
        {lines.length === 0 ? (
          <EmptyState
            art={<ProductArt kind="basket" color="#c9a66b" />}
            title={t('cart.empty.title')}
            body={t('cart.empty.body')}
            action={
              <Button
                onClick={() => {
                  cart.close();
                  navigate('/shop');
                }}
              >
                {t('cart.empty.cta')}
              </Button>
            }
          />
        ) : loading ? (
          <div className={s.drawerBody}>
            {lines.map((l) => (
              <div key={l.variantId} className={s.line}>
                <Skeleton w={72} h={72} r={12} />
                <div className={s.lineBody}>
                  <Skeleton w="70%" />
                  <Skeleton w="40%" h={12} />
                </div>
              </div>
            ))}
          </div>
        ) : error && !quote ? (
          <div className={s.drawerBody}>
            <ErrorState error={error} onRetry={refetch} />
          </div>
        ) : quote ? (
          <>
            <div className={s.drawerBody} aria-busy={updating}>
              <FreeShippingBar quote={quote} />
              <CartLines quote={quote} />
            </div>
            <footer className={`${s.drawerFoot} ${updating ? s.updating : ''}`}>
              <Totals quote={quote} />
              <Button
                block
                size="lg"
                disabled={quote.issues.length > 0}
                onClick={() => {
                  cart.close();
                  navigate('/checkout');
                }}
              >
                {t('cart.checkout')} <Icon name="arrow-end" size={18} />
              </Button>
              <p className={s.payIcons}>
                <span className="sr-only">{t('footer.pay')}:</span>
                <span>mada</span>
                <span>VISA</span>
                <span>Apple Pay</span>
                <span>{t('checkout.pay.installments')}</span>
              </p>
            </footer>
          </>
        ) : null}
      </div>
    </div>
  );
}
