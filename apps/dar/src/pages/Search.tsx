import { propsLabel } from '../components/format';
import { amount } from '@pf/core/format';
import { useI18n } from '@pf/core/react/i18n';
import { invalidate, useQuery } from '@pf/core/react/query';
import { navigate, usePageMeta, useLocation } from '@pf/core/react/router';
import { toast } from '@pf/core/react/toast';
import { useEffect, useMemo, useRef, useState } from 'react';
import { api } from '../api/services';
import type { Feature, ListingQuery, PropertyType } from '../api/types';
import { CityMap, type Box } from '../components/CityMap';
import { Icon } from '../components/Icon';
import { ListingCard, ListingCardSkeleton } from '../components/ListingCard';
import { Button, Dialog, EmptyState, ErrorState, Field, Pagination } from '../components/ui';
import { CITY_IDS, filterCount, readQuery, toSearch } from '../state/query';
import { useUser } from '../state/session';
import p from './pages.module.css';

const TYPES: PropertyType[] = ['apartment', 'villa', 'floor', 'townhouse', 'land'];
const FEATURES: Feature[] = ['furnished', 'pool', 'elevator', 'parking', 'maidRoom', 'driverRoom', 'annex', 'basement', 'garden', 'centralAC', 'kitchen'];
const SORTS = ['newest', 'price_asc', 'price_desc', 'area_desc', 'deal'] as const;
const SALE_PRICES = [500_000, 750_000, 1_000_000, 1_500_000, 2_000_000, 3_000_000, 5_000_000];
const RENT_PRICES = [25_000, 40_000, 60_000, 80_000, 120_000, 180_000];

