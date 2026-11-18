import { useI18n } from '@pf/core/react/i18n';
import type { ApiError } from '@pf/core/http';
import { invalidate, useQuery } from '@pf/core/react/query';
import { Link, navigate, setQuery, useLocation, usePageMeta } from '@pf/core/react/router';
import { toast } from '@pf/core/react/toast';
import { useEffect, useState } from 'react';
import { CANCEL_HOURS, INSURERS, canCancel, icsFor, today } from '../api/clinic';
import { api } from '../api/services';
import type { Appointment, AppointmentStatus } from '../api/types';
import { CodeGrid } from '../components/CodeGrid';
import { Icon } from '../components/Icon';
import { Monogram } from '../components/Monogram';
import { RadioGroup } from '../components/Radio';
import { DayStrip, SlotPicker } from '../components/Slots';
import { StatusBadge } from '../components/StatusBadge';
import { Badge, Button, Dialog, EmptyState, ErrorState, Money, Skeleton } from '../components/ui';
import { dateLong, downloadText, hijriLong, minutesUntil, time12 } from '../lib/fmt';
import { useNow } from '../lib/hooks';
import { booking } from '../state/booking';
import { useRequireUser } from '../state/guard';
import p from './pages.module.css';

const FLOW: AppointmentStatus[] = ['booked', 'checked_in', 'in_progress', 'completed'];
const ACTIVE: AppointmentStatus[] = ['booked', 'checked_in', 'in_progress'];

export default function AppointmentPage({ params }: { params: { id: string } }) {
  const { t, l } = useI18n();
  const user = useRequireUser(`/appointments/${params.id}`);
  const { query } = useLocation();
  const fresh = query.get('new') === '1';
  const q = useQuery(user ? `appointment:${params.id}` : null, () => api.appointments.get(params.id), { refetchMs: 10_000 });
  const [dialog, setDialog] = useState<'reschedule' | 'cancel' | null>(null);
  const a = q.data;
  usePageMeta(a ? `${l(a.doctor.name)} · ${a.code}` : t('appts.title'), t('app.name'));

  // the celebration plays once; the flag is removed so a reload doesn't replay it
  useEffect(() => {
    if (fresh) {
      const id = setTimeout(() => setQuery({ new: null }), 4500);
      return () => clearTimeout(id);
    }
  }, [fresh]);

  if (!user) return null;
  if (q.status === 'error')
    return (
      <div className="container" style={{ paddingBlock: 48 }}>
        {q.error?.status === 404 ? <EmptyState art={<Icon name="calendar" size={44} />} title={t('appt.notFound')} action={<Button onClick={() => navigate('/appointments')}>{t('appts.title')}</Button>} /> : <ErrorState error={q.error} onRetry={q.refetch} />}
      </div>
    );
  if (!a)
    return (
      <div className={`container ${p.page}`} aria-busy="true">
        <Skeleton h={220} r={22} />
      </div>
    );

  return <Detail a={a} fresh={fresh} dialog={dialog} setDialog={setDialog} />;
}

