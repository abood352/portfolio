import { date, hijri, time } from '@pf/core/format';
import { useI18n } from '@pf/core/react/i18n';
import { invalidate, useMutation, useQuery } from '@pf/core/react/query';
import { Link, navigate, useLocation, usePageMeta } from '@pf/core/react/router';
import { toast } from '@pf/core/react/toast';
import { useEffect, type CSSProperties } from 'react';
import { api } from '../api/services';
import type { Order as O, OrderStatus } from '../api/types';
import { CartLines, Totals } from '../components/CartDrawer';
import { Icon } from '../components/Icon';
import { Badge, Button, ErrorState, Money, Skeleton } from '../components/ui';
import { useUser } from '../state/session';
import NotFound from './NotFound';
import p from './pages.module.css';

const FLOW: OrderStatus[] = ['paid', 'processing', 'shipped', 'delivered'];

export const statusTone = (s: OrderStatus) => (s === 'delivered' ? 'green' : s === 'cancelled' ? 'danger' : s === 'pending_payment' ? 'warn' : s === 'shipped' ? 'accent' : 'neutral');

export function Timeline({ order }: { order: O }) {
  const { t, lang } = useI18n();
  const cancelled = order.status === 'cancelled';
  const reached = (s: OrderStatus) => order.timeline.find((x) => x.status === s);
  const steps = cancelled ? [...order.timeline.map((x) => x.status)] : order.status === 'pending_payment' ? ['pending_payment' as const, ...FLOW] : FLOW;
  return (
    <ol className={p.timeline} data-cancelled={cancelled || undefined}>
      {steps.map((s, i) => {
        const hit = reached(s);
        const done = !!hit;
        const current = order.status === s;
        return (
          <li key={s + i} data-done={done || undefined} data-current={current || undefined} style={{ '--i': i } as CSSProperties}>
            <span className={p.tlDot}>{done ? <Icon name={s === 'cancelled' ? 'x' : 'check'} size={14} /> : null}</span>
            <div>
              <b>{t(`order.status.${s}`)}</b>
              {hit && (
                <small>
                  {date(hit.at, lang, { day: 'numeric', month: 'short' })} · {time(hit.at, lang)}
                </small>
              )}
            </div>
          </li>
        );
      })}
    </ol>
  );
}

