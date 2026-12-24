import { amount, date, sar, time } from '@pf/core/format';
import type { ApiError } from '@pf/core/http';
import { useI18n } from '@pf/core/react/i18n';
import { getCached, invalidate, setCached, useQuery } from '@pf/core/react/query';
import { setQuery, useLocation } from '@pf/core/react/router';
import { toast } from '@pf/core/react/toast';
import { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { api } from '../../api/services';
import type { Order, OrderStatus, Page } from '../../api/types';
import { CartLines, Totals } from '../../components/CartDrawer';
import { Icon } from '../../components/Icon';
import { Badge, Button, Dialog, EmptyState, ErrorState, Money, Pagination, Skeleton } from '../../components/ui';
import { statusTone, Timeline } from '../Order';
import a from './admin.module.css';

const FILTERS: ('' | OrderStatus)[] = ['', 'pending_payment', 'paid', 'processing', 'shipped', 'delivered', 'cancelled'];
const NEXT: Record<OrderStatus, OrderStatus[]> = {
  pending_payment: ['cancelled'],
  paid: ['processing', 'cancelled'],
  processing: ['shipped', 'cancelled'],
  shipped: ['delivered'],
  delivered: [],
  cancelled: [],
};

export function downloadCsv(name: string, rows: (string | number)[][]) {
  const csv = '﻿' + rows.map((r) => r.map((c) => `"${String(c).replace(/"/g, '""')}"`).join(',')).join('\n');
  const url = URL.createObjectURL(new Blob([csv], { type: 'text/csv;charset=utf-8' }));
  const link = document.createElement('a');
  link.href = url;
  link.download = name;
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

/** Hidden on screen; the only thing on paper while an order is open. */
function PackingSlip({ order }: { order: Order }) {
  const { t, lang } = useI18n();
  const due = order.payment.method === 'cod' && order.status !== 'delivered' && order.status !== 'cancelled' ? order.totals.total : 0;
  return (
    <section className="packing-slip">
      <h1>
        {t('app.name')} · {t('slip.title')} <span className="ltr">{order.number}</span>
      </h1>
      <p>
        <b>{order.address.name}</b>
        <br />
        <span dir="ltr">{order.address.phone}</span>
        <br />
        {order.address.street} {order.address.building}، {order.address.district}، {order.address.city} {order.address.postal}
      </p>
      <table>
        <thead>
          <tr>
            <th>{t('slip.sku')}</th>
            <th>{t('slip.item')}</th>
            <th>{t('slip.qty')}</th>
          </tr>
        </thead>
        <tbody>
          {order.lines.map((l) => (
            <tr key={l.variantId}>
              <td className="ltr">{l.variantId.toUpperCase()}</td>
              <td>
                {l.name[lang]} · {l.variantName[lang]}
              </td>
              <td>{l.qty}</td>
            </tr>
          ))}
        </tbody>
      </table>
      <p className="slip-cod">{due ? `${t('slip.cod')}: ${sar(due, lang)}` : t('slip.paid')}</p>
    </section>
  );
}

export async function allPages<T>(load: (page: number) => Promise<Page<T>>) {
  const first = await load(1);
  const items = [...first.items];
  for (let n = 2; n <= first.pages; n++) items.push(...(await load(n)).items);
  return items;
}

export default function Orders() {
  const { t, lang } = useI18n();
  const { query } = useLocation();
  const status = (FILTERS as string[]).includes(query.get('status') ?? '') ? (query.get('status') as OrderStatus | '') : '';
  const page = Number(query.get('page')) || 1;
  const [search, setSearch] = useState(query.get('q') ?? '');
  const [selected, setSelected] = useState<Order | null>(null);
  const [busy, setBusy] = useState<OrderStatus | null>(null);
  const q = query.get('q') ?? '';
  const key = `admin:orders:${status}:${q}:${page}`;
  const res = useQuery(key, () => api.admin.orders({ status, q, page }));

  useEffect(() => {
    const timer = setTimeout(() => {
      if (search !== q) setQuery({ q: search || null, page: null });
    }, 300);
    return () => clearTimeout(timer);
  }, [search, q]);

  const move = async (order: Order, next: OrderStatus) => {
    setBusy(next);
    // optimistic: the row's badge changes now; rolled back if the API refuses
    const prev = getCached<Page<Order>>(key);
    setCached<Page<Order>>(key, (old) => (old ? { ...old, items: old.items.map((o) => (o.id === order.id ? { ...o, status: next } : o)) } : old!));
    try {
      const updated = await api.admin.setOrderStatus(order.number, next);
      setSelected(updated);
      toast(t('admin.orders.updated', { number: order.number }));
      invalidate('admin:');
    } catch (e) {
      if (prev) setCached(key, () => prev);
      toast(`${t('error.generic')} (${(e as ApiError).code})`, { tone: 'err' });
    } finally {
      setBusy(null);
    }
  };

  const exportCsv = async () => {
    try {
      const rows = await allPages((n) => api.admin.orders({ status, q, page: n }));
      downloadCsv(`raff-orders-${status || 'all'}.csv`, [
        ['رقم الطلب', 'التاريخ', 'العميل', 'المدينة', 'الحالة', 'الدفع', 'الإجمالي ر.س'],
        ...rows.map((o) => [o.number, o.createdAt.slice(0, 10), o.address.name, o.address.city, t(`order.status.${o.status}`), t(`checkout.pay.${o.payment.method}`), o.totals.total]),
      ]);
    } catch {
      toast(t('error.generic'), { tone: 'err' });
    }
  };

  const copyMessage = async (o: Order) => {
    const text = [
      t('wa.hello', { name: o.address.name }),
      t('wa.order', { number: o.number }),
      ...o.lines.map((l) => `- ${l.name[lang]} (${l.variantName[lang]}) × ${l.qty}`),
      t('wa.total', { total: amount(o.totals.total, lang) }),
      t('wa.status', { status: t(`order.status.${o.status}`) }),
      ...(o.trackingCode ? [t('wa.tracking', { code: o.trackingCode })] : []),
    ].join('\n');
    try {
      await navigator.clipboard.writeText(text);
      toast(t('admin.orders.whatsapp.done'));
    } catch {
      toast(t('error.generic'), { tone: 'err' });
    }
  };

  return (
    <>
      <header className={a.head}>
        <h1>{t('admin.orders')}</h1>
        <Button
          variant="outline"
          size="sm"
          disabled={!res.data?.items.length}
          onClick={exportCsv}
        >
          <Icon name="download" size={16} /> {t('admin.exportCsv')}
        </Button>
      </header>

      <div className={a.toolbar}>
        <div className={a.tabs} role="tablist">
          {FILTERS.map((f) => (
            <button key={f || 'all'} role="tab" aria-selected={status === f} onClick={() => setQuery({ status: f || null, page: null })}>
              {f ? t(`order.status.${f}`) : t('common.all')}
            </button>
          ))}
        </div>
        <label className={a.search}>
          <Icon name="search" size={16} />
          <input type="search" value={search} onChange={(e) => setSearch(e.target.value)} placeholder={t('admin.orders.search')} aria-label={t('admin.orders.search')} />
        </label>
      </div>

      {res.status === 'error' && !res.data ? (
        <ErrorState error={res.error} onRetry={res.refetch} />
      ) : !res.data ? (
        <div className={a.stack}>
          {Array.from({ length: 8 }, (_, i) => (
            <Skeleton key={i} h={52} r={10} />
          ))}
        </div>
      ) : res.data.items.length === 0 ? (
        <EmptyState title={t('admin.orders.empty')} action={q ? <Button onClick={() => (setSearch(''), setQuery({ q: null, page: null }))}>{t('admin.search.clear')}</Button> : undefined} />
      ) : (
        <>
          <div className={`${a.tableWrap} ${res.refreshing ? a.dim : ''}`}>
            <table className={a.table}>
              <thead>
                <tr>
                  <th>{t('admin.orders.col.number')}</th>
                  <th>{t('admin.orders.col.customer')}</th>
                  <th className={a.hideSm}>{t('admin.orders.col.date')}</th>
                  <th className={a.hideSm}>{t('admin.orders.col.payment')}</th>
                  <th>{t('admin.orders.col.status')}</th>
                  <th className={a.end}>{t('admin.orders.col.total')}</th>
                </tr>
              </thead>
              <tbody>
                {res.data.items.map((o) => (
                  <tr key={o.id} onClick={() => setSelected(o)} tabIndex={0} onKeyDown={(e) => e.key === 'Enter' && setSelected(o)} aria-label={`${o.number}، ${sar(o.totals.total, lang)}`}>
                    <td className="ltr num">
                      <b>{o.number}</b>
                    </td>
                    <td>
                      <span className={a.cellMain}>{o.userId ? o.address.name : `${o.address.name} · ${t('admin.orders.guest')}`}</span>
                      <small className={a.cellSub}>{o.address.city}</small>
                    </td>
                    <td className={a.hideSm}>
                      {date(o.createdAt, lang, { day: 'numeric', month: 'short' })} <small className={a.cellSub}>{time(o.createdAt, lang)}</small>
                    </td>
                    <td className={a.hideSm}>{t(`checkout.pay.${o.payment.method}`)}</td>
                    <td>
                      <Badge tone={statusTone(o.status)}>{t(`order.status.${o.status}`)}</Badge>
                    </td>
                    <td className={a.end}>
                      <Money value={o.totals.total} size="sm" />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <Pagination page={res.data.page} pages={res.data.pages} onPage={(n) => setQuery({ page: n === 1 ? null : n })} />
        </>
      )}

      <Dialog open={!!selected} onClose={() => setSelected(null)} title={selected ? t('order.title', { number: selected.number }) : ''} wide>
        {selected && (
          <div className={a.orderDetail}>
            <div>
              <Badge tone={statusTone(selected.status)}>{t(`order.status.${selected.status}`)}</Badge>
              <Timeline order={selected} />
              <div className={a.actions}>
                {NEXT[selected.status].map((n) => (
                  <Button key={n} size="sm" variant={n === 'cancelled' ? 'danger' : 'primary'} loading={busy === n} disabled={!!busy} onClick={() => move(selected, n)}>
                    {t(`admin.orders.next.${n}`)}
                  </Button>
                ))}
              </div>
              <div className={a.actions}>
                <Button size="sm" variant="outline" onClick={() => copyMessage(selected)}>
                  {t('admin.orders.whatsapp')}
                </Button>
                <Button size="sm" variant="outline" onClick={() => window.print()}>
                  {t('admin.orders.print')}
                </Button>
              </div>
              <p className={a.address}>
                <b>{selected.address.name}</b>
                <br />
                <span dir="ltr">{selected.address.phone}</span> · {selected.email}
                <br />
                {selected.address.street} {selected.address.building}، {selected.address.district}، {selected.address.city}
              </p>
            </div>
            <div>
              <CartLines quote={{ ...selected.totals, lines: selected.lines, coupon: null, couponError: null, freeShippingFrom: 300, issues: [] }} compact />
              <Totals quote={{ ...selected.totals, lines: selected.lines, coupon: selected.coupon ? { code: selected.coupon, label: { ar: '', en: '' } } : null, couponError: null, freeShippingFrom: 300, issues: [] }} />
            </div>
          </div>
        )}
      </Dialog>
      {selected && createPortal(<PackingSlip order={selected} />, document.body)}
    </>
  );
}
