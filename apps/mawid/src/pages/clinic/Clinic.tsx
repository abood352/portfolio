import type { ApiError } from '@pf/core/http';
import { useI18n } from '@pf/core/react/i18n';
import { invalidate, useQuery } from '@pf/core/react/query';
import { Link, navigate, usePageMeta } from '@pf/core/react/router';
import { toast } from '@pf/core/react/toast';
import { useMemo, useState } from 'react';
import { INSURERS, PRAYER_BREAKS, SLOT_MINUTES, addDays, isDate, today, toMin, weekday } from '../../api/clinic';
import { api } from '../../api/services';
import type { Appointment, AppointmentStatus, Block, ClinicDay, DoctorSummary, ReceptionAction } from '../../api/types';
import { Icon, type IconName } from '../../components/Icon';
import { Monogram } from '../../components/Monogram';
import { StatusBadge } from '../../components/StatusBadge';
import { Button, Dialog, EmptyState, ErrorState, Field, Money, SelectField, Skeleton } from '../../components/ui';
import { ageOf, dateLong, dateMedium, hijriLong, time12, weekdayShort } from '../../lib/fmt';
import { useMedia, useNow } from '../../lib/hooks';
import { useRequireUser } from '../../state/guard';
import { session } from '../../state/session';
import c from './clinic.module.css';

type Section = 'today' | 'schedule' | 'stats';
const NAV: [Section, IconName][] = [
  ['today', 'columns'],
  ['schedule', 'calendar'],
  ['stats', 'chart'],
];

export default function Clinic({ params }: { params: { section?: string } }) {
  const { t } = useI18n();
  const user = useRequireUser('/clinic');
  const section = (NAV.some(([s]) => s === params.section) ? params.section : 'today') as Section;
  usePageMeta(`${t(`clinic.${section}`)} — ${t('clinic.title')}`, t('app.name'));

  if (!user) return null;
  if (user.role !== 'reception')
    return (
      <div className="container" style={{ paddingBlock: 48 }}>
        <EmptyState
          art={<Icon name="columns" size={44} />}
          title={t('clinic.forbidden.title')}
          body={t('clinic.forbidden.body')}
          action={
            <Button
              onClick={async () => {
                await session.logout();
                navigate('/login?as=reception&next=/clinic');
              }}
            >
              {t('clinic.switch')}
            </Button>
          }
        />
      </div>
    );

  return (
    <div className={c.layout}>
      <nav className={c.side} aria-label={t('clinic.title')}>
        <p className={c.sideTitle}>{t('clinic.title')}</p>
        {NAV.map(([s, icon]) => (
          <Link key={s} to={s === 'today' ? '/clinic' : `/clinic/${s}`} aria-current={section === s ? 'page' : undefined}>
            <Icon name={icon} size={18} />
            <span>{t(`clinic.${s}`)}</span>
          </Link>
        ))}
      </nav>
      <div className={c.main}>
        {section === 'today' && <TodayView />}
        {section === 'schedule' && <ScheduleView />}
        {section === 'stats' && <StatsView />}
      </div>
    </div>
  );
}

/* ───────── today ───────── */

const START = 8 * 60;
const END = 22 * 60;
const PPM = 1.6;
const px = (min: number) => (min - START) * PPM;
const STATUS_ORDER: AppointmentStatus[] = ['booked', 'checked_in', 'in_progress', 'completed', 'no_show'];
const ACTIONS: Record<AppointmentStatus, ReceptionAction[]> = { booked: ['check_in', 'no_show'], checked_in: ['start', 'no_show'], in_progress: ['complete'], completed: [], cancelled: [], no_show: [] };
const ACTION_ICON: Record<ReceptionAction, IconName> = { check_in: 'clock-check', start: 'play', complete: 'check', no_show: 'x' };

