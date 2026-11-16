import { useI18n } from '@pf/core/react/i18n';
import { useEffect, useRef, useState, type ReactNode } from 'react';
import { along, districts, MAP } from '../api/geo';
import type { Point } from '../api/types';
import s from './map.module.css';

/**
 * A stylised district map drawn in SVG — no map provider, no API key, no tiles to download,
 * and it follows the app's theme. Production swaps this for MapLibre + a tile provider
 * behind the same props (see docs/architecture.md).
 */
export interface Pin {
  at: Point;
  kind: 'restaurant' | 'home' | 'pick';
  label?: string;
  color?: string;
}

interface Props {
  pins?: Pin[];
  route?: Point[];
  /** 0..1 progress of the courier along the route; animated smoothly between updates */
  courier?: { t: number; moving: boolean } | null;
  onPick?: (p: Point) => void;
  focus?: Point[];
  className?: string;
  label: string;
  children?: ReactNode;
}

function viewFor(points: Point[] | undefined) {
  if (!points?.length) return `0 0 ${MAP.w} ${MAP.h}`;
  const xs = points.map((p) => p.x);
  const ys = points.map((p) => p.y);
  const pad = 110;
  let x0 = Math.max(0, Math.min(...xs) - pad);
  let y0 = Math.max(0, Math.min(...ys) - pad);
  let w = Math.min(MAP.w, Math.max(...xs) + pad) - x0;
  let h = Math.min(MAP.h, Math.max(...ys) + pad) - y0;
  // keep the map's aspect so streets don't stretch
  const ratio = MAP.w / MAP.h;
  if (w / h > ratio) {
    const nh = w / ratio;
    y0 = Math.max(0, y0 - (nh - h) / 2);
    h = nh;
  } else {
    const nw = h * ratio;
    x0 = Math.max(0, x0 - (nw - w) / 2);
    w = nw;
  }
  return `${Math.round(x0)} ${Math.round(y0)} ${Math.round(w)} ${Math.round(h)}`;
}

