import { useI18n } from '@pf/core/react/i18n';
import { useQuery } from '@pf/core/react/query';
import { Link, usePageMeta } from '@pf/core/react/router';
import { useEffect, useState } from 'react';
import { LATE_FEE, LATE_FEE_CAP_RATE, MAX_LATE_FEES, PLAN_TYPES, PLANS, schedule } from '../api/plans';
import { api } from '../api/services';
import { today } from '../api/util';
import { Icon } from '../components/Icon';
import { StoreTable } from './Stores';
import { ErrorState, Skeleton } from '../components/ui';
import { amount, dateShort } from '../lib/fmt';
import h from './home.module.css';

const MIN = 1;
const MAX = 5000;
const FAQ = [1, 2, 3, 4, 5];

/** The prerendered first screen: everything above paints with no data; stores and calculator dates arrive after mount. */
export default function Home() {
  const { t, l, lang } = useI18n();
  usePageMeta(t('app.name'), t('app.tagline'));
  const [total, setTotal] = useState(1347);
  // "today" differs between the build-time prerender and the browser, so dates appear after mount
  const [start, setStart] = useState<string | null>(null);
  useEffect(() => setStart(today()), []);
  const stores = useQuery('stores:all', () => api.stores.list(), { staleMs: 120_000 });
  const clamp = (n: number) => Math.max(MIN, Math.min(MAX, Number.isFinite(n) ? Math.round(n) : MIN));

  const value = clamp(total);
  const cols = [1, 2, 3, 4, 5, 6];

  return (
    <div className={`container ${h.page}`}>
      <section className={h.block} aria-labelledby="calc-h">
        <h1 id="calc-h">{t('home.calc.title')}</h1>
        <div className="sheet-wrap">
          <table className="sheet">
            <tbody>
              <tr>
                <th scope="row">
                  <label htmlFor="calc-num">{t('home.calc.total')} ({t('common.sar')})</label>
                </th>
                <td className={h.amountCell}>
                  <input id="calc-num" className="cell-input" type="number" inputMode="numeric" dir="ltr" min={MIN} max={MAX} step={1} value={total} onChange={(e) => setTotal(Number(e.target.value))} onBlur={() => setTotal(clamp(total))} />
                </td>
              </tr>
            </tbody>
          </table>
        </div>
        <div className="sheet-wrap">
          <table className="sheet" aria-live="polite">
            <caption className="sr-only">{t('home.calc.title')}</caption>
            <thead>
              <tr>
                <th scope="col">{t('col.plan')}</th>
                {cols.map((n) => (
                  <th key={n} scope="col" className="end">
                    {t('col.pay', { n })}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {PLAN_TYPES.map((id) => {
                const def = PLANS[id];
                const over = def.max !== null && value > def.max;
                const ok = value >= def.min && !over;
                const sched = schedule(id, value, start ?? '2000-01-01');
                return (
                  <tr key={id}>
                    <th scope="row" className={ok ? undefined : h.off}>
                      {l(def.name)}
                    </th>
                    {ok ? (
                      cols.map((n) => {
                        const x = sched[n - 1];
                        return (
                          <td key={n} className="end">
                            {x && (
                              <>
                                {amount(x.amount, lang)}
                                <br />
                                <small className={h.note}>{x.n === 1 && def.firstToday ? t('day.today') : start ? dateShort(x.dueDate, lang) : '\u00a0'}</small>
                              </>
                            )}
                          </td>
                        );
                      })
                    ) : (
                      <td colSpan={cols.length} className={h.off}>
                        {t(over ? 'home.calc.max' : 'home.calc.min', { n: amount((over ? def.max : def.min) ?? 0, lang), sar: t('common.sar') })}
                      </td>
                    )}
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
        <Link to="/verify" className={h.link}>
          {t('home.cta.limit')}
        </Link>
      </section>

      <section className={h.block} aria-labelledby="stores-h">
        <h2 id="stores-h">{t('home.stores.title')}</h2>
        {stores.status === 'error' && !stores.data ? (
          <ErrorState error={stores.error} onRetry={stores.refetch} compact />
        ) : stores.data ? (
          <StoreTable stores={stores.data} />
        ) : (
          <Skeleton h={320} />
        )}
      </section>

      <section className={h.block} aria-labelledby="trust-h">
        <h2 id="trust-h">{t('home.trust.title')}</h2>
        <div className="sheet-wrap">
          <table className="sheet">
            <tbody>
              {(['nointerest', 'nofees', 'late'] as const).map((k) => (
                <tr key={k}>
                  <th scope="row">{t(`home.trust.${k}.title`)}</th>
                  <td>{k === 'late' ? t('home.trust.late.body', { fee: LATE_FEE, cap: Math.round(LATE_FEE_CAP_RATE * 100), max: MAX_LATE_FEES }) : t(`home.trust.${k}.body`)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <p className={h.note}>{t('home.trust.note')}</p>
      </section>

      <section className={h.block} aria-labelledby="faq-h">
        <h2 id="faq-h">{t('home.faq.title')}</h2>
        <div className={h.faq}>
          {FAQ.map((n) => (
            <details key={n}>
              <summary>
                {t(`home.faq.${n}.q`)}
                <Icon name="chevron-down" size={18} />
              </summary>
              <p>{n === 3 ? t('home.faq.3.a', { fee: LATE_FEE, cap: Math.round(LATE_FEE_CAP_RATE * 100), max: MAX_LATE_FEES }) : t(`home.faq.${n}.a`)}</p>
            </details>
          ))}
        </div>
        <Link to="/login?as=merchant" className={h.link}>
          {t('home.merchant.link')}
        </Link>
      </section>
    </div>
  );
}
