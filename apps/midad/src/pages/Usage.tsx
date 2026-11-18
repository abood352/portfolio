import { useI18n } from '@pf/core/react/i18n';
import { useQuery } from '@pf/core/react/query';
import { usePageMeta } from '@pf/core/react/router';
import { toast } from '@pf/core/react/toast';
import { useEffect, useState } from 'react';
import { api } from '../api/services';
import { LIMITS, type Usage as UsageT } from '../api/types';
import { errText, nextMidnight } from '../components/docs/lib';
import { Icon } from '../components/Icon';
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
  const [table, setTable] = useState(false);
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
  const day = (date: string, long = false) => new Intl.DateTimeFormat(lang, long ? { weekday: 'long', day: 'numeric', month: 'long', timeZone: 'UTC' } : { weekday: 'short', timeZone: 'UTC' }).format(new Date(`${date}T12:00:00Z`));
  const max = d ? Math.max(1, ...d.days.map((x) => x.count)) : 1;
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
          <Skeleton h={200} r={20} />
          <Skeleton h={260} r={20} />
          <Skeleton h={260} r={20} />
        </div>
      )}

      {d && (
        <div className={s.grid}>
          <section className={`${s.card} ${s.meterCard}`} aria-labelledby="u-today">
            <h2 id="u-today">{t('usage.today')}</h2>
            <p className={s.big}>
              <b className="num">{d.used}</b> <span>{t('usage.ofLimit', { limit: d.limit })}</span>
            </p>
            <div className={`${s.meter} ${s['lv_' + level]}`} role="meter" aria-valuemin={0} aria-valuemax={d.limit} aria-valuenow={Math.min(d.used, d.limit)} aria-valuetext={t('usage.of', { used: d.used, limit: d.limit })} aria-labelledby="u-today">
              <span style={{ inlineSize: `${pct}%` }} />
            </div>
            <p className={s.sub}>{t('usage.remaining', { n: d.remaining })}</p>
            <p className={s.reset}>
              <Icon name="clock" size={16} />
              <span>
                {t('usage.resetAt', { time: fmt.format(cd.target) })} · {t('usage.resetIn', { h: cd.h, m: cd.m })}
              </span>
            </p>
            {level === 'full' && <p className={s.alert} role="status">{t('usage.full')}</p>}
          </section>

          <section className={s.card} aria-labelledby="u-chart">
            <div className={s.cardHead}>
              <h2 id="u-chart">{t('usage.week')}</h2>
              <button className={s.link} onClick={() => setTable((v) => !v)} aria-pressed={table}>
                {t(table ? 'usage.showChart' : 'usage.showTable')}
              </button>
            </div>
            {table ? (
              <table className={s.table}>
                <caption className="sr-only">{t('usage.week')}</caption>
                <thead>
                  <tr>
                    <th scope="col">{t('usage.date')}</th>
                    <th scope="col">{t('usage.messages')}</th>
                  </tr>
                </thead>
                <tbody>
                  {d.days.map((x) => (
                    <tr key={x.date}>
                      <th scope="row">{day(x.date, true)}</th>
                      <td className="num">{x.count}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            ) : (
              <>
                <ul className={s.bars} aria-hidden="true">
                  {d.days.map((x, i) => (
                    <li key={x.date} className={i === d.days.length - 1 ? s.cur : ''}>
                      <span className={`${s.n} num`}>{x.count}</span>
                      <span className={s.bar} style={{ blockSize: `${(x.count / max) * 100}%`, minBlockSize: x.count ? 4 : 2 }} />
                      <span className={s.lbl}>{day(x.date)}</span>
                    </li>
                  ))}
                </ul>
                <table className="sr-only">
                  <caption>{t('usage.week')}</caption>
                  <thead>
                    <tr>
                      <th scope="col">{t('usage.date')}</th>
                      <th scope="col">{t('usage.messages')}</th>
                    </tr>
                  </thead>
                  <tbody>
                    {d.days.map((x) => (
                      <tr key={x.date}>
                        <th scope="row">{day(x.date, true)}</th>
                        <td>{x.count}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </>
            )}
            <p className={s.sub}>{t('usage.weekTotal', { n: total })}</p>
          </section>

          <section className={`${s.card} ${s.stats}`} aria-label={t('usage.totals')}>
            {(
              [
                ['usage.tokens', d.tokens, 'bolt'],
                ['usage.conversations', d.conversations, 'chat'],
                ['usage.documents', d.documents, 'file'],
              ] as const
            ).map(([k, v, icon]) => (
              <div key={k}>
                <Icon name={icon} size={20} />
                <b className="num">{new Intl.NumberFormat(lang).format(v)}</b>
                <span>{t(k)}</span>
              </div>
            ))}
          </section>

          <section className={`${s.card} ${s.plans}`} aria-labelledby="u-plans">
            <h2 id="u-plans">{t('usage.plan')}</h2>
            <div className={s.cols}>
              {(['free', 'pro'] as const).map((p) => (
                <article key={p} className={`${s.plan} ${d.plan === p ? s.current : ''}`} aria-current={d.plan === p || undefined}>
                  <h3>
                    {t(`usage.plan.${p}`)} {d.plan === p && <Badge tone="green">{t('usage.current')}</Badge>}
                  </h3>
                  <ul>
                    <li>
                      <Icon name="check" size={16} /> {t('usage.perDay', { n: p === 'pro' ? LIMITS.pro : LIMITS.free })}
                    </li>
                    <li>
                      <Icon name="check" size={16} /> {t(p === 'pro' ? 'usage.feat.proDocs' : 'usage.feat.freeDocs')}
                    </li>
                    <li>
                      <Icon name="check" size={16} /> {t(p === 'pro' ? 'usage.feat.proTemplates' : 'usage.feat.freeTemplates')}
                    </li>
                  </ul>
                </article>
              ))}
            </div>
            <Button variant={pro ? 'ghost' : 'primary'} loading={busy} onClick={() => void toggle(pro ? 'free' : 'pro')}>
              <Icon name={pro ? 'arrow-start' : 'star'} size={18} /> {t(pro ? 'usage.downgrade' : 'usage.upgrade')}
            </Button>
            <small className={s.sub}>{t('usage.demoNote')}</small>
          </section>
        </div>
      )}
    </div>
  );
}