function Detail({ a, fresh, dialog, setDialog }: { a: Appointment; fresh: boolean; dialog: 'reschedule' | 'cancel' | null; setDialog: (d: 'reschedule' | 'cancel' | null) => void }) {
  const { t, l, lang } = useI18n();
  const now = useNow(30_000);
  const isToday = a.date === today();
  const active = ACTIVE.includes(a.status);
  const showCheckin = a.type === 'clinic' && isToday && active;
  const queue = useQuery(a.status === 'checked_in' && isToday && a.type === 'clinic' ? `queue:${a.id}` : null, () => api.appointments.queue(a.id), { refetchMs: 5_000, staleMs: 0 });
  const mins = minutesUntil(a.date, a.time, now);
  const canChange = canCancel(a, now);

  return (
    <div className={`container ${p.page} ${p.appt}`}>
      <Link to="/appointments" className={p.back}>
        <Icon name="chevron-start" size={16} /> {t('appts.title')}
      </Link>

      {fresh && (
        <div className={p.celebrate} role="status">
          <Confetti />
          <Icon name="check" size={28} />
          <div>
            <b>{t('appt.bookedTitle')}</b>
            <p>{t('appt.bookedBody', { name: a.patient.name })}</p>
          </div>
        </div>
      )}

      <div className={p.apptHero}>
        <Monogram name={l(a.doctor.name)} palette={a.clinic.palette} size={76} />
        <div>
          <div className={p.apptTop}>
            <StatusBadge status={a.status} />
            <Badge tone={a.type === 'video' ? 'accent' : 'neutral'}>
              <Icon name={a.type === 'video' ? 'video' : 'building'} size={13} /> {t(`visit.${a.type}`)}
            </Badge>
            <span className="num ltr">{a.code}</span>
          </div>
          <h1>
            <Link to={`/doctor/${a.doctor.slug}`}>{l(a.doctor.name)}</Link>
          </h1>
          <p className={p.sub}>
            {l(a.doctor.title)} · {t(`spec.${a.doctor.specialty}`)}
          </p>
        </div>
      </div>

      <div className={p.apptGrid}>
        <div className={p.apptMain}>
          <section className={p.panel} aria-labelledby="h-when">
            <h2 id="h-when" className="sr-only">
              {t('appt.details')}
            </h2>
            <dl className={p.tripFacts}>
              <div>
                <dt>{t('book.when')}</dt>
                <dd>
                  {dateLong(a.date, lang)}
                  <small className="num">{hijriLong(a.date, lang)}</small>
                </dd>
              </div>
              <div>
                <dt>{t('appt.time')}</dt>
                <dd className="num">{time12(a.time, lang)}</dd>
              </div>
              <div>
                <dt>{t('book.who')}</dt>
                <dd>
                  {a.patient.name}
                  <small>{t(`rel.${a.patient.relation}`)}</small>
                </dd>
              </div>
              <div>
                <dt>{a.type === 'video' ? t('visit.video') : t('doctor.clinic')}</dt>
                <dd>
                  {a.type === 'video' ? t('appt.videoWhere') : l(a.clinic.name)}
                  {a.type === 'clinic' && (
                    <small>
                      {t(`city.${a.clinic.city}`)}، {l(a.clinic.district)}
                    </small>
                  )}
                </dd>
              </div>
            </dl>
            {a.rescheduledFrom && (
              <p className={p.hint}>
                <Icon name="repeat" size={13} /> {t('appt.rescheduledFrom', { when: `${dateLong(a.rescheduledFrom.date, lang)} ${time12(a.rescheduledFrom.time, lang)}` })}
              </p>
            )}
          </section>

          {a.status === 'cancelled' || a.status === 'no_show' ? (
            <section className={`${p.panel} ${p.endState}`} data-tone={a.status}>
              <Icon name={a.status === 'cancelled' ? 'x' : 'alert'} size={22} />
              <div>
                <b>{a.status === 'cancelled' ? t('appt.cancelled') : t('appt.noShow')}</b>
                {a.cancelReason && <p className={p.sub}>“{a.cancelReason}”</p>}
              </div>
            </section>
          ) : (
            <Timeline a={a} />
          )}

          {showCheckin && <CheckinCard a={a} queue={queue.data} />}
          {a.type === 'video' && active && <VideoCard mins={mins} />}

          {a.status === 'completed' && <ReviewBox a={a} />}

          {a.reason && (
            <section className={p.panel}>
              <h2>{t('book.reason')}</h2>
              <p className={p.sub}>“{a.reason}”</p>
            </section>
          )}

          <div className={p.apptActions}>
            {a.status === 'booked' && (
              <>
                <Button variant="outline" onClick={() => setDialog('reschedule')}>
                  <Icon name="repeat" size={16} /> {t('appt.reschedule')}
                </Button>
                <Button variant="outline" onClick={() => setDialog('cancel')}>
                  <Icon name="x" size={16} /> {t('appt.cancel')}
                </Button>
              </>
            )}
            {active && (
              <Button variant="ghost" onClick={() => downloadText(`mawid-${a.code}.ics`, icsFor(a), 'text/calendar;charset=utf-8')}>
                <Icon name="download" size={16} /> {t('appt.calendar')}
              </Button>
            )}
            <Button
              variant="ghost"
              onClick={() => {
                booking.set({ specialty: a.doctor.specialty, doctorId: a.doctor.id, memberId: a.patient.id, date: null, time: null, type: a.type });
                navigate(`/doctor/${a.doctor.slug}`);
              }}
            >
              <Icon name="calendar" size={16} /> {t('appt.followUp')}
            </Button>
          </div>
          {a.status === 'booked' && !canChange && (
            <p className={p.policy}>
              <Icon name="info" size={16} /> {t('appt.tooLateNote', { n: CANCEL_HOURS })}
            </p>
          )}
        </div>

        <aside className={p.apptSide2}>
          <Receipt a={a} />
        </aside>
      </div>

      <Dialog open={dialog === 'reschedule'} onClose={() => setDialog(null)} title={t('appt.reschedule')} wide>
        <RescheduleBody a={a} onClose={() => setDialog(null)} />
      </Dialog>
      <Dialog open={dialog === 'cancel'} onClose={() => setDialog(null)} title={t('appt.cancel')}>
        <CancelBody a={a} onClose={() => setDialog(null)} />
      </Dialog>
    </div>
  );
}

