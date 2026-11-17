import { amount, sar } from '@pf/core/format';
import type { ApiError } from '@pf/core/http';
import { useI18n } from '@pf/core/react/i18n';
import { invalidate, useQuery, type QueryResult } from '@pf/core/react/query';
import { Link, navigate, setQuery, usePageMeta, useLocation } from '@pf/core/react/router';
import { toast } from '@pf/core/react/toast';
import { useMemo, useState } from 'react';
import { nightsOf, parse, today } from '../../api/stay';
import { api } from '../../api/services';
import type { Booking, HostStats, HostUnit } from '../../api/types';
import { Icon, type IconName } from '../../components/Icon';
import { addMonths, monthEnd, monthStart, RangeCalendar } from '../../components/RangeCalendar';
import { DatesLabel } from '../../components/TripBar';
import { Badge, Button, EmptyState, ErrorState, Pagination, Skeleton } from '../../components/ui';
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
  usePageMeta(`${t(`host.${section}`)} — ${t('host.title')}`, t('app.name'));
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
  const max = s ? Math.max(1, ...s.monthly.map((m) => m.revenue)) : 1;
  return (
    <>
      <header className={h.head}>
        <h1>{t('host.hello', { name: session.user?.name.split(' ')[0] ?? '' })}</h1>
      </header>
      <div className={h.kpis}>
        {s ? (
          <>
            <Kpi icon="cash" label={t('host.kpi.revenue')} value={sar(s.revenueMonth, lang)} note={delta !== null ? `${delta >= 0 ? '↑' : '↓'} ${Math.abs(delta)}% ${t('host.vsPrev')}` : undefined} tone={delta !== null && delta < 0 ? 'down' : 'up'} />
            <Kpi icon="calendar" label={t('host.kpi.occupancy')} value={`${Math.round(s.occupancy * 100)}%`} note={t('host.nightsBooked', { n: s.nightsBooked })} />
            <Kpi icon="bell" label={t('host.kpi.pending')} value={String(s.pending)} note={s.pending ? t('host.answerSoon') : t('host.allClear')} tone={s.pending ? 'warn' : undefined} />
            <Kpi icon="star" label={t('host.kpi.rating')} value={s.rating.toFixed(2)} />
          </>
        ) : (
          Array.from({ length: 4 }, (_, i) => <Skeleton key={i} h={110} r={18} />)
        )}
      </div>

      {!!pending.data?.items.length && (
        <section className={h.panel} aria-labelledby="h-req">
          <h2 id="h-req">
            <Icon name="bell" size={18} /> {t('host.requests')}
          </h2>
          <ul className={h.list}>
            {pending.data.items.map((b) => (
              <BookingRow key={b.id} b={b} />
            ))}
          </ul>
        </section>
      )}

      <div className={h.cols}>
        <section className={h.panel} aria-labelledby="h-rev">
          <h2 id="h-rev">{t('host.revenue6')}</h2>
          {s ? (
            <ol className={h.bars}>
              {s.monthly.map((m, i) => (
                <li key={m.month} style={{ ['--h' as string]: `${(m.revenue / max) * 100}%`, animationDelay: `${i * 70}ms` }} data-now={i === s.monthly.length - 1 || undefined}>
                  <span className="num">{m.revenue >= 1000 ? `${Math.round(m.revenue / 1000)}k` : m.revenue}</span>
                  <i />
                  <small>{parse(m.month + '-15').toLocaleDateString(lang === 'ar' ? 'ar-SA-u-ca-gregory-nu-latn' : 'en-GB', { month: 'short' })}</small>
                </li>
              ))}
            </ol>
          ) : (
            <Skeleton h={200} r={12} />
          )}
        </section>
        <section className={h.panel} aria-labelledby="h-up">
          <h2 id="h-up">{t('host.upcoming')}</h2>
          {s ? (
            s.upcoming.length ? (
              <ul className={h.upcoming}>
                {s.upcoming.map((b) => (
                  <li key={b.id}>
                    <span className={h.dateBox}>
                      <b className="num">{parse(b.checkIn).getDate()}</b>
                      <small>{parse(b.checkIn).toLocaleDateString(lang === 'ar' ? 'ar-SA-u-ca-gregory-nu-latn' : 'en-GB', { month: 'short' })}</small>
                    </span>
                    <span>
                      <b>{b.guest.name}</b>
                      <small>
                        {l(b.unit.title)} · {t('trip.nights', { n: b.quote.nights.length })}
                      </small>
                    </span>
                    <span className="num">{amount(b.quote.total, lang)}</span>
                  </li>
                ))}
              </ul>
            ) : (
              <p className={h.muted}>{t('host.noUpcoming')}</p>
            )
          ) : (
            <Skeleton h={200} r={12} />
          )}
        </section>
      </div>
    </>
  );
}

