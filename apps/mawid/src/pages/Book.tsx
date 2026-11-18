import type { ApiError } from '@pf/core/http';
import { useI18n } from '@pf/core/react/i18n';
import { invalidate, useQuery } from '@pf/core/react/query';
import { Link, navigate, setQuery, useLocation, usePageMeta } from '@pf/core/react/router';
import { toast } from '@pf/core/react/toast';
import { useEffect, useRef, useState, type ReactNode } from 'react';
import { INSURERS, priceFor, today } from '../api/clinic';
import { api } from '../api/services';
import type { FamilyMember, Insurer, PayMethod, Quote, VisitType } from '../api/types';
import { Icon, type IconName } from '../components/Icon';
import { MemberForm } from '../components/MemberForm';
import { Monogram } from '../components/Monogram';
import { RadioGroup } from '../components/Radio';
import { DayStrip, SlotPicker } from '../components/Slots';
import { Button, EmptyState, ErrorState, Money, Skeleton } from '../components/ui';
import { ageOf, dateLong, hijriLong, time12 } from '../lib/fmt';
import { booking, useBooking } from '../state/booking';
import { useRequireUser } from '../state/guard';
import p from './pages.module.css';

const STEPS = ['who', 'time', 'pay', 'review'] as const;
const PAYS: [PayMethod, IconName][] = [
  ['insurance', 'shield-check'],
  ['mada', 'card'],
  ['applepay', 'phone'],
  ['cash', 'cash'],
];

