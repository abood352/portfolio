import { amount, date } from '@pf/core/format';
import { useI18n } from '@pf/core/react/i18n';
import { useEffect, useId, useMemo, useRef, useState } from 'react';
import a from './admin.module.css';

/**
 * Revenue area chart in plain SVG (no chart library: ~2 KB instead of ~60 KB).
 * Pointer and keyboard (←/→) scrubbing with a tooltip; the line draws itself on mount.
 */
export function RevenueChart({ series }: { series: { date: string; revenue: number; orders: number }[] }) {
  const { t, lang, dir } = useI18n();
  const id = useId().replace(/:/g, '');
  const [hover, setHover] = useState<number | null>(null);
  const box = useRef<SVGSVGElement>(null);
  const wrap = useRef<HTMLDivElement>(null);
  // draw in real pixels so labels stay 11px at any width
  const [W, setW] = useState(720);
  useEffect(() => {
    const el = wrap.current;
    if (!el) return;
    const ro = new ResizeObserver(([e]) => setW(Math.max(280, Math.round(e.contentRect.width))));
    ro.observe(el);
    return () => ro.disconnect();
  }, []);
  const H = W < 520 ? 200 : 260;
  const pad = { t: 16, r: 8, b: 26, l: 8 };
  const max = Math.max(1, ...series.map((d) => d.revenue)) * 1.12;
  // time runs with reading direction: right-to-left in Arabic
  const x = (i: number) => {
    const f = series.length <= 1 ? 0 : i / (series.length - 1);
    return pad.l + (dir === 'rtl' ? 1 - f : f) * (W - pad.l - pad.r);
  };
  const y = (v: number) => pad.t + (1 - v / max) * (H - pad.t - pad.b);

  const { line, area } = useMemo(() => {
    const pts = series.map((d, i) => [x(i), y(d.revenue)] as const);
    // smooth with a light Catmull-Rom → Bézier
    let dLine = '';
    pts.forEach(([px, py], i) => {
      if (i === 0) return void (dLine = `M${px},${py}`);
      const [x0, y0] = pts[Math.max(0, i - 2)];
      const [x1, y1] = pts[i - 1];
      const [x3, y3] = pts[Math.min(pts.length - 1, i + 1)];
      const c1x = x1 + (px - x0) / 6;
      const c1y = y1 + (py - y0) / 6;
      const c2x = px - (x3 - x1) / 6;
      const c2y = py - (y3 - y1) / 6;
      dLine += ` C${c1x},${c1y} ${c2x},${c2y} ${px},${py}`;
    });
    const base = H - pad.b;
    return { line: dLine, area: `${dLine} L${pts[pts.length - 1]?.[0] ?? 0},${base} L${pts[0]?.[0] ?? 0},${base} Z` };
  }, [series, dir, max, W, H]);

  const ticks = [0.25, 0.5, 0.75, 1].map((f) => max * f);
  const labelEvery = Math.ceil(series.length / Math.max(3, Math.floor(W / 110)));

  const pick = (clientX: number) => {
    const r = box.current!.getBoundingClientRect();
    const fx = ((clientX - r.left) / r.width) * W;
    let best = 0;
    let dist = Infinity;
    series.forEach((_, i) => {
      const d = Math.abs(x(i) - fx);
      if (d < dist) {
        dist = d;
        best = i;
      }
    });
    setHover(best);
  };

  const h = hover !== null ? series[hover] : null;
  return (
    <div className={a.chart} ref={wrap}>
      <svg
        ref={box}
        viewBox={`0 0 ${W} ${H}`}
        width={W}
        height={H}
        role="img"
        aria-label={t('admin.chart.title')}
        tabIndex={0}
        onPointerMove={(e) => pick(e.clientX)}
        onPointerLeave={() => setHover(null)}
        onKeyDown={(e) => {
          if (e.key !== 'ArrowLeft' && e.key !== 'ArrowRight') return;
          e.preventDefault();
          const forward = (e.key === 'ArrowRight') === (dir === 'ltr');
          setHover((cur) => Math.max(0, Math.min(series.length - 1, (cur ?? series.length - 1) + (forward ? 1 : -1))));
        }}
        onBlur={() => setHover(null)}
      >
        <defs>
          <linearGradient id={`${id}f`} x1="0" y1="0" x2="0" y2="1">
            <stop offset="0" stopColor="var(--accent)" stopOpacity=".28" />
            <stop offset="1" stopColor="var(--accent)" stopOpacity="0" />
          </linearGradient>
        </defs>
        {ticks.map((v) => (
          <g key={v}>
            <line x1={pad.l} x2={W - pad.r} y1={y(v)} y2={y(v)} stroke="var(--line)" strokeDasharray="3 5" />
            <text x={dir === 'rtl' ? W - pad.r : pad.l} y={y(v) - 5} textAnchor={dir === 'rtl' ? 'end' : 'start'} className={a.tick}>
              {amount(Math.round(v / 100) * 100, lang)}
            </text>
          </g>
        ))}
        {series.map((d, i) =>
          i % labelEvery === 0 ? (
            <text key={d.date} x={x(i)} y={H - 6} textAnchor="middle" className={a.tick}>
              {date(d.date, lang, { day: 'numeric', month: 'short' })}
            </text>
          ) : null,
        )}
        <path d={area} fill={`url(#${id}f)`} className={a.area} />
        <path d={line} fill="none" stroke="var(--accent)" strokeWidth="2.5" strokeLinecap="round" pathLength={1} className={a.line} />
        {h && hover !== null && (
          <g>
            <line x1={x(hover)} x2={x(hover)} y1={pad.t} y2={H - pad.b} stroke="var(--line-strong)" />
            <circle cx={x(hover)} cy={y(h.revenue)} r="6" fill="var(--bg-raised)" stroke="var(--accent)" strokeWidth="3" />
          </g>
        )}
      </svg>
      {h && hover !== null && (
        <div className={a.tooltip} style={{ insetInlineStart: `${((dir === 'rtl' ? W - x(hover) : x(hover)) / W) * 100}%` }} role="status">
          <small>{date(h.date, lang, { weekday: 'short', day: 'numeric', month: 'short' })}</small>
          <b className="num">
            {amount(h.revenue, lang)} {t('common.sar')}
          </b>
          <small className="num">{t('admin.chart.orders', { n: h.orders })}</small>
        </div>
      )}
    </div>
  );
}
