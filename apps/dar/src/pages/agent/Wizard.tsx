import { amount, sar } from '@pf/core/format';
import { useI18n } from '@pf/core/react/i18n';
import { invalidate, useQuery } from '@pf/core/react/query';
import { navigate } from '@pf/core/react/router';
import { toast } from '@pf/core/react/toast';
import { useState } from 'react';
import { api } from '../../api/services';
import type { Agency, District, Facing, Feature, ListingInput, PropertyType, Purpose } from '../../api/types';
import { CityMap } from '../../components/CityMap';
import { Icon } from '../../components/Icon';
import { PropertyArt } from '../../components/PropertyArt';
import { Button, Field, SelectField, Skeleton } from '../../components/ui';
import { PlotSketch } from '../../components/PlotSketch';
import a from './agent.module.css';

const STEPS = ['basics', 'location', 'details', 'price'] as const;
type Step = (typeof STEPS)[number];
const TYPES: PropertyType[] = ['apartment', 'villa', 'floor', 'townhouse', 'land'];
const FACINGS: Facing[] = ['north', 'south', 'east', 'west', 'corner'];
const FEATURES: Feature[] = ['furnished', 'pool', 'elevator', 'parking', 'maidRoom', 'driverRoom', 'annex', 'basement', 'garden', 'centralAC', 'kitchen'];
const PALETTES: [string, string][] = [
  ['#e9dcc4', '#8a6a3a'],
  ['#dfe6ee', '#3d5a80'],
  ['#efe2d6', '#a0522d'],
  ['#e4e9df', '#5b7553'],
];

/** which step owns each server-side validation field, so a 422 jumps back to it */
const FIELD_STEP: Record<string, Step> = { purpose: 'basics', type: 'basics', district: 'location', location: 'location', area: 'details', bedrooms: 'details', bathrooms: 'details', 'description.ar': 'details', price: 'price', rentPayments: 'price', adLicense: 'price' };

type Draft = Omit<ListingInput, 'location' | 'district' | 'description'> & { location: { x: number; y: number } | null; district: string; descAr: string; descEn: string };

const nearest = (ds: District[], p: { x: number; y: number }) => ds.reduce((best, d) => (Math.hypot(d.at.x - p.x, d.at.y - p.y) < Math.hypot(best.at.x - p.x, best.at.y - p.y) ? d : best), ds[0]);

