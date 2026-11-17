import { useI18n } from '@pf/core/react/i18n';
import { useEffect, useRef, useState, type KeyboardEvent, type PointerEvent, type WheelEvent } from 'react';
import type { District, Point } from '../api/types';
import { compactPrice } from './format';
import { Icon } from './Icon';
import s from './map.module.css';

/**
 * A pan-and-zoom city map in SVG: districts as soft zones, a street grid, price pins.
 * Drag or use the arrow keys to pan, wheel / +− to zoom. The parent can read the visible
 * box to "search this area". No map SDK or API key; production swaps in MapLibre with the
 * same props (docs/architecture.md).
 */
export interface MapPin {
  id: string;
  at: Point;
  price: number;
  purpose: 'sale' | 'rent';
}

export type Box = [number, number, number, number];
const W = 1000;
const H = 700;
const MIN_W = 260;

interface Props {
  districts: District[];
  pins?: MapPin[];
  active?: string | null;
  onHover?: (id: string | null) => void;
  onSelect?: (id: string) => void;
  onViewChange?: (box: Box, changedByUser: boolean) => void;
  onPick?: (p: Point) => void;
  picked?: Point | null;
  focus?: Point | null;
  highlight?: string[];
  label: string;
  className?: string;
}

export function CityMap({ districts, pins = [], active, onHover, onSelect, onViewChange, onPick, picked, focus, highlight = [], label, className = '' }: Props) {
  const { t, l, lang } = useI18n();
  const svg = useRef<SVGSVGElement>(null);
  const [view, setView] = useState(() => (focus ? { x: Math.max(0, focus.x - 200), y: Math.max(0, focus.y - 140), w: 400 } : { x: 0, y: 0, w: W }));
  const drag = useRef<{ px: number; py: number; vx: number; vy: number; moved: boolean } | null>(null);
  const h = view.w * (H / W);
  // the map's on-screen size, so pins and labels keep a constant pixel size in any panel
  const [size, setSize] = useState({ w: W, h: H });
  useEffect(() => {
    const el = svg.current;
    if (!el || typeof ResizeObserver === 'undefined') return;
    const ro = new ResizeObserver(([e]) => setSize({ w: e.contentRect.width, h: e.contentRect.height }));
    ro.observe(el);
    return () => ro.disconnect();
  }, []);
  // a tall phone panel shows the whole map (meet) instead of a thin middle strip (slice)
  const portrait = size.h > size.w * 1.05;
  // map units per screen pixel; pins and labels are drawn in pixels × k so they keep their size
  const fit = (portrait ? Math.min(size.w / view.w, size.h / h) : Math.max(size.w / view.w, size.h / h)) || 1;
  const k = Math.max(0.35, Math.min(4, 1 / fit));

  const clamp = (v: { x: number; y: number; w: number }) => {
    const w = Math.max(MIN_W, Math.min(W, v.w));
    const hh = w * (H / W);
    return { w, x: Math.max(0, Math.min(W - w, v.x)), y: Math.max(0, Math.min(H - hh, v.y)) };
  };
  const user = useRef(false);
  const apply = (next: { x: number; y: number; w: number }, byUser = true) => {
    user.current = byUser;
    setView(clamp(next));
  };
  useEffect(() => {
    onViewChange?.([view.x, view.y, view.x + view.w, view.y + h], user.current);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [view]);

  // screen → map units through the SVG's own transform (correct for both slice and meet fitting)
  const toMap = (clientX: number, clientY: number) => {
    const m = svg.current!.getScreenCTM();
    if (!m) return { x: view.x + view.w / 2, y: view.y + h / 2 };
    const p = new DOMPoint(clientX, clientY).matrixTransform(m.inverse());
    return { x: p.x, y: p.y };
  };
  const zoomAt = (factor: number, cx = view.x + view.w / 2, cy = view.y + h / 2) => {
    const w = Math.max(MIN_W, Math.min(W, view.w * factor));
    const k = w / view.w;
    apply({ w, x: cx - (cx - view.x) * k, y: cy - (cy - view.y) * k });
  };

  const onWheel = (e: WheelEvent<SVGSVGElement>) => {
    const p = toMap(e.clientX, e.clientY);
    zoomAt(e.deltaY > 0 ? 1.15 : 1 / 1.15, p.x, p.y);
  };
  const onDown = (e: PointerEvent<SVGSVGElement>) => {
    (e.target as Element).setPointerCapture?.(e.pointerId);
    drag.current = { px: e.clientX, py: e.clientY, vx: view.x, vy: view.y, moved: false };
  };
  const onMove = (e: PointerEvent<SVGSVGElement>) => {
    const d = drag.current;
    if (!d) return;
    // pixels → map units at the current fit
    const dx = (e.clientX - d.px) / fit;
    const dy = (e.clientY - d.py) / fit;
    if (Math.abs(e.clientX - d.px) + Math.abs(e.clientY - d.py) > 4) d.moved = true;
    if (d.moved) apply({ ...view, x: d.vx - dx, y: d.vy - dy });
  };
  const onUp = (e: PointerEvent<SVGSVGElement>) => {
    const d = drag.current;
    drag.current = null;
    if (d && !d.moved && onPick) onPick((({ x, y }) => ({ x: Math.round(x), y: Math.round(y) }))(toMap(e.clientX, e.clientY)));
  };
  const onKey = (e: KeyboardEvent<SVGSVGElement>) => {
    const step = view.w * 0.12;
    const dirX = lang === 'ar' ? -1 : 1;
    const m: Record<string, () => void> = {
      ArrowLeft: () => apply({ ...view, x: view.x - step * dirX }),
      ArrowRight: () => apply({ ...view, x: view.x + step * dirX }),
      ArrowUp: () => apply({ ...view, y: view.y - step }),
      ArrowDown: () => apply({ ...view, y: view.y + step }),
      '+': () => zoomAt(1 / 1.25),
      '=': () => zoomAt(1 / 1.25),
      '-': () => zoomAt(1.25),
    };
    if (m[e.key]) {
      e.preventDefault();
      m[e.key]();
    }
  };

  // pins scale inversely with zoom so they stay the same size on screen


  return (
    <div className={`${s.wrap} ${className}`}>
      <svg
        ref={svg}
        className={s.map}
        viewBox={`${view.x} ${view.y} ${view.w} ${h}`}
        preserveAspectRatio={portrait ? 'xMidYMid meet' : 'xMidYMid slice'}
        role="application"
        aria-label={label}
        aria-roledescription="map"
        tabIndex={0}
        onWheel={onWheel}
        onPointerDown={onDown}
        onPointerMove={onMove}
        onPointerUp={onUp}
        onPointerCancel={() => (drag.current = null)}
        onKeyDown={onKey}
        data-pick={onPick ? true : undefined}
      >
        <rect width={W} height={H} fill="var(--map-land)" />
        <ellipse cx="900" cy="80" rx="140" ry="70" fill="var(--map-park)" />
        <ellipse cx="80" cy="640" rx="160" ry="80" fill="var(--map-park)" />
        {districts.map((d) => (
          <ellipse key={d.id} cx={d.at.x} cy={d.at.y} rx="125" ry="92" fill={highlight.includes(d.id) ? 'var(--accent-soft)' : 'var(--map-district)'} stroke={highlight.includes(d.id) ? 'var(--accent)' : 'none'} strokeDasharray="6 6" strokeWidth={2 * k} />
        ))}
        <g stroke="var(--map-road)" strokeLinecap="round">
          {Array.from({ length: 11 }, (_, i) => (
            <line key={`v${i}`} x1={i * 100} y1="0" x2={i * 100} y2={H} strokeWidth={i % 5 === 0 ? 14 : 7} />
          ))}
          {Array.from({ length: 8 }, (_, i) => (
            <line key={`h${i}`} x1="0" y1={i * 100} x2={W} y2={i * 100} strokeWidth={i % 4 === 0 ? 14 : 7} />
          ))}
          <line x1="0" y1="620" x2="1000" y2="80" strokeWidth="18" />
        </g>
        {districts.map((d) => (
          <text key={d.id} x={d.at.x} y={d.at.y - 60} className={s.district} textAnchor="middle" fontSize={22 * Math.max(0.6, k)}>
            {l(d.name)}
          </text>
        ))}
        {/* the active pin is drawn last so it sits above its neighbours */}
        {(active ? [...pins.filter((p) => p.id !== active), ...pins.filter((p) => p.id === active)] : pins).map((p) => {
          const on = active === p.id;
          const text = compactPrice(p.price, lang);
          const w = (text.length * 8.4 + 18) * k;
          return (
            <g
              key={p.id}
              transform={`translate(${p.at.x} ${p.at.y})`}
              className={s.pin}
              data-on={on || undefined}
              data-rent={p.purpose === 'rent' || undefined}
              onPointerEnter={() => onHover?.(p.id)}
              onPointerLeave={() => onHover?.(null)}
              onClick={(e) => {
                e.stopPropagation();
                onSelect?.(p.id);
              }}
            >
              <g transform={`scale(${on ? k * 1.15 : k}) translate(0 -18)`}>
                <rect x={-(w / k) / 2} y="-15" width={w / k} height="28" rx="14" className={s.pinBody} />
                <path d="M-6 13 0 21 6 13z" className={s.pinTip} />
                <text y="4" textAnchor="middle" className={s.pinText}>
                  {text}
                </text>
              </g>
            </g>
          );
        })}
        {picked && (
          <g transform={`translate(${picked.x} ${picked.y}) scale(${k * 1.3})`}>
            <path d="M0 0C-6-12-18-18-18-32a18 18 0 0 1 36 0C18-18 6-12 0 0z" fill="var(--accent)" stroke="var(--surface)" strokeWidth="3" />
            <circle cy="-32" r="6" fill="var(--surface)" />
          </g>
        )}
      </svg>
      <div className={s.controls}>
        <button onClick={() => zoomAt(1 / 1.4)} aria-label={t('search.zoomIn')}>
          <Icon name="plus" size={18} />
        </button>
        <button onClick={() => zoomAt(1.4)} aria-label={t('search.zoomOut')}>
          <Icon name="minus" size={18} />
        </button>
        <button onClick={() => apply({ x: 0, y: 0, w: W })} aria-label={t('search.resetMap')}>
          <Icon name="refresh" size={16} />
        </button>
      </div>
    </div>
  );
}