export default function Book() {
  const { t, l, lang } = useI18n();
  usePageMeta(t('book.title'), t('app.name'));
  const user = useRequireUser('/book');
  const draft = useBooking();
  const { query } = useLocation();
  const doc = useQuery(user && draft.doctorId ? `doctor:${draft.doctorId}` : null, () => api.directory.doctor(draft.doctorId!), { staleMs: 60_000 });
  const members = useQuery(user ? 'members' : null, api.me.members);
  const [reason, setReason] = useState('');
  const [payment, setPayment] = useState<PayMethod>('mada');
  const [insurer, setInsurer] = useState<Insurer | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [adding, setAdding] = useState(false);
  const [busy, setBusy] = useState(false);
  const [finished, setFinished] = useState(false);
  const heading = useRef<HTMLHeadingElement>(null);
  const firstRender = useRef(true);

  const d = doc.data;
  const effType: VisitType = draft.type === 'video' && d?.videoFee != null ? 'video' : 'clinic';
  const hasMember = !!draft.memberId;
  const hasTime = !!draft.date && !!draft.time;
  const hasPay = payment !== 'insurance' || !!insurer;
  const maxStep = !hasMember ? 1 : !hasTime ? 2 : !hasPay ? 3 : 4;
  const raw = Number(query.get('step')) || 1;
  const step = Math.min(Math.max(raw, 1), maxStep);
  const go = (n: number) => setQuery({ step: n === 1 ? null : n }, { replace: false });

  // keep the URL honest when a step isn't reachable yet (reload, edited link)
  useEffect(() => {
    if (user && raw !== step) setQuery({ step: step === 1 ? null : step });
  }, [user, raw, step]);

  // a persisted draft can hold a day that has since passed
  useEffect(() => {
    if (draft.date && draft.date < today()) booking.set({ date: null, time: null });
  }, [draft.date]);

  // default patient: the account holder
  useEffect(() => {
    const list = members.data;
    if (list?.length && !list.some((m) => m.id === draft.memberId)) booking.set({ memberId: (list.find((m) => m.relation === 'self') ?? list[0]).id });
  }, [members.data, draft.memberId]);

  // moving between steps hands focus to the step heading
  useEffect(() => {
    if (firstRender.current) firstRender.current = false;
    else heading.current?.focus();
  }, [step]);

  const member = members.data?.find((m) => m.id === draft.memberId);
  const accepted = d?.clinic.insurers ?? [];
  const quote = useQuery(d && hasPay ? `quote:${d.id}:${effType}:${payment}:${insurer ?? ''}` : null, () => api.directory.quote({ doctorId: d!.id, type: effType, payment, insurer: payment === 'insurance' ? insurer! : undefined }), { staleMs: 30_000 });

  if (!user) return null;
  if (finished) return <div className="container" style={{ paddingBlock: 48 }}><Skeleton h={220} r={22} /></div>;
  if (!draft.doctorId)
    return (
      <div className="container" style={{ paddingBlock: 48 }}>
        <EmptyState art={<Icon name="stethoscope" size={44} />} title={t('book.noDoctor')} body={t('book.noDoctorBody')} action={<Button onClick={() => navigate('/doctors')}>{t('nav.doctors')}</Button>} />
      </div>
    );
  if (doc.status === 'error')
    return (
      <div className="container" style={{ paddingBlock: 48 }}>
        <ErrorState error={doc.error} onRetry={doc.refetch} />
      </div>
    );
  if (!d)
    return (
      <div className={`container ${p.page}`} aria-busy="true">
        <Skeleton h={60} r={20} />
        <div style={{ height: 16 }} />
        <Skeleton h={360} r={22} />
      </div>
    );

  const price = priceFor(d, effType, payment);

  const submit = async () => {
    if (!draft.memberId || !draft.date || !draft.time) return;
    setBusy(true);
    setNotice(null);
    try {
      const a = await api.appointments.create({ doctorId: d.id, memberId: draft.memberId, date: draft.date, time: draft.time, type: effType, reason: reason.trim(), payment, insurer: payment === 'insurance' ? insurer! : undefined });
      invalidate('appointments');
      invalidate('slots:');
      invalidate('doctors');
      setFinished(true);
      booking.clear();
      navigate(`/appointments/${a.id}?new=1`, { replace: true });
    } catch (e) {
      const ae = e as ApiError;
      if (ae.code === 'SLOT_TAKEN') {
        invalidate('slots:');
        booking.set({ time: null });
        setNotice(t('book.err.slotTaken'));
        go(2);
      } else if (ae.details?.date || ae.details?.time) {
        invalidate('slots:');
        booking.set({ date: null, time: null });
        setNotice(t('book.err.slotTaken'));
        go(2);
      } else if (ae.code === 'MEMBER_BUSY') {
        invalidate('slots:');
        booking.set({ time: null });
        setNotice(t('book.err.memberBusy'));
        go(2);
      } else if (ae.code === 'INSURER_NOT_ACCEPTED') {
        setInsurer(null);
        setNotice(t('book.err.insurer'));
        go(3);
      } else if (ae.details?.reason) {
        setNotice(t('book.err.reasonLong'));
        go(3);
      } else {
        toast(t('error.generic'), { tone: 'err' });
      }
    } finally {
      setBusy(false);
    }
  };

  const canNext = step === 1 ? hasMember : step === 2 ? hasTime : step === 3 ? hasPay : true;
  const nextTo = Math.min(step + 1, 4);

  return (
    <div className={`container ${p.page}`}>
      <Link to={`/doctor/${d.slug}`} className={p.back}>
        <Icon name="chevron-start" size={16} /> {l(d.name)}
      </Link>
      <h1 className={p.pageTitle}>{t('book.title')}</h1>

      <div className={p.progress} role="progressbar" aria-valuemin={1} aria-valuemax={4} aria-valuenow={step} aria-valuetext={t('book.stepOf', { n: step, total: 4 })} aria-label={t('book.title')}>
        <i style={{ inlineSize: `${((step - 1) / 3) * 100}%` }} />
      </div>
      <ol className={p.stepLabels}>
        {STEPS.map((s, i) => (
          <li key={s} aria-current={step === i + 1 ? 'step' : undefined} data-done={step > i + 1 || undefined}>
            <button type="button" disabled={i + 1 > maxStep || i + 1 === step} onClick={() => go(i + 1)}>
              <span className="num">{step > i + 1 ? <Icon name="check" size={14} /> : i + 1}</span>
              <b>{t(`book.step.${s}`)}</b>
            </button>
          </li>
        ))}
      </ol>

      <div className={p.bookGrid}>
        <aside className={p.summary} aria-label={t('book.summary')}>
          <div className={p.sumDoc}>
            <Monogram name={l(d.name)} palette={d.clinic.palette} size={48} />
            <div>
              <b>{l(d.name)}</b>
              <p className={p.sub}>{t(`spec.${d.specialty}`)}</p>
            </div>
          </div>
          <p className={p.sub}>
            <Icon name="pin" size={14} /> {l(d.clinic.name)}، {l(d.clinic.district)}
          </p>
          {hasTime && (
            <p className={p.sumWhen}>
              <Icon name="calendar" size={15} /> {dateLong(draft.date!, lang)} · <b className="num">{time12(draft.time!, lang)}</b>
            </p>
          )}
          {member && (
            <p className={p.sub}>
              <Icon name="user" size={14} /> {member.name}
            </p>
          )}
          <div className={p.sumPrice}>
            <span>{price.total === price.copay && payment === 'insurance' ? t('quote.copay') : t('quote.total')}</span>
            <Money value={price.total} />
          </div>
        </aside>

        <section key={step} className={`${p.stepCard} ${p.slideIn}`} aria-labelledby="h-step">
          <h2 id="h-step" ref={heading} tabIndex={-1}>
            {t(`book.step.${STEPS[step - 1]}.title`)}
          </h2>
          {notice && (
            <p className={p.notice} role="alert">
              <Icon name="alert" size={18} /> {notice}
            </p>
          )}

          {step === 1 && (
            <>
              {members.status === 'error' ? (
                <ErrorState compact error={members.error} onRetry={members.refetch} />
              ) : !members.data ? (
                <Skeleton h={160} r={16} />
              ) : (
                <RadioGroup
                  label={t('book.step.who.title')}
                  value={draft.memberId}
                  onChange={(v) => booking.set({ memberId: v })}
                  className={p.memberPick}
                  itemClass={p.pickCard}
                  options={members.data.map((m) => ({ value: m.id, label: m.name, node: <MemberCard m={m} /> }))}
                />
              )}
              {adding ? (
                <div className={p.inlineForm}>
                  <h3>{t('family.add')}</h3>
                  <MemberForm
                    onAdded={(m) => {
                      booking.set({ memberId: m.id });
                      setAdding(false);
                    }}
                    onCancel={() => setAdding(false)}
                  />
                </div>
              ) : (
                <Button variant="outline" onClick={() => setAdding(true)}>
                  <Icon name="user-plus" size={18} /> {t('family.add')}
                </Button>
              )}
            </>
          )}

          {step === 2 && (
            <>
              {d.videoFee != null && (
                <RadioGroup
                  label={t('doctor.visitType')}
                  value={effType}
                  onChange={(v) => booking.set({ type: v })}
                  className={p.seg}
                  options={[
                    { value: 'clinic', node: <><Icon name="building" size={16} /> {t('visit.clinic')}</> },
                    { value: 'video', node: <><Icon name="video" size={16} /> {t('visit.video')}</> },
                  ]}
                />
              )}
              <DayStrip value={draft.date ?? ''} onChange={(v) => booking.set({ date: v, time: null })} schedule={d.schedule} />
              {draft.date && <SlotPicker doctorId={d.id} date={draft.date} value={draft.time} onChange={(time) => (booking.set({ time }), setNotice(null))} />}
            </>
          )}

          {step === 3 && (
            <>
              <label className={p.reasonField}>
                <span>{t('book.reason')}</span>
                <textarea className={p.textarea} value={reason} maxLength={300} rows={4} onChange={(e) => setReason(e.target.value)} placeholder={t('book.reasonPh')} />
                <small className="num" aria-live="polite">
                  {reason.length}/300
                </small>
              </label>

              <div>
                <h3 className={p.miniTitle}>{t('book.payment')}</h3>
                <RadioGroup
                  label={t('book.payment')}
                  value={payment}
                  onChange={(v) => {
                    setPayment(v);
                    setNotice(null);
                  }}
                  className={p.payPick}
                  itemClass={p.pickCard}
                  options={PAYS.map(([m, icon]) => ({
                    value: m,
                    disabled: m === 'insurance' && !accepted.length,
                    node: (
                      <>
                        <Icon name={icon} size={22} />
                        <span>
                          <b>{t(`pay.${m}`)}</b>
                          <small>{t(`pay.${m}.desc`)}</small>
                        </span>
                      </>
                    ),
                  }))}
                />
              </div>

              {payment === 'insurance' && (
                <div className={p.slideIn}>
                  <h3 className={p.miniTitle}>{t('book.insurer')}</h3>
                  <RadioGroup
                    label={t('book.insurer')}
                    value={insurer}
                    onChange={(v) => {
                      setInsurer(v);
                      setNotice(null);
                    }}
                    className={p.chips}
                    itemClass={p.radioChip}
                    options={accepted.map((i) => ({ value: i, node: l(INSURERS.find((x) => x.id === i)!.name) }))}
                  />
                  {!insurer && <p className={p.hint}>{t('book.insurerPick')}</p>}
                </div>
              )}

              {hasPay && <QuoteBox quote={quote.data} loading={quote.status === 'loading'} error={quote.status === 'error'} />}
            </>
          )}

          {step === 4 && member && (
            <>
              <dl className={p.review4}>
                <Row label={t('book.who')} value={`${member.name} · ${t(`rel.${member.relation}`)}`} onEdit={() => go(1)} />
                <Row label={t('book.doctor')} value={`${l(d.name)} · ${t(`spec.${d.specialty}`)}`} />
                <Row
                  label={t('book.when')}
                  value={
                    <>
                      {dateLong(draft.date!, lang)} · <b className="num">{time12(draft.time!, lang)}</b>
                      <small className="num">{hijriLong(draft.date!, lang)}</small>
                    </>
                  }
                  onEdit={() => go(2)}
                />
                <Row label={t('book.type')} value={effType === 'video' ? t('visit.video') : `${t('visit.clinic')} — ${l(d.clinic.name)}، ${l(d.clinic.district)}`} onEdit={() => go(2)} />
                <Row label={t('book.reason')} value={reason.trim() || t('book.noReason')} onEdit={() => go(3)} />
                <Row label={t('book.payment')} value={payment === 'insurance' && insurer ? `${t('pay.insurance')} — ${l(INSURERS.find((x) => x.id === insurer)!.name)}` : t(`pay.${payment}`)} onEdit={() => go(3)} />
              </dl>
              <QuoteBox quote={quote.data} loading={quote.status === 'loading'} error={quote.status === 'error'} />
              <p className={p.policy}>
                <Icon name="info" size={16} /> {t('book.policy')}
              </p>
            </>
          )}

          <div className={p.stepNav}>
            <Button variant="quiet" onClick={() => (step === 1 ? navigate(`/doctor/${d.slug}`) : go(step - 1))}>
              <Icon name="arrow-start" size={18} /> {t('common.back')}
            </Button>
            {step < 4 ? (
              <Button onClick={() => (setNotice(null), go(nextTo))} disabled={!canNext}>
                {t('common.next')} <Icon name="arrow-end" size={18} />
              </Button>
            ) : (
              <Button size="lg" loading={busy} onClick={submit}>
                <Icon name="check" size={18} /> {t('book.confirm')}
              </Button>
            )}
          </div>
        </section>
      </div>
    </div>
  );
}