export function Wizard({ agency }: { agency: Agency }) {
  const { t, l, lang } = useI18n();
  const cities = useQuery('cities', api.market.cities, { staleMs: 300_000 });
  const districts = cities.data?.find((c) => c.id === agency.city)?.districts ?? [];
  const [step, setStep] = useState<Step>('basics');
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState(false);
  const [d, setD] = useState<Draft>({
    purpose: 'sale',
    type: 'apartment',
    city: agency.city,
    district: '',
    location: null,
    price: 0,
    rentPayments: [1, 2],
    area: 180,
    landArea: null,
    bedrooms: 3,
    bathrooms: 3,
    livingRooms: 1,
    age: 0,
    facing: 'north',
    streetWidth: 20,
    features: ['parking', 'centralAC'],
    descAr: '',
    descEn: '',
    adLicense: '',
  });
  const set = <K extends keyof Draft>(k: K, v: Draft[K]) => {
    setD((x) => ({ ...x, [k]: v }));
    setErrors((e) => {
      const { [k as string]: _gone, ...rest } = e;
      return rest;
    });
  };
  const i = STEPS.indexOf(step);
  const district = districts.find((x) => x.id === d.district);
  const median = district ? (d.type === 'land' ? district.land : d.purpose === 'sale' ? district.sale : district.rent) : null;
  const suggest = median ? [Math.round((median * d.area * 0.9) / 1000) * 1000, Math.round((median * d.area * 1.1) / 1000) * 1000] : null;
  const isLand = d.type === 'land';
  const err = (k: string) => (errors[k] ? t(`v.${errors[k]}`) : undefined);

  const check = (s: Step) => {
    const e: Record<string, string> = {};
    if (s === 'location' && !d.location) e.location = 'REQUIRED';
    if (s === 'details') {
      if (!(d.area >= 30 && d.area <= 20000)) e.area = 'RANGE';
      if (!d.descAr.trim()) e['description.ar'] = 'REQUIRED';
    }
    if (s === 'price') {
      if (!(d.price > 0)) e.price = 'RANGE';
      if (!/^71\d{8}$/.test(d.adLicense)) e.adLicense = 'FORMAT';
      if (d.purpose === 'rent' && !d.rentPayments?.length) e.rentPayments = 'REQUIRED';
    }
    setErrors(e);
    return !Object.keys(e).length;
  };

  const publish = async () => {
    if (!STEPS.every((s) => check(s) || (setStep(s), false))) return;
    setBusy(true);
    try {
      const body: ListingInput = {
        ...d,
        location: d.location!,
        landArea: isLand ? null : d.landArea,
        rentPayments: d.purpose === 'rent' ? d.rentPayments : undefined,
        bedrooms: isLand ? 0 : d.bedrooms,
        bathrooms: isLand ? 0 : d.bathrooms,
        livingRooms: isLand ? 0 : d.livingRooms,
        description: { ar: d.descAr.trim(), en: d.descEn.trim() || d.descAr.trim() },
      };
      const created = await api.agent.create(body);
      ['agent:', 'listings:', 'pins:', 'cities', 'home:'].forEach(invalidate);
      toast(t('wz.published'), { action: { label: t('wz.preview'), run: () => navigate(`/l/${created.id}`) } });
      navigate('/agent/listings');
    } catch (x) {
      const details = (x as { details?: Record<string, string> }).details;
      if (details) {
        setErrors(details);
        const first = Object.keys(details).map((k) => FIELD_STEP[k]).find(Boolean);
        if (first) setStep(first);
      } else toast(t('error.generic'), { tone: 'err' });
    } finally {
      setBusy(false);
    }
  };

  return (
    <>
      <header className={a.head}>
        <h1>{t('wz.title')}</h1>
      </header>
      <ol className={a.steps}>
        {STEPS.map((s, n) => (
          <li key={s} data-state={n < i ? 'done' : n === i ? 'now' : undefined} aria-current={n === i ? 'step' : undefined}>
            <button onClick={() => n < i && setStep(s)} disabled={n > i}>
              <span className="num">{n < i ? <Icon name="check" size={14} /> : n + 1}</span>
              {t(`wz.step.${s}`)}
            </button>
          </li>
        ))}
      </ol>

      <div className={a.wizard}>
        <form
          className={a.wizardForm}
          onSubmit={(e) => {
            e.preventDefault();
            if (step === 'price') return publish();
            if (check(step)) setStep(STEPS[i + 1]);
          }}
          noValidate
        >
          {step === 'basics' && (
            <>
              <fieldset>
                <legend>{t('wz.purpose')}</legend>
                <div className={a.choice}>
                  {(['sale', 'rent'] as Purpose[]).map((p) => (
                    <button key={p} type="button" aria-pressed={d.purpose === p} onClick={() => (set('purpose', p), p === 'rent' && d.type === 'land' && set('type', 'apartment'))}>
                      {t(`purpose.${p}`)}
                    </button>
                  ))}
                </div>
              </fieldset>
              <fieldset>
                <legend>{t('wz.type')}</legend>
                <div className={a.typeGrid}>
                  {TYPES.filter((x) => !(d.purpose === 'rent' && x === 'land')).map((x, n) => (
                    <button key={x} type="button" aria-pressed={d.type === x} onClick={() => set('type', x)}>
                      <PropertyArt type={x} palette={PALETTES[n % PALETTES.length]} seed={'wz' + x} />
                      <span>{t(`type.${x}`)}</span>
                    </button>
                  ))}
                </div>
              </fieldset>
            </>
          )}

          {step === 'location' && (
            <fieldset>
              <legend>
                {d.location ? (
                  <span className={a.pinned}>
                    <Icon name="check" size={16} /> {t('wz.pinned')}: {district ? l(district.name) : ''}
                  </span>
                ) : (
                  t('wz.pin')
                )}
              </legend>
              {districts.length ? (
                <CityMap
                  className={a.pickMap}
                  districts={districts}
                  picked={d.location}
                  highlight={d.district ? [d.district] : []}
                  onPick={(pt) => {
                    set('location', pt);
                    set('district', nearest(districts, pt).id);
                  }}
                  label={t('wz.pin')}
                />
              ) : (
                <Skeleton h={360} r={4} />
              )}
              {errors.location && (
                <p className={a.err} role="alert">
                  {err('location')}
                </p>
              )}
              {d.location && (
                <SelectField label={t('wz.district')} value={d.district} onChange={(e) => set('district', e.target.value)} error={err('district')}>
                  {districts.map((x) => (
                    <option key={x.id} value={x.id}>
                      {l(x.name)}
                    </option>
                  ))}
                </SelectField>
              )}
            </fieldset>
          )}

          {step === 'details' && (
            <>
              <div className={a.fieldGrid}>
                <Field label={`${t('l.area')} (${t('common.m2')})`} type="number" inputMode="numeric" value={d.area || ''} onChange={(e) => set('area', +e.target.value)} error={err('area')} />
                {(d.type === 'villa' || d.type === 'townhouse') && <Field label={`${t('l.landArea')} (${t('common.m2')})`} type="number" inputMode="numeric" value={d.landArea ?? ''} onChange={(e) => set('landArea', e.target.value ? +e.target.value : null)} />}
                {!isLand && (
                  <>
                    <Counter label={t('l.bedrooms')} value={d.bedrooms} onChange={(n) => set('bedrooms', n)} min={1} max={10} />
                    <Counter label={t('l.bathrooms')} value={d.bathrooms} onChange={(n) => set('bathrooms', n)} min={1} max={10} />
                    <Counter label={t('l.living')} value={d.livingRooms} onChange={(n) => set('livingRooms', n)} min={0} max={5} />
                    <Counter label={t('l.age')} value={d.age} onChange={(n) => set('age', n)} min={0} max={40} />
                  </>
                )}
                <SelectField label={t('l.facing')} value={d.facing} onChange={(e) => set('facing', e.target.value as Facing)}>
                  {FACINGS.map((f) => (
                    <option key={f} value={f}>
                      {t(`facing.${f}`)}
                    </option>
                  ))}
                </SelectField>
                <SelectField label={t('l.street')} value={d.streetWidth} onChange={(e) => set('streetWidth', +e.target.value)}>
                  {[10, 12, 15, 20, 25, 30, 40, 60].map((w) => (
                    <option key={w} value={w}>
                      {t('l.streetM', { n: w })}
                    </option>
                  ))}
                </SelectField>
              </div>
              {!isLand && (
                <fieldset>
                  <legend>{t('l.features')}</legend>
                  <div className={a.chips}>
                    {FEATURES.map((f) => (
                      <button key={f} type="button" aria-pressed={d.features.includes(f)} onClick={() => set('features', d.features.includes(f) ? d.features.filter((x) => x !== f) : [...d.features, f])}>
                        {t(`feature.${f}`)}
                      </button>
                    ))}
                  </div>
                </fieldset>
              )}
              <label className={a.textarea}>
                <span>{t('wz.descAr')}</span>
                <textarea rows={3} dir="rtl" value={d.descAr} onChange={(e) => set('descAr', e.target.value)} aria-invalid={!!errors['description.ar'] || undefined} maxLength={800} />
                {errors['description.ar'] && <small role="alert">{err('description.ar')}</small>}
              </label>
              <label className={a.textarea}>
                <span>
                  {t('wz.descEn')} <small>({t('common.optional')})</small>
                </span>
                <textarea rows={3} dir="ltr" value={d.descEn} onChange={(e) => set('descEn', e.target.value)} maxLength={800} />
              </label>
            </>
          )}

          {step === 'price' && (
            <>
              <Field label={`${d.purpose === 'sale' ? t('wz.priceSale') : t('wz.priceRent')} (${t('common.sar')})`} type="number" inputMode="numeric" value={d.price || ''} onChange={(e) => set('price', +e.target.value)} error={err('price')} hint={suggest ? t('wz.suggested', { range: `${amount(suggest[0], lang)} - ${amount(suggest[1], lang)}` }) : undefined} />
              {suggest && (
                <button type="button" className={a.suggest} onClick={() => set('price', Math.round((suggest[0] + suggest[1]) / 2 / 1000) * 1000)}>
                  <Icon name="trending" size={16} /> {sar(Math.round((suggest[0] + suggest[1]) / 2 / 1000) * 1000, lang)}
                </button>
              )}
              {d.purpose === 'rent' && (
                <fieldset>
                  <legend>{t('l.payments')}</legend>
                  <div className={a.chips}>
                    {([1, 2, 4] as const).map((n) => (
                      <button key={n} type="button" aria-pressed={!!d.rentPayments?.includes(n)} onClick={() => set('rentPayments', d.rentPayments?.includes(n) ? d.rentPayments.filter((x) => x !== n) : [...(d.rentPayments ?? []), n].sort())}>
                        {n <= 2 ? t(`l.payments.${n}`) : t('l.payments.n', { n })}
                      </button>
                    ))}
                  </div>
                  {errors.rentPayments && <p className={a.err}>{err('rentPayments')}</p>}
                </fieldset>
              )}
              <Field label={t('wz.license')} value={d.adLicense} onChange={(e) => set('adLicense', e.target.value.replace(/\D/g, '').slice(0, 10))} inputMode="numeric" dir="ltr" placeholder="71xxxxxxxx" hint={t('wz.licenseHint')} error={err('adLicense')} />
            </>
          )}

          <div className={a.wizardNav}>
            {i > 0 && (
              <Button type="button" variant="quiet" onClick={() => setStep(STEPS[i - 1])}>
                <Icon name="chevron-start" size={16} /> {t('common.back')}
              </Button>
            )}
            <Button type="submit" loading={busy}>
              {step === 'price' ? t('wz.publish') : t('common.next')} {step !== 'price' && <Icon name="chevron-end" size={16} />}
            </Button>
          </div>
        </form>

        <aside className={a.preview} aria-label={t('wz.preview')}>
          <span className={a.previewLabel}>{t('wz.preview')}</span>
          <div className={a.previewCard}>
            <PropertyArt type={d.type} palette={PALETTES[TYPES.indexOf(d.type) % PALETTES.length]} seed="preview" />
            <div>
              <b className="num">{d.price ? sar(d.price, lang) : '-'}</b>
              <p>
                {t(`type.${d.type}`)} {t(`purpose.${d.purpose}`)}
                {district ? ` · ${l(district.name)}` : ''}
              </p>
              <small className="num">
                {isLand ? '' : `${d.bedrooms} ${t('l.bedrooms')} · `}
                {amount(d.area || 0, lang)} {t('common.m2')}
              </small>
              <PlotSketch facing={d.facing} streetWidth={d.streetWidth} />
            </div>
          </div>
        </aside>
      </div>
    </>
  );
}

function Counter({ label, value, onChange, min, max }: { label: string; value: number; onChange: (n: number) => void; min: number; max: number }) {
  return (
    <div className={a.counter} role="group" aria-label={label}>
      <span>{label}</span>
      <div>
        <button type="button" onClick={() => onChange(Math.max(min, value - 1))} disabled={value <= min} aria-label={`${label} −`}>
          <Icon name="minus" size={14} />
        </button>
        <output className="num" aria-live="polite">
          {value}
        </output>
        <button type="button" onClick={() => onChange(Math.min(max, value + 1))} disabled={value >= max} aria-label={`${label} +`}>
          <Icon name="plus" size={14} />
        </button>
      </div>
    </div>
  );
}
