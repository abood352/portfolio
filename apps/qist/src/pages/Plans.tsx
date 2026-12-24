import { useI18n } from '@pf/core/react/i18n';
import { useQuery } from '@pf/core/react/query';
import { Link, navigate, setQuery, useLocation, usePageMeta } from '@pf/core/react/router';
import { PLANS } from '../api/plans';
import { api } from '../api/services';
import type { Plan, UpcomingItem } from '../api/types';
import { round2, today } from '../api/util';
import { WrongRole } from '../components/Gate';
import { Icon } from '../components/Icon';
import { SegBar, StoreLogo } from '../components/Qist';
import { Button, EmptyState, ErrorState, Skeleton, ui } from '../components/ui';
import { amount, sar, dateMedium, monthKey, planTitle, relDays } from '../lib/fmt';
import { tabKeyHandler, useAutopaySync } from '../lib/hooks';
import { useRequireUser } from '../state/guard';
import p from './pages.module.css';

type Tab = 'active' | 'completed' | 'all';

export const isLatePlan = (pl: Plan) => pl.payments.some((x) => x.status === 'late');

function PlanRows({ plan }: { plan: Plan }) {
  const { t, l, lang } = useI18n();
  const late = isLatePlan(plan);
  const paidCount = plan.payments.filter((x) => x.status === 'paid').length;
  const dueSoon = plan.nextDue && plan.nextDue.daysUntil <= 3;
  return (
    <>
      <tr>
        <th scope="row">
          <Link to={`/plans/${plan.id}`} className="cell-link">
            <StoreLogo store={plan.store} />
            {planTitle(plan.items, lang, t)}
          </Link>
          <br />
          <small className={p.muted}>
            {l(plan.store.name)} · <span className="ltr">{plan.code}</span> · {l(PLANS[plan.planType].name)}
          </small>
        </th>
        <td className={late ? p.lateText : dueSoon ? p.dueText : undefined}>{late ? t('plans.late') : plan.nextDue ? dateMedium(plan.nextDue.dueDate, lang) : t(`plan.status.${plan.status}`)}</td>
        <td className="end">{amount(plan.remaining, lang)}</td>
      </tr>
      <tr>
        <td colSpan={3}>
          <SegBar payments={plan.payments} label={t('plans.progress', { paid: paidCount, total: plan.payments.length })} />
        </td>
      </tr>
    </>
  );
}

