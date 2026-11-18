import { sar } from '@pf/core/format';
import { useI18n } from '@pf/core/react/i18n';
import { invalidate, useQuery } from '@pf/core/react/query';
import { Link, useLocation, usePageMeta } from '@pf/core/react/router';
import { toast } from '@pf/core/react/toast';
import { useState } from 'react';
import { api } from '../api/services';
import { round2 } from '../api/util';
import { Icon } from '../components/Icon';
import { Badge, Button, Dialog, EmptyState, ErrorState, Money, Skeleton } from '../components/ui';
import { dateTime, errText } from '../lib/fmt';
import { useOnce } from '../lib/hooks';
import { SERVICE_FEE_PCT, VAT_PCT } from '../api/pricing';
import { useRequireUser } from '../state/guard';
import { ticketTone } from './Tickets';
import p from './pages.module.css';
import k from './tickets.module.css';

const COLORS = ['#ff6b8a', '#f0c14b', '#5fd4cb', '#9fb0f0', '#fff'];

export default function Order({ params }: { params: { id: string } }) {
  const { t, l, lang } = useI18n();
  const user = useRequireUser(`/orders/${params.id}`);
  const { query } = useLocation();
  const isNew = query.get('new') === '1';
  const q = useQuery(user ? `order:${params.id}` : null, () => api.orders.get(params.id), { staleMs: 5000 });
  const [dlg, setDlg] = useState(false);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');
  usePageMeta(t('order.title'), t('app.name'));
  useOnce(isNew && !!q.data, () => toast(t('order.created'), { tone: 'ok' }));
  if (!user) return null;
  if (q.status === 'error')
    return (
      <div className={p.mid}>
        {q.error?.status === 404 ? <EmptyState art={<Icon name="receipt" size={64} />} title={t('order.notFound')} action={<Link to="/tickets" className={p.chip}>{t('nav.tickets')}</Link>} /> : <ErrorState error={q.error} onRetry={q.refetch} />}
      </div>
    );
  const o = q.data;
  if (!o)
    return (
      <div className={p.mid} aria-busy="true">
        <Skeleton h={140} r={20} />
        <Skeleton h={220} r={20} />
      </div>
    );

  const cancelled = o.event.status === 'cancelled';
  const fullRefund = cancelled || o.refund?.reason === 'event_cancelled';
  const ticketsBack = round2(o.subtotal - o.discount);
  const nowAmount = fullRefund ? o.total : ticketsBack;

  const refund = async () => {
    setBusy(true);
    setErr('');
    try {
      await api.orders.refund(o.id);
      invalidate('');
      toast(t('refund.done'));
      setDlg(false);
    } catch (e) {
      setErr(errText(e, t));
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className={p.mid}>
      {isNew && (
        <div className={k.celebrate}>
          <div className={k.confetti} aria-hidden="true">
            {Array.from({ length: 28 }, (_, i) => (
              <i key={i} style={{ ['--x' as string]: `${(i * 37) % 100}%`, ['--d' as string]: `${(i % 7) * 120}ms`, ['--c' as string]: COLORS[i % 5] }} />
            ))}
          </div>
          <span className={k.tick}>
            <Icon name="check" size={34} />
          </span>
          <h1>{t('order.celebrate.title')}</h1>
          <p>{t('order.celebrate.body')}</p>
        </div>
      )}

      <div className={k.orderHead}>
        <div className={p.head}>
          {!isNew && <h1>{t('order.title')}</h1>}
          <p>
            <span className="ltr num">{o.code}</span> · {dateTime(o.createdAt, lang)}
          </p>
        </div>
        <Badge tone={o.status === 'refunded' ? 'warn' : 'green'}>{t(`order.status.${o.status}`)}</Badge>
      </div>

      <section className={p.card} aria-labelledby="o-ev">
        <h2 id="o-ev">{l(o.event.title)}</h2>
        <p className={p.muted}>
          {l(o.event.venue.name)} · <span className="num">{dateTime(o.event.startsAt, lang)}</span>
        </p>
        <ul className={p.list}>
          {o.tickets.map((tk) => (
            <li key={tk.id}>
              <Link to={`/tickets/${tk.id}`} className={k.tkRow}>
                <Icon name="qr" size={22} />
                <div>
                  <b>{tk.seat ? t('ticket.seatLine', { section: l(tk.sectionName), row: tk.seat.row, n: tk.seat.n }) : `${l(tk.sectionName)} · ${t('ticket.standing')}`}</b>
                  <small>
                    {tk.holderName} · {t('ticket.gate')} <span className="ltr">{tk.gate}</span>
                  </small>
                </div>
                <Badge tone={ticketTone(tk)}>{t(`ticket.status.${tk.status}`)}</Badge>
                <Icon name="chevron-end" size={18} />
              </Link>
            </li>
          ))}
        </ul>
      </section>

      <section className={p.card} aria-labelledby="o-pay">
        <h2 id="o-pay">{t('order.payment')}</h2>
        <dl className={p.kv}>
          {o.lines.map((ln) => (
            <div key={ln.tierId}>
              <dt>
                {l(ln.tierName)} <span className="num">× {ln.count}</span>
              </dt>
              <dd>
                <Money value={ln.amount} size="sm" />
              </dd>
            </div>
          ))}
          {o.discount > 0 && (
            <div>
              <dt>
                {t('checkout.discount')} <span className="ltr">{o.promo}</span>
              </dt>
              <dd>− {sar(o.discount, lang)}</dd>
            </div>
          )}
          <div>
            <dt>{t('checkout.fee', { n: SERVICE_FEE_PCT })}</dt>
            <dd>{sar(o.fee, lang)}</dd>
          </div>
          <div>
            <dt>{t('checkout.feeVat', { n: VAT_PCT })}</dt>
            <dd>{sar(o.feeVat, lang)}</dd>
          </div>
          <div className={p.kvTotal}>
            <dt>{t('checkout.total')}</dt>
            <dd>{sar(o.total, lang)}</dd>
          </div>
          <div>
            <dt>{t('order.method')}</dt>
            <dd>{t(`pay.${o.payment}`)}</dd>
          </div>
        </dl>
      </section>

      {o.refund ? (
        <section className={`${p.card}`} aria-labelledby="o-ref">
          <h2 id="o-ref">{t('refund.refunded')}</h2>
          <p>{t(o.refund.reason === 'event_cancelled' ? 'refund.refundedCancelled' : 'refund.refundedBody', { amount: sar(o.refund.amount, lang), at: dateTime(o.refund.at, lang) })}</p>
        </section>
      ) : o.status === 'paid' ? (
        <section className={p.card} aria-labelledby="o-pol">
          <h2 id="o-pol">{t('refund.title')}</h2>
          {o.refundable ? (
            <p className={p.muted}>{cancelled ? t('refund.cancelledNote') : t('refund.until', { date: dateTime(o.refundUntil, lang) })}</p>
          ) : (
            <p className={`${p.alert} ${p.alert_warn}`}>
              <Icon name="info" size={18} />
              <span>{t('refund.closed')}</span>
            </p>
          )}
          {o.refundable && (
            <div>
              <Button variant="outline" onClick={() => setDlg(true)}>
                <Icon name="return" size={18} /> {t('refund.cta')}
              </Button>
            </div>
          )}
        </section>
      ) : null}

      <Dialog open={dlg} onClose={() => setDlg(false)} title={t('refund.title')}>
        <div className={k.dlg}>
          <dl className={p.kv}>
            <div>
              <dt>{t('refund.tickets')}</dt>
              <dd className="num">{sar(ticketsBack, lang)}</dd>
            </div>
            <div>
              <dt>{fullRefund ? t('refund.feeBack') : t('refund.fee')}</dt>
              <dd className="num">{fullRefund ? sar(round2(o.fee + o.feeVat), lang) : `0 (${sar(round2(o.fee + o.feeVat), lang)})`}</dd>
            </div>
            <div className={p.kvTotal}>
              <dt>{t('refund.youGet')}</dt>
              <dd className="num">{sar(nowAmount, lang)}</dd>
            </div>
          </dl>
          <p className={p.muted}>{fullRefund ? t('refund.cancelledNote') : `${t('refund.feeNote')} ${t('refund.until', { date: dateTime(o.refundUntil, lang) })}`}</p>
          {err && (
            <p className={p.formError} role="alert">
              {err}
            </p>
          )}
          <div className={p.row}>
            <Button variant="danger" onClick={refund} loading={busy}>
              {t('refund.confirm')}
            </Button>
            <Button variant="quiet" onClick={() => setDlg(false)}>
              {t('common.cancel')}
            </Button>
          </div>
        </div>
      </Dialog>
    </div>
  );
}