function Timeline({ a }: { a: Appointment }) {
  const { t } = useI18n();
  const at = FLOW.indexOf(a.status);
  return (
    <section className={p.panel} aria-labelledby="h-tl">
      <h2 id="h-tl">{t('appt.timeline')}</h2>
      <ol className={p.timeline}>
        {FLOW.map((s, i) => (
          <li key={s} data-state={i < at ? 'done' : i === at ? 'now' : 'todo'} aria-current={i === at ? 'step' : undefined}>
            <span aria-hidden="true">{i < at || (s === 'completed' && at === i) ? <Icon name="check" size={14} /> : <i />}</span>
            <b>{t(`status.${s}`)}</b>
          </li>
        ))}
      </ol>
    </section>
  );
}

function CheckinCard({ a, queue }: { a: Appointment; queue?: { position: number; waitMinutes: number; nowServing: number | null } }) {
  const { t } = useI18n();
  const ahead = queue ? Math.max(0, queue.position - 1) : 0;
  return (
    <section className={`${p.panel} ${p.checkin}`} aria-labelledby="h-ci">
      <div className={p.checkinCode}>
        <CodeGrid code={a.code} label={t('appt.qrLabel')} />
        <small>{t('appt.qrNote')}</small>
      </div>
      <div className={p.checkinBody}>
        <h2 id="h-ci">
          <Icon name="qr" size={18} /> {a.status === 'booked' ? t('appt.checkin.title') : t('appt.queue.title')}
        </h2>
        <p className={`${p.checkinCodeText} num ltr`}>{a.code}</p>
        {a.status === 'booked' && <p className={p.sub}>{t('appt.checkin.body')}</p>}
        {a.status === 'in_progress' && <p className={p.sub}>{t('appt.inProgress')}</p>}
        {a.status === 'checked_in' && (
          <div className={p.queue} aria-live="polite">
            {a.queueNumber != null && (
              <p className={p.queueNo}>
                <small>{t('appt.queue.yourNumber')}</small>
                <b className="num" key={a.queueNumber}>
                  {a.queueNumber}
                </b>
              </p>
            )}
            {queue ? (
              <ul>
                <li key={ahead} className={p.tick}>
                  <Icon name="users" size={16} /> {ahead === 0 ? t('appt.queue.next') : t('plural.ahead', { n: ahead })}
                </li>
                <li>
                  <Icon name="clock" size={16} /> {t('appt.queue.wait', { n: queue.waitMinutes })}
                </li>
                <li>
                  <Icon name="bell" size={16} /> {queue.nowServing != null ? t('appt.queue.serving', { n: queue.nowServing }) : t('appt.queue.noneServing')}
                </li>
              </ul>
            ) : (
              <Skeleton h={70} r={12} />
            )}
          </div>
        )}
      </div>
    </section>
  );
}

function VideoCard({ mins }: { mins: number }) {
  const { t } = useI18n();
  const open = mins <= 10 && mins > -30;
  return (
    <section className={`${p.panel} ${p.video}`} aria-labelledby="h-vid">
      <Icon name="video" size={26} />
      <div>
        <h2 id="h-vid">{t('appt.video.title')}</h2>
        <p className={p.sub}>{open ? t('appt.video.ready') : mins > 0 ? t('appt.video.opens', { n: 10 }) : t('appt.video.over')}</p>
      </div>
      <Button disabled={!open} onClick={() => toast(t('appt.video.demo'), { tone: 'info' })}>
        {t('appt.video.join')}
      </Button>
      {!open && <span className="sr-only">{t('appt.video.opens', { n: 10 })}</span>}
    </section>
  );
}

