import { amount, date as fmtDate, sar } from '@pf/core/format';
import { useI18n } from '@pf/core/react/i18n';
import { invalidate, useQuery, type QueryResult } from '@pf/core/react/query';
import { Link, navigate, setQuery, usePageMeta, useLocation } from '@pf/core/react/router';
import { toast } from '@pf/core/react/toast';
import { useMemo, useState } from 'react';
import { api } from '../../api/services';
import type { AgentStats, ListingSummary, Viewing } from '../../api/types';
import { DayPicker, nextDays, SlotPicker, slotLabel } from '../../components/BookViewing';
import { Icon, type IconName } from '../../components/Icon';
import { PropertyArt } from '../../components/PropertyArt';
import { Badge, Button, Dialog, EmptyState, ErrorState, Pagination, Skeleton } from '../../components/ui';
import { session } from '../../state/session';
import { useRequireUser } from '../Saved';
import a from './agent.module.css';
import { Wizard } from './Wizard';

type Section = 'overview' | 'listings' | 'leads' | 'new';
const NAV: [Section, IconName][] = [
  ['overview', 'chart'],
  ['listings', 'building'],
  ['leads', 'calendar'],
  ['new', 'plus'],
];

export default function Agent({ params }: { params: { section?: string } }) {
  const { t, l } = useI18n();
  const user = useRequireUser('/agent');
  const section = (NAV.some(([s]) => s === params.section) ? params.section : 'overview') as Section;
  usePageMeta(`${t(section === 'new' ? 'ag.new' : `ag.${section}`)} — ${t('ag.title')}`, t('app.name'));
  const stats = useQuery(user?.role === 'agent' ? 'agent:stats' : null, api.agent.stats);
  const open = useQuery(user?.role === 'agent' ? 'agent:leads:open' : null, () => api.agent.leads('open'), { refetchMs: 10_000 });

  if (!user) return null;
  if (user.role !== 'agent') {
    return (
      <div className="container" style={{ paddingBlock: 48 }}>
        <EmptyState art={<Icon name="lock" size={44} />} title={t('ag.forbidden.title')} body={t('ag.forbidden.body')} action={
            <Button
              onClick={async () => {
                // a signed-in seeker switches accounts; the login page would bounce them otherwise
                await session.logout();
                navigate('/login?next=/agent');
              }}
            >
              {t('ag.switch')}
            </Button>
          } />
      </div>
    );
  }

  return (
    <div className={a.layout}>
      <nav className={a.side} aria-label={t('ag.title')}>
        {stats.data && (
          <div className={a.agency}>
            <span style={{ background: `linear-gradient(135deg, ${stats.data.agency.colors[0]}, ${stats.data.agency.colors[1]})` }} aria-hidden="true" />
            <div>
              <b>{l(stats.data.agency.name)}</b>
              <small className="num ltr">FAL {stats.data.agency.fal}</small>
            </div>
          </div>
        )}
        {NAV.map(([s, icon]) => (
          <Link key={s} to={s === 'overview' ? '/agent' : `/agent/${s}`} aria-current={section === s ? 'page' : undefined} data-new={s === 'new' || undefined}>
            <Icon name={icon} size={18} />
            <span>{t(s === 'new' ? 'ag.new' : `ag.${s}`)}</span>
            {s === 'leads' && open.data && open.data.length > 0 && <b className="num">{open.data.length}</b>}
          </Link>
        ))}
      </nav>
      <div className={a.main}>
        {section === 'overview' && <Overview stats={stats} />}
        {section === 'listings' && <Listings />}
        {section === 'leads' && <Leads />}
        {section === 'new' && stats.data && <Wizard agency={stats.data.agency} />}
        {section === 'new' && !stats.data && (stats.status === 'error' ? <ErrorState error={stats.error} onRetry={stats.refetch} /> : <Skeleton h={420} r={18} />)}
      </div>
    </div>
  );
}