function TodayView() {
  const { t, lang } = useI18n();
  const [date, setDate] = useState(today());
  const [selId, setSelId] = useState<string | null>(null);
  const wide = useMedia('(min-width: 1000px)');
  const day = useQuery(`clinic:day:${date}`, () => api.clinic.today(date), { refetchMs: 10_000, staleMs: 5_000 });
  const live = useMemo(() => (day.data?.appointments ?? []).filter((a) => a.status !== 'cancelled'), [day.data]);
  const sel = live.find((a) => a.id === selId) ?? null;
  const counts = STATUS_ORDER.map((s) => [s, live.filter((a) => a.status === s).length] as const);

  return (
    <>
      <header className={c.head}>
        <div>
          <h1>{t('clinic.today')}</h1>
          <p className={c.sub}>
            {dateLong(date, lang)} · <span className="num">{hijriLong(date, lang)}</span>
            {day.data && <> · {day.data.clinic.name[lang]}</>}
          </p>
        </div>
        <div className={c.dateNav} role="group" aria-label={t('clinic.date')}>
          <button onClick={() => setDate(addDays(date, -1))} aria-label={t('clinic.prevDay')}>
            <Icon name="chevron-start" size={18} />
          </button>
          <input type="date" value={date} onChange={(e) => isDate(e.target.value) && setDate(e.target.value)} aria-label={t('clinic.date')} />
          <button onClick={() => setDate(addDays(date, 1))} aria-label={t('clinic.nextDay')}>
            <Icon name="chevron-end" size={18} />
          </button>
          <Button variant="outline" size="sm" onClick={() => setDate(today())} disabled={date === today()}>
            {t('day.today')}
          </Button>
        </div>
      </header>

      <ul className={c.legend} aria-label={t('clinic.legend')}>
        {counts.map(([s, n]) => (
          <li key={s} data-status={s}>
            <i aria-hidden="true" /> {t(`status.${s}`)} <b className="num">{n}</b>
          </li>
        ))}
      </ul>

      {day.status === 'error' ? (
        <ErrorState error={day.error} onRetry={day.refetch} />
      ) : !day.data ? (
        <Skeleton h={420} r={20} />
      ) : (
        <div className={wide ? c.split : undefined}>
          {wide ? (
            live.length || day.data.blocks.length ? (
              <Timeline day={day.data} appts={live} selId={selId} onSelect={setSelId} />
            ) : (
              <EmptyState art={<Icon name="calendar" size={44} />} title={t('clinic.empty')} body={t('clinic.emptyBody')} />
            )
          ) : (
            <HourList appts={live} onSelect={setSelId} />
          )}
          <div className={c.rail}>
            {wide && (sel ? <ApptPanel a={sel} onClose={() => setSelId(null)} /> : <p className={c.railHint}>{t('clinic.pickHint')}</p>)}
            <QueueList appts={live} selId={selId} onSelect={setSelId} />
          </div>
        </div>
      )}

      {!wide && (
        <Dialog open={!!sel} onClose={() => setSelId(null)} title={t('clinic.appointment')}>
          {sel && <ApptPanel a={sel} onClose={() => setSelId(null)} bare />}
        </Dialog>
      )}
    </>
  );
}