export default function Order({ params }: { params: { number: string } }) {
  const { t, lang } = useI18n();
  const { query } = useLocation();
  const user = useUser();
  const isNew = query.get('new') === '1';
  const email = query.get('email') ?? undefined;
  const res = useQuery(`order:${params.number}`, () => api.orders.get(params.number, email));
  const cancel = useMutation(() => api.orders.cancel(params.number));
  usePageMeta(t('order.title', { number: params.number }), t('app.name'));

  useEffect(() => {
    if (!isNew || matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    // a little Sadu-triangle confetti for a completed purchase
    const host = document.createElement('div');
    host.setAttribute('aria-hidden', 'true');
    Object.assign(host.style, { position: 'fixed', inset: '0', pointerEvents: 'none', zIndex: '85', overflow: 'hidden' });
    document.body.appendChild(host);
    const palette = ['#b4532c', '#9b2a24', '#d4962b', '#69773a', '#231d19', '#efe6d4'];
    for (let i = 0; i < 46; i++) {
      const el = document.createElement('i');
      const size = 8 + Math.random() * 10;
      Object.assign(el.style, {
        position: 'absolute',
        left: `${50 + (Math.random() - 0.5) * 30}%`,
        top: '30%',
        width: '0',
        height: '0',
        borderInline: `${size / 2}px solid transparent`,
        borderBottom: `${size}px solid ${palette[i % palette.length]}`,
      });
      host.appendChild(el);
      const dx = (Math.random() - 0.5) * 900;
      const dy = 300 + Math.random() * 500;
      el.animate([{ transform: 'translate(0,0) rotate(0)', opacity: 1 }, { transform: `translate(${dx * 0.5}px, -${120 + Math.random() * 160}px) rotate(${Math.random() * 360}deg)`, opacity: 1, offset: 0.3 }, { transform: `translate(${dx}px, ${dy}px) rotate(${Math.random() * 720}deg)`, opacity: 0 }], {
        duration: 1600 + Math.random() * 900,
        easing: 'cubic-bezier(.2,.6,.4,1)',
        fill: 'forwards',
      });
    }
    const timer = setTimeout(() => host.remove(), 2800);
    return () => {
      clearTimeout(timer);
      host.remove();
    };
  }, [isNew]);

  if (res.status === 'error' && res.error?.status === 404) return <NotFound />;
  if (res.status === 'error')
    return (
      <div className="container" style={{ paddingTop: 32 }}>
        <ErrorState error={res.error} onRetry={res.refetch} />
      </div>
    );
  const o = res.data;
  if (!o)
    return (
      <div className={`container ${p.orderPage}`} aria-busy="true">
        <Skeleton w="50%" h={40} />
        <Skeleton h={160} r={20} />
        <Skeleton h={240} r={20} />
      </div>
    );

  const canCancel = user && user.id === o.userId && ['paid', 'processing', 'pending_payment'].includes(o.status);

  return (
    <div className={`container ${p.orderPage}`}>
      {isNew && o.status !== 'cancelled' ? (
        <header className={p.doneHead}>
          <span className={p.doneSeal} aria-hidden="true">
            <Icon name="check" size={34} />
          </span>
          <h1>{t('done.title', { name: o.address.name.split(' ')[0] })}</h1>
          <p>{t('done.body', { email: `⁨${o.email}⁩` })}</p>
        </header>
      ) : (
        <header className={p.orderHead}>
          <h1>{t('order.title', { number: o.number })}</h1>
          <Badge tone={statusTone(o.status)}>{t(`order.status.${o.status}`)}</Badge>
        </header>
      )}

      <div className={p.orderGrid}>
        <section className={p.card}>
          <dl className={p.orderMeta}>
            <div>
              <dt>{t('done.number')}</dt>
              <dd className="ltr num">{o.number}</dd>
            </div>
            <div>
              <dt>{t('order.placed')}</dt>
              <dd>
                {date(o.createdAt, lang)}
                <small>{t('order.hijri', { date: hijri(o.createdAt, lang) })}</small>
              </dd>
            </div>
            {o.trackingCode && (
              <div>
                <dt>{t('order.tracking')}</dt>
                <dd className="ltr num">{o.trackingCode}</dd>
              </div>
            )}
          </dl>
          <Timeline order={o} />
          {canCancel && (
            <Button
              variant="danger"
              size="sm"
              loading={cancel.pending}
              onClick={async () => {
                if (!confirm(t('order.cancel.confirm'))) return;
                try {
                  await cancel.mutate(undefined);
                  invalidate(`order:${o.number}`);
                  invalidate('orders:');
                  toast(t('order.cancelled'));
                } catch {
                  toast(t('error.generic'), { tone: 'err' });
                }
              }}
            >
              {t('order.cancel')}
            </Button>
          )}
        </section>

        {o.payment.installments && (
          <section className={p.card}>
            <h2>{t('done.installments')}</h2>
            <ol className={p.schedule}>
              {o.payment.installments.map((ins, i) => (
                <li key={i} data-now={ins.paid || undefined}>
                  <i />
                  <Money value={ins.amount} size="sm" />
                  <small>{ins.paid ? t('done.paidToday') : t('done.due', { date: date(ins.due, lang, { day: 'numeric', month: 'short' }) })}</small>
                </li>
              ))}
            </ol>
          </section>
        )}

        <section className={p.card}>
          <h2>{t('order.items')}</h2>
          <CartLines quote={{ ...o.totals, lines: o.lines, coupon: null, couponError: null, freeShippingFrom: 300, issues: [] }} compact />
          <Totals quote={{ ...o.totals, lines: o.lines, coupon: o.coupon ? { code: o.coupon, label: { ar: '', en: '' } } : null, couponError: null, freeShippingFrom: 300, issues: [] }} />
        </section>

        <section className={p.card}>
          <h2>{t('order.address')}</h2>
          <p>
            {o.address.name}
            <br />
            <span dir="ltr">{o.address.phone}</span>
            <br />
            {o.address.street} {o.address.building}، {o.address.district}، {o.address.city}
            {o.address.shortCode && (
              <>
                <br />
                <span className="ltr">{o.address.shortCode}</span>
              </>
            )}
          </p>
          <h2 style={{ marginTop: 16 }}>{t('order.payment')}</h2>
          <p>
            {t(`checkout.pay.${o.payment.method}`)} {o.payment.last4 && <span className="ltr num">•••• {o.payment.last4}</span>}
          </p>
        </section>
      </div>

      <div className={p.orderActions}>
        <Button onClick={() => navigate('/shop')}>{t('done.continue')}</Button>
        {user && (
          <Link to="/account/orders" className={p.link}>
            {t('account.orders')}
          </Link>
        )}
      </div>
    </div>
  );
}