export default function Plans() {
  const { t, lang } = useI18n();
  const { query } = useLocation();
  const user = useRequireUser('/plans');
  const shopper = user?.role === 'shopper';
  const tab: Tab = query.get('tab') === 'completed' ? 'completed' : query.get('tab') === 'all' ? 'all' : 'active';
  const lateOnly = query.get('late') === '1';
  usePageMeta(t('plans.title'), t('app.name'));

  const plans = useQuery(shopper ? `plans:${user.id}` : null, () => api.plans.list(), { refetchMs: 30_000 });
  const limit = useQuery(shopper ? `limit:${user.id}` : null, () => api.me.limit());
  const upcoming = useQuery(shopper ? `upcoming:${user.id}` : null, () => api.me.upcoming(), { refetchMs: 30_000 });

  useAutopaySync(plans.data ? plans.data.reduce((a, pl) => a + pl.payments.filter((x) => x.status === 'paid').length, 0) : null);

  if (user && !shopper) return <WrongRole need="shopper" />;

  const all = plans.data ?? [];
  const lateCount = all.filter(isLatePlan).length;
  const shown = all.filter((pl) => (tab === 'all' ? true : tab === 'active' ? pl.status === 'active' : pl.status !== 'active') && (!lateOnly || isLatePlan(pl)));
  const info = limit.data;
  const approved = info?.status === 'approved';
  const up = upcoming.data;
  const next: UpcomingItem | undefined = up ? (up.overdue[0] ?? up.groups[0]?.items[0]) : undefined;
  const month = monthKey(today());
  const dueMonth = up ? round2(up.overdue.reduce((a, x) => a + x.amount, 0) + up.groups.filter((g) => monthKey(g.date) === month).reduce((a, g) => a + g.total, 0)) : 0;
  const tabs: [Tab, string][] = [
    ['active', t('plans.tab.active')],
    ['completed', t('plans.tab.completed')],
    ['all', t('plans.tab.all')],
  ];

  return (
    <div className={`container ${p.page}`}>
      <div className={p.head}>
        <h1>{t('plans.title')}</h1>
      </div>

      <section className="summary-line" aria-label={t('plans.summary')} aria-live="polite">
        {limit.status === 'error' && !info ? (
          <ErrorState error={limit.error} onRetry={limit.refetch} compact />
        ) : !info ? (
          <Skeleton w="80%" h={20} />
        ) : !approved ? (
          <>
            <b>{t('plans.noLimit.title')}</b>
            <span className={p.muted}>{t(info.status === 'pending' ? 'plans.noLimit.pending' : 'plans.noLimit.body')}</span>
            <Link to="/verify" className={`${ui.btn} ${ui.primary} ${ui.md}`}>
              {t(info.status === 'pending' ? 'pay.elig.check' : 'pay.elig.cta')}
            </Link>
          </>
        ) : (
          <>
            <span>
              {t('plans.available')} <b>{sar(info.available, lang)}</b> <small className={p.muted}>{t('plans.limitOf', { used: amount(info.used, lang), limit: sar(info.limit, lang) })}</small>
            </span>
            <span>
              {t('plans.dueMonth')} <b>{sar(dueMonth, lang)}</b>
            </span>
            {next ? (
              <>
                <span className={next.status === 'late' ? p.lateText : undefined}>
                  {next.status === 'late' ? t('plans.next.late') : t('plans.next.title')} <b>{sar(next.amount, lang)}</b> <small>{dateMedium(next.dueDate, lang)} · {relDays(next.dueDate, t)}</small>
                </span>
                <Button size="sm" onClick={() => navigate(`/plans/${next.planId}?pay=${next.n}`)}>
                  {t('plan.pay.confirm', { amount: sar(next.amount, lang) })}
                </Button>
              </>
            ) : (
              <span className={p.muted}>{upcoming.status === 'loading' ? t('common.loading') : t('plans.next.none')}</span>
            )}
            {info.nextIncrease && (
              <small className={p.muted}>
                {t('plans.nextIncrease')}: {t('plans.nextIncrease.value', { n: info.nextIncrease.plansLeft, amount: sar(info.nextIncrease.newLimit, lang) })}
              </small>
            )}
          </>
        )}
      </section>

      <div className={p.row}>
        <div className={p.tabs} role="tablist" aria-label={t('plans.title')} onKeyDown={tabKeyHandler(tabs.map(([k]) => k), tab, (k) => setQuery({ tab: k === 'active' ? null : k }), lang === 'ar')}>
          {tabs.map(([k, label]) => (
            <button key={k} role="tab" id={`tab-${k}`} aria-selected={tab === k} aria-controls="plans-panel" tabIndex={tab === k ? 0 : -1} onClick={() => setQuery({ tab: k === 'active' ? null : k })}>
              {label}
            </button>
          ))}
        </div>
        {(lateCount > 0 || lateOnly) && (
          <button className={p.chip} aria-pressed={lateOnly} onClick={() => setQuery({ late: lateOnly ? null : '1' })}>
            {t('plans.filter.late')} <span className={p.count}>{lateCount}</span>
          </button>
        )}
      </div>

      <div id="plans-panel" role="tabpanel" aria-labelledby={`tab-${tab}`}>
        {plans.status === 'error' && !plans.data ? (
          <ErrorState error={plans.error} onRetry={plans.refetch} />
        ) : plans.status === 'loading' ? (
          <Skeleton h={260} />
        ) : shown.length === 0 ? (
          <EmptyState
            art={<Icon name="receipt" size={64} />}
            title={t(lateOnly ? 'plans.empty.late' : tab === 'completed' ? 'plans.empty.completed' : 'plans.empty.title')}
            body={t('plans.empty.body')}
            action={
              <Link to="/stores" className={`${ui.btn} ${ui.primary} ${ui.md}`}>
                {t('plans.empty.cta')}
              </Link>
            }
          />
        ) : (
          <div className="sheet-wrap">
            <table className="sheet" aria-live="polite">
              <thead>
                <tr>
                  <th scope="col">{t('col.order')}</th>
                  <th scope="col">{t('col.next')}</th>
                  <th scope="col" className="end">
                    {t('col.left')}
                  </th>
                </tr>
              </thead>
              <tbody>
                {shown.map((pl) => (
                  <PlanRows key={pl.id} plan={pl} />
                ))}
              </tbody>
              <tfoot>
                <tr>
                  <th scope="row" colSpan={2}>
                    {t('col.left')}
                  </th>
                  <td className="end">{sar(round2(shown.reduce((a, pl) => a + pl.remaining, 0)), lang)}</td>
                </tr>
              </tfoot>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}
