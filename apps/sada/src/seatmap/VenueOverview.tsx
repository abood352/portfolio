import { useI18n } from '@pf/core/react/i18n';
import { memo, useId, useRef, useState } from 'react';
import type { Venue } from '../api/venues';
import { PanZoom, type PanZoomApi } from './PanZoom';
import s from './seatmap.module.css';

/** What the overview needs to know about one section: how to colour it and what to say about it. */
export interface OverviewItem {
  /** price tier 1..4 (colour + number on the map), 0 = neutral accent (occupancy heat-map) */
  tier: 0 | 1 | 2 | 3 | 4;
  /** 0..1, drives the fill strength (availability, or how full) */
  heat: number;
  /** tooltip lines; the first is the section name */
  lines: string[];
  aria: string;
  /** short text under the name, e.g. "72%" or "Sold out" */
  badge?: string;
  soldOut?: boolean;
  /** why the section cannot be chosen (family-only, not on sale); the section stays focusable and explains itself */
  disabled?: string;
}

const shortName = (n: string) => n.split(/[،,] /).pop() ?? n;

interface ShapesProps {
  venue: Venue;
  items: Record<string, OverviewItem | undefined>;
  hatchId: string;
  activeId?: string;
  interactive?: boolean;
  onPick?: (id: string) => void;
  onTip?: (id: string | null) => void;
}

/** The drawing itself, shared by the interactive overview and the static mini-map. */
const Shapes = memo(function Shapes({ venue, items, hatchId, activeId, interactive, onPick, onTip }: ShapesProps) {
  const { l } = useI18n();
  const f = venue.focal;
  return (
    <>
      <defs>
        <pattern id={hatchId} width="9" height="9" patternUnits="userSpaceOnUse" patternTransform="rotate(45)">
          <rect width="9" height="9" fill="transparent" />
          <path d="M0 0v9" stroke="var(--text)" strokeWidth="2.600" opacity="0.5" />
        </pattern>
      </defs>
      <rect x={f.x} y={f.y} width={f.w} height={f.h} rx={f.round ? Math.min(f.w, f.h) / 2 : 18} className={s.focal} />
      <text x={f.x + f.w / 2} y={f.y + f.h / 2 + 7} textAnchor="middle" className={s.focalText}>
        {l(f.label)}
      </text>
      {venue.stage && (
        <>
          <rect x={venue.stage.x} y={venue.stage.y} width={venue.stage.w} height={venue.stage.h} rx="10" className={s.stage} />
          <text x={venue.stage.x + venue.stage.w / 2} y={venue.stage.y + venue.stage.h / 2 + 6} textAnchor="middle" className={s.stageText}>
            {l(venue.stage.label)}
          </text>
        </>
      )}
      {venue.sections.map((sec) => {
        const it = items[sec.id];
        const name = shortName(l(sec.name));
        const off = !it || !!it.disabled;
        const fill = !it || it.tier === 0 ? 'var(--accent)' : `var(--tier-${it.tier})`;
        const opacity = off && !(it && it.tier === 0) ? 0.14 : 0.2 + 0.72 * (it?.heat ?? 0);
        const act = () => interactive && it && onPick?.(sec.id);
        return (
          <g
            key={sec.id}
            className={`${s.sec} ${activeId === sec.id ? s.secActive : ''} ${it?.disabled ? s.secOff : ''}`}
            {...(interactive && it
              ? {
                  role: 'button',
                  tabIndex: 0,
                  'aria-label': it.aria,
                  'aria-disabled': it.disabled ? true : undefined,
                  onClick: act,
                  onKeyDown: (e: React.KeyboardEvent) => {
                    if (e.key === 'Enter' || e.key === ' ') {
                      e.preventDefault();
                      act();
                    }
                  },
                  onPointerEnter: () => onTip?.(sec.id),
                  onPointerLeave: () => onTip?.(null),
                  onFocus: () => onTip?.(sec.id),
                  onBlur: () => onTip?.(null),
                }
              : {})}
          >
            <path d={sec.path} className={s.secShape} style={{ fill, fillOpacity: opacity }} />
            {it?.soldOut && <path d={sec.path} fill={`url(#${hatchId})`} opacity="0.5" pointerEvents="none" />}
            <path d={sec.path} className={s.secEdge} />
            {it && (
              <g className={s.secLabel} transform={`translate(${sec.label.x} ${sec.label.y})`} pointerEvents="none">
                {it.tier > 0 && (
                  <g transform="translate(0 -12)">
                    <circle r="15" fill="var(--surface)" stroke={fill} strokeWidth="3" />
                    <text y="6" textAnchor="middle" className={s.tierNum}>
                      {it.tier}
                    </text>
                  </g>
                )}
                <text y={it.tier > 0 ? 24 : -2} textAnchor="middle" className={s.secName}>
                  {name}
                </text>
                {it.badge && (
                  <text y={it.tier > 0 ? 44 : 20} textAnchor="middle" className={s.secBadge}>
                    {it.badge}
                  </text>
                )}
              </g>
            )}
          </g>
        );
      })}
    </>
  );
});

