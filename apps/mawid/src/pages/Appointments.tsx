import { useI18n } from '@pf/core/react/i18n';
import { useQuery } from '@pf/core/react/query';
import { Link, navigate, setQuery, useLocation, usePageMeta } from '@pf/core/react/router';
import { today } from '../api/clinic';
import { api } from '../api/services';
import type { Appointment } from '../api/types';
import { Icon } from '../components/Icon';
import { Monogram } from '../components/Monogram';
import { StatusBadge } from '../components/StatusBadge';
import { Badge, Button, EmptyState, ErrorState, Skeleton } from '../components/ui';
import { countdown, hijriShort, time12, dateMedium } from '../lib/fmt';
import { useRequireUser } from '../state/guard';
import p from './pages.module.css';

const TABS = ['upcoming', 'past', 'cancelled'] as const;
type Tab = (typeof TABS)[number];
const LIVE = ['booked', 'checked_in', 'in_progress'];

export const tabOf = (a: Appointment, t0 = today()): Tab => (a.status === 'cancelled' ? 'cancelled' : LIVE.includes(a.status) && a.date >= t0 ? 'upcoming' : 'past');

export default function Appointments() {
  const { t } = useI18n();
  usePageMeta(t('appts.title'), t('app.name'));
  const user = useRequireUser('/appointments');
  const { query } = useLocation();
  const tab = (TABS as readonly string[]).includes(query.get('tab') ?? '') ? (query.get('tab') as Tab) : 'upcoming';
  const q = useQuery(user ? 'appointments' : null, api.appointments.mine, { refetchMs: 20_000 });
  if (!user) return null;

  const t0 = today();
  const all = q.data ?? [];
  const groups: Record<Tab, Appointment[]> = {
    upcoming: all.filter((a) => tabOf(a, t0) === 'upcoming').sort((a, b) => (a.date + a.time).localeCompare(b.date + b.time)),
    past: all.filter((a) => tabOf(a, t0) === 'past').sort((a, b) => (b.date + b.time).localeCompare(a.date + a.time)),
    cancelled: all.filter((a) => tabOf(a, t0) === 'cancelled').sort((a, b) => (b.date + b.time).localeCompare(a.date + a.time)),
  };
  const list = groups[tab];

  return (
    <div className={`container ${p.page}`}>
      <h1 className={p.pageTitle}>{t('appts.title')}</h1>
      <div className={p.tabs} role="tablist" aria-label={t('appts.title')}>
        {TABS.map((x) => (
          <button key={x} role="tab" id={`tab-${x}`} aria-selected={tab === x} aria-controls="appt-panel" onClick={() => setQuery({ tab: x === 'upcoming' ? null : x })}>
            {t(`appts.${x}`)}
            {q.data && <span className="num">{groups[x].length}</span>}
          </button>
        ))}
      </div>
      <div id="appt-panel" role="tabpanel" aria-labelledby={`tab-${tab}`}>
        {q.status === 'error' ? (
          <ErrorState error={q.error} onRetry={q.refetch} />
        ) : !q.data ? (
          <div className={p.apptList}>
            {Array.from({ length: 3 }, (_, i) => (
              <Skeleton key={i} h={104} r={22} />
            ))}
          </div>
        ) : !list.length ? (
          <EmptyState
            art={<Icon name="calendar" size={44} />}
            title={t(`appts.empty.${tab}`)}
            body={tab === 'upcoming' ? t('appts.empty.body') : undefined}
            action={tab === 'upcoming' ? <Button onClick={() => navigate('/doctors')}>{t('appts.find')}</Button> : undefined}
          />
        ) : (
          <ul className={p.apptList}>
            {list.map((a, i) => (
              <ApptRow key={a.id} a={a} index={i} />
            ))}
          </ul>
        )}
      </div>
    </div>
  );
}

function ApptRow({ a, index }: { a: Appointment; index: number }) {
  const { t, l, lang } = useI18n();
  const live = a.date === today() && a.status !== 'cancelled' && a.status !== 'completed' && a.status !== 'no_show';
  const when = a.status === 'booked' || a.status === 'checked_in' ? countdown(a.date, t) : '';
  return (
    <li className={p.apptRow} style={{ animationDelay: `${index * 50}ms` }} data-live={live || undefined}>
      <Monogram name={l(a.doctor.name)} palette={a.clinic.palette} size={56} />
      <div className={p.apptBody}>
        <div className={p.apptTop}>
          <StatusBadge status={a.status} />
          <Badge tone={a.type === 'video' ? 'accent' : 'neutral'}>
            <Icon name={a.type === 'video' ? 'video' : 'building'} size={13} /> {t(`visit.${a.type}`)}
          </Badge>
          <span className={p.patientChip}>
            <Icon name="user" size={13} /> {a.patient.name}
          </span>
        </div>
        <h2>
          <Link to={`/appointments/${a.id}`}>{l(a.doctor.name)}</Link>
        </h2>
        <p className={p.sub}>
          {t(`spec.${a.doctor.specialty}`)} · {l(a.clinic.name)}
        </p>
        <p className={p.apptWhen}>
          <Icon name="calendar" size={15} /> {dateMedium(a.date, lang)} <small className="num">{hijriShort(a.date, lang)}</small> · <Icon name="clock" size={15} /> <b className="num">{time12(a.time, lang)}</b>
        </p>
      </div>
      <div className={p.apptSide}>
        {when && <span className={p.countdown}>{when}</span>}
        {a.status === 'completed' && !a.review && <span className={p.reviewNudge}>{t('appts.rate')}</span>}
        <Icon name="chevron-end" size={18} />
      </div>
    </li>
  );
}
