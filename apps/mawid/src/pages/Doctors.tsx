import { useI18n } from '@pf/core/react/i18n';
import { useQuery } from '@pf/core/react/query';
import { navigate, useLocation, usePageMeta } from '@pf/core/react/router';
import { useEffect, useMemo, useRef, useState } from 'react';
import { CITIES, INSURERS, SPECIALTIES } from '../api/clinic';
import { api } from '../api/services';
import type { City, DoctorQuery, Gender, Insurer, Language, SpecialtyId } from '../api/types';
import { DoctorCard, DoctorCardSkeleton } from '../components/DoctorCard';
import { Icon } from '../components/Icon';
import { SPECIALTY_ICON } from '../components/specialties';
import { Button, Dialog, EmptyState, ErrorState, Pagination, SelectField } from '../components/ui';
import { useDebounced } from '../lib/hooks';
import p from './pages.module.css';

const SORTS = ['recommended', 'rating', 'fee_asc', 'soonest'] as const;
const LANGS: Language[] = ['ar', 'en', 'ur', 'tl'];
const oneOf = <T extends string>(v: string | null, all: readonly T[]) => (v && (all as readonly string[]).includes(v) ? (v as T) : undefined);

function read(q: URLSearchParams): DoctorQuery {
  return {
    specialty: oneOf<SpecialtyId>(q.get('specialty'), SPECIALTIES.map((s) => s.id)),
    city: oneOf<City>(q.get('city'), CITIES.map((c) => c.id)),
    gender: oneOf<Gender>(q.get('gender'), ['female', 'male']),
    type: q.get('type') === 'video' ? 'video' : undefined,
    insurer: oneOf<Insurer>(q.get('insurer'), INSURERS.filter((i) => i.id !== 'none').map((i) => i.id)),
    language: oneOf<Language>(q.get('language'), LANGS),
    q: q.get('q')?.slice(0, 60) || undefined,
    sort: oneOf(q.get('sort'), SORTS),
    page: Number(q.get('page')) || 1,
  };
}

function write(q: DoctorQuery) {
  const out = new URLSearchParams();
  for (const k of ['specialty', 'city', 'gender', 'type', 'insurer', 'language', 'q', 'sort'] as const) if (q[k]) out.set(k, String(q[k]));
  if (q.page && q.page > 1) out.set('page', String(q.page));
  return out.toString();
}

