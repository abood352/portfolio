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
export function DoctorCard({ d, index = 0, insurer }: { d: DoctorSummary; index?: number; insurer?: Insurer }) {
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
    <article className={s.card} style={{ animationDelay: `${Math.min(index, 8) * 45}ms` }}>
      <div className={s.top}>
        <Monogram name={l(d.name)} palette={d.clinic.palette} size={60} />
        <div className={s.who}>
          <h3>
            <Link to={href}>{l(d.name)}</Link>
          </h3>
          <p>
            {l(d.title)} · {t(`spec.${d.specialty}`)}
          </p>
          <p className={s.clinic}>
            <Icon name="pin" size={14} /> {l(d.clinic.name)}، {l(d.clinic.district)}
          </p>
        </div>
      </div>

      <ul className={s.meta}>
        <li>
          <Stars value={d.rating} size={13} /> <b className="num">{d.rating.toFixed(1)}</b> <span className="num">({t('plural.reviews', { n: d.reviews })})</span>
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
                : Array.from({ length: 3 }, (_, i) => <Skeleton key={i} h={34} r={10} />)}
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

export function DoctorCardSkeleton() {
  return (
    <div className={s.card} aria-hidden="true">
      <div className={s.top}>
        <Skeleton w={60} h={60} r={18} />
        <div className={s.who} style={{ flex: 1 }}>
          <Skeleton w="60%" h={18} />
          <Skeleton w="45%" h={13} />
          <Skeleton w="70%" h={13} />
        </div>
      </div>
      <Skeleton h={14} w="80%" />
      <Skeleton h={14} w="55%" />
      <Skeleton h={64} r={14} />
    </div>
  );
}