export default function Search() {
  const { t, l, lang } = useI18n();
  const { query: raw } = useLocation();
  const q = useMemo(() => readQuery(raw), [raw]);
  const user = useUser();
  const go = (patch: Partial<ListingQuery>, keepPage = false) => navigate(`/search?${toSearch({ ...q, ...patch, page: keepPage ? patch.page : 1 })}`, { replace: true, keepScroll: true, transition: false });

  usePageMeta(t('search.title', { purpose: t(`purpose.${q.purpose}`), city: t(`city.${q.city}`) }), t('app.name'));

  const key = toSearch({ ...q, page: undefined, bbox: undefined });
  const cities = useQuery('cities', api.market.cities, { staleMs: 300_000 });
  const results = useQuery(`listings:${toSearch(q)}`, () => api.market.listings(q));
  const pins = useQuery(`pins:${key}`, () => api.market.pins(q));
  const districts = cities.data?.find((c) => c.id === q.city)?.districts ?? [];

  const [hover, setHover] = useState<string | null>(null);
  const [view, setView] = useState<'list' | 'map'>('list');
  const [filters, setFilters] = useState(false);
  const [moved, setMoved] = useState<Box | null>(null);
  const [saveOpen, setSaveOpen] = useState(false);
  const listTop = useRef<HTMLDivElement>(null);

  // the map is re-centred when the city changes
  useEffect(() => setMoved(null), [q.city]);

  const pinsInView = (pins.data ?? []).map((x) => ({ id: x.id, at: x.location, price: x.price, purpose: x.purpose }));
  const prices = q.purpose === 'rent' ? RENT_PRICES : SALE_PRICES;
  const count = filterCount(q);
  const total = results.data?.total;

  const toggle = <T extends string>(arr: T[] | undefined, v: T) => (arr?.includes(v) ? arr.filter((x) => x !== v) : [...(arr ?? []), v]);

  const filterPanel = (
    <div className={p.filterBody}>
      <fieldset>
        <legend>{t('search.type')}</legend>
        <div className={p.checks}>
          {TYPES.filter((x) => !(q.purpose === 'rent' && x === 'land')).map((x) => (
            <label key={x} className={p.check}>
              <input type="checkbox" checked={!!q.type?.includes(x)} onChange={() => go({ type: toggle(q.type, x) })} />
              <span>{t(`type.${x}`)}</span>
            </label>
          ))}
        </div>
      </fieldset>
      <fieldset>
        <legend>{t('search.district')}</legend>
        <div className={p.checks}>
          {districts.map((d) => (
            <label key={d.id} className={p.check}>
              <input type="checkbox" checked={!!q.district?.includes(d.id)} onChange={() => go({ district: toggle(q.district, d.id) })} />
              <span>{l(d.name)}</span>
            </label>
          ))}
        </div>
      </fieldset>
      <fieldset>
        <legend>{t('search.price')}</legend>
        <div className={p.range}>
          <select aria-label={`${t('search.price')} ${t('search.min')}`} value={q.minPrice ?? ''} onChange={(e) => go({ minPrice: e.target.value ? +e.target.value : undefined })}>
            <option value="">{t('search.min')}</option>
            {prices.map((v) => (
              <option key={v} value={v}>
                {amount(v, lang)}
              </option>
            ))}
          </select>
          <span aria-hidden="true">{t('search.max')}</span>
          <select aria-label={`${t('search.price')} ${t('search.max')}`} value={q.maxPrice ?? ''} onChange={(e) => go({ maxPrice: e.target.value ? +e.target.value : undefined })}>
            <option value="">{t('search.max')}</option>
            {prices.map((v) => (
              <option key={v} value={v}>
                {amount(v, lang)}
              </option>
            ))}
          </select>
        </div>
      </fieldset>
      {!(q.type?.length === 1 && q.type[0] === 'land') && (
        <fieldset>
          <legend>{t('search.beds')}</legend>
          <div className={p.chips}>
            {[0, 2, 3, 4, 5].map((n) => (
              <button key={n} type="button" aria-pressed={(q.beds ?? 0) === n} onClick={() => go({ beds: n || undefined })} className="num">
                {n ? t('search.plus', { n }) : t('common.any')}
              </button>
            ))}
          </div>
        </fieldset>
      )}
      <fieldset>
        <legend>{t('search.area')}</legend>
        <div className={p.range}>
          <input type="number" inputMode="numeric" min={0} placeholder={t('search.min')} aria-label={`${t('search.area')} ${t('search.min')}`} defaultValue={q.minArea ?? ''} onBlur={(e) => go({ minArea: e.target.value ? +e.target.value : undefined })} />
          <span aria-hidden="true">{t('search.max')}</span>
          <input type="number" inputMode="numeric" min={0} placeholder={t('search.max')} aria-label={`${t('search.area')} ${t('search.max')}`} defaultValue={q.maxArea ?? ''} onBlur={(e) => go({ maxArea: e.target.value ? +e.target.value : undefined })} />
        </div>
      </fieldset>
      <fieldset>
        <legend>{t('search.features')}</legend>
        <div className={p.checks}>
          {FEATURES.map((f) => (
            <label key={f} className={p.check}>
              <input type="checkbox" checked={!!q.features?.includes(f)} onChange={() => go({ features: toggle(q.features, f) })} />
              <span>{t(`feature.${f}`)}</span>
            </label>
          ))}
        </div>
      </fieldset>
    </div>
  );

  return (
    <div className={p.searchPage} data-view={view}>
      <div className={p.searchBar}>
        <div className={p.seg} role="radiogroup" aria-label={t('wz.purpose')}>
          {(['sale', 'rent'] as const).map((x) => (
            <button key={x} role="radio" aria-checked={q.purpose === x} onClick={() => go({ purpose: x, minPrice: undefined, maxPrice: undefined, type: q.type?.filter((y) => !(x === 'rent' && y === 'land')) })}>
              {t(x === 'sale' ? 'nav.buy' : 'nav.rent')}
            </button>
          ))}
        </div>
        <select className={p.citySelect} aria-label={t('home.where')} value={q.city} onChange={(e) => go({ city: e.target.value, district: undefined, bbox: undefined })}>
          {CITY_IDS.map((c) => (
            <option key={c} value={c}>
              {t(`city.${c}`)}
            </option>
          ))}
        </select>
        <button className={p.filterBtn} data-side data-hotkey-search onClick={() => setFilters(true)} aria-haspopup="dialog">
          <Icon name="sliders" size={18} /> {t('search.filters')}
          {count > 0 && <b className="num">{count}</b>}
        </button>
        <Button variant="outline" size="sm" className={p.saveBtn} onClick={() => (user ? setSaveOpen(true) : navigate('/login?next=' + encodeURIComponent('/search?' + toSearch(q))))}>
          <Icon name="bell" size={16} /> {t('search.save')}
        </Button>
      </div>

      <div className={p.split}>
        <aside className={`${p.filterSide} filter-side`} aria-label={t('search.filters')}>
          {filterPanel}
        </aside>
        <section className={p.results} aria-labelledby="h-results" ref={listTop}>
          <div className={p.resultsHead}>
            <div>
              <h1 id="h-results">{t('search.title', { purpose: t(`purpose.${q.purpose}`), city: t(`city.${q.city}`) })}</h1>
              <p className="num" aria-live="polite">
                {total === undefined ? ' ' : propsLabel(total, lang)}
                {q.bbox && (
                  <button className={p.areaChip} onClick={() => go({ bbox: undefined })}>
                    {t('search.areaOn')} <Icon name="x" size={14} />
                  </button>
                )}
              </p>
            </div>
            <label className={p.sort}>
              <span>{t('search.sort')}</span>
              <select value={q.sort ?? 'newest'} onChange={(e) => go({ sort: e.target.value as ListingQuery['sort'] })}>
                {SORTS.map((x) => (
                  <option key={x} value={x}>
                    {t(`search.sort.${x}`)}
                  </option>
                ))}
              </select>
            </label>
          </div>
          {count > 0 && (
            <button className={p.clear} onClick={() => navigate(`/search?${toSearch({ city: q.city, purpose: q.purpose })}`, { replace: true })}>
              {t('search.clear')}
            </button>
          )}
          {results.status === 'error' ? (
            <ErrorState error={results.error} onRetry={results.refetch} />
          ) : results.data && !results.data.items.length ? (
            <EmptyState art={<Icon name="map" size={44} />} title={t('search.empty.title')} body={t('search.empty.body')} action={<Button variant="outline" onClick={() => navigate(`/search?${toSearch({ city: q.city, purpose: q.purpose })}`, { replace: true })}>{t('search.clear')}</Button>} />
          ) : (
            <div className={p.resultGrid} aria-busy={results.status === 'loading' || results.refreshing || undefined}>
              {results.data ? results.data.items.map((x) => <ListingCard key={x.id} l={x} active={hover === x.id} onHover={setHover} />) : Array.from({ length: 6 }, (_, i) => <ListingCardSkeleton key={i} />)}
            </div>
          )}
          {results.data && (
            <Pagination
              page={results.data.page}
              pages={results.data.pages}
              onPage={(n) => {
                go({ page: n }, true);
                listTop.current?.scrollIntoView({ block: 'start' });
              }}
            />
          )}
        </section>

        <aside className={p.mapCol} aria-label={t('search.map')}>
          {districts.length ? (
            <CityMap
              key={q.city}
              className={p.searchMap}
              districts={districts}
              pins={pinsInView}
              active={hover}
              onHover={setHover}
              onSelect={(id) => navigate(`/l/${id}`)}
              highlight={q.district}
              label={`${t('search.map')}، ${t(`city.${q.city}`)}`}
              onViewChange={(box, byUser) => byUser && setMoved(box)}
            />
          ) : (
            <div className={p.searchMap} style={{ background: 'var(--map-land)', borderRadius: 6 }} />
          )}
          {moved && (
            <button
              className={p.thisArea}
              onClick={() => {
                go({ bbox: moved });
                setMoved(null);
              }}
            >
              <Icon name="search" size={16} /> {t('search.thisArea')}
            </button>
          )}
        </aside>
      </div>

      <button className={p.viewToggle} onClick={() => setView(view === 'list' ? 'map' : 'list')}>
        <Icon name={view === 'list' ? 'map' : 'list'} size={18} /> {view === 'list' ? t('search.map') : t('search.list')}
      </button>

      <Dialog open={filters} onClose={() => setFilters(false)} title={t('search.filters')}>
        {filterPanel}
        <div className={p.dialogFoot}>
          <Button variant="quiet" onClick={() => navigate(`/search?${toSearch({ city: q.city, purpose: q.purpose })}`, { replace: true })} disabled={!count}>
            {t('search.clear')}
          </Button>
          <Button onClick={() => setFilters(false)}>{total === undefined ? t('common.close') : t('search.show', { n: propsLabel(total, lang) })}</Button>
        </div>
      </Dialog>

      <SaveSearch open={saveOpen} onClose={() => setSaveOpen(false)} q={q} suggested={`${t(`purpose.${q.purpose}`)} · ${t(`city.${q.city}`)}${q.type?.length ? ' · ' + q.type.map((x) => t(`type.${x}`)).join('، ') : ''}`} />
    </div>
  );
}

