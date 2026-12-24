import { amount, sar } from '@pf/core/format';
import type { ApiError } from '@pf/core/http';
import { useI18n } from '@pf/core/react/i18n';
import { invalidate, useQuery, type QueryResult } from '@pf/core/react/query';
import { Link, navigate, setQuery, usePageMeta, useLocation } from '@pf/core/react/router';
import { toast } from '@pf/core/react/toast';
import { useMemo, useState } from 'react';
import { addDays, nightsOf, parse, today } from '../../api/stay';
import { api } from '../../api/services';
import type { Booking, HostStats, HostUnit } from '../../api/types';
import { Icon, type IconName } from '../../components/Icon';
import { addMonths, monthEnd, monthStart, RangeCalendar } from '../../components/RangeCalendar';
import { DatesLabel, shortDate } from '../../components/TripBar';
import { NightStrip } from '../../components/NightStrip';
import { bookingText } from '../../components/bookingText';
import { Badge, Button, Dialog, EmptyState, ErrorState, Pagination, Skeleton } from '../../components/ui';
import { UnitArt } from '../../components/UnitArt';
import { session } from '../../state/session';
import { STATUS_TONE, useRequireUser } from '../Trips';
import h from './host.module.css';

type Section = 'overview' | 'calendar' | 'bookings' | 'units';
const NAV: [Section, IconName][] = [
  ['overview', 'chart'],
  ['calendar', 'calendar'],
  ['bookings', 'list'],
  ['units', 'home'],
];

export default function Host({ params }: { params: { section?: string } }) {
  const { t } = useI18n();
  const user = useRequireUser('/host');
  const section = (NAV.some(([s]) => s === params.section) ? params.section : 'overview') as Section;
  usePageMeta(`${t(`host.${section}`)} · ${t('host.title')}`, t('app.name'));
  const isHost = user?.role === 'host';
  const stats = useQuery(isHost ? 'host:stats' : null, api.host.stats, { refetchMs: 15_000 });

  if (!user) return null;
  if (!isHost)
    return (
      <div className="container" style={{ paddingBlock: 48 }}>
        <EmptyState
          art={<Icon name="key" size={44} />}
          title={t('host.forbidden.title')}
          body={t('host.forbidden.body')}
          action={
            <Button
              onClick={async () => {
                await session.logout();
                navigate('/login?as=host&next=/host');
              }}
            >
              {t('host.switch')}
            </Button>
          }
        />
      </div>
    );

  return (
    <div className={h.layout}>
      <nav className={h.side} aria-label={t('host.title')}>
        <p className={h.sideTitle}>{t('host.title')}</p>
        {NAV.map(([s, icon]) => (
          <Link key={s} to={s === 'overview' ? '/host' : `/host/${s}`} aria-current={section === s ? 'page' : undefined}>
            <Icon name={icon} size={18} />
            <span>{t(`host.${s}`)}</span>
            {s === 'bookings' && !!stats.data?.pending && <b className="num">{stats.data.pending}</b>}
          </Link>
        ))}
      </nav>
      <div className={h.main}>
        {section === 'overview' && <Overview stats={stats} />}
        {section === 'calendar' && <HostCalendar />}
        {section === 'bookings' && <Bookings />}
        {section === 'units' && <Units />}
      </div>
    </div>
  );
}

