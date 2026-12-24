import { amount, sar } from '@pf/core/format';
import { useI18n } from '@pf/core/react/i18n';
import { useId, useMemo, useState } from 'react';
import { affordableSalary, BROKERAGE, minDown, mortgage, RETT } from '../api/finance';
import { yearsLabel } from './format';
import s from './mortgage.module.css';

/**
 * Mortgage calculator under SAMA rules: first home finances up to 90%, otherwise 70%.
 * Every number re-computes as the sliders move; the curve shows the balance year by year.
 */
export function Mortgage({ price }: { price: number }) {
  const { t, lang } = useI18n();
  const id = useId();
  const [firstHome, setFirstHome] = useState(true);
  const [down, setDown] = useState(0.2);
  const [rate, setRate] = useState(5.2);
  const [years, setYears] = useState(25);
  const min = minDown(firstHome);
  const d = Math.max(down, min);
  const m = useMemo(() => mortgage({ price, down: d, rate, years }), [price, d, rate, years]);
  const rett = firstHome ? Math.max(0, price - 1_000_000) * RETT : price * RETT;
  const brokerage = price * BROKERAGE;

  // balance curve
  const W = 300;
  const H = 70;
  const pts = [m.principal, ...m.balance].map((b, i, arr) => `${(i / (arr.length - 1)) * W},${H - (b / (m.principal || 1)) * (H - 4)}`).join(' ');

  return (
    <section className={s.box} aria-labelledby={id}>
      <h2 id={id}>{t('mtg.title')}</h2>
      <label className={s.toggle}>
        <input type="checkbox" checked={firstHome} onChange={(e) => setFirstHome(e.target.checked)} />
        <span>{t('mtg.firstHome')}</span>
      </label>

      <div className={s.out} aria-live="polite">
        <span>{t('mtg.monthly')}</span>
        <b className="num">
          {amount(Math.round(m.monthly), lang)} <small>{t('common.sar')}</small>
        </b>
      </div>

      <Slider label={t('mtg.down')} value={d} min={min} max={0.6} step={0.01} onChange={setDown} display={`${Math.round(d * 100)}% · ${sar(Math.round(m.downPayment), lang)}`} hint={t('mtg.minDown', { n: Math.round(min * 100) })} />
      <Slider label={t('mtg.rate')} value={rate} min={2.5} max={9} step={0.05} onChange={setRate} display={`${rate.toFixed(2)}%`} />
      <Slider label={t('mtg.years')} value={years} min={5} max={30} step={1} onChange={setYears} display={yearsLabel(years, lang)} />

      <dl className={s.rows}>
        <div>
          <dt>{t('mtg.loan')}</dt>
          <dd className="num">{sar(Math.round(m.principal), lang)}</dd>
        </div>
        <div>
          <dt>{t('mtg.interest')}</dt>
          <dd className="num">{sar(Math.round(m.interest), lang)}</dd>
        </div>
        <div>
          <dt>{t('mtg.salary')}</dt>
          <dd className="num">{sar(affordableSalary(m.monthly), lang)}</dd>
        </div>
      </dl>

      <figure className={s.curve}>
        <svg viewBox={`0 0 ${W} ${H}`} preserveAspectRatio="none" aria-hidden="true">
          <polygon points={`0,${H} ${pts} ${W},${H}`} fill="var(--accent-soft)" />
          <polyline points={pts} fill="none" stroke="var(--accent)" strokeWidth="2" vectorEffect="non-scaling-stroke" />
        </svg>
        <figcaption>
          {t('mtg.balance')} · <span className="num">{yearsLabel(years, lang)}</span>
        </figcaption>
      </figure>

      <h3>{t('mtg.costs')}</h3>
      <dl className={s.rows}>
        <div>
          <dt>
            {t('mtg.rett')}
            {firstHome && <small>{t('mtg.rettExempt')}</small>}
          </dt>
          <dd className="num">{sar(Math.round(rett), lang)}</dd>
        </div>
        <div>
          <dt>{t('mtg.brokerage')}</dt>
          <dd className="num">{sar(Math.round(brokerage), lang)}</dd>
        </div>
      </dl>
      <p className={s.note}>{t('mtg.note')}</p>
    </section>
  );
}

function Slider({ label, value, min, max, step, onChange, display, hint }: { label: string; value: number; min: number; max: number; step: number; onChange: (v: number) => void; display: string; hint?: string }) {
  const id = useId();
  const pct = ((value - min) / (max - min)) * 100;
  return (
    <div className={s.slider}>
      <label htmlFor={id}>
        <span>{label}</span>
        <output htmlFor={id} className="num">
          {display}
        </output>
      </label>
      <input id={id} type="range" min={min} max={max} step={step} value={value} onChange={(e) => onChange(+e.target.value)} style={{ ['--p' as string]: `${pct}%` }} aria-valuetext={display} />
      {hint && <small>{hint}</small>}
    </div>
  );
}
