import { amount } from '@pf/core/format';
import { useI18n } from '@pf/core/react/i18n';
import { useQuery } from '@pf/core/react/query';
import { navigate, usePageMeta, useLocation } from '@pf/core/react/router';
import { useMemo, useState } from 'react';
import { diffDays, isDate, today } from '../api/stay';
import { api } from '../api/services';
import type { Amenity, Category, UnitQuery } from '../api/types';
import { AMENITY_ICON } from '../components/amenities';
import { Icon } from '../components/Icon';
import { DatesLabel, TripBar } from '../components/TripBar';
import { Button, Dialog, EmptyState, ErrorState, Pagination } from '../components/ui';
import { UnitCard, UnitCardSkeleton } from '../components/UnitCard';
import { CATEGORY_ICON } from '../components/UnitArt';
import p from './pages.module.css';

const CATS: Category[] = ['chalet', 'resthouse', 'camp', 'farm', 'apartment'];
const FILTER_AMENITIES: Amenity[] = ['privatePool', 'heatedPool', 'kidsPool', 'womenSection', 'outdoorMajlis', 'firepit', 'bbq', 'football', 'trampoline', 'view', 'wifi', 'screen'];
const SORTS = ['recommended', 'price_asc', 'price_desc', 'rating'] as const;
const MAX_PRICES = [500, 800, 1200, 2000];

function read(q: URLSearchParams): UnitQuery {
  const list = <T extends string>(k: string) => (q.get(k) ? (q.get(k)!.split(',').filter(Boolean) as T[]) : undefined);
  const checkIn = q.get('checkIn');
  const checkOut = q.get('checkOut');
  const datesOk = isDate(checkIn) && isDate(checkOut) && checkIn >= today() && checkOut > checkIn;
  return {
    city: q.get('city') || undefined,
    category: list<Category>('category'),
    checkIn: datesOk ? checkIn! : undefined,
    checkOut: datesOk ? checkOut! : undefined,
    guests: Number(q.get('guests')) || undefined,
    pool: q.get('pool') === 'private' ? 'private' : undefined,
    audience: (q.get('audience') as UnitQuery['audience']) || undefined,
    amenities: list<Amenity>('amenities'),
    maxPrice: Number(q.get('maxPrice')) || undefined,
    instant: q.get('instant') === 'true' || undefined,
    sort: (q.get('sort') as UnitQuery['sort']) || undefined,
    page: Number(q.get('page')) || 1,
  };
}

function write(q: UnitQuery) {
  const out = new URLSearchParams();
  const put = (k: string, v: unknown) => v !== undefined && v !== null && v !== '' && !(Array.isArray(v) && !v.length) && out.set(k, Array.isArray(v) ? v.join(',') : String(v));
  put('city', q.city);
  put('category', q.category);
  put('checkIn', q.checkIn);
  put('checkOut', q.checkOut);
  put('guests', q.guests);
  put('pool', q.pool);
  put('audience', q.audience);
  put('amenities', q.amenities);
  put('maxPrice', q.maxPrice);
  put('instant', q.instant ? 'true' : undefined);
  put('sort', q.sort);
  if (q.page && q.page > 1) put('page', q.page);
  return out.toString();
}