function Kpi({ icon, label, value, note, tone }: { icon: IconName; label: string; value: string; note?: string; tone?: 'up' | 'down' | 'warn' }) {
  return (
    <div className={h.kpi}>
      <Icon name={icon} size={18} />
      <span>{label}</span>
      <b className="num">{value}</b>
      {note && (
        <small data-tone={tone} className="num">
          {note}
        </small>
      )}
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
  return (
    <li className={h.booking}>
      <UnitArt category={b.unit.category} palette={b.unit.palette} seed={b.unit.id} className={h.bookingArt} />
      <div className={h.bookingBody}>
        <div className={h.bookingTop}>
          <Badge tone={STATUS_TONE[b.status]}>{b.status === 'pending' ? t('host.st.pending') : t(`status.${b.status}`)}</Badge>
          <b>{b.guest.name}</b>
          <span className="num ltr">{b.code}</span>
        </div>
        <p>
          {l(b.unit.title)} · <DatesLabel checkIn={b.checkIn} checkOut={b.checkOut} /> · <span className="num">{t('card.guests', { n: b.guests })}</span>
        </p>
        {b.note && <p className={h.note}>“{b.note}”</p>}
      </div>
      <div className={h.bookingSide}>
        <b className="num">{sar(b.quote.total, lang)}</b>
        {b.status === 'pending' && (
          <div>
            <Button size="sm" loading={busy === 'accept'} onClick={() => act('accept')}>
              <Icon name="check" size={15} /> {t('host.accept')}
            </Button>
            <Button size="sm" variant="quiet" loading={busy === 'decline'} onClick={() => act('decline')}>
              {t('host.decline')}
            </Button>
          </div>
        )}
      </div>
    </li>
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
        {!units.data && <Skeleton h={56} r={14} />}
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
          <RangeCalendar checkIn={range[0]} checkOut={range[1]} onChange={(a, b) => setRange([a, b])} days={days} month={month} onMonth={setMonth} free label={t('host.calendar')} />
        </section>
        <aside className={h.panel} aria-live="polite">
          {dates.length ? (
            <div className={h.editor}>
              <h2>{t('host.cal.selected', { n: dates.length })}</h2>
              <p className={h.muted}>
                <DatesLabel checkIn={range[0]} checkOut={range[1] ?? null} />
              </p>
              {anyBooked && <p className={h.warn}>{t('host.cal.hasBooked')}</p>}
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

const BOOK_TABS = ['pending', 'upcoming', 'completed', 'all'] as const;

function Bookings() {
  const { t } = useI18n();
  const { query } = useLocation();
  const tab = (BOOK_TABS as readonly string[]).includes(query.get('tab') ?? '') ? (query.get('tab') as (typeof BOOK_TABS)[number]) : 'pending';
  const page = Number(query.get('page')) || 1;
  const q = useQuery(`host:bookings:${tab}:${page}`, () => api.host.bookings(tab === 'all' ? undefined : tab, page), { refetchMs: 15_000 });
  return (
    <>
      <header className={h.head}>
        <h1>{t('host.bookings')}</h1>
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
            <Skeleton key={i} h={96} r={16} />
          ))}
        </div>
      ) : !q.data.items.length ? (
        <EmptyState art={<Icon name="list" size={40} />} title={t(`host.empty.${tab}`)} />
      ) : (
        <ul className={h.list}>
          {q.data.items.map((b) => (
            <BookingRow key={b.id} b={b} />
          ))}
        </ul>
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
        <div className={h.unitGrid}>{q.data ? q.data.map((u) => <UnitEditor key={u.id} u={u} />) : Array.from({ length: 2 }, (_, i) => <Skeleton key={i} h={320} r={18} />)}</div>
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
    <article className={h.unitCard}>
      <UnitArt category={u.category} palette={u.palette} seed={u.id} className={h.unitArt} />
      <div className={h.unitBody}>
        <div className={h.unitTitle}>
          <Link to={`/stay/${u.slug}`}>{l(u.title)}</Link>
          <small>
            {l(u.area)}، {l(u.cityName)}
          </small>
        </div>
        <div className={h.occ}>
          <span>{t('host.occ30')}</span>
          <b className="num">{Math.round(u.occupancy30 * 100)}%</b>
          <i style={{ ['--w' as string]: `${u.occupancy30 * 100}%` }} />
        </div>
        <div className={h.priceGrid}>
          <PriceInput label={t('host.weekday')} value={weekday} onChange={setWeekday} error={err('weekday')} />
          <PriceInput label={t('host.weekend')} value={weekend} onChange={setWeekend} error={err('weekend')} />
          <PriceInput label={t('price.cleaning')} value={cleaning} onChange={setCleaning} error={err('cleaningFee')} />
        </div>
        <label className={h.switch}>
          <input type="checkbox" role="switch" checked={instant} onChange={(e) => setInstant(e.target.checked)} />
          <span>
            <b>{t('card.instant')}</b>
            <small>{instant ? t('host.instantOn') : t('host.instantOff')}</small>
          </span>
        </label>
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
      </div>
    </article>
  );
}

function PriceInput({ label, value, onChange, error }: { label: string; value: string; onChange: (v: string) => void; error?: string }) {
  const { t } = useI18n();
  return (
    <label className={h.priceField} data-error={!!error || undefined}>
      <span>{label}</span>
      <span>
        <input type="number" inputMode="numeric" min={0} value={value} onChange={(e) => onChange(e.target.value)} aria-invalid={!!error || undefined} />
        <small>{t('common.sar')}</small>
      </span>
      {error && <em role="alert">{error}</em>}
    </label>
  );
}