function Overview({ stats }: { stats: QueryResult<AgentStats> }) {
  const { t, l, lang } = useI18n();
  if (stats.status === 'error') return <ErrorState error={stats.error} onRetry={stats.refetch} />;
  const s = stats.data;
  const kpis: [string, string, IconName][] = s
    ? [
        [t('ag.kpi.active'), amount(s.active, lang), 'building'],
        [t('ag.kpi.views'), amount(s.views30d, lang), 'eye'],
        [t('ag.kpi.leads'), amount(s.leads30d, lang), 'calendar'],
        [t('ag.kpi.conv'), `${(s.conversion * 100).toFixed(1)}%`, 'trending'],
      ]
    : [];
  return (
    <>
      <header className={a.head}>
        <h1>{t('ag.overview')}</h1>
        <Button onClick={() => navigate('/agent/new')}>
          <Icon name="plus" size={16} /> {t('ag.new')}
        </Button>
      </header>
      <div className={a.kpis}>
        {s
          ? kpis.map(([label, value, icon], i) => (
              <div key={label} className={a.kpi} style={{ animationDelay: `${i * 60}ms` }}>
                <Icon name={icon} size={18} />
                <span>{label}</span>
                <b className="num">{value}</b>
              </div>
            ))
          : Array.from({ length: 4 }, (_, i) => <Skeleton key={i} h={96} r={14} />)}
      </div>
      <div className={a.cols}>
        <section className={a.panel} aria-labelledby="h-chart">
          <h2 id="h-chart">{t('ag.chart')}</h2>
          {s ? <Chart daily={s.daily} /> : <Skeleton h={200} r={12} />}
        </section>
        <section className={a.panel} aria-labelledby="h-top">
          <h2 id="h-top">{t('ag.top')}</h2>
          {s ? (
            <ol className={a.top}>
              {s.top.map((x) => (
                <li key={x.id}>
                  <Link to={`/l/${x.id}`}>{l(x.title)}</Link>
                  <span className="num">
                    <Icon name="eye" size={14} /> {amount(x.views, lang)}
                  </span>
                  <span className="num">
                    <Icon name="calendar" size={14} /> {x.leads}
                  </span>
                </li>
              ))}
            </ol>
          ) : (
            <Skeleton h={200} r={12} />
          )}
        </section>
      </div>
    </>
  );
}

/** 30 days of views (bars) and viewing requests (dots). */
function Chart({ daily }: { daily: AgentStats['daily'] }) {
  const { t, lang } = useI18n();
  const maxV = Math.max(...daily.map((d) => d.views));
  const maxL = Math.max(1, ...daily.map((d) => d.leads));
  const W = 600;
  const H = 180;
  const bw = W / daily.length;
  const line = daily.map((d, i) => `${i * bw + bw / 2},${H - (d.leads / maxL) * (H - 20) - 6}`).join(' ');
  const total = daily.reduce((s, d) => s + d.views, 0);
  return (
    <figure className={a.chart}>
      <svg viewBox={`0 0 ${W} ${H}`} preserveAspectRatio="none" role="img" aria-label={`${t('ag.kpi.views')}: ${amount(total, lang)}`}>
        {daily.map((d, i) => (
          <rect key={d.date} x={i * bw + 2} width={bw - 4} y={H - (d.views / maxV) * (H - 10)} height={(d.views / maxV) * (H - 10)} rx="2" className={a.bar} style={{ animationDelay: `${i * 12}ms` }}>
            <title>{`${fmtDate(d.date, lang, { day: 'numeric', month: 'short' })}: ${d.views} / ${d.leads}`}</title>
          </rect>
        ))}
        <polyline points={line} fill="none" stroke="var(--brass)" strokeWidth="2.5" vectorEffect="non-scaling-stroke" strokeLinejoin="round" />
      </svg>
      <figcaption>
        <span>
          <i className={a.legendBar} /> {t('ag.kpi.views')}
        </span>
        <span>
          <i className={a.legendLine} /> {t('ag.leads')}
        </span>
      </figcaption>
    </figure>
  );
}