function SaveSearch({ open, onClose, q, suggested }: { open: boolean; onClose: () => void; q: ListingQuery; suggested: string }) {
  const { t } = useI18n();
  const [name, setName] = useState(suggested);
  const [alerts, setAlerts] = useState(true);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string>();
  useEffect(() => {
    if (open) setName(suggested);
  }, [open, suggested]);
  return (
    <Dialog open={open} onClose={onClose} title={t('search.save')}>
      <form
        className={p.form}
        onSubmit={async (e) => {
          e.preventDefault();
          if (!name.trim()) return setErr(t('v.REQUIRED'));
          setBusy(true);
          try {
            await api.me.saveSearch({ name: name.trim(), query: { ...q, page: undefined }, alerts });
            invalidate('searches');
            toast(t('search.saved'), { action: { label: t('saved.open'), run: () => navigate('/saved?tab=searches') } });
            onClose();
          } catch (x) {
            toast((x as { code?: string }).code === 'LIMIT_REACHED' ? t('search.limit') : t('error.generic'), { tone: 'err' });
          } finally {
            setBusy(false);
          }
        }}
      >
        <Field label={t('search.saveName')} value={name} onChange={(e) => (setName(e.target.value), setErr(undefined))} error={err} maxLength={60} autoFocus />
        <label className={p.check}>
          <input type="checkbox" checked={alerts} onChange={(e) => setAlerts(e.target.checked)} />
          <span>{t('search.alerts')}</span>
        </label>
        <Button type="submit" loading={busy} block>
          {t('common.save')}
        </Button>
      </form>
    </Dialog>
  );
}