export default function Doctors() {
  const { t, l } = useI18n();
  const { query } = useLocation();
  const q = useMemo(() => read(query), [query]);
  const go = (patch: Partial<DoctorQuery>, keepPage = false) => navigate(`/doctors?${write({ ...q, ...patch, page: keepPage ? patch.page : 1 })}`, { replace: true, keepScroll: !keepPage, transition: false });
  const res = useQuery(`doctors:${write({ ...q, limit: 12 })}`, () => api.directory.doctors({ ...q, limit: 12 }), { staleMs: 20_000 });
  const [filters, setFilters] = useState(false);

  // text search: typing is debounced into the URL, and the box follows URL changes (back button, clear)
  const [text, setText] = useState(q.q ?? '');
  const debounced = useDebounced(text);
  const qRef = useRef(q);
  qRef.current = q;
  useEffect(() => {
    if ((debounced.trim() || undefined) !== qRef.current.q) navigate(`/doctors?${write({ ...qRef.current, q: debounced.trim() || undefined, page: 1 })}`, { replace: true, keepScroll: true, transition: false });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [debounced]);
  useEffect(() => {
    setText((cur) => ((cur.trim() || undefined) === q.q ? cur : (q.q ?? '')));
  }, [q.q]);

  const title = q.specialty ? t(`spec.${q.specialty}`) : t('doctors.title');
  usePageMeta(title, t('app.name'));
  const extra = (q.city ? 1 : 0) + (q.insurer ? 1 : 0) + (q.language ? 1 : 0) + (q.gender === 'male' ? 1 : 0);
  const any = !!(q.specialty || q.city || q.gender || q.type || q.insurer || q.language || q.q);
  const active: [string, () => void][] = [];
  if (q.city) active.push([l(CITIES.find((c) => c.id === q.city)!.name), () => go({ city: undefined })]);
  if (q.insurer) active.push([l(INSURERS.find((c) => c.id === q.insurer)!.name), () => go({ insurer: undefined })]);
  if (q.language) active.push([t(`lang.${q.language}`), () => go({ language: undefined })]);
  if (q.gender === 'male') active.push([t('gender.male'), () => go({ gender: undefined })]);

  return (
    <div className={`container ${p.page}`}>
      <h1 className={p.pageTitle}>{title}</h1>
      <div className={p.searchRow}>
        <label className={p.searchBox}>
          <Icon name="search" size={18} />
          <input type="search" value={text} onChange={(e) => setText(e.target.value)} placeholder={t('doctors.searchPh')} aria-label={t('doctors.searchPh')} maxLength={60} />
        </label>
        <label className={p.sort}>
          <span>{t('doctors.sort')}</span>
          <select value={q.sort ?? 'recommended'} onChange={(e) => go({ sort: e.target.value as DoctorQuery['sort'] })}>
            {SORTS.map((x) => (
              <option key={x} value={x}>
                {t(`doctors.sort.${x}`)}
              </option>
            ))}
          </select>
        </label>
      </div>

      <div className={p.chipsRow} role="toolbar" aria-label={t('doctors.filters')}>
        {SPECIALTIES.map((s) => (
          <button key={s.id} className={p.chip} aria-pressed={q.specialty === s.id} onClick={() => go({ specialty: q.specialty === s.id ? undefined : s.id })}>
            <Icon name={SPECIALTY_ICON[s.id]} size={16} /> {l(s.name)}
          </button>
        ))}
        <span className={p.chipSep} aria-hidden="true" />
        <button className={p.chip} aria-pressed={q.gender === 'female'} onClick={() => go({ gender: q.gender === 'female' ? undefined : 'female' })}>
          <Icon name="women" size={16} /> {t('filter.female')}
        </button>
        <button className={p.chip} aria-pressed={q.type === 'video'} onClick={() => go({ type: q.type ? undefined : 'video' })}>
          <Icon name="video" size={16} /> {t('filter.video')}
        </button>
        <button className={p.chip} onClick={() => setFilters(true)} aria-haspopup="dialog" data-count={extra || undefined}>
          <Icon name="sliders" size={16} /> {t('filter.more')}
          {extra > 0 && <b className="num">{extra}</b>}
        </button>
      </div>

      {!!active.length && (
        <ul className={p.activeChips} aria-label={t('filter.active')}>
          {active.map(([label, off]) => (
            <li key={label}>
              <button onClick={off} aria-label={t('filter.remove', { name: label })}>
                {label} <Icon name="x" size={14} />
              </button>
            </li>
          ))}
        </ul>
      )}

      <p className={p.count} aria-live="polite">
        {res.data ? t('plural.doctorsFound', { n: res.data.total }) : ' '}
      </p>

      {res.status === 'error' ? (
        <ErrorState error={res.error} onRetry={res.refetch} />
      ) : res.data && !res.data.items.length ? (
        <EmptyState
          art={<Icon name="stethoscope" size={44} />}
          title={t('doctors.empty.title')}
          body={t('doctors.empty.body')}
          action={
            any ? (
              <Button variant="outline" onClick={() => navigate('/doctors', { replace: true, transition: false })}>
                {t('filter.clear')}
              </Button>
            ) : undefined
          }
        />
      ) : (
        <div className={p.grid} aria-busy={res.status === 'loading' || res.refreshing || undefined}>
          {res.data ? res.data.items.map((d, i) => <DoctorCard key={d.id} d={d} index={i} insurer={q.insurer} />) : Array.from({ length: 6 }, (_, i) => <DoctorCardSkeleton key={i} />)}
        </div>
      )}
      {res.data && (
        <Pagination
          page={res.data.page}
          pages={res.data.pages}
          onPage={(n) => {
            go({ page: n }, true);
            window.scrollTo({ top: 0 });
          }}
        />
      )}

      <Dialog open={filters} onClose={() => setFilters(false)} title={t('filter.more')}>
        <div className={p.filterBody}>
          <SelectField label={t('filter.city')} value={q.city ?? ''} onChange={(e) => go({ city: (e.target.value || undefined) as City | undefined })}>
            <option value="">{t('common.any')}</option>
            {CITIES.map((c) => (
              <option key={c.id} value={c.id}>
                {l(c.name)}
              </option>
            ))}
          </SelectField>
          <SelectField label={t('filter.insurer')} value={q.insurer ?? ''} onChange={(e) => go({ insurer: (e.target.value || undefined) as Insurer | undefined })}>
            <option value="">{t('common.any')}</option>
            {INSURERS.filter((i) => i.id !== 'none').map((i) => (
              <option key={i.id} value={i.id}>
                {l(i.name)}
              </option>
            ))}
          </SelectField>
          <SelectField label={t('filter.language')} value={q.language ?? ''} onChange={(e) => go({ language: (e.target.value || undefined) as Language | undefined })}>
            <option value="">{t('common.any')}</option>
            {LANGS.map((x) => (
              <option key={x} value={x}>
                {t(`lang.${x}`)}
              </option>
            ))}
          </SelectField>
          <SelectField label={t('filter.gender')} value={q.gender ?? ''} onChange={(e) => go({ gender: (e.target.value || undefined) as Gender | undefined })}>
            <option value="">{t('common.any')}</option>
            <option value="female">{t('gender.female')}</option>
            <option value="male">{t('gender.male')}</option>
          </SelectField>
        </div>
        <div className={p.dialogFoot}>
          <Button variant="quiet" onClick={() => go({ city: undefined, insurer: undefined, language: undefined, gender: undefined })} disabled={!extra && !q.gender}>
            {t('filter.clear')}
          </Button>
          <Button onClick={() => setFilters(false)}>{res.data ? t('filter.show', { n: res.data.total }) : t('common.done')}</Button>
        </div>
      </Dialog>
    </div>
  );
}