function Receipt({ a }: { a: Appointment }) {
  const { t, l } = useI18n();
  const pay = a.payment;
  return (
    <section className={p.panel} aria-labelledby="h-rc">
      <h2 id="h-rc">
        <Icon name="receipt" size={18} /> {t('appt.receipt')}
      </h2>
      <dl className={p.quote}>
        <div>
          <dt>{t('quote.fee')}</dt>
          <dd>
            <Money value={pay.fee} size="sm" />
          </dd>
        </div>
        {pay.method === 'insurance' ? (
          <div className={p.quoteCovered}>
            <dt>{t('quote.covered')}</dt>
            <dd>
              − <Money value={pay.fee - pay.copay} size="sm" />
            </dd>
          </div>
        ) : (
          <div>
            <dt>{t('quote.vat')}</dt>
            <dd>
              <Money value={pay.vat} size="sm" />
            </dd>
          </div>
        )}
        <div className={p.quoteTotal}>
          <dt>{pay.method === 'insurance' ? t('quote.copay') : t('quote.total')}</dt>
          <dd>
            <Money value={pay.total} />
          </dd>
        </div>
      </dl>
      <ul className={p.receiptMeta}>
        <li>
          <span>{t('book.payment')}</span> <b>{t(`pay.${pay.method}`)}</b>
        </li>
        {pay.insurer && (
          <li>
            <span>{t('book.insurer')}</span> <b>{l(INSURERS.find((x) => x.id === pay.insurer)!.name)}</b>
          </li>
        )}
        {pay.approval && (
          <li>
            <span>{t('appt.approval')}</span> <b className="num ltr">{pay.approval}</b>
          </li>
        )}
        <li>
          <span>{t('appt.paidAt')}</span> <b>{pay.method === 'cash' ? t('appt.payAtClinic') : pay.method === 'insurance' ? t('appt.copayAtClinic') : t('appt.paidOnline')}</b>
        </li>
      </ul>
    </section>
  );
}

const CANCEL_REASONS = ['plans', 'earlier', 'better', 'mistake', 'other'] as const;

function CancelBody({ a, onClose }: { a: Appointment; onClose: () => void }) {
  const { t } = useI18n();
  const [reason, setReason] = useState<(typeof CANCEL_REASONS)[number] | null>(null);
  const [text, setText] = useState('');
  const [busy, setBusy] = useState(false);
  const [tooLate, setTooLate] = useState(!canCancel(a));
  const [error, setError] = useState('');

  const submit = async () => {
    setBusy(true);
    setError('');
    try {
      const out = [reason ? t(`cancel.reason.${reason}`) : '', text.trim()].filter(Boolean).join(': ');
      await api.appointments.cancel(a.id, out);
      invalidate('appointment');
      invalidate('slots:');
      toast(t('appt.cancelledToast'), { tone: 'info' });
      onClose();
    } catch (e) {
      const ae = e as ApiError;
      if (ae.code === 'TOO_LATE') setTooLate(true);
      else setError(t('error.generic'));
    } finally {
      setBusy(false);
    }
  };

  return (
    <>
      <div className={p.dialogBody}>
        {tooLate ? (
          <p className={p.notice} role="alert">
            <Icon name="alert" size={18} /> {t('appt.tooLate', { n: CANCEL_HOURS })}
          </p>
        ) : (
          <>
            <p className={p.sub}>{t('appt.cancelBody', { n: CANCEL_HOURS })}</p>
            <RadioGroup label={t('appt.cancelWhy')} value={reason} onChange={setReason} className={p.chips} itemClass={p.radioChip} options={CANCEL_REASONS.map((r) => ({ value: r, node: t(`cancel.reason.${r}`) }))} />
            <label className={p.reasonField}>
              <span>{t('appt.cancelNote')}</span>
              <textarea className={p.textarea} rows={3} maxLength={150} value={text} onChange={(e) => setText(e.target.value)} />
            </label>
            {error && (
              <p className={p.formError} role="alert">
                {error}
              </p>
            )}
          </>
        )}
      </div>
      <div className={p.dialogFoot}>
        <Button variant="quiet" onClick={onClose}>
          {t('appt.keep')}
        </Button>
        {!tooLate && (
          <Button variant="danger" loading={busy} onClick={submit}>
            {t('appt.cancelConfirm')}
          </Button>
        )}
      </div>
    </>
  );
}