type AgentListing = ListingSummary & { views: number; leads: number; adLicense: string };

function Listings() {
  const { t, l, lang } = useI18n();
  const { query } = useLocation();
  const page = Number(query.get('page')) || 1;
  const q = useQuery(`agent:listings:${page}`, () => api.agent.listings(page));
  const [editing, setEditing] = useState<AgentListing | null>(null);

  const update = async (x: AgentListing, body: Parameters<typeof api.agent.update>[1]) => {
    try {
      await api.agent.update(x.id, body);
      toast(t('ag.updated'));
      invalidate('agent:');
      invalidate(`listing:${x.id}`);
      invalidate('listings:');
      invalidate('pins:');
    } catch {
      toast(t('error.generic'), { tone: 'err' });
    }
  };

  return (
    <>
      <header className={a.head}>
        <h1>{t('ag.listings')}</h1>
        <Button onClick={() => navigate('/agent/new')}>
          <Icon name="plus" size={16} /> {t('ag.new')}
        </Button>
      </header>
      {q.status === 'error' ? (
        <ErrorState error={q.error} onRetry={q.refetch} />
      ) : (
        <div className={a.tableWrap}>
          <table className={a.table}>
            <thead>
              <tr>
                <th scope="col">{t('ag.col.listing')}</th>
                <th scope="col">{t('ag.col.price')}</th>
                <th scope="col">{t('ag.col.views')}</th>
                <th scope="col">{t('ag.col.leads')}</th>
                <th scope="col">{t('ag.col.status')}</th>
                <th scope="col">
                  <span className="sr-only">{t('ag.actions')}</span>
                </th>
              </tr>
            </thead>
            <tbody>
              {q.data
                ? q.data.items.map((x) => (
                    <tr key={x.id} data-closed={x.status !== 'active' || undefined}>
                      <td>
                        <div className={a.cell}>
                          <PropertyArt type={x.type} palette={x.palette} seed={x.id} className={a.thumb} />
                          <span>
                            <Link to={`/l/${x.id}`}>{l(x.title)}</Link>
                            <small className="num ltr">{x.ref}</small>
                          </span>
                        </div>
                      </td>
                      <td className="num">
                        <button className={a.priceBtn} onClick={() => setEditing(x)} aria-label={`${t('ag.priceEdit')}: ${l(x.title)}`}>
                          {sar(x.price, lang)} <Icon name="edit" size={14} />
                        </button>
                      </td>
                      <td className="num">{amount(x.views, lang)}</td>
                      <td className="num">{x.leads}</td>
                      <td>
                        <Badge tone={x.status === 'active' ? 'green' : 'neutral'}>{x.status === 'active' ? t('ag.status.active') : t(`status.${x.status}`)}</Badge>
                      </td>
                      <td>
                        {x.status === 'active' ? (
                          <Button size="sm" variant="quiet" onClick={() => update(x, { status: x.purpose === 'sale' ? 'sold' : 'rented' })}>
                            {x.purpose === 'sale' ? t('ag.markSold') : t('ag.markRented')}
                          </Button>
                        ) : (
                          <Button size="sm" variant="quiet" onClick={() => update(x, { status: 'active' })}>
                            {t('ag.reactivate')}
                          </Button>
                        )}
                      </td>
                    </tr>
                  ))
                : Array.from({ length: 5 }, (_, i) => (
                    <tr key={i}>
                      <td colSpan={6}>
                        <Skeleton h={44} r={10} />
                      </td>
                    </tr>
                  ))}
            </tbody>
          </table>
        </div>
      )}
      {q.data && <Pagination page={q.data.page} pages={q.data.pages} onPage={(n) => setQuery({ page: n > 1 ? n : null })} />}
      <PriceDialog x={editing} onClose={() => setEditing(null)} onSave={(x, price) => update(x, { price })} />
    </>
  );
}

