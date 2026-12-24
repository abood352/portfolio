import { api, type MerchantOrderQuery } from '../../api/services';
import type { MerchantOrder } from '../../api/types';
import { dateOf, round2 } from '../../api/util';
import { downloadCsv } from '../../lib/export';
import type { T } from '../../lib/fmt';
import type { Lang } from '@pf/core/format';

/** every page of the current filter and search, one row per order */
export async function exportOrdersCsv(filter: Pick<MerchantOrderQuery, 'status' | 'q'>, t: T, lang: Lang) {
  const rows: MerchantOrder[] = [];
  for (let page = 1, pages = 1; page <= pages; page++) {
    const res = await api.merchant.orders({ ...filter, page });
    rows.push(...res.items);
    pages = res.pages;
  }
  const head = ['order', 'date', 'customer', 'status', 'total', 'refunded', 'fee', 'net'].map((k) => t(`merchant.col.${k}`));
  downloadCsv(`qist-orders-${lang}.csv`, [
    [...head, t('merchant.col.settleDate')],
    ...rows.map((o) => [o.code, dateOf(o.createdAt), o.customer, t(`plan.status.${orderState(o).key}`), o.total.toFixed(2), round2(o.refunded).toFixed(2), o.fee.toFixed(2), o.net.toFixed(2), o.settleDate]),
  ]);
}

/** The status label of an order for the store: a late instalment makes an active plan "late". */
export function orderState(o: Pick<MerchantOrder, 'status' | 'payments'>): { key: 'active' | 'completed' | 'cancelled' | 'refunded' | 'late'; tone: 'neutral' | 'green' | 'danger' | 'accent' | 'warn' } {
  if (o.status === 'active' && o.payments.some((x) => x.status === 'late')) return { key: 'late', tone: 'danger' };
  if (o.status === 'completed') return { key: 'completed', tone: 'green' };
  if (o.status === 'refunded') return { key: 'refunded', tone: 'accent' };
  if (o.status === 'cancelled') return { key: 'cancelled', tone: 'neutral' };
  return { key: 'active', tone: 'neutral' };
}