function Timeline({ day, appts, selId, onSelect }: { day: ClinicDay; appts: Appointment[]; selId: string | null; onSelect: (id: string) => void }) {
  const { t, l, lang } = useI18n();
  const now = useNow(60_000);
  const isToday = day.date === today();
  const d = new Date(now);
  const nowMin = d.getHours() * 60 + d.getMinutes();
  const hours = Array.from({ length: (END - START) / 60 + 1 }, (_, i) => START + i * 60);
  const cols = day.doctors.length;

  return (
    <div className={c.timeline} role="group" aria-label={t('clinic.timeline')}>
      <div className={c.tlScroll}>
        <div className={c.tlGrid} style={{ ['--cols' as string]: cols, ['--h' as string]: `${(END - START) * PPM}px` }}>
          <div className={c.tlHead}>
            <span />
            {day.doctors.map((doc) => (
              <div key={doc.id} className={c.tlDoc}>
                <Monogram name={l(doc.name)} palette={doc.clinic.palette} size={30} />
                <span>
                  <b>{l(doc.name)}</b>
                  <small>{t(`spec.${doc.specialty}`)}</small>
                </span>
              </div>
            ))}
          </div>
          <div className={c.tlBody}>
            <div className={c.hours} aria-hidden="true">
              {hours.map((m) => (
                <span key={m} style={{ insetBlockStart: px(m) }} className="num">
                  {time12(`${String(m / 60).padStart(2, '0')}:00`, lang)}
                </span>
              ))}
            </div>
            <div className={c.cols}>
              {day.doctors.map((doc) => (
                <DoctorColumn key={doc.id} doc={doc} date={day.date} appts={appts.filter((a) => a.doctor.id === doc.id)} blocks={day.blocks.filter((b) => b.doctorId === doc.id)} selId={selId} onSelect={onSelect} />
              ))}
              <div className={c.prayers} aria-hidden="true">
                {PRAYER_BREAKS.map((pb) => (
                  <i key={pb.id} style={{ insetBlockStart: px(toMin(pb.from)), blockSize: (toMin(pb.to) - toMin(pb.from)) * PPM }}>
                    <span>{t(`slots.break.${pb.id}`)}</span>
                  </i>
                ))}
              </div>
              {isToday && nowMin >= START && nowMin <= END && (
                <div className={c.now} style={{ insetBlockStart: px(nowMin) }} role="img" aria-label={t('clinic.now')}>
                  <span className="num">{time12(`${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`, lang)}</span>
                </div>
              )}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

function DoctorColumn({ doc, date, appts, blocks, selId, onSelect }: { doc: DoctorSummary; date: string; appts: Appointment[]; blocks: Block[]; selId: string | null; onSelect: (id: string) => void }) {
  const { t, lang } = useI18n();
  const detail = useQuery(`doctor:${doc.id}`, () => api.directory.doctor(doc.id), { staleMs: 120_000 });
  const hrs = detail.data?.schedule[weekday(date)];
  const off: { from: number; to: number }[] = [];
  if (detail.data) {
    if (!hrs) off.push({ from: START, to: END });
    else {
      if (toMin(hrs[0]) > START) off.push({ from: START, to: toMin(hrs[0]) });
      if (toMin(hrs[1]) < END) off.push({ from: toMin(hrs[1]), to: END });
    }
  }
  return (
    <div className={c.col}>
      {off.map((o) => (
        <i key={o.from} className={c.off} style={{ insetBlockStart: px(o.from), blockSize: (o.to - o.from) * PPM }} aria-hidden="true" />
      ))}
      {blocks.map((b) => (
        <i key={b.id} className={c.blocked} style={{ insetBlockStart: px(toMin(b.from)), blockSize: (toMin(b.to) - toMin(b.from)) * PPM }} title={`${t('clinic.blocked')} ${time12(b.from, lang)}–${time12(b.to, lang)}`}>
          <span>{t('clinic.blocked')}</span>
        </i>
      ))}
      {appts.map((a) => (
        <button
          key={a.id}
          className={c.appt}
          data-status={a.status}
          aria-pressed={selId === a.id}
          style={{ insetBlockStart: px(toMin(a.time)), blockSize: SLOT_MINUTES * PPM - 2 }}
          onClick={() => onSelect(a.id)}
          aria-label={`${time12(a.time, lang)} ${a.patient.name} — ${t(`status.${a.status}`)}`}
        >
          <b className="num">{time12(a.time, lang)}</b>
          <span>{a.patient.name}</span>
          {a.type === 'video' && <Icon name="video" size={12} />}
          {a.queueNumber != null && a.status === 'checked_in' && <em className="num">#{a.queueNumber}</em>}
        </button>
      ))}
    </div>
  );
}

/** Phones: one list grouped by hour instead of the timeline. */
function HourList({ appts, onSelect }: { appts: Appointment[]; onSelect: (id: string) => void }) {
  const { t, l, lang } = useI18n();
  const groups = useMemo(() => {
    const m = new Map<number, Appointment[]>();
    for (const a of [...appts].sort((x, y) => x.time.localeCompare(y.time))) {
      const h = Math.floor(toMin(a.time) / 60);
      m.set(h, [...(m.get(h) ?? []), a]);
    }
    return [...m.entries()];
  }, [appts]);
  if (!groups.length) return <EmptyState art={<Icon name="calendar" size={44} />} title={t('clinic.empty')} body={t('clinic.emptyBody')} />;
  return (
    <div className={c.hourList}>
      {groups.map(([h, list]) => (
        <section key={h} aria-label={time12(`${String(h).padStart(2, '0')}:00`, lang)}>
          <h3 className="num">{time12(`${String(h).padStart(2, '0')}:00`, lang)}</h3>
          <ul>
            {list.map((a) => (
              <li key={a.id}>
                <button onClick={() => onSelect(a.id)} data-status={a.status}>
                  <b className="num">{time12(a.time, lang)}</b>
                  <span>
                    {a.patient.name}
                    <small>{l(a.doctor.name)}</small>
                  </span>
                  <StatusBadge status={a.status} />
                </button>
              </li>
            ))}
          </ul>
        </section>
      ))}
    </div>
  );
}

function QueueList({ appts, selId, onSelect }: { appts: Appointment[]; selId: string | null; onSelect: (id: string) => void }) {
  const { t, l } = useI18n();
  const now = useNow(30_000);
  const list = appts.filter((a) => a.status === 'checked_in').sort((a, b) => (a.queueNumber ?? 0) - (b.queueNumber ?? 0));
  return (
    <section className={c.panel} aria-labelledby="h-queue">
      <h2 id="h-queue">
        <Icon name="users" size={18} /> {t('clinic.queue')} <b className="num">{list.length}</b>
      </h2>
      {list.length ? (
        <ol className={c.queue}>
          {list.map((a) => {
            const wait = a.checkedInAt ? Math.max(0, Math.round((now - Date.parse(a.checkedInAt)) / 60_000)) : 0;
            return (
              <li key={a.id}>
                <button onClick={() => onSelect(a.id)} aria-pressed={selId === a.id}>
                  <span className={`${c.qNo} num`}>{a.queueNumber}</span>
                  <span>
                    <b>{a.patient.name}</b>
                    <small>{l(a.doctor.name)}</small>
                  </span>
                  <small className="num">{wait < 1 ? t('clinic.waitingNow') : t('clinic.waiting', { n: wait })}</small>
                </button>
              </li>
            );
          })}
        </ol>
      ) : (
        <p className={c.sub}>{t('clinic.queueEmpty')}</p>
      )}
    </section>
  );
}

function ApptPanel({ a, onClose, bare }: { a: Appointment; onClose: () => void; bare?: boolean }) {
  const { t, l, lang } = useI18n();
  const [busy, setBusy] = useState<ReceptionAction | null>(null);
  const isToday = a.date === today();
  const actions = ACTIONS[a.status];

  const act = async (action: ReceptionAction) => {
    setBusy(action);
    try {
      await api.clinic.act(a.id, action);
      invalidate('clinic:');
      invalidate('appointment');
      toast(t(`clinic.done.${action}`, { name: a.patient.name }));
    } catch (e) {
      const ae = e as ApiError;
      toast(ae.code === 'INVALID_TRANSITION' ? t('clinic.err.transition') : t('error.generic'), { tone: 'err' });
      invalidate('clinic:');
    } finally {
      setBusy(null);
    }
  };

  const body = (
    <>
      <div className={c.pHead}>
        <div>
          <h2>{a.patient.name}</h2>
          <p className={c.sub}>
            {t(`rel.${a.patient.relation}`)} · <span className="num">{t('plural.age', { n: ageOf(a.patient.birthYear) })}</span> · {t(`gender.${a.patient.gender}`)}
          </p>
        </div>
        <StatusBadge status={a.status} />
      </div>
      <dl className={c.facts}>
        <div>
          <dt>{t('appt.time')}</dt>
          <dd className="num">
            {dateMedium(a.date, lang)} · {time12(a.time, lang)}
          </dd>
        </div>
        <div>
          <dt>{t('book.doctor')}</dt>
          <dd>{l(a.doctor.name)}</dd>
        </div>
        <div>
          <dt>{t('book.type')}</dt>
          <dd>{t(`visit.${a.type}`)}</dd>
        </div>
        <div>
          <dt>{t('book.reason')}</dt>
          <dd>{a.reason || t('book.noReason')}</dd>
        </div>
        <div>
          <dt>{t('book.payment')}</dt>
          <dd>
            {t(`pay.${a.payment.method}`)}
            {a.payment.insurer ? ` — ${l(INSURERS.find((x) => x.id === a.payment.insurer)!.name)}` : ''}
            {a.payment.approval && (
              <small className="num ltr">
                {t('appt.approval')}: {a.payment.approval}
              </small>
            )}
            <Money value={a.payment.total} size="sm" />
          </dd>
        </div>
        <div>
          <dt>{t('clinic.phone')}</dt>
          <dd className="num ltr">{a.contactPhone}</dd>
        </div>
        {a.queueNumber != null && (
          <div>
            <dt>{t('appt.queue.yourNumber')}</dt>
            <dd className="num">{a.queueNumber}</dd>
          </div>
        )}
      </dl>
      {actions.length ? (
        <div className={c.actions}>
          {actions.map((x) => (
            <Button key={x} variant={x === 'no_show' ? 'outline' : 'primary'} loading={busy === x} disabled={(!!busy && busy !== x) || (x === 'check_in' && !isToday)} onClick={() => act(x)}>
              <Icon name={ACTION_ICON[x]} size={16} /> {t(`clinic.action.${x}`)}
            </Button>
          ))}
          {a.status === 'booked' && !isToday && <p className={c.hint}>{t('clinic.notToday')}</p>}
        </div>
      ) : (
        <p className={c.hint}>{t('clinic.noActions')}</p>
      )}
    </>
  );
  if (bare) return <div className={c.panelBare}>{body}</div>;
  return (
    <section className={`${c.panel} ${c.slide}`} aria-label={t('clinic.appointment')}>
      <button className={c.close} onClick={onClose} aria-label={t('common.close')}>
        <Icon name="x" size={18} />
      </button>
      {body}
    </section>
  );
}

/* ───────── schedule ───────── */

function ScheduleView() {
  const { t, l, lang } = useI18n();
  const t0 = today();
  const blocks = useQuery('clinic:blocks', api.clinic.blocks, { refetchMs: 20_000 });
  const day = useQuery(`clinic:day:${t0}`, () => api.clinic.today(t0));
  const doctors = day.data?.doctors ?? [];
  const [doctorId, setDoctorId] = useState('');
  const [date, setDate] = useState(t0);
  const [from, setFrom] = useState('12:00');
  const [to, setTo] = useState('13:00');
  const [busy, setBusy] = useState(false);
  const [conflicts, setConflicts] = useState<number | null>(null);
  const [error, setError] = useState('');
  const docId = doctorId || doctors[0]?.id || '';
  const byId = (id: string) => doctors.find((d) => d.id === id);

  const submit = async () => {
    setError('');
    setConflicts(null);
    if (!docId || !isDate(date) || date < t0 || !from || !to || from >= to) return setError(t('clinic.block.invalid'));
    setBusy(true);
    try {
      const r = await api.clinic.addBlock({ doctorId: docId, date, from, to });
      invalidate('clinic:');
      invalidate('slots:');
      setConflicts(r.conflicts);
      toast(t('clinic.block.added'));
    } catch {
      setError(t('error.generic'));
    } finally {
      setBusy(false);
    }
  };

  const remove = async (b: Block) => {
    try {
      await api.clinic.removeBlock(b.id);
      invalidate('clinic:');
      invalidate('slots:');
      toast(t('clinic.block.removed'), { tone: 'info' });
    } catch {
      toast(t('error.generic'), { tone: 'err' });
    }
  };

  return (
    <>
      <header className={c.head}>
        <div>
          <h1>{t('clinic.schedule')}</h1>
          <p className={c.sub}>{t('clinic.schedule.sub')}</p>
        </div>
      </header>
      <div className={c.cols2}>
        <section className={c.panel} aria-labelledby="h-block">
          <h2 id="h-block">
            <Icon name="clock" size={18} /> {t('clinic.block.title')}
          </h2>
          <form
            className={c.form}
            onSubmit={(e) => {
              e.preventDefault();
              submit();
            }}
            noValidate
          >
            <SelectField label={t('clinic.block.doctor')} value={docId} onChange={(e) => setDoctorId(e.target.value)}>
              {doctors.map((d) => (
                <option key={d.id} value={d.id}>
                  {l(d.name)} — {t(`spec.${d.specialty}`)}
                </option>
              ))}
            </SelectField>
            <Field label={t('clinic.block.date')} type="date" min={t0} value={date} onChange={(e) => setDate(e.target.value)} />
            <div className={c.twoCols}>
              <Field label={t('clinic.block.from')} type="time" step={300} value={from} onChange={(e) => setFrom(e.target.value)} />
              <Field label={t('clinic.block.to')} type="time" step={300} value={to} onChange={(e) => setTo(e.target.value)} />
            </div>
            {error && (
              <p className={c.err} role="alert">
                {error}
              </p>
            )}
            {conflicts != null && (
              <p className={conflicts ? c.warn : c.okNote} role="status">
                <Icon name={conflicts ? 'alert' : 'check'} size={18} /> {conflicts ? t('plural.conflicts', { n: conflicts }) : t('clinic.block.noConflicts')}
              </p>
            )}
            <Button type="submit" loading={busy} disabled={!doctors.length}>
              {t('clinic.block.add')}
            </Button>
          </form>
        </section>

        <section className={c.panel} aria-labelledby="h-blocks">
          <h2 id="h-blocks">{t('clinic.block.list')}</h2>
          {blocks.status === 'error' ? (
            <ErrorState compact error={blocks.error} onRetry={blocks.refetch} />
          ) : !blocks.data ? (
            <Skeleton h={120} r={14} />
          ) : !blocks.data.length ? (
            <p className={c.sub}>{t('clinic.block.none')}</p>
          ) : (
            <ul className={c.blockList}>
              {blocks.data.map((b) => (
                <li key={b.id}>
                  <div>
                    <b>{byId(b.doctorId) ? l(byId(b.doctorId)!.name) : b.doctorId}</b>
                    <small className="num">
                      {dateMedium(b.date, lang)} · {time12(b.from, lang)} – {time12(b.to, lang)}
                    </small>
                  </div>
                  <button className={c.iconAction} onClick={() => remove(b)} aria-label={t('clinic.block.remove')}>
                    <Icon name="trash" size={18} />
                  </button>
                </li>
              ))}
            </ul>
          )}
        </section>
      </div>
    </>
  );
}

/* ───────── stats ───────── */

function StatsView() {
  const { t, lang } = useI18n();
  const q = useQuery('clinic:stats', api.clinic.stats, { refetchMs: 15_000 });
  if (q.status === 'error') return <ErrorState error={q.error} onRetry={q.refetch} />;
  const s = q.data;
  const max = s ? Math.max(1, ...s.week.map((w) => w.booked)) : 1;
  const kpis: [IconName, string, string, string?][] = s
    ? [
        ['calendar', t('clinic.kpi.total'), String(s.today.total)],
        ['clock-check', t('clinic.kpi.completed'), String(s.today.completed ?? 0)],
        ['users', t('clinic.kpi.waiting'), String((s.today.checked_in ?? 0) + (s.today.in_progress ?? 0))],
        ['alert', t('clinic.kpi.noShow'), `${Math.round(s.noShowRate * 100)}%`, t('clinic.kpi.noShowNote')],
        ['clock', t('clinic.kpi.wait'), t('plural.min', { n: s.avgWaitMinutes }), t('clinic.kpi.waitNote')],
      ]
    : [];

  return (
    <>
      <header className={c.head}>
        <div>
          <h1>{t('clinic.stats')}</h1>
          <p className={c.sub}>{t('clinic.stats.sub')}</p>
        </div>
      </header>
      <div className={c.kpis}>
        {s
          ? kpis.map(([icon, label, value, note], i) => (
              <div key={label} className={c.kpi} style={{ animationDelay: `${i * 60}ms` }}>
                <Icon name={icon} size={20} />
                <span>{label}</span>
                <b className="num">{value}</b>
                {note && <small>{note}</small>}
              </div>
            ))
          : Array.from({ length: 5 }, (_, i) => <Skeleton key={i} h={110} r={18} />)}
      </div>

      <section className={c.panel} aria-labelledby="h-week">
        <h2 id="h-week">{t('clinic.week')}</h2>
        {s ? (
          <figure className={c.chart}>
            <div className={c.bars} aria-hidden="true">
              {s.week.map((w, i) => (
                <div key={w.date} style={{ animationDelay: `${i * 60}ms` }}>
                  <span className={`${c.barVals} num`}>
                    {w.booked}
                    {w.noShow ? <em>/{w.noShow}</em> : null}
                  </span>
                  <div className={c.barPair}>
                    <i className={c.barBooked} style={{ blockSize: `${(w.booked / max) * 100}%` }} />
                    <i className={c.barNo} style={{ blockSize: `${(w.noShow / max) * 100}%` }} />
                  </div>
                  <small>{weekdayShort(w.date, lang)}</small>
                </div>
              ))}
            </div>
            <figcaption className={c.chartLegend}>
              <span>
                <i className={c.barBooked} /> {t('clinic.week.booked')}
              </span>
              <span>
                <i className={c.barNo} /> {t('clinic.week.noShow')}
              </span>
            </figcaption>
            <table className="sr-only">
              <caption>{t('clinic.week')}</caption>
              <thead>
                <tr>
                  <th>{t('clinic.date')}</th>
                  <th>{t('clinic.week.booked')}</th>
                  <th>{t('clinic.week.noShow')}</th>
                </tr>
              </thead>
              <tbody>
                {s.week.map((w) => (
                  <tr key={w.date}>
                    <td>{dateMedium(w.date, lang)}</td>
                    <td>{w.booked}</td>
                    <td>{w.noShow}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </figure>
        ) : (
          <Skeleton h={200} r={12} />
        )}
      </section>
      <p className={c.hint}>{t('clinic.statsNote')}</p>
    </>
  );
}
