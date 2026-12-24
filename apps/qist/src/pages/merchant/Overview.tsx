import { useI18n } from '@pf/core/react/i18n';
import { useQuery } from '@pf/core/react/query';
import { Link } from '@pf/core/react/router';
import { PLANS } from '../../api/plans';
import { api } from '../../api/services';
import type { MerchantStats } from '../../api/types';
import { Icon } from '../../components/Icon';
import { Badge, EmptyState, ErrorState, Skeleton } from '../../components/ui';
import { amount, sar, dateShort } from '../../lib/fmt';
import Quote from './Quote';
import { orderState } from './shared';
import m from './merchant.module.css';
import p from '../pages.module.css';

export default function Overview({ stats, uid }: { stats: MerchantStats | undefined; uid: string }) {
  const { t, l, lang } = useI18n();
  const recent = useQuery(`morders:${uid}:recent`, () => api.merchant.orders({ page: 1 }), { refetchMs: 15_000 });
  const days = stats?.series.slice(-14).reverse() ?? [];

  const totals: [string, string][] = stats
    ? [
        [t('merchant.kpi.sales'), sar(stats.sales, lang)],
        [t('merchant.kpi.today'), `${stats.ordersToday} (${sar(stats.salesToday, lang)})`],
        [t('merchant.kpi.avg'), sar(stats.avgOrderValue, lang)],
        [t('merchant.kpi.pending'), sar(stats.pendingSettlement, lang)],
      ]
    : [];

  return (
    <>
      <div className="summary-line" aria-live="polite">
        {stats ? (
          totals.map(([label, value]) => (
            <span key={label}>
              {label} <b>{value}</b>
            </span>
          ))
        ) : (
          <Skeleton w="80%" h={20} />
        )}
      </div>

      <section aria-labelledby="m-recent">
        <div className={p.cardHead}>
          <h2 id="m-recent">{t('merchant.recent')}</h2>
          <Link to="/merchant/orders" className={p.back}>
            {t('common.seeAll')} <Icon name="chevron-end" size={16} />
          </Link>
        </div>
        {recent.status === 'error' && !recent.data ? (
          <ErrorState error={recent.error} onRetry={recent.refetch} compact />
        ) : !recent.data ? (
          <Skeleton h={220} />
        ) : recent.data.items.length === 0 ? (
          <EmptyState title={t('merchant.orders.empty')} />
        ) : (
          <div className="sheet-wrap">
            <table className="sheet">
              <thead>
                <tr>
                  <th scope="col">{t('col.order')}</th>
                  <th scope="col">{t('col.customer')}</th>
                  <th scope="col">{t('col.status')}</th>
                  <th scope="col" className="end">
                    {t('col.amount')}
                  </th>
                </tr>
              </thead>
              <tbody>
                {recent.data.items.slice(0, 8).map((o) => (
                  <tr key={o.id}>
                    <th scope="row">
                      <Link to={`/merchant/orders?order=${o.id}`} className="cell-link ltr">
                        {o.code}
                      </Link>
                    </th>
                    <td>{o.customer}</td>
                    <td>
                      <Badge tone={orderState(o).tone}>{t(`plan.status.${orderState(o).key}`)}</Badge>
                    </td>
                    <td className="end">{amount(o.total - o.refunded, lang)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      <Quote />

      <div className={m.two}>
        <div className="sheet-wrap">
          {stats ? (
            <table className="sheet">
              <caption>{t('merchant.chart.title')}</caption>
              <thead>
                <tr>
                  <th scope="col">{t('col.date')}</th>
                  <th scope="col" className="end">
                    {t('col.sales')}
                  </th>
                </tr>
              </thead>
              <tbody>
                {days.map((d) => (
                  <tr key={d.date}>
                    <th scope="row">{dateShort(d.date, lang)}</th>
                    <td className="end">{sar(d.sales, lang)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          ) : (
            <Skeleton h={200} />
          )}
        </div>
        <div className="sheet-wrap">
          {stats ? (
            <table className="sheet">
              <caption>{t('merchant.mix.title')}</caption>
              <tbody>
                {stats.planMix.map((x) => (
                  <tr key={x.plan}>
                    <th scope="row">{l(PLANS[x.plan].name)}</th>
                    <td className="end">{x.orders}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          ) : (
            <Skeleton h={120} />
          )}
        </div>
      </div>
    </>
  );
}