function PriceDialog({ x, onClose, onSave }: { x: AgentListing | null; onClose: () => void; onSave: (x: AgentListing, price: number) => Promise<void> }) {
  const { t, l, lang } = useI18n();
  const [value, setValue] = useState('');
  const [busy, setBusy] = useState(false);
  const [prev, setPrev] = useState<string | null>(null);
  if (x && prev !== x.id) {
    setPrev(x.id);
    setValue(String(x.price));
  }
  const n = Number(value);
  const change = x && n > 0 ? Math.round((n / x.price - 1) * 100) : 0;
  return (
    <Dialog open={!!x} onClose={onClose} title={t('ag.priceEdit')}>
      {x && (
        <form
          className={a.form}
          onSubmit={async (e) => {
            e.preventDefault();
            if (!(n > 0)) return;
            setBusy(true);
            await onSave(x, n);
            setBusy(false);
            onClose();
          }}
        >
          <p>{l(x.title)}</p>
          <label className={a.priceInput}>
            <input type="number" inputMode="numeric" min={1} value={value} onChange={(e) => setValue(e.target.value)} autoFocus aria-label={t('ag.col.price')} />
            <span>{t('common.sar')}</span>
          </label>
          {change !== 0 && (
            <p className={change < 0 ? a.down : a.up}>
              {change < 0 ? '↓' : '↑'} <span className="num">{Math.abs(change)}%</span> · {sar(x.price, lang)} → {sar(n, lang)}
            </p>
          )}
          <Button type="submit" loading={busy} block disabled={!(n > 0) || n === x.price}>
            {t('common.save')}
          </Button>
        </form>
      )}
    </Dialog>
  );
}

const LEAD_TABS = ['open', 'confirmed', 'all'] as const;

function Leads() {
  const { t } = useI18n();
  const { query } = useLocation();
  const tab = (LEAD_TABS as readonly string[]).includes(query.get('tab') ?? '') ? (query.get('tab') as (typeof LEAD_TABS)[number]) : 'open';
  const q = useQuery(`agent:leads:${tab}`, () => api.agent.leads(tab === 'all' ? undefined : tab), { refetchMs: 10_000 });
  const [proposing, setProposing] = useState<Viewing | null>(null);
  return (
    <>
      <header className={a.head}>
        <h1>{t('ag.leads')}</h1>
      </header>
      <div className={a.tabs} role="tablist">
        {LEAD_TABS.map((x) => (
          <button key={x} role="tab" aria-selected={tab === x} onClick={() => setQuery({ tab: x === 'open' ? null : x })}>
            {t(`ag.leads.${x}`)}
          </button>
        ))}
      </div>
      {q.status === 'error' ? (
        <ErrorState error={q.error} onRetry={q.refetch} />
      ) : !q.data ? (
        <div className={a.leads}>
          {Array.from({ length: 3 }, (_, i) => (
            <Skeleton key={i} h={110} r={14} />
          ))}
        </div>
      ) : !q.data.length ? (
        <EmptyState art={<Icon name="calendar" size={40} />} title={t('ag.leads.empty')} />
      ) : (
        <ul className={a.leads}>
          {q.data.map((v) => (
            <Lead key={v.id} v={v} onPropose={() => setProposing(v)} />
          ))}
        </ul>
      )}
      <ProposeDialog v={proposing} onClose={() => setProposing(null)} />
    </>
  );
}

const TONE: Record<Viewing['status'], 'neutral' | 'accent' | 'green' | 'warn' | 'danger'> = { requested: 'warn', proposed: 'accent', confirmed: 'green', declined: 'danger', cancelled: 'neutral', done: 'neutral' };

