import { date as fmtDate } from '@pf/core/format';
import { useI18n } from '@pf/core/react/i18n';
import { useQuery } from '@pf/core/react/query';
import { Link, navigate, useLocation, usePageMeta } from '@pf/core/react/router';
import { useEffect, useState } from 'react';
import { INSURERS, addDays, isDate, isTime, today, weekday } from '../api/clinic';
import { api } from '../api/services';
import type { DoctorDetail, Review, VisitType } from '../api/types';
import { Icon } from '../components/Icon';
import { Monogram } from '../components/Monogram';
import { RadioGroup } from '../components/Radio';
import { DayStrip, SlotPicker } from '../components/Slots';
import { Button, EmptyState, ErrorState, Money, Skeleton, Stars } from '../components/ui';
import { dateLong, whenLabel } from '../lib/fmt';
import { booking } from '../state/booking';
import p from './pages.module.css';

const firstOpen = (d: DoctorDetail, from = today()) => {
  for (let i = 0; i < 14; i++) {
    const day = addDays(from, i);
    if (d.schedule[weekday(day)]) return day;
  }
  return from;
};

export default function Doctor({ params }: { params: { slug: string } }) {
  const { t, l, lang } = useI18n();
  const { query } = useLocation();
  const q = useQuery(`doctor:${params.slug}`, () => api.directory.doctor(params.slug), { staleMs: 60_000 });
  const d = q.data;
  usePageMeta(d ? `${l(d.name)} — ${t(`spec.${d.specialty}`)}` : t('doctors.title'), t('app.name'));

  const qDate = query.get('date');
  const qTime = query.get('time');
  const [type, setType] = useState<VisitType>(query.get('type') === 'video' ? 'video' : 'clinic');
  const [date, setDate] = useState<string | null>(isDate(qDate) ? qDate : null);
  const [time, setTime] = useState<string | null>(isTime(qTime) ? qTime : null);

  // default to the doctor's first open day once the profile has loaded
  useEffect(() => {
    if (d && !date) setDate(d.nextAvailable?.slice(0, 10) ?? firstOpen(d));
  }, [d, date]);

  if (q.status === 'error')
    return (
      <div className="container" style={{ paddingBlock: 48 }}>
        {q.error?.status === 404 ? <EmptyState art={<Icon name="stethoscope" size={44} />} title={t('doctor.notFound')} action={<Button onClick={() => navigate('/doctors')}>{t('nav.doctors')}</Button>} /> : <ErrorState error={q.error} onRetry={q.refetch} />}
      </div>
    );
  if (!d)
    return (
      <div className={`container ${p.page}`} aria-busy="true">
        <Skeleton h={120} r={22} />
        <div style={{ height: 16 }} />
        <Skeleton h={420} r={22} />
      </div>
    );

  const effType: VisitType = type === 'video' && d.videoFee != null ? 'video' : 'clinic';
  const price = effType === 'video' ? d.videoFee! : d.fee;
  const ready = !!(date && time);
  const proceed = () => {
    if (!date || !time) return document.getElementById('booking')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    booking.set({ specialty: d.specialty, doctorId: d.id, date, time, type: effType });
    navigate('/book');
  };

  return (
    <div className={`container ${p.page} ${p.doctor}`}>
      <Link to="/doctors" className={p.back}>
        <Icon name="chevron-start" size={16} /> {t('nav.doctors')}
      </Link>

      <header className={p.docHead}>
        <Monogram name={l(d.name)} palette={d.clinic.palette} size={92} />
        <div>
          <h1>{l(d.name)}</h1>
          <p className={p.sub}>
            {l(d.title)} · {t(`spec.${d.specialty}`)}
          </p>
          <ul className={p.docFacts}>
            <li>
              <Stars value={d.rating} size={15} /> <b className="num">{d.rating.toFixed(1)}</b> <span className="num">({t('plural.reviews', { n: d.reviews })})</span>
            </li>
            <li>
              <Icon name="stethoscope" size={15} /> <span className="num">{t('plural.yearsExp', { n: d.years })}</span>
            </li>
            <li>
              <Icon name="globe" size={15} /> {d.languages.map((x) => t(`lang.${x}`)).join('، ')}
            </li>
            <li>
              <Icon name="user" size={15} /> {t(`gender.${d.gender}`)}
            </li>
          </ul>
        </div>
      </header>

      <div className={p.docGrid}>
        <aside className={p.bookPanel} id="booking" aria-labelledby="h-book">
          <h2 id="h-book">{t('doctor.book')}</h2>
          {d.videoFee != null && (
            <RadioGroup
              label={t('doctor.visitType')}
              value={effType}
              onChange={(v) => setType(v)}
              className={p.seg}
              options={[
                { value: 'clinic', node: <><Icon name="building" size={16} /> {t('visit.clinic')}</> },
                { value: 'video', node: <><Icon name="video" size={16} /> {t('visit.video')}</> },
              ]}
            />
          )}
          {date && (
            <>
              <DayStrip
                value={date}
                onChange={(v) => {
                  setDate(v);
                  setTime(null);
                }}
                schedule={d.schedule}
              />
              <SlotPicker doctorId={d.id} date={date} value={time} onChange={setTime} />
            </>
          )}
          <div className={p.priceLine}>
            <span>{effType === 'video' ? t('visit.video') : t('visit.clinic')}</span>
            <Money value={price} size="lg" />
          </div>
          <p className={p.vatNote}>{t('doctor.vatNote')}</p>
          <Button size="lg" block disabled={!ready} onClick={proceed} className={p.desktopOnly}>
            {t('doctor.continue')} <Icon name="arrow-end" size={18} />
          </Button>
          {!ready && <p className={`${p.hint} ${p.desktopOnly}`}>{t('doctor.pickSlot')}</p>}
        </aside>

        <div className={p.docMain}>
          <section className={p.panel} aria-labelledby="h-clinic">
            <h2 id="h-clinic">{t('doctor.clinic')}</h2>
            <div className={p.clinicRow}>
              <span className={p.clinicIcon} style={{ background: `linear-gradient(135deg, ${d.clinic.palette[0]}, ${d.clinic.palette[1]})` }}>
                <Icon name="building" size={22} />
              </span>
              <div>
                <b>{l(d.clinic.name)}</b>
                <p className={p.sub}>
                  <Icon name="pin" size={14} /> {t(`city.${d.clinic.city}`)}، {l(d.clinic.district)}
                </p>
              </div>
            </div>
            <h3 className={p.miniTitle}>{t('doctor.insurers')}</h3>
            <ul className={p.insurers}>
              {d.clinic.insurers.map((i) => (
                <li key={i}>
                  <Icon name="shield-check" size={15} /> {l(INSURERS.find((x) => x.id === i)!.name)}
                </li>
              ))}
              <li data-muted>{t('doctor.selfPay')}</li>
            </ul>
          </section>

          <section className={p.panel} aria-labelledby="h-about">
            <h2 id="h-about">{t('doctor.about')}</h2>
            <p>{l(d.about)}</p>
            <dl className={p.facts}>
              <div>
                <dt>{t('card.clinicVisit')}</dt>
                <dd>
                  <Money value={d.fee} size="sm" />
                </dd>
              </div>
              {d.videoFee != null && (
                <div>
                  <dt>{t('card.videoVisit')}</dt>
                  <dd>
                    <Money value={d.videoFee} size="sm" />
                  </dd>
                </div>
              )}
              <div>
                <dt>{t('doctor.hours')}</dt>
                <dd className="num">{t('doctor.hoursValue', { n: Object.keys(d.schedule).length })}</dd>
              </div>
            </dl>
          </section>

          <Reviews d={d} />
        </div>
      </div>

      <div className={p.actionBar}>
        <div>
          <b className="num">{ready ? whenLabel(date!, time!, lang, t) : t('doctor.pickSlot')}</b>
          <small>{ready ? dateLong(date!, lang) : t('doctor.fromPrice')}</small>
        </div>
        <Money value={price} />
        <Button onClick={proceed}>{ready ? t('doctor.continue') : t('doctor.chooseTime')}</Button>
      </div>
    </div>
  );
}

