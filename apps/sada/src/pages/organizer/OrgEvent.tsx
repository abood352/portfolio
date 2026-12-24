import { sar } from '@pf/core/format';
import { useI18n } from '@pf/core/react/i18n';
import { useQuery } from '@pf/core/react/query';
import { Link } from '@pf/core/react/router';
import { useMemo, useState } from 'react';
import { toast } from '@pf/core/react/toast';
import { api } from '../../api/services';
import { getVenue, sectionOf } from '../../api/venues';
import { Icon } from '../../components/Icon';
import { EmptyState, ErrorState, Skeleton } from '../../components/ui';
import { copyText, downloadCsv } from '../../lib/files';
import { dateTime, eventDate } from '../../lib/fmt';
import { Legend } from '../../seatmap/Legend';
import { SectionView } from '../../seatmap/SectionView';
import { VenueOverview, type OverviewItem } from '../../seatmap/VenueOverview';
import p from '../pages.module.css';
import o from './org.module.css';

const NOSET: ReadonlySet<string> = new Set();

/** One event: KPI tiles, sales by day and tier, and the occupancy heat-map with a drill-down to every seat. */
export default function OrgEvent({ id }: { id: string }) {
  const { t, l, lang } = useI18n();
  const stats = useQuery(`org:stats:${id}`, () => api.org.stats(id), { staleMs: 5000, refetchMs: 10_000 });
  const ev = useQuery(`event:${id}`, () => api.events.get(id), { staleMs: 30_000 });
  const map = useQuery(`org:map:${id}`, () => api.org.seatmap(id), { staleMs: 5000, refetchMs: 10_000 });
  const [secId, setSecId] = useState<string | null>(null);
  const venue = useMemo(() => (ev.data ? getVenue(ev.data.venue.id) : undefined), [ev.data]);
  const s = stats.data;

  const items = useMemo(() => {
    const out: Record<string, OverviewItem> = {};
    if (!venue || !s) return out;
    for (const sec of venue.sections) {
      const b = s.bySection.find((x) => x.sectionId === sec.id);
      const name = l(sec.name);
      if (!b) {
        out[sec.id] = { tier: 0, heat: 0, lines: [name], aria: `${name}، ${t('map.notOnSale')}`, disabled: t('map.notOnSale') };
        continue;
      }
      const ratio = b.capacity ? b.sold / b.capacity : 0;
      const pct = `${Math.round(ratio * 100)}%`;
      const held = sec.kind === 'ga' ? (map.data?.ga[sec.id]?.held ?? 0) : [...(map.data?.sections[sec.id] ?? '')].filter((c) => c === 'h').length;
      out[sec.id] = {
        tier: 0,
        heat: ratio,
        badge: pct,
        lines: [name, t('org.occ.sold', { sold: b.sold, cap: b.capacity }), t('org.occ.held', { n: held })],
        aria: `${name}، ${t('org.occ.sold', { sold: b.sold, cap: b.capacity })}، ${pct}`,
      };
    }
    return out;
  }, [venue, s, map.data, t, l]);

  if (stats.status === 'error') return <ErrorState error={stats.error} onRetry={stats.refetch} />;
  if (!s || !ev.data || !venue)
    return (
      <div className={p.stack} aria-busy="true">
        <Skeleton h={90} r={18} />
        <Skeleton h={280} r={20} />
      </div>
    );
  const event = ev.data;
  const sec = secId ? sectionOf(venue, secId) : undefined;
  const maxDay = Math.max(1, ...s.byDay.map((d) => d.sold));
  const pct = s.capacity ? s.sold / s.capacity : 0;

  const dayTotal = s.byDay.reduce((a, d) => a + d.sold, 0);
  const exportCsv = () =>
    downloadCsv(`sada-${event.id}.csv`, [
      [t('org.csv.tier'), t('org.csv.capacity'), t('org.csv.sold'), t('org.csv.revenue')],
      ...s.byTier.map((x) => {
        const tier = event.tiers.find((y) => y.id === x.tierId);
        return [tier ? l(tier.name) : x.tierId, x.capacity, x.sold, x.revenue.toFixed(2)];
      }),
      [t('org.csv.total'), s.capacity, s.sold, s.revenue.toFixed(2)],
      [],
      [t('org.csv.date'), t('org.csv.sold')],
      ...s.byDay.map((d) => [d.date, d.sold]),
    ]);
  const copySummary = async () => {
    const text = [
      l(event.title),
      dateTime(event.startsAt, lang),
      t('org.summary.sold', { sold: s.sold, cap: s.capacity }),
      t('org.summary.held', { n: s.held }),
      t('org.summary.revenue', { amount: sar(s.revenue, lang) }),
    ].join('\n');
    if (await copyText(text)) toast(t('common.copied'));
    else toast(t('common.copyFailed'), { tone: 'err' });
  };

  return (
    <div className={p.stack}>
      <Link to="/organizer" className={p.back}>
        <Icon name="chevron-start" size={18} /> {t('org.nav.events')}
      </Link>
      <div className={p.head}>
        <h1>{l(event.title)}</h1>
        <p>
          {l(event.venue.name)} · <span className="num">{dateTime(event.startsAt, lang)}</span> · {t(`status.${s.status}`)}
        </p>
      </div>
      <div className={`${p.row} org-export`}>
        <button type="button" className={p.chip} onClick={exportCsv}>
          {t('org.export')}
        </button>
        <button type="button" className="link-btn" onClick={copySummary}>
          {t('org.whatsapp')}
        </button>
      </div>

      <p className={o.summary}>
        {t('org.summary.sold', { sold: s.sold, cap: s.capacity })} (<span className="num">{Math.round(pct * 100)}%</span>). {t('org.summary.held', { n: s.held })}. {t('org.summary.revenue', { amount: sar(s.revenue, lang) })}.
      </p>

      <div className={o.two}>
        <section className={p.card} aria-labelledby="od-day">
          <h2 id="od-day">{t('org.byDay')}</h2>
          <p className={p.muted}>{t('org.byDay.total', { n: dayTotal })}</p>
          <ul className={o.bars} aria-label={t('org.byDay')}>
            {s.byDay.map((d) => (
              <li key={d.date}>
                <span className="num">{d.sold}</span>
                <i style={{ height: `${Math.max(3, (d.sold / maxDay) * 100)}%` }} />
                <small className="num">{eventDate(`${d.date}T12:00:00+03:00`, lang, { day: 'numeric' })}</small>
              </li>
            ))}
          </ul>
        </section>
        <section className={p.card} aria-labelledby="od-tier">
          <h2 id="od-tier">{t('org.byTier')}</h2>
          <ul className={o.tierRows}>
            {s.byTier.map((x) => {
              const tier = event.tiers.find((y) => y.id === x.tierId);
              const r = x.capacity ? x.sold / x.capacity : 0;
              return (
                <li key={x.tierId}>
                  <div className={o.tierHead}>
                    <span className={o.tierDot} style={{ ['--tc' as string]: `var(--tier-${tier?.n ?? 1})` }}>
                      {tier?.n}
                    </span>
                    <b>{tier ? l(tier.name) : x.tierId}</b>
                    <span className="num">
                      {x.sold}/{x.capacity} · {sar(x.revenue, lang)}
                    </span>
                  </div>
                  <div className={o.progress} role="progressbar" aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(r * 100)} aria-label={tier ? l(tier.name) : x.tierId}>
                    <i style={{ transform: `scaleX(${Math.max(0.02, r)})` }} />
                  </div>
                </li>
              );
            })}
          </ul>
        </section>
      </div>

      <section className={p.card} aria-labelledby="od-heat">
        <div className={p.cardHead}>
          <h2 id="od-heat">{t('org.heat')}</h2>
          {sec && (
            <button className={p.chip} onClick={() => setSecId(null)}>
              <Icon name="arrow-start" size={16} /> {t('map.backOverview')}
            </button>
          )}
        </div>
        <p className={p.muted}>{sec ? l(sec.name) : t('org.heat.help')}</p>
        {!sec ? (
          <VenueOverview venue={venue} items={items} onPick={setSecId} onBlocked={() => undefined} label={t('map.overview.label', { name: l(venue.name) })} />
        ) : sec.kind === 'ga' ? (
          <EmptyState
            art={<Icon name="users" size={56} />}
            title={t('org.ga.title', { sold: map.data?.ga[sec.id]?.sold ?? 0, cap: map.data?.ga[sec.id]?.capacity ?? sec.capacity })}
            body={t('org.occ.held', { n: map.data?.ga[sec.id]?.held ?? 0 })}
          />
        ) : map.data ? (
          <>
            <SectionView venue={venue} sec={sec} states={map.data.sections[sec.id] ?? ''} selected={NOSET} readOnly onEscape={() => setSecId(null)} />
            <Legend keys={['f', 'h', 's', 'u', 'acc']} />
          </>
        ) : (
          <Skeleton h={380} r={20} />
        )}
      </section>
    </div>
  );
}
