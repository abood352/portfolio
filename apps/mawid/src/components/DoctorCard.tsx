import { useI18n } from '@pf/core/react/i18n';
import { useQuery } from '@pf/core/react/query';
import { Link } from '@pf/core/react/router';
import { api } from '../api/services';
import type { DoctorSummary, Insurer } from '../api/types';
import { INSURERS } from '../api/clinic';
import { whenLabel, time12 } from '../lib/fmt';
import { Icon } from './Icon';
import { Monogram } from './Monogram';
import { Money, Skeleton, Stars } from './ui';
import s from './card.module.css';

export function useClinics() {
  return useQuery('clinics', api.directory.clinics, { staleMs: 600_000 });
}

/** Doctor list card: who, where, price and the next three free slots as one-tap links. */
export function DoctorCard({ d, insurer }: { d: DoctorSummary; index?: number; insurer?: Insurer }) {
  const { t, l, lang } = useI18n();
  const clinics = useClinics();
  const next = d.nextAvailable;
  const [date, time] = next ? next.split('T') : [null, null];
  const slots = useQuery(date ? `slots:${d.id}:${date}` : null, () => api.directory.slots(d.id, date!), { staleMs: 15_000 });
  const quick = (slots.data?.slots ?? []).filter((x) => x.available && x.time >= time!).slice(0, 3);
  const accepted = clinics.data?.find((c) => c.id === d.clinic.id)?.insurers;
  const names = (accepted ?? []).map((i) => l(INSURERS.find((x) => x.id === i)!.name));
  const href = `/doctor/${d.slug}`;

  return (
    <article className={s.card}>
      <div className={s.top}>
        <Monogram name={l(d.name)} palette={d.clinic.palette} size={44} />
        <div className={s.who}>
          <h3>
            <Link to={href}>{l(d.name)}</Link>
          </h3>
          <p>
            {l(d.title)} · {t(`spec.${d.specialty}`)}
          </p>
          <p>
            <Icon name="pin" size={14} /> {l(d.clinic.name)}، {l(d.clinic.district)}
          </p>
        </div>
      </div>

      <ul className={s.meta}>
        <li>
          <Stars value={d.rating} /> <span className="num">({t('plural.reviews', { n: d.reviews })})</span>
        </li>
        <li>
          <Icon name="stethoscope" size={14} /> <span className="num">{t('plural.yearsExp', { n: d.years })}</span>
        </li>
        <li>
          <Icon name="globe" size={14} /> {d.languages.map((x) => t(`lang.${x}`)).join('، ')}
        </li>
      </ul>

      <div className={s.fees}>
        <span>
          <small>{t('card.clinicVisit')}</small> <Money value={d.fee} size="sm" />
        </span>
        {d.videoFee != null && (
          <span>
            <small>
              <Icon name="video" size={13} /> {t('card.videoVisit')}
            </small>{' '}
            <Money value={d.videoFee} size="sm" />
          </span>
        )}
      </div>

      {/* the line keeps its place while the clinic list loads */}
      {!clinics.data && !clinics.error && (
        <p className={`${s.insure} ${s.line}`} aria-hidden="true">
          <Skeleton w={180} h={12} />
        </p>
      )}
      {accepted && (
        <p className={s.insure} data-ok={insurer ? accepted.includes(insurer) || undefined : undefined}>
          <Icon name="shield-check" size={14} />{' '}
          {insurer && insurer !== 'none' && accepted.includes(insurer)
            ? t('card.acceptsInsurer', { name: l(INSURERS.find((x) => x.id === insurer)!.name) })
            : names.length
              ? t('card.insurers', { names: names.slice(0, 2).join('، ') + (names.length > 2 ? ` +${names.length - 2}` : '') })
              : t('card.noInsurance')}
        </p>
      )}

      <div className={s.next}>
        {next ? (
          <>
            <p>
              <Icon name="clock-check" size={16} /> <span>{t('card.next')}</span> <b className="num">{whenLabel(date!, time!, lang, t)}</b>
            </p>
            <div className={s.quick}>
              {slots.data
                ? quick.map((x) => (
                    <Link key={x.time} to={`${href}?date=${date}&time=${x.time}`} className="num">
                      {time12(x.time, lang)}
                    </Link>
                  ))
                : <ChipSkeletons />}
              <Link to={href} className={s.more}>
                {t('card.allTimes')}
              </Link>
            </div>
          </>
        ) : (
          <p className={s.none}>{t('card.noSlots')}</p>
        )}
      </div>
    </article>
  );
}

/** Placeholders the size of the three quick-time links. */
function ChipSkeletons() {
  return Array.from({ length: 3 }, (_, i) => (
    <span key={i} className={s.chip}>
      <Skeleton h="100%" r={10} />
    </span>
  ));
}

/** One line of text still to come: as tall as the line it stands for, with a thinner bar inside. */
function Line({ w, h = 13 }: { w: number | string; h?: number }) {
  return (
    <span className={s.line}>
      <Skeleton w={w} h={h} />
    </span>
  );
}

/** A line with an icon above it, as the card's icon rows lay out. */
function IconLine({ w }: { w: number | string }) {
  return (
    <>
      <Skeleton w={14} h={14} />
      <Line w={w} />
    </>
  );
}

/** Same elements and classes as DoctorCard, so each block already has its final box at every breakpoint. */
export function DoctorCardSkeleton() {
  return (
    <div className={s.card} aria-hidden="true">
      <div className={s.top}>
        <Skeleton w={44} h={44} r={3} />
        <div className={s.who} style={{ flex: 1 }}>
          <h3>
            <Line w="60%" h={18} />
          </h3>
          <p>
            <Line w="45%" />
          </p>
          <p>
            <IconLine w="70%" />
          </p>
        </div>
      </div>

      <ul className={s.meta}>
        <li>
          <Line w={130} />
        </li>
        <li>
          <IconLine w={70} />
        </li>
        <li>
          <IconLine w={100} />
        </li>
      </ul>

      <div className={s.fees}>
        <span>
          <Line w={130} />
        </span>
        <span>
          <IconLine w={120} />
        </span>
      </div>

      <p className={`${s.insure} ${s.line}`}>
        <Skeleton w={180} h={12} />
      </p>

      <div className={s.next}>
        <p>
          <IconLine w={150} />
        </p>
        <div className={s.quick}>
          <ChipSkeletons />
        </div>
      </div>
    </div>
  );
}