export default function Search() {
  const { t, lang } = useI18n();
  const { query } = useLocation();
  const q = useMemo(() => read(query), [query]);
  const go = (patch: Partial<UnitQuery>, keepPage = false) => navigate(`/search?${write({ ...q, ...patch, page: keepPage ? patch.page : 1 })}`, { replace: true, keepScroll: !keepPage, transition: false });
  const res = useQuery(`units:${write(q)}`, () => api.stays.units(q));
  const [filters, setFilters] = useState(false);
  const stay = q.checkIn && q.checkOut ? { checkIn: q.checkIn, checkOut: q.checkOut } : null;
  const title = q.city ? t('search.titleCity', { city: t(`city.${q.city}`) }) : t('search.title');
  usePageMeta(title, t('app.name'));
  const toggle = <T extends string>(arr: T[] | undefined, v: T) => (arr?.includes(v) ? arr.filter((x) => x !== v) : [...(arr ?? []), v]);
  const extra = (q.amenities?.length ?? 0) + (q.maxPrice ? 1 : 0);
  const any = !!(q.category?.length || q.pool || q.audience || q.instant || extra);

  return (
    <div className={`container ${p.page}`}>
      <TripBar key={q.city ?? ''} city={q.city ?? ''} compact onSearch={(x) => go({ city: x.city || undefined, checkIn: x.checkIn && x.checkOut ? x.checkIn : undefined, checkOut: x.checkIn && x.checkOut ? x.checkOut! : undefined, guests: x.guests })} />

      <div className={p.chipsRow} role="toolbar" aria-label={t('search.filters')}>
        {CATS.map((c) => (
          <button key={c} className={p.chip} aria-pressed={!!q.category?.includes(c)} onClick={() => go({ category: toggle(q.category, c) })}>
            <Icon name={CATEGORY_ICON[c]} size={16} /> {t(`cat.${c}s`)}
          </button>
        ))}
        <span className={p.chipSep} aria-hidden="true" />
        <button className={p.chip} aria-pressed={q.pool === 'private'} onClick={() => go({ pool: q.pool ? undefined : 'private' })}>
          <Icon name="pool" size={16} /> {t('search.privatePool')}
        </button>
        <button className={p.chip} aria-pressed={!!q.instant} onClick={() => go({ instant: q.instant ? undefined : true })}>
          <Icon name="bolt" size={16} /> {t('card.instant')}
        </button>
        <button className={p.chip} aria-pressed={q.audience === 'families'} onClick={() => go({ audience: q.audience === 'families' ? undefined : 'families' })}>
          <Icon name="child" size={16} /> {t('aud.families')}
        </button>
        <button className={p.chip} aria-pressed={q.audience === 'singles'} onClick={() => go({ audience: q.audience === 'singles' ? undefined : 'singles' })}>
          <Icon name="users" size={16} /> {t('aud.singles')}
        </button>
        <button className={p.chip} onClick={() => setFilters(true)} aria-haspopup="dialog" data-count={extra || undefined}>
          <Icon name="sliders" size={16} /> {t('search.more')}
          {extra > 0 && <b className="num">{extra}</b>}
        </button>
      </div>

      <div className={p.resultsHead}>
        <div>
          <h1>{title}</h1>
          <p className={p.sub} aria-live="polite">
            {res.data ? t('search.results', { n: amount(res.data.total, lang) }) : ' '}
            {stay && (
              <>
                {' · '}
                <DatesLabel checkIn={stay.checkIn} checkOut={stay.checkOut} />
              </>
            )}
          </p>
        </div>
        <label className={p.sort}>
          <span>{t('search.sort')}</span>
          <select value={q.sort ?? 'recommended'} onChange={(e) => go({ sort: e.target.value as UnitQuery['sort'] })}>
            {SORTS.map((x) => (
              <option key={x} value={x}>
                {t(`search.sort.${x}`)}
              </option>
            ))}
          </select>
        </label>
      </div>
      {stay && <p className={p.stayNote}>{t('search.stayNote', { n: diffDays(stay.checkIn, stay.checkOut) })}</p>}

      {res.status === 'error' ? (
        <ErrorState error={res.error} onRetry={res.refetch} />
      ) : res.data && !res.data.items.length ? (
        <EmptyState
          art={<Icon name="tent" size={44} />}
          title={t('search.empty.title')}
          body={stay ? t('search.empty.dates') : t('search.empty.body')}
          action={any ? <Button variant="outline" onClick={() => navigate(`/search?${write({ city: q.city, checkIn: q.checkIn, checkOut: q.checkOut, guests: q.guests })}`, { replace: true })}>{t('search.clear')}</Button> : undefined}
        />
      ) : (
        <div className={p.grid} aria-busy={res.status === 'loading' || res.refreshing || undefined}>
          {res.data ? res.data.items.map((u, i) => <UnitCard key={u.id} u={u} index={i} stay={stay} href={`/stay/${u.slug}${stay ? `?checkIn=${stay.checkIn}&checkOut=${stay.checkOut}` : ''}`} />) : Array.from({ length: 8 }, (_, i) => <UnitCardSkeleton key={i} />)}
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

      <Dialog open={filters} onClose={() => setFilters(false)} title={t('search.more')}>
        <div className={p.filterBody}>
          <fieldset>
            <legend>{t('search.maxPrice')}</legend>
            <div className={p.chips}>
              {[0, ...MAX_PRICES].map((v) => (
                <button key={v} aria-pressed={(q.maxPrice ?? 0) === v} onClick={() => go({ maxPrice: v || undefined })} className="num">
                  {v ? t('search.upTo', { n: amount(v, lang) }) : t('common.any')}
                </button>
              ))}
            </div>
          </fieldset>
          <fieldset>
            <legend>{t('search.amenities')}</legend>
            <div className={p.chips}>
              {FILTER_AMENITIES.map((a) => (
                <button key={a} aria-pressed={!!q.amenities?.includes(a)} onClick={() => go({ amenities: toggle(q.amenities, a) })}>
                  <Icon name={AMENITY_ICON[a]} size={15} /> {t(`am.${a}`)}
                </button>
              ))}
            </div>
          </fieldset>
        </div>
        <div className={p.dialogFoot}>
          <Button variant="quiet" onClick={() => go({ amenities: undefined, maxPrice: undefined })} disabled={!extra}>
            {t('search.clear')}
          </Button>
          <Button onClick={() => setFilters(false)}>{res.data ? t('search.show', { n: res.data.total }) : t('common.done')}</Button>
        </div>
      </Dialog>
    </div>
  );
}