function Overview({ stats }: { stats: QueryResult<HostStats> }) {
  const { t, l, lang } = useI18n();
  const pending = useQuery('host:bookings:pending:1', () => api.host.bookings('pending'));
  if (stats.status === 'error') return <ErrorState error={stats.error} onRetry={stats.refetch} />;
  const s = stats.data;
  const delta = s && s.revenuePrev ? Math.round((s.revenueMonth / s.revenuePrev - 1) * 100) : null;
  return (
    <>
      <header className={h.head}>
        <h1>{t('host.hello', { name: session.user?.name.split(' ')[0] ?? '' })}</h1>
      </header>
      {s && (
        <p className="num">
          {t('host.kpi.revenue')}: <b>{sar(s.revenueMonth, lang)}</b>
          {delta !== null && (
            <>
              {' '}
              (<bdi dir="ltr">{`${delta >= 0 ? '+' : ''}${delta}%`}</bdi> {t('host.vsPrev')})
            </>
          )}، {t('host.kpi.occupancy')}: <b>{Math.round(s.occupancy * 100)}%</b>، {t('host.nightsBooked', { n: s.nightsBooked })}، {t('host.kpi.rating')}: <b>{s.rating ? s.rating.toFixed(2) : t('card.new')}</b>
        </p>
      )}

      {!!pending.data?.items.length && (
        <section aria-labelledby="h-req">
          <h2 id="h-req">{t('host.requests')}</h2>
          <BookingTable items={pending.data.items} />
        </section>
      )}

      <section aria-labelledby="h-up">
        <h2 id="h-up">{t('host.upcoming')}</h2>
        {!s ? (
          <Skeleton h={180} r={0} />
        ) : !s.upcoming.length ? (
          <p className={h.muted}>{t('host.noUpcoming')}</p>
        ) : (
          <div className="table-wrap">
            <table className="table">
              <thead>
                <tr>
                  {['checkIn', 'guest', 'unit', 'nights', 'total'].map((k) => (
                    <th key={k} scope="col">
                      {t(`csv.${k}`)}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {s.upcoming.map((b) => (
                  <tr key={b.id}>
                    <td className="num">{shortDate(b.checkIn, lang)}</td>
                    <th scope="row">{b.guest.name}</th>
                    <td>{l(b.unit.title)}</td>
                    <td className="num">{b.quote.nights.length}</td>
                    <td className="num">{amount(b.quote.total, lang)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      <section aria-labelledby="h-rev">
        <h2 id="h-rev">{t('host.revenue6')}</h2>
        {s ? (
          <div className="table-wrap">
            <table className="table">
              <tbody>
                {s.monthly.map((m) => (
                  <tr key={m.month}>
                    <th scope="row">{parse(m.month + '-15').toLocaleDateString(lang === 'ar' ? 'ar-SA-u-ca-gregory-nu-latn' : 'en-GB', { month: 'long' })}</th>
                    <td className="num">{sar(m.revenue, lang)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : (
          <Skeleton h={260} r={0} />
        )}
      </section>
    </>
  );
}

function BookingTable({ items }: { items: Booking[] }) {
  const { t } = useI18n();
  return (
    <div className="table-wrap">
      <table className="table">
        <thead>
          <tr>
            {['status', 'guest', 'unit', 'total'].map((k) => (
              <th key={k} scope="col">
                {t(`csv.${k}`)}
              </th>
            ))}
            <td />
          </tr>
        </thead>
        <tbody>
          {items.map((b) => (
            <BookingRow key={b.id} b={b} />
          ))}
        </tbody>
      </table>
    </div>
  );
}

function BookingRow({ b }: { b: Booking }) {
  const { t, l, lang } = useI18n();
  const [busy, setBusy] = useState<string | null>(null);
  const act = async (a: 'accept' | 'decline') => {
    setBusy(a);
    try {
      await api.host.act(b.id, a);
      toast(a === 'accept' ? t('host.accepted') : t('host.declined'), { tone: a === 'accept' ? undefined : 'info' });
      invalidate('host:');
    } catch (e) {
      toast((e as ApiError).code === 'INVALID_TRANSITION' ? t('host.already') : t('error.generic'), { tone: 'err' });
    } finally {
      setBusy(null);
    }
  };
  const [confirmDecline, setConfirmDecline] = useState(false);
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(bookingText(b, t, l, lang));
      toast(t('share.copied'));
    } catch {
      toast(t('share.failed'), { tone: 'err' });
    }
  };
  const remove = async () => {
    setBusy('remove');
    try {
      const gone = await api.host.removeExternal(b.id);
      invalidate('');
      toast(t('ext.deleted'), {
        tone: 'info',
        action: {
          label: t('ext.undo'),
          run: () =>
            void api.host
              .restoreExternal(gone)
              .then(() => invalidate(''))
              .catch(() => toast(t('error.generic'), { tone: 'err' })),
        },
      });
    } catch {
      toast(t('error.generic'), { tone: 'err' });
    } finally {
      setBusy(null);
    }
  };
  // requests expire 24 hours after they are sent
  const hoursLeft = Math.max(1, Math.ceil(24 - (Date.now() - Date.parse(b.createdAt)) / 36e5));
  return (
    <tr>
      <td>
          <Badge tone={STATUS_TONE[b.status]}>{b.status === 'pending' ? t('host.st.pending') : t(`status.${b.status}`)}</Badge>
      </td>
      <td className={h.cell}>
        <b>{b.guest.name}</b>
        <span className="num ltr">{b.code}</span>
        {b.external && <Badge>{t('ext.title')}</Badge>}
      </td>
      <td className={h.cell}>
        <span>{l(b.unit.title)}</span>
        <span>
          <DatesLabel checkIn={b.checkIn} checkOut={b.checkOut} />
        </span>
        {b.guests > 0 && <span className="num">{t('card.guests', { n: b.guests })}</span>}
        {b.guest.phone && (
          <a className="guest-phone num ltr" href={`https://wa.me/${b.guest.phone.replace(/\D/g, '')}`} target="_blank" rel="noreferrer">
            {b.guest.phone.replace('+966', '0')}
          </a>
        )}
        {b.external && !!b.paid && (
          <p className="num">
            {t('ext.paid')}: {sar(b.paid, lang)}
          </p>
        )}
        {b.status === 'pending' && <p className={h.warn}>{t('host.expiresIn', { n: hoursLeft })}</p>}
        {b.note && <p className={h.note}>“{b.note}”</p>}
      </td>
      <td className="num">
        <b>{sar(b.quote.total, lang)}</b>
      </td>
      <td>
        {b.status === 'pending' && (
          <div>
            <Button size="sm" loading={busy === 'accept'} onClick={() => act('accept')}>
              <Icon name="check" size={15} /> {t('host.accept')}
            </Button>
            <Button size="sm" variant="quiet" loading={busy === 'decline'} onClick={() => setConfirmDecline(true)}>
              {t('host.decline')}
            </Button>
          </div>
        )}
        <div className="row-tools">
          <Button size="sm" variant="quiet" onClick={copy}>
            {t('share.copy')}
          </Button>
          {b.external && (
            <Button size="sm" variant="quiet" loading={busy === 'remove'} onClick={remove}>
              {t('ext.delete')}
            </Button>
          )}
        </div>
      {confirmDecline && (
        <Dialog open onClose={() => setConfirmDecline(false)} title={t('host.declineTitle')}>
          <p>{t('host.declineBody', { name: b.guest.name })}</p>
          <div className="dialog-actions">
            <Button variant="danger" onClick={() => (setConfirmDecline(false), act('decline'))}>
              {t('host.decline')}
            </Button>
            <Button variant="quiet" onClick={() => setConfirmDecline(false)}>
              {t('common.cancel')}
            </Button>
          </div>
        </Dialog>
      )}
      </td>
    </tr>
  );
}

function HostCalendar() {
  const { t, l, lang } = useI18n();
  const units = useQuery('host:units', api.host.units);
  const { query } = useLocation();
  const unitId = query.get('unit') ?? units.data?.[0]?.id ?? null;
  const [month, setMonth] = useState(monthStart(today()));
  const [range, setRange] = useState<[string | null, string | null]>([null, null]);
  const [price, setPrice] = useState('');
  const [busy, setBusy] = useState<string | null>(null);
  const cal = useQuery(unitId ? `host:cal:${unitId}:${month}` : null, () => api.host.calendar(unitId!, month, monthEnd(addMonths(month, 1))));
  const days = useMemo(() => new Map((cal.data?.days ?? []).map((d) => [d.date, d])), [cal.data]);
  const unit = units.data?.find((u) => u.id === unitId);
  const dates = range[0] ? (range[1] ? nightsOf(range[0], range[1]) : [range[0]]) : [];
  const sel = dates.map((d) => days.get(d)).filter(Boolean);
  const anyBooked = sel.some((d) => d!.reason === 'booked');
  const anyBlocked = sel.some((d) => d!.reason === 'blocked');
  const anyCustom = sel.some((d) => d!.custom);
  const [external, setExternal] = useState(false);

  const edit = async (action: 'block' | 'unblock' | 'price' | 'reset') => {
    if (!unitId || !dates.length) return;
    setBusy(action);
    try {
      await api.host.editCalendar(unitId, { dates, action, price: action === 'price' ? Number(price) : undefined });
      toast(t(`host.cal.done.${action}`, { n: dates.length }));
      invalidate('host:cal');
      invalidate('cal:');
      invalidate('host:stats');
      setRange([null, null]);
      setPrice('');
    } catch (e) {
      const ae = e as ApiError;
      toast(ae.code === 'HAS_BOOKINGS' ? t('host.cal.HAS_BOOKINGS') : ae.details?.price ? t('host.cal.priceRange') : t('error.generic'), { tone: 'err' });
    } finally {
      setBusy(null);
    }
  };

  if (units.status === 'error') return <ErrorState error={units.error} onRetry={units.refetch} />;
  return (
    <>
      <header className={h.head}>
        <h1>{t('host.calendar')}</h1>
      </header>
      <div className={h.unitTabs} role="tablist">
        {(units.data ?? []).map((u) => (
          <button key={u.id} role="tab" aria-selected={u.id === unitId} onClick={() => (setQuery({ unit: u.id }), setRange([null, null]))}>
            <UnitArt category={u.category} palette={u.palette} seed={u.id} />
            <span>{l(u.title)}</span>
          </button>
        ))}
        {!units.data && <Skeleton h={56} r={3} />}
      </div>
      <div className={h.calLayout}>
        <section className={h.panel} aria-busy={cal.status === 'loading' || undefined}>
          {unit && (
            <p className={h.rates}>
              <span>
                {t('host.weekday')}: <b className="num">{amount(unit.weekday, lang)}</b>
              </span>
              <span>
                {t('host.weekend')}: <b className="num">{amount(unit.weekend, lang)}</b>
              </span>
              <span className={h.customKey}>
                <i /> {t('host.cal.customKey')}
              </span>
            </p>
          )}
          {cal.status === 'error' && <ErrorState compact error={cal.error} onRetry={cal.refetch} />}
          <RangeCalendar checkIn={range[0]} checkOut={range[1]} onChange={(a, b) => (setRange([a, b]), setExternal(false))} days={days} month={month} onMonth={setMonth} free label={t('host.calendar')} />
        </section>
        <aside className={h.panel} aria-live="polite">
          {dates.length ? (
            <div className={h.editor}>
              <h2>{t('host.cal.selected', { n: dates.length })}</h2>
              <p className={h.muted}>
                <DatesLabel checkIn={range[0]} checkOut={range[1] ?? null} />
              </p>
              {anyBooked && <p className={h.warn}>{t('host.cal.hasBooked')}</p>}
              {external && unitId && range[0] ? (
                <ExternalForm
                  unitId={unitId}
                  checkIn={range[0]}
                  checkOut={range[1] ?? addDays(range[0], 1)}
                  onDone={() => (setExternal(false), setRange([null, null]))}
                  onCancel={() => setExternal(false)}
                />
              ) : (
                <Button block variant="outline" disabled={anyBooked || anyBlocked} onClick={() => setExternal(true)}>
                  {t('ext.title')}
                </Button>
              )}
              <label className={h.priceField}>
                <span>{t('host.cal.setPrice')}</span>
                <span>
                  <input type="number" inputMode="numeric" min={100} value={price} onChange={(e) => setPrice(e.target.value)} placeholder={unit ? String(unit.weekend) : ''} />
                  <small>{t('common.sar')}</small>
                </span>
              </label>
              <Button block loading={busy === 'price'} disabled={!(Number(price) >= 100)} onClick={() => edit('price')}>
                {t('host.cal.applyPrice')}
              </Button>
              {anyCustom && (
                <Button block variant="quiet" loading={busy === 'reset'} onClick={() => edit('reset')}>
                  {t('host.cal.reset')}
                </Button>
              )}
              <div className={h.editRow}>
                <Button variant="outline" loading={busy === 'block'} disabled={anyBooked} onClick={() => edit('block')}>
                  <Icon name="lock" size={15} /> {t('host.cal.block')}
                </Button>
                {anyBlocked && (
                  <Button variant="outline" loading={busy === 'unblock'} onClick={() => edit('unblock')}>
                    {t('host.cal.unblock')}
                  </Button>
                )}
              </div>
              <button className={h.link} onClick={() => setRange([null, null])}>
                {t('common.cancel')}
              </button>
            </div>
          ) : (
            <div className={h.editorEmpty}>
              <Icon name="calendar" size={28} />
              <p>{t('host.cal.hint')}</p>
            </div>
          )}
          {!!cal.data?.bookings.length && (
            <>
              <h3 className={h.subhead}>{t('host.cal.bookings')}</h3>
              <ul className={h.calBookings}>
                {cal.data.bookings.map((b) => (
                  <li key={b.id}>
                    <Badge tone={STATUS_TONE[b.status]}>{t(`status.${b.status}`)}</Badge>
                    <span>
                      <b>{b.guest}</b>
                      <small>
                        <DatesLabel checkIn={b.checkIn} checkOut={b.checkOut} />
                      </small>
                    </span>
                    <span className="num">{amount(b.total, lang)}</span>
                  </li>
                ))}
              </ul>
            </>
          )}
        </aside>
      </div>
    </>
  );
}

function ExternalForm({ unitId, checkIn, checkOut, onDone, onCancel }: { unitId: string; checkIn: string; checkOut: string; onDone: () => void; onCancel: () => void }) {
  const { t } = useI18n();
  const [f, setF] = useState({ name: '', phone: '', total: '', paid: '' });
  const [errs, setErrs] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState(false);
  const field = (k: keyof typeof f, label: string, numeric?: boolean) => (
    <label className="ext-field">
      <span>{label}</span>
      <input
        value={f[k]}
        inputMode={k === 'phone' ? 'tel' : numeric ? 'numeric' : 'text'}
        dir={k === 'name' ? undefined : 'ltr'}
        aria-invalid={!!errs[k] || undefined}
        onChange={(e) => setF({ ...f, [k]: e.target.value })}
      />
      {errs[k] && <em role="alert">{t(`v.${errs[k]}`)}</em>}
    </label>
  );
  return (
    <form
      className="ext-form"
      noValidate
      onSubmit={async (e) => {
        e.preventDefault();
        setBusy(true);
        setErrs({});
        try {
          const b = await api.host.addExternal({ unitId, checkIn, checkOut, name: f.name, phone: f.phone.trim(), total: Number(f.total), paid: Number(f.paid) || 0 });
          invalidate('');
          toast(t('ext.saved'), {
            action: {
              label: t('ext.undo'),
              run: () =>
                void api.host
                  .removeExternal(b.id)
                  .then(() => invalidate(''))
                  .catch(() => toast(t('error.generic'), { tone: 'err' })),
            },
          });
          onDone();
        } catch (er) {
          const ae = er as ApiError;
          if (ae.details) setErrs(ae.details);
          else toast(ae.code === 'DATES_TAKEN' ? t('unit.DATES_TAKEN') : t('error.generic'), { tone: 'err' });
        } finally {
          setBusy(false);
        }
      }}
    >
      <h3>{t('ext.title')}</h3>
      {field('name', t('ext.name'))}
      {field('phone', t('ext.phone'))}
      {field('total', t('ext.total'), true)}
      {field('paid', t('ext.paid'), true)}
      <Button block type="submit" loading={busy}>
        {t('ext.save')}
      </Button>
      <Button block type="button" variant="quiet" onClick={onCancel}>
        {t('common.cancel')}
      </Button>
    </form>
  );
}

const BOOK_TABS = ['pending', 'upcoming', 'completed', 'cancelled', 'all'] as const;

function Bookings() {
  const { t } = useI18n();
  const { query } = useLocation();
  const tab = (BOOK_TABS as readonly string[]).includes(query.get('tab') ?? '') ? (query.get('tab') as (typeof BOOK_TABS)[number]) : 'pending';
  const page = Number(query.get('page')) || 1;
  const q = useQuery(`host:bookings:${tab}:${page}`, () => api.host.bookings(tab === 'all' ? undefined : tab, page), { refetchMs: 15_000 });
  const { l } = useI18n();
  const [exporting, setExporting] = useState(false);
  const exportCsv = async () => {
    setExporting(true);
    try {
      const status = tab === 'all' ? undefined : tab;
      const first = await api.host.bookings(status, 1);
      const items = [...first.items];
      for (let n = 2; n <= first.pages; n++) items.push(...(await api.host.bookings(status, n)).items);
      const rows = [
        ['code', 'guest', 'phone', 'unit', 'checkIn', 'checkOut', 'nights', 'vat', 'total', 'status'].map((k) => t(`csv.${k}`)),
        ...items.map((b) => [b.code, b.guest.name, b.guest.phone.replace('+966', '0'), l(b.unit.title), b.checkIn, b.checkOut, b.quote.nights.length, b.quote.vat, b.quote.total, t(`status.${b.status}`)]),
      ];
      // a leading = + - @ would be read as a formula by spreadsheet apps
      const cell = (v: string | number) => `"${String(v).replace(/^[=+\-@]/, "'$&").replace(/"/g, '""')}"`;
      const csv = '\uFEFF' + rows.map((r) => r.map(cell).join(',')).join('\r\n');
      const url = URL.createObjectURL(new Blob([csv], { type: 'text/csv;charset=utf-8' }));
      const a = document.createElement('a');
      a.href = url;
      a.download = `nuzul-${tab}-${today()}.csv`;
      a.click();
      setTimeout(() => URL.revokeObjectURL(url), 1000);
    } catch {
      toast(t('error.generic'), { tone: 'err' });
    } finally {
      setExporting(false);
    }
  };
  return (
    <>
      <header className={h.head}>
        <h1>{t('host.bookings')}</h1>
        <Button size="sm" variant="outline" loading={exporting} disabled={!q.data?.items.length} onClick={exportCsv}>
          {t('csv.export')}
        </Button>
      </header>
      <div className={h.tabs} role="tablist">
        {BOOK_TABS.map((x) => (
          <button key={x} role="tab" aria-selected={tab === x} onClick={() => setQuery({ tab: x === 'pending' ? null : x, page: null })}>
            {t(`host.tab.${x}`)}
          </button>
        ))}
      </div>
      {q.status === 'error' ? (
        <ErrorState error={q.error} onRetry={q.refetch} />
      ) : !q.data ? (
        <div className={h.list}>
          {Array.from({ length: 3 }, (_, i) => (
            <Skeleton key={i} h={44} r={0} />
          ))}
        </div>
      ) : !q.data.items.length ? (
        <EmptyState art={<Icon name="list" size={40} />} title={t(`host.empty.${tab}`)} />
      ) : (
        <BookingTable items={q.data.items} />
      )}
      {q.data && <Pagination page={q.data.page} pages={q.data.pages} onPage={(n) => setQuery({ page: n > 1 ? n : null })} />}
    </>
  );
}

function Units() {
  const { t } = useI18n();
  const q = useQuery('host:units', api.host.units);
  return (
    <>
      <header className={h.head}>
        <h1>{t('host.units')}</h1>
      </header>
      {q.status === 'error' ? (
        <ErrorState error={q.error} onRetry={q.refetch} />
      ) : (
        <div className="table-wrap">
          <table className="table">
            <thead>
              <tr>
                {[t('csv.unit'), t('host.occ30'), t('host.weekday'), t('host.weekend'), t('price.cleaning'), t('card.instant')].map((k) => (
                  <th key={k} scope="col">
                    {k}
                  </th>
                ))}
                <td />
              </tr>
            </thead>
            <tbody>{q.data?.map((u) => <UnitEditor key={u.id} u={u} />)}</tbody>
          </table>
          {!q.data && <Skeleton h={132} r={0} />}
        </div>
      )}
    </>
  );
}

function UnitEditor({ u }: { u: HostUnit }) {
  const { t, l, lang } = useI18n();
  const [weekday, setWeekday] = useState(String(u.weekday));
  const [weekend, setWeekend] = useState(String(u.weekend));
  const [cleaning, setCleaning] = useState(String(u.cleaningFee));
  const [instant, setInstant] = useState(u.instantBook);
  const [busy, setBusy] = useState(false);
  const [errs, setErrs] = useState<Record<string, string>>({});
  const dirty = Number(weekday) !== u.weekday || Number(weekend) !== u.weekend || Number(cleaning) !== u.cleaningFee || instant !== u.instantBook;
  const err = (k: string) => (errs[k] ? t(`v.${errs[k]}`) : undefined);
  return (
    <tr>
      <th scope="row" className={h.cell}>
        <Link to={`/stay/${u.slug}`}>{l(u.title)}</Link>
        <small>
          {l(u.area)}، {l(u.cityName)}
        </small>
        <NightStrip weekday={u.weekday} weekend={u.weekend} />
      </th>
      <td className="num">{Math.round(u.occupancy30 * 100)}%</td>
      <td>
        <PriceInput label={t('host.weekday')} value={weekday} onChange={setWeekday} error={err('weekday')} />
      </td>
      <td>
        <PriceInput label={t('host.weekend')} value={weekend} onChange={setWeekend} error={err('weekend')} />
      </td>
      <td>
        <PriceInput label={t('price.cleaning')} value={cleaning} onChange={setCleaning} error={err('cleaningFee')} />
      </td>
      <td>
        <label className={h.switch}>
          <input type="checkbox" role="switch" aria-label={t('card.instant')} checked={instant} onChange={(e) => setInstant(e.target.checked)} />
        </label>
      </td>
      <td>
        <Button
          disabled={!dirty}
          loading={busy}
          onClick={async () => {
            setBusy(true);
            setErrs({});
            try {
              await api.host.updateUnit(u.id, { weekday: Number(weekday), weekend: Number(weekend), cleaningFee: Number(cleaning), instantBook: instant });
              toast(t('host.saved', { price: sar(Number(weekday), lang) }));
              invalidate('host:');
              invalidate(`unit:`);
              invalidate('units:');
            } catch (e) {
              const ae = e as ApiError;
              if (ae.details) setErrs(ae.details);
              else toast(t('error.generic'), { tone: 'err' });
            } finally {
              setBusy(false);
            }
          }}
        >
          {t('common.save')}
        </Button>
      </td>
    </tr>
  );
}

function PriceInput({ label, value, onChange, error }: { label: string; value: string; onChange: (v: string) => void; error?: string }) {
  const { t } = useI18n();
  return (
    <label className={h.priceField} data-error={!!error || undefined}>
      <span className="sr-only">{label}</span>
      <span>
        <input type="number" inputMode="numeric" min={0} value={value} onChange={(e) => onChange(e.target.value)} aria-invalid={!!error || undefined} />
        <small>{t('common.sar')}</small>
      </span>
      {error && <em role="alert">{error}</em>}
    </label>
  );
}