function RescheduleBody({ a, onClose }: { a: Appointment; onClose: () => void }) {
  const { t } = useI18n();
  const doc = useQuery(`doctor:${a.doctor.id}`, () => api.directory.doctor(a.doctor.id), { staleMs: 60_000 });
  const [date, setDate] = useState(a.date);
  const [time, setTime] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  const submit = async () => {
    if (!time) return;
    setBusy(true);
    setError('');
    try {
      await api.appointments.reschedule(a.id, { date, time });
      invalidate('appointment');
      invalidate('slots:');
      toast(t('appt.rescheduledToast'));
      onClose();
    } catch (e) {
      const ae = e as ApiError;
      invalidate('slots:');
      setTime(null);
      setError(ae.code === 'SLOT_TAKEN' ? t('book.err.slotTaken') : ae.code === 'MEMBER_BUSY' ? t('book.err.memberBusy') : ae.code === 'TOO_LATE' ? t('appt.tooLate', { n: CANCEL_HOURS }) : t('error.generic'));
    } finally {
      setBusy(false);
    }
  };

  return (
    <>
      <div className={p.dialogBody}>
        {doc.status === 'error' ? (
          <ErrorState compact error={doc.error} onRetry={doc.refetch} />
        ) : !doc.data ? (
          <Skeleton h={200} r={14} />
        ) : (
          <>
            <DayStrip
              value={date}
              onChange={(v) => {
                setDate(v);
                setTime(null);
              }}
              schedule={doc.data.schedule}
            />
            <SlotPicker doctorId={a.doctor.id} date={date} value={time} onChange={setTime} exceptAppt={a.id} />
          </>
        )}
        {error && (
          <p className={p.notice} role="alert">
            <Icon name="alert" size={18} /> {error}
          </p>
        )}
      </div>
      <div className={p.dialogFoot}>
        <Button variant="quiet" onClick={onClose}>
          {t('common.cancel')}
        </Button>
        <Button disabled={!time} loading={busy} onClick={submit}>
          {t('appt.rescheduleConfirm')}
        </Button>
      </div>
    </>
  );
}

function ReviewBox({ a }: { a: Appointment }) {
  const { t, lang } = useI18n();
  const [rating, setRating] = useState(0);
  const [text, setText] = useState('');
  const [busy, setBusy] = useState(false);
  if (a.review)
    return (
      <section className={p.panel}>
        <h2>{t('appt.yourReview')}</h2>
        <p className={p.stars} role="img" aria-label={lang === 'ar' ? `${a.review.rating} من 5` : `${a.review.rating} out of 5`}>
          {'★'.repeat(a.review.rating)}
          <span>{'★'.repeat(5 - a.review.rating)}</span>
        </p>
        {a.review.text && <p className={p.sub}>“{a.review.text}”</p>}
      </section>
    );
  const submit = async () => {
    setBusy(true);
    try {
      await api.appointments.review(a.id, { rating, text: text.trim() });
      invalidate('appointment');
      invalidate('reviews:');
      invalidate('doctor');
      toast(t('appt.reviewThanks'));
    } catch {
      toast(t('error.generic'), { tone: 'err' });
    } finally {
      setBusy(false);
    }
  };
  return (
    <section className={p.panel} aria-labelledby="h-review">
      <h2 id="h-review">{t('appt.reviewTitle')}</h2>
      <RadioGroup
        label={t('appt.reviewTitle')}
        value={rating ? String(rating) : null}
        onChange={(v) => setRating(Number(v))}
        className={p.starPick}
        options={[1, 2, 3, 4, 5].map((n) => ({
          value: String(n),
          label: t('appt.starLabel', { n }),
          node: <span data-on={n <= rating || undefined}>★</span>,
        }))}
      />
      <label className={p.reasonField}>
        <span>{t('appt.reviewText')}</span>
        <textarea className={p.textarea} rows={3} maxLength={500} value={text} onChange={(e) => setText(e.target.value)} />
      </label>
      <Button disabled={!rating} loading={busy} onClick={submit}>
        {t('appt.reviewSend')}
      </Button>
    </section>
  );
}

const COLORS = ['var(--accent)', 'var(--green)', 'var(--coral)', 'var(--gold)'];
function Confetti() {
  return (
    <span className={p.confetti} aria-hidden="true">
      {Array.from({ length: 16 }, (_, i) => (
        <i key={i} style={{ ['--x' as string]: `${(i * 6.4 + 3) % 100}%`, ['--r' as string]: `${(i * 67) % 360}deg`, ['--d' as string]: `${(i % 6) * 90}ms`, background: COLORS[i % COLORS.length] }} />
      ))}
    </span>
  );
}