export function MapView({ pins = [], route, courier, onPick, focus, className = '', label, children }: Props) {
  const { l } = useI18n();
  const svg = useRef<SVGSVGElement>(null);
  const [t, setT] = useState(courier?.t ?? 0);
  const target = useRef(courier?.t ?? 0);
  target.current = courier?.t ?? 0;

  // ease the courier marker toward the latest server position every frame
  useEffect(() => {
    if (!courier) return;
    const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;
    let raf = 0;
    const step = () => {
      setT((cur) => (reduced ? target.current : cur + (target.current - cur) * 0.08));
      raf = requestAnimationFrame(step);
    };
    raf = requestAnimationFrame(step);
    return () => cancelAnimationFrame(raf);
  }, [courier]);

  const pick = (e: React.MouseEvent<SVGSVGElement>) => {
    if (!onPick || !svg.current) return;
    const pt = svg.current.createSVGPoint();
    pt.x = e.clientX;
    pt.y = e.clientY;
    const p = pt.matrixTransform(svg.current.getScreenCTM()!.inverse());
    onPick({ x: Math.round(Math.max(20, Math.min(MAP.w - 20, p.x))), y: Math.round(Math.max(20, Math.min(MAP.h - 20, p.y))) });
  };

  const pos = route && courier ? along(route, t) : null;
  const done = route && courier ? routeUpTo(route, t) : null;

  return (
    <div className={`${s.wrap} ${className}`}>
      <svg ref={svg} viewBox={viewFor(focus)} className={s.map} role="img" aria-label={label} onClick={pick} data-pick={onPick ? true : undefined} preserveAspectRatio="xMidYMid slice">
        <rect width={MAP.w} height={MAP.h} fill="var(--map-land)" />
        {/* parks and a wadi */}
        <path d="M620 300h150v90H620z" fill="var(--map-park)" rx="20" />
        <ellipse cx="200" cy="560" rx="110" ry="60" fill="var(--map-park)" />
        <path d="M-20 650C200 600 300 690 520 640S860 690 1020 620" stroke="var(--map-park)" strokeWidth="26" fill="none" opacity=".8" />
        {/* street grid */}
        <g stroke="var(--map-road)" strokeLinecap="round">
          {Array.from({ length: 11 }, (_, i) => (
            <line key={`v${i}`} x1={i * 100} y1="0" x2={i * 100} y2={MAP.h} strokeWidth={i % 5 === 0 ? 16 : 9} />
          ))}
          {Array.from({ length: 8 }, (_, i) => (
            <line key={`h${i}`} x1="0" y1={i * 100} x2={MAP.w} y2={i * 100} strokeWidth={i % 4 === 0 ? 16 : 9} />
          ))}
          <line x1="0" y1="700" x2="700" y2="0" strokeWidth="20" />
          <line x1="300" y1="700" x2="1000" y2="120" strokeWidth="14" opacity=".9" />
        </g>
        {districts.map((d) => (
          <text key={d.name.en} x={d.at.x} y={d.at.y} className={s.district} textAnchor="middle">
            {l(d.name)}
          </text>
        ))}
        {route && (
          <>
            <polyline points={route.map((p) => `${p.x},${p.y}`).join(' ')} className={s.route} />
            {done && <polyline points={done.map((p) => `${p.x},${p.y}`).join(' ')} className={s.routeDone} />}
          </>
        )}
        {pins.map((p, i) => (
          <g key={i} transform={`translate(${p.at.x} ${p.at.y})`}>
            {/* CSS animates the inner group so it never overrides the positioning transform */}
            <g className={s.pin} data-kind={p.kind}>
            {p.kind === 'restaurant' ? (
              <>
                <circle r="22" fill={p.color ?? 'var(--accent)'} stroke="var(--surface)" strokeWidth="5" />
                <path d="M-7-8v8a3 3 0 0 0 3 3v8M-4-8v6M-1-8v8M7-8c-4 2-4 10 0 11v8" stroke="#fff" strokeWidth="2.4" fill="none" strokeLinecap="round" />
              </>
            ) : (
              <>
                <ellipse cy="4" rx="12" ry="5" fill="#000" opacity=".2" />
                <path d="M0 0C-6-12-20-18-20-34a20 20 0 0 1 40 0C20-18 6-12 0 0z" fill={p.kind === 'pick' ? 'var(--hot)' : 'var(--text)'} stroke="var(--surface)" strokeWidth="4" />
                <circle cy="-34" r="7" fill="var(--surface)" />
              </>
            )}
            </g>
          </g>
        ))}
        {pos && (
          <g transform={`translate(${pos.p.x} ${pos.p.y})`}>
            {courier?.moving && <circle r="30" className={s.pulse} />}
            <circle r="19" fill="var(--green)" stroke="var(--surface)" strokeWidth="5" />
            <g transform="scale(.85) translate(-12 -12)">
              <path d="M5.5 19a3.5 3.5 0 1 0 0-7 3.5 3.5 0 0 0 0 7zM18.5 19a3.5 3.5 0 1 0 0-7 3.5 3.5 0 0 0 0 7zM5.5 15.5 9 8h5l4.5 7.5M12 15.5 9 8M14 5h3" stroke="#fff" strokeWidth="2" fill="none" strokeLinecap="round" strokeLinejoin="round" />
            </g>
          </g>
        )}
      </svg>
      {children}
    </div>
  );
}

function routeUpTo(route: Point[], t: number): Point[] {
  const end = along(route, t).p;
  const out: Point[] = [route[0]];
  let acc = 0;
  const total = route.slice(1).reduce((s, p, i) => s + Math.hypot(p.x - route[i].x, p.y - route[i].y), 0);
  for (let i = 1; i < route.length; i++) {
    const seg = Math.hypot(route[i].x - route[i - 1].x, route[i].y - route[i - 1].y);
    if ((acc + seg) / total >= t) break;
    out.push(route[i]);
    acc += seg;
  }
  out.push(end);
  return out;
}

/** Closest named district to a point (for labelling a dropped pin). */
export function districtAt(p: Point) {
  return districts.reduce((best, d) => (Math.hypot(d.at.x - p.x, d.at.y - p.y) < Math.hypot(best.at.x - p.x, best.at.y - p.y) ? d : best)).name;
}