function MemberCard({ m }: { m: FamilyMember }) {
  const { t } = useI18n();
  return (
    <>
      <span className={p.memberAvatar} aria-hidden="true">
        {m.name.slice(0, 1)}
      </span>
      <span>
        <b>{m.name}</b>
        <small>
          {t(`rel.${m.relation}`)} · <span className="num">{t('plural.age', { n: ageOf(m.birthYear) })}</span>
        </small>
      </span>
    </>
  );
}

function Row({ label, value, onEdit }: { label: string; value: ReactNode; onEdit?: () => void }) {
  const { t } = useI18n();
  return (
    <div>
      <dt>{label}</dt>
      <dd>{value}</dd>
      {onEdit && (
        <button type="button" className={p.link} onClick={onEdit} aria-label={`${t('book.edit')}: ${label}`}>
          {t('book.edit')}
        </button>
      )}
    </div>
  );
}

/** The server's price breakdown: fee + VAT for self-pay, fee − insurance = copay for insured visits. */
export function QuoteBox({ quote, loading, error }: { quote?: Quote; loading?: boolean; error?: boolean }) {
  const { t } = useI18n();
  if (error) return <p className={p.formError}>{t('error.title')}</p>;
  if (!quote || loading)
    return (
      <div className={p.quote} aria-busy="true">
        <Skeleton h={90} r={14} />
      </div>
    );
  const insured = quote.payment === 'insurance';
  return (
    <dl className={p.quote} aria-live="polite" aria-label={t('quote.title')}>
      <div>
        <dt>{t('quote.fee')}</dt>
        <dd>
          <Money value={quote.fee} size="sm" />
        </dd>
      </div>
      {insured ? (
        <div className={p.quoteCovered}>
          <dt>{t('quote.covered')}</dt>
          <dd>
            − <Money value={quote.fee - quote.copay} size="sm" />
          </dd>
        </div>
      ) : (
        <div>
          <dt>{t('quote.vat')}</dt>
          <dd>
            <Money value={quote.vat} size="sm" />
          </dd>
        </div>
      )}
      <div className={p.quoteTotal}>
        <dt>{insured ? t('quote.copay') : t('quote.total')}</dt>
        <dd>
          <Money value={quote.total} />
        </dd>
      </div>
    </dl>
  );
}