function Reviews({ d }: { d: DoctorDetail }) {
  const { t } = useI18n();
  const [pages, setPages] = useState(1);
  const first = useQuery(`reviews:${d.id}:1`, () => api.directory.reviews(d.id, 1));
  return (
    <section className={p.panel} aria-labelledby="h-rev">
      <h2 id="h-rev">
        {t('doctor.reviews')} <small className="num">{t('plural.reviews', { n: d.reviews })}</small>
      </h2>
      {first.status === 'error' ? (
        <ErrorState compact error={first.error} onRetry={first.refetch} />
      ) : !first.data ? (
        <Skeleton h={90} r={14} />
      ) : !first.data.items.length ? (
        <p className={p.sub}>{t('doctor.noReviews')}</p>
      ) : (
        <>
          <ul className={p.reviews}>
            {Array.from({ length: pages }, (_, i) => (
              <ReviewPage key={i} doctorId={d.id} page={i + 1} />
            ))}
          </ul>
          {pages < first.data.pages && (
            <Button variant="outline" onClick={() => setPages((n) => n + 1)}>
              {t('doctor.moreReviews')}
            </Button>
          )}
        </>
      )}
    </section>
  );
}

function ReviewPage({ doctorId, page }: { doctorId: string; page: number }) {
  const q = useQuery(`reviews:${doctorId}:${page}`, () => api.directory.reviews(doctorId, page));
  if (!q.data)
    return (
      <li>
        <Skeleton h={70} r={14} />
      </li>
    );
  return (
    <>
      {q.data.items.map((r) => (
        <ReviewItem key={r.id} r={r} />
      ))}
    </>
  );
}

function ReviewItem({ r }: { r: Review }) {
  const { l, lang } = useI18n();
  return (
    <li className={p.review}>
      <div>
        <b>{r.name}</b> <Stars value={r.rating} size={13} />
        <small className="num">{fmtDate(r.at, lang, { month: 'short', year: 'numeric' })}</small>
      </div>
      <p>{l(r.text)}</p>
    </li>
  );
}