async function leadAction(v: Viewing, action: 'confirm' | 'propose' | 'decline' | 'done', t: (k: string) => string, body?: { date: string; slot: string }) {
  try {
    await api.agent.lead(v.id, action, body);
    toast(t('ag.leadUpdated'));
    invalidate('agent:');
    invalidate(`slots:${v.listing.id}`);
  } catch {
    toast(t('error.generic'), { tone: 'err' });
  }
}

function Lead({ v, onPropose }: { v: Viewing; onPropose: () => void }) {
  const { t, l, lang } = useI18n();
  const [busy, setBusy] = useState<string | null>(null);
  const run = async (action: 'confirm' | 'decline' | 'done') => {
    setBusy(action);
    await leadAction(v, action, t);
    setBusy(null);
  };
  return (
    <li className={a.lead}>
      <PropertyArt type={v.listing.type} palette={v.listing.palette} seed={v.listing.id} className={a.leadArt} />
      <div className={a.leadBody}>
        <div className={a.leadTop}>
          <Badge tone={TONE[v.status]}>{v.status === 'requested' || v.status === 'proposed' ? t(`ag.st.${v.status}`) : t(`v.status.${v.status}`)}</Badge>
          <b>{v.seeker.name}</b>
          <span className="num ltr">{v.seeker.phone}</span>
        </div>
        <Link to={`/l/${v.listing.id}`}>{l(v.listing.title)}</Link>
        <p className={a.leadWhen}>
          <Icon name="calendar" size={15} /> {fmtDate(v.date + 'T12:00:00', lang, { weekday: 'long', day: 'numeric', month: 'short' })} · <span className="num">{slotLabel(v.slot, lang)}</span>
          {v.proposed && (
            <span className={a.proposed}>
              → {fmtDate(v.proposed.date + 'T12:00:00', lang, { weekday: 'short', day: 'numeric', month: 'short' })} <span className="num">{slotLabel(v.proposed.slot, lang)}</span>
            </span>
          )}
        </p>
        {v.note && <p className={a.note}>“{v.note}”</p>}
      </div>
      <div className={a.leadActions}>
        {v.status === 'requested' && (
          <>
            <Button size="sm" loading={busy === 'confirm'} onClick={() => run('confirm')}>
              <Icon name="check" size={16} /> {t('ag.confirm')}
            </Button>
            <Button size="sm" variant="outline" onClick={onPropose}>
              {t('ag.propose')}
            </Button>
          </>
        )}
        {(v.status === 'requested' || v.status === 'proposed') && (
          <Button size="sm" variant="quiet" loading={busy === 'decline'} onClick={() => run('decline')}>
            {t('ag.decline')}
          </Button>
        )}
        {v.status === 'confirmed' && (
          <Button size="sm" variant="outline" loading={busy === 'done'} onClick={() => run('done')}>
            {t('ag.done')}
          </Button>
        )}
      </div>
    </li>
  );
}

function ProposeDialog({ v, onClose }: { v: Viewing | null; onClose: () => void }) {
  const { t } = useI18n();
  const days = useMemo(() => nextDays(10), []);
  const [date, setDate] = useState(days[1]);
  const [slot, setSlot] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  return (
    <Dialog open={!!v} onClose={onClose} title={t('ag.propose')}>
      {v && (
        <form
          className={a.form}
          onSubmit={async (e) => {
            e.preventDefault();
            if (!slot) return;
            setBusy(true);
            await leadAction(v, 'propose', t, { date, slot });
            setBusy(false);
            setSlot(null);
            onClose();
          }}
        >
          <DayPicker days={days} value={date} onChange={(d) => (setDate(d), setSlot(null))} />
          <SlotPicker listingId={v.listing.id} date={date} value={slot} onChange={setSlot} />
          <Button type="submit" loading={busy} disabled={!slot} block>
            {t('ag.sendProposal')}
          </Button>
        </form>
      )}
    </Dialog>
  );
}
