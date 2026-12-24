import { useI18n } from '@pf/core/react/i18n';
import { useQuery } from '@pf/core/react/query';
import { usePageMeta } from '@pf/core/react/router';
import { toast } from '@pf/core/react/toast';
import { useEffect, useState } from 'react';
import { api } from '../api/services';
import { LIMITS, type Usage as UsageT } from '../api/types';
import { errText, nextMidnight } from '../components/docs/lib';
import { Badge, Button, ErrorState, Skeleton } from '../components/ui';
import { useRequireUser, } from '../state/guard';
import { session } from '../state/session';
import s from './Usage.module.css';

function useCountdown(resetAt: string | undefined) {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const id = setInterval(() => setNow(Date.now()), 30_000);
    return () => clearInterval(id);
  }, []);
  const target = resetAt ? Date.parse(resetAt) : nextMidnight(now).getTime();
  const mins = Math.max(0, Math.round((target - now) / 60_000));
  return { target, h: Math.floor(mins / 60), m: mins % 60 };
}

export default function Usage(_props: { params: Record<string, string> }) {
  const { t, lang } = useI18n();
  usePageMeta(t('usage.title'), t('app.name'));
  const user = useRequireUser('/usage');
  const q = useQuery<UsageT>(user ? 'usage' : null, () => api.usage.get(), { staleMs: 0 });
  const [busy, setBusy] = useState(false);
  const cd = useCountdown(q.data?.resetAt);

  if (!user) return null;

  async function toggle(plan: 'free' | 'pro') {
    setBusy(true);
    try {
      await api.usage.setPlan(plan);
      await session.refresh();
      q.refetch();
      toast(t(plan === 'pro' ? 'usage.upgraded' : 'usage.downgraded'));
    } catch (e) {
      toast(errText(t, e, lang), { tone: 'err' });
    } finally {
      setBusy(false);
    }
  }

  const d = q.data;
  const pro = d?.plan === 'pro';
  const pct = d ? Math.min(100, Math.round((d.used / Math.max(1, d.limit)) * 100)) : 0;
  const level = pct >= 100 ? 'full' : pct >= 80 ? 'warn' : 'ok';
  const fmt = new Intl.DateTimeFormat(lang, { hour: 'numeric', minute: '2-digit', timeZone: 'Asia/Riyadh' });
  const day = (date: string) => new Intl.DateTimeFormat(lang, { weekday: 'long', day: 'numeric', month: 'long', timeZone: 'UTC' }).format(new Date(`${date}T12:00:00Z`));
  const total = d ? d.days.reduce((a, x) => a + x.count, 0) : 0;

  return (
    <div className="container">
      <header className={s.head}>
        <h1>{t('usage.title')}</h1>
        {d && <Badge tone={pro ? 'accent' : 'neutral'}>{t(`usage.plan.${d.plan}`)}</Badge>}
      </header>

      {q.status === 'error' && !d && <ErrorState error={q.error} onRetry={q.refetch} />}
      {q.status === 'loading' && !d && (
        <div className={s.grid} aria-hidden="true">
          <Skeleton h={200} r={0} />
          <Skeleton h={260} r={0} />
          <Skeleton h={260} r={0} />
        </div>
      )}

      {d && (
        <div className={s.grid}>
          <section aria-labelledby="u-today">
            <h2 id="u-today">{t('usage.today')}</h2>
            <p>
              <b className="num">{d.used}</b> {t('usage.ofLimit', { limit: d.limit })}. {t('usage.resetAt', { time: fmt.format(cd.target) })} ({t('usage.resetIn', { h: cd.h, m: cd.m })})
            </p>
            <div className={`${s.meter} ${s['lv_' + level]}`} role="meter" aria-valuemin={0} aria-valuemax={d.limit} aria-valuenow={Math.min(d.used, d.limit)} aria-valuetext={t('usage.of', { used: d.used, limit: d.limit })} aria-labelledby="u-today">
              <span style={{ inlineSize: `${pct}%` }} />
            </div>
            <p className={s.sub}>{t('usage.remaining', { n: d.remaining })}</p>
            {level === 'full' && <p className={s.alert} role="status">{t('usage.full')}</p>}
          </section>

          <section aria-labelledby="u-week">
            <h2 id="u-week">{t('usage.week')}</h2>
            <table className={s.table}>
              <thead>
                <tr>
                  <th scope="col">{t('usage.date')}</th>
                  <th scope="col">{t('usage.messages')}</th>
                </tr>
              </thead>
              <tbody>
                {d.days.map((x) => (
                  <tr key={x.date}>
                    <th scope="row">{day(x.date)}</th>
                    <td className="num">{x.count}</td>
                  </tr>
                ))}
              </tbody>
              <tfoot>
                <tr>
                  <th scope="row">{t('usage.totals')}</th>
                  <td className="num">{total}</td>
                </tr>
              </tfoot>
            </table>
            <p className={s.sub}>
              {(
                [
                  ['usage.tokens', d.tokens],
                  ['usage.conversations', d.conversations],
                  ['usage.documents', d.documents],
                ] as const
              )
                .map(([k, v]) => `${t(k)}: ${new Intl.NumberFormat(lang).format(v)}`)
                .join(' · ')}
            </p>
          </section>

          <section aria-labelledby="u-plans">
            <h2 id="u-plans">{t('usage.plan')}</h2>
            <div className={s.cols}>
              {(['free', 'pro'] as const).map((p) => (
                <article key={p} className={`${s.plan} ${d.plan === p ? s.current : ''}`} aria-current={d.plan === p || undefined}>
                  <h3>
                    {t(`usage.plan.${p}`)} {d.plan === p && <Badge tone="green">{t('usage.current')}</Badge>}
                  </h3>
                  <ul>
                    <li>{t('usage.perDay', { n: p === 'pro' ? LIMITS.pro : LIMITS.free })}</li>
                    <li>{t(p === 'pro' ? 'usage.feat.proDocs' : 'usage.feat.freeDocs')}</li>
                    <li>{t(p === 'pro' ? 'usage.feat.proTemplates' : 'usage.feat.freeTemplates')}</li>
                  </ul>
                </article>
              ))}
            </div>
            <Button variant={pro ? 'ghost' : 'primary'} loading={busy} onClick={() => void toggle(pro ? 'free' : 'pro')}>
              {t(pro ? 'usage.downgrade' : 'usage.upgrade')}
            </Button>
            <small className={s.sub}>{t('usage.demoNote')}</small>
          </section>
        </div>
      )}
    </div>
  );
}