/** A small, non-interactive overview (event page): colour = price tier, strength = how many seats are left. */
export function VenueMini({ venue, items, label }: { venue: Venue; items: Record<string, OverviewItem | undefined>; label: string }) {
  const id = useId().replace(/:/g, '');
  return (
    <svg className={s.mini} viewBox="0 0 1000 700" role="img" aria-label={label} focusable="false">
      <Shapes venue={venue} items={items} hatchId={`${id}h`} />
    </svg>
  );
}

/**
 * The venue seen from above, drawn from the section shapes in the 1000 x 700 viewBox. Each section is a button:
 * hover or focus shows a tooltip, click / Enter / Space opens it. Sections that cannot be chosen stay focusable and
 * say why (family-only, not on sale) instead of silently doing nothing.
 */
export function VenueOverview({
  venue,
  items,
  onPick,
  onBlocked,
  activeId,
  label,
  className = '',
}: {
  venue: Venue;
  items: Record<string, OverviewItem | undefined>;
  onPick: (id: string) => void;
  onBlocked?: (id: string, reason: string) => void;
  activeId?: string;
  label: string;
  className?: string;
}) {
  const { t } = useI18n();
  const id = useId().replace(/:/g, '');
  const api = useRef<PanZoomApi>(null);
  const [tip, setTip] = useState<{ id: string; x: number; y: number } | null>(null);
  const show = (sid: string | null) => {
    if (!sid) return setTip(null);
    const sec = venue.sections.find((x) => x.id === sid);
    const pos = sec && api.current?.toScreen(sec.label.x, sec.label.y);
    if (sec && pos) setTip({ id: sid, x: pos.x, y: pos.y });
  };
  const pick = (sid: string) => {
    const it = items[sid];
    if (it?.disabled) return onBlocked?.(sid, it.disabled);
    onPick(sid);
  };
  const t0 = tip && items[tip.id];
  return (
    <PanZoom
      w={1000}
      h={700}
      maxZoom={4}
      label={label}
      className={`${s.overview} ${className}`}
      apiRef={api}
      onMove={() => setTip(null)}
      resetKey={venue.id}
      overlay={
        t0 && tip ? (
          <div className={s.tip} style={{ left: tip.x, top: tip.y }} aria-hidden="true">
            <b>{t0.lines[0]}</b>
            {t0.lines.slice(1).map((ln, i) => (
              <span key={i}>{ln}</span>
            ))}
            {t0.disabled && <em>{t0.disabled}</em>}
          </div>
        ) : null
      }
    >
      <svg width={1000} height={700} viewBox="0 0 1000 700" className={s.svg} aria-label={label} focusable="false">
        <Shapes venue={venue} items={items} hatchId={`${id}h`} activeId={activeId} interactive onPick={pick} onTip={show} />
      </svg>
      <span className="sr-only">{t('map.overview.hint')}</span>
    </PanZoom>
  );
}
