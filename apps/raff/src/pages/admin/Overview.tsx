import { amount, number } from '@pf/core/format';
import { useI18n } from '@pf/core/react/i18n';
import { useQuery } from '@pf/core/react/query';
import { Link } from '@pf/core/react/router';
import { useState, type CSSProperties } from 'react';
import { api } from '../../api/services';
import type { OrderStatus, StatsRange } from '../../api/types';
import { Icon } from '../../components/Icon';
import { ProductArt } from '../../components/ProductArt';
import { ErrorState, Skeleton } from '../../components/ui';
import { useCountUp } from './useCountUp';
import { RevenueChart } from './Chart';
import a from './admin.module.css';

function Kpi({ label, value, delta, money }: { label: string; value: number; delta: number; money?: boolean }) {
  const { t, lang } = useI18n();
  const v = useCountUp(value);
  const up = delta >= 0;
  return (
    <div className={a.kpi}>
      <span className={a.kpiLabel}>{label}</span>
      <b className="num">
        {money ? amount(Math.round(v), lang) : number(Math.round(v), lang)}
        {money && <small> {t('common.sar')}</small>}
      </b>
      <span className={`${a.delta} ${up ? a.up : a.down}`} title={t('admin.kpi.vs')}>
        <span aria-hidden="true">{up ? '▲' : '▼'}</span> <span className="num">{Math.abs(Math.round(delta * 100))}%</span>
        <span className="sr-only">{t('admin.kpi.vs')}</span>
      </span>
    </div>
  );
}

const PIPE: OrderStatus[] = ['pending_payment', 'paid', 'processing', 'shipped', 'delivered', 'cancelled'];

export default function Overview() {
  const { t, l, lang } = useI18n();
  const [range, setRange] = useState<StatsRange>('30d');
  const res = useQuery(`admin:stats:${range}`, () => api.admin.stats(range));
  const s = res.data;

  return (
    <>
      <header className={a.head}>
        <h1>{t('admin.overview')}</h1>
        <div className={a.segment} role="radiogroup" aria-label={t('admin.overview')}>
          {(['7d', '30d', '90d'] as const).map((r) => (
            <button key={r} role="radio" aria-checked={range === r} onClick={() => setRange(r)}>
              {t(`admin.range.${r}`)}
            </button>
          ))}
        </div>
      </header>

      {res.status === 'error' && !s ? (
        <ErrorState error={res.error} onRetry={res.refetch} />
      ) : !s ? (
        <div className={a.stack} aria-busy="true">
          <div className={a.kpis}>
            {Array.from({ length: 4 }, (_, i) => (
              <Skeleton key={i} h={118} r={18} />
            ))}
          </div>
          <Skeleton h={320} r={18} />
        </div>
      ) : (
        <div className={`${a.stack} ${res.refreshing ? a.dim : ''}`}>
          <div className={a.kpis}>
            <Kpi label={t('admin.kpi.revenue')} value={s.revenue} delta={s.deltas.revenue} money />
            <Kpi label={t('admin.kpi.orders')} value={s.orders} delta={s.deltas.orders} />
            <Kpi label={t('admin.kpi.aov')} value={s.aov} delta={s.deltas.aov} money />
            <Kpi label={t('admin.kpi.customers')} value={s.customers} delta={s.deltas.customers} />
          </div>

          <section className={a.panel}>
            <h2>{t('admin.chart.title')}</h2>
            <RevenueChart series={s.series} key={range + lang} />
          </section>

          <div className={a.two}>
            <section className={a.panel}>
              <h2>{t('admin.pipeline')}</h2>
              <ul className={a.pipeline}>
                {PIPE.map((st) => {
                  const total = Object.values(s.statusCounts).reduce((x, y) => x + y, 0) || 1;
                  return (
                    <li key={st}>
                      <Link to={`/admin/orders?status=${st}`}>
                        <span>{t(`order.status.${st}`)}</span>
                        <i>
                          <i data-status={st} style={{ width: `${(s.statusCounts[st] / total) * 100}%` }} />
                        </i>
                        <b className="num">{s.statusCounts[st]}</b>
                      </Link>
                    </li>
                  );
                })}
              </ul>
            </section>
            <section className={a.panel}>
              <h2>{t('admin.byCategory')}</h2>
              <ul className={a.bars}>
                {s.byCategory.map((c, i) => (
                  <li key={c.category} style={{ '--i': i } as CSSProperties}>
                    <span>{t(`cat.${c.category}`)}</span>
                    <i>
                      <i style={{ width: `${(c.revenue / (s.byCategory[0]?.revenue || 1)) * 100}%` }} />
                    </i>
                    <b className="num">{amount(c.revenue, lang)}</b>
                  </li>
                ))}
              </ul>
            </section>
          </div>

          <div className={a.two}>
            <section className={a.panel}>
              <h2>{t('admin.top')}</h2>
              <ol className={a.top}>
                {s.topProducts.map((p, i) => (
                  <li key={p.productId}>
                    <span className={`${a.rank} num`}>{i + 1}</span>
                    <span className={a.thumb}>
                      <ProductArt kind={p.art} color={p.hex} />
                    </span>
                    <span className={a.grow}>
                      <b>{l(p.name)}</b>
                      <small className="num">{t('admin.top.units', { n: p.units })}</small>
                    </span>
                    <b className="num">
                      {amount(p.revenue, lang)} <small>{t('common.sar')}</small>
                    </b>
                  </li>
                ))}
              </ol>
            </section>
            <section className={a.panel}>
              <h2>
                <Icon name="alert" size={18} /> {t('admin.lowStock')}
              </h2>
              {s.lowStock.length === 0 ? (
                <p className={a.muted}>{t('admin.lowStock.empty')}</p>
              ) : (
                <ul className={a.low}>
                  {s.lowStock.map((x) => (
                    <li key={x.variantId}>
                      <span className={a.grow}>
                        <b>{l(x.name)}</b>
                        <small>{l(x.variantName)}</small>
                      </span>
                      <span className={x.stock === 0 ? a.out : a.warn}>{x.stock === 0 ? t('stock.out') : t('admin.lowStock.left', { n: x.stock })}</span>
                    </li>
                  ))}
                </ul>
              )}
              <Link to="/admin/products?stock=low" className={a.more}>
                {t('admin.products')} <Icon name="arrow-end" size={16} />
              </Link>
            </section>
          </div>
        </div>
      )}
    </>
  );
}
