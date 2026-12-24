import { sar } from '@pf/core/format';
import { useI18n } from '@pf/core/react/i18n';
import { memo, useEffect, useId, useMemo, useRef, useState } from 'react';
import { SEAT_STEP, seatsOf, type Seat, type Section, type Venue } from '../api/venues';
import { useMedia } from '../lib/hooks';
import { PanZoom, type PanZoomApi } from './PanZoom';
import s from './seatmap.module.css';

/** f free, h held by someone else, s sold, m mine (selected), u checked in (organizer view) */
export type SeatVis = 'f' | 'h' | 's' | 'm' | 'u';

const LABEL = 24; // room for the row letters on both sides
const SEAT = 12;
const EMPTY: ReadonlySet<never> = new Set();
/** on touch screens the section opens zoomed so one seat cell (the hit rect) is at least this many CSS px wide */
const TOUCH_TARGET = 46;
const isolate = (v: string | number) => `⁦${v}⁩`; // keeps a Latin row letter / number intact inside Arabic text

interface Props {
  venue: Venue;
  sec: Section;
  /** one char per seat as the server sent it (f / h / s / m / u) */
  states: string;
  selected?: ReadonlySet<string>;
  suggested?: ReadonlySet<string>;
  /** seats to point out (a lonely seat, a missing companion) */
  warn?: ReadonlySet<string>;
  /** refs the server just told us are gone, drawn as sold even before the next poll */
  taken?: ReadonlySet<string>;
  /** seat indexes whose state changed since the last poll (a subtle pulse) */
  flash?: ReadonlySet<number>;
  price?: number;
  readOnly?: boolean;
  onToggle?: (seat: Seat, vis: SeatVis) => void;
  onEscape?: () => void;
  focusOnMount?: boolean;
  className?: string;
}

/**
 * Every seat of one section as a <rect> in a single SVG. One click / key handler on the group reads the seat index
 * from `data-i` (event delegation), so 600 seats cost 600 elements and no per-seat listeners. The grid has a roving
 * tabindex: arrow keys move between seats, Space / Enter select, Esc goes back to the overview.
 * State is never colour alone: free = outline, held = hatched, sold = filled with a cross, mine = brick red with a check,
 * wheelchair space = glyph, companion seat = corner mark.
 */
function SectionViewImpl({ venue, sec, states, selected = EMPTY, suggested = EMPTY, warn = EMPTY, taken = EMPTY, flash = EMPTY, price, readOnly, onToggle, onEscape, focusOnMount, className = '' }: Props) {
  const { t, l, lang } = useI18n();
  const uid = useId().replace(/:/g, '');
  const coarse = useMedia('(pointer: coarse)');
  const svgRef = useRef<SVGSVGElement>(null);
  const pz = useRef<PanZoomApi>(null);
  const seats = useMemo(() => seatsOf(venue, sec.id), [venue, sec.id]);
  const rows = useMemo(() => {
    const out: Seat[][] = [];
    let at = 0;
    for (const r of sec.rows) {
      out.push(seats.slice(at, at + r.seats));
      at += r.seats;
    }
    return out;
  }, [seats, sec]);
  const [active, setActive] = useState(() => Math.max(0, [...states].findIndex((c) => c === 'f')));
  const [info, setInfo] = useState<string | null>(null);
  const [pop, setPop] = useState<number | null>(null);

  const W = sec.view.w + LABEL * 2;
  const H = sec.view.h;

  const visOf = (seat: Seat): SeatVis => {
    if (selected.has(seat.ref)) return 'm';
    if (taken.has(seat.ref)) return 's';
    const c = states[seat.idx];
    return c === 'm' || !c ? 'f' : (c as SeatVis);
  };
  const label = (seat: Seat, v: SeatVis) =>
    `${t('seat.aria', { section: l(sec.name), row: isolate(seat.row), n: isolate(seat.n), state: t(`seat.state.${v}`) })}${seat.acc ? `، ${t('seat.acc')}` : seat.companion ? `، ${t('seat.companion')}` : ''}${price && !readOnly ? `، ${sar(price, lang)}` : ''}`;

  const focusSeat = (i: number) => {
    setActive(i);
    const seat = seats[i];
    pz.current?.ensureVisible(seat.x + LABEL, seat.y);
    requestAnimationFrame(() => svgRef.current?.querySelector<SVGElement>(`[data-i="${i}"][role="gridcell"]`)?.focus({ preventScroll: true }));
  };
  // touch: open zoomed in so seats are big enough to tap (the hit rect is one seat cell, SEAT_STEP units)
  useEffect(() => {
    if (!coarse || readOnly) return;
    const first = seats[Math.max(0, [...states].findIndex((c) => c === 'f'))] ?? seats[0];
    if (first) pz.current?.zoomTo(TOUCH_TARGET / SEAT_STEP.x, first.x + LABEL, first.y);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [sec.id, coarse, readOnly]);
  useEffect(() => {
    if (focusOnMount) focusSeat(active);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const toggle = (i: number) => {
    const seat = seats[i];
    if (!seat) return;
    const v = visOf(seat);
    setPop(i);
    window.setTimeout(() => setPop((p) => (p === i ? null : p)), 450);
    if (!readOnly) onToggle?.(seat, v);
  };
  const idxOf = (e: { target: EventTarget }) => {
    const el = (e.target as Element).closest?.('[data-i]') as SVGElement | null;
    return el ? Number(el.dataset.i) : -1;
  };

  const onKeyDown = (e: React.KeyboardEvent) => {
    const i = idxOf(e);
    if (i < 0) return;
    const seat = seats[i];
    const ri = rows.findIndex((r) => r[0].idx <= i && r[r.length - 1].idx >= i);
    const row = rows[ri];
    const go = (n: Seat | undefined) => {
      if (n) {
        e.preventDefault();
        focusSeat(n.idx);
      }
    };
    const near = (r: Seat[] | undefined) => r && r.reduce((a, b) => (Math.abs(b.x - seat.x) < Math.abs(a.x - seat.x) ? b : a));
    switch (e.key) {
      case 'ArrowRight':
        return go(row[seat.n]); // seats are numbered left to right in the drawing, whatever the page direction
      case 'ArrowLeft':
        return go(row[seat.n - 2]);
      case 'ArrowUp':
        return go(near(rows[ri - 1]));
      case 'ArrowDown':
        return go(near(rows[ri + 1]));
      case 'Home':
        return go(row[0]);
      case 'End':
        return go(row[row.length - 1]);
      case ' ':
      case 'Enter':
        e.preventDefault();
        return toggle(i);
      case 'Escape':
        if (onEscape) {
          e.preventDefault();
          onEscape();
        }
    }
  };

  const hatch = `${uid}h`;
  const wc = `${uid}w`;
  const marks = useMemo(() => {
    const sold: string[] = [];
    const mine: string[] = [];
    const used: string[] = [];
    const comp: string[] = [];
    for (const seat of seats) {
      const v = visOf(seat);
      const { x, y } = seat;
      if (v === 's') sold.push(`M${x - 3} ${y - 3}l6 6M${x + 3} ${y - 3}l-6 6`);
      else if (v === 'm') mine.push(`M${x - 3.6} ${y + 0.2}l2.5 2.8l4.8-5.6`);
      else if (v === 'u') used.push(`M${x - 3.6} ${y + 0.2}l2.5 2.8l4.8-5.6`);
      if (seat.companion && v === 'f') comp.push(`M${x + 2} ${y - 5.6}h4v4z`);
    }
    return { sold: sold.join(''), mine: mine.join(''), used: used.join(''), comp: comp.join('') };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [seats, states, selected, taken]);

  const seatNodes = useMemo(
    () =>
      rows.map((row, ri) => (
        <g key={sec.rows[ri].label} role="row" aria-label={t('seat.row', { row: sec.rows[ri].label })}>
          {row.map((seat) => {
            const v = visOf(seat);
            const cls = [s.seat, s[`v_${v}`], seat.acc ? s.acc : '', flash.has(seat.idx) ? s.flash : '', pop === seat.idx ? s.pop : '', coarse ? s.noPtr : ''].join(' ');
            return (
              <rect
                key={seat.idx}
                data-i={seat.idx}
                role="gridcell"
                aria-selected={readOnly ? undefined : v === 'm'}
                aria-disabled={v === 's' || v === 'h' || v === 'u' || readOnly ? true : undefined}
                aria-label={label(seat, v)}
                aria-rowindex={ri + 1}
                aria-colindex={seat.n}
                tabIndex={seat.idx === active ? 0 : -1}
                x={seat.x - SEAT / 2}
                y={seat.y - SEAT / 2}
                width={SEAT}
                height={SEAT}
                rx={3.4}
                className={cls}
                fill={v === 'h' ? `url(#${hatch})` : undefined}
              />
            );
          })}
        </g>
      )),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [rows, states, selected, taken, flash, pop, active, coarse, readOnly, price, lang],
  );

  const accSeats = useMemo(() => seats.filter((x) => x.acc && visOf(x) === 'f'), [seats, states, selected, taken]); // eslint-disable-line react-hooks/exhaustive-deps
  const rings = (set: ReadonlySet<string>, cls: string) =>
    [...set].map((ref) => {
      const seat = seats.find((x) => x.ref === ref);
      return seat ? <rect key={ref} x={seat.x - SEAT / 2 - 2.5} y={seat.y - SEAT / 2 - 2.5} width={SEAT + 5} height={SEAT + 5} rx={5} className={cls} pointerEvents="none" /> : null;
    });

  const descId = `${uid}d`;
  return (
    <>
      <PanZoom
        w={W}
        h={H}
        maxZoom={coarse ? 16 : 7}
        hint={coarse && !readOnly ? t('map.section.help') : undefined}
        label={t('map.section.label')}
        className={`${s.sectionBox} ${className}`}
        apiRef={pz}
        resetKey={sec.id}
        overlay={info ? <div className={s.seatInfo} aria-hidden="true">{info}</div> : null}
      >
        <svg
          ref={svgRef}
          className={s.svg}
          width={W}
          height={H}
          viewBox={`0 0 ${W} ${H}`}
          role="grid"
          aria-label={t('map.section.grid')}
          aria-describedby={descId}
          aria-rowcount={rows.length}
          focusable="false"
        >
          <defs>
            <pattern id={hatch} width="5" height="5" patternUnits="userSpaceOnUse" patternTransform="rotate(45)">
              <rect width="5" height="5" fill="var(--seat-held)" />
              <path d="M0 0v5" stroke="var(--text)" strokeWidth="1.700" opacity="0.65" />
            </pattern>
            <symbol id={wc} viewBox="0 0 12 12">
              <g fill="none" stroke="currentColor" strokeWidth="1.300" strokeLinecap="round" strokeLinejoin="round">
                <circle cx="5" cy="1.800" r="1" fill="currentColor" />
                <path d="M5 3.600V7h3.400l1.200 3M5 5.200h3M3.200 5.600A3.200 3.200 0 1 0 8 9.800" />
              </g>
            </symbol>
          </defs>
          <g transform={`translate(${LABEL} 0)`}>
            {rows.map((row, ri) => (
              <g key={ri} className={s.rowLabel} aria-hidden="true">
                <text x={row[0].x - 13} y={row[0].y + 3.600} textAnchor="end">
                  {sec.rows[ri].label}
                </text>
                <text x={row[row.length - 1].x + 13} y={row[row.length - 1].y + 3.600} textAnchor="start">
                  {sec.rows[ri].label}
                </text>
              </g>
            ))}
            <g
              onClick={(e) => {
                const i = idxOf(e);
                if (i >= 0) {
                  setActive(i);
                  toggle(i);
                }
              }}
              onKeyDown={onKeyDown}
              onPointerOver={(e) => {
                if (e.pointerType === 'touch') return;
                const i = idxOf(e);
                setInfo(i >= 0 ? label(seats[i], visOf(seats[i])) : null);
              }}
              onPointerLeave={() => setInfo(null)}
              onFocus={(e) => {
                const i = idxOf(e);
                if (i >= 0) {
                  setActive(i);
                  setInfo(label(seats[i], visOf(seats[i])));
                }
              }}
              onBlur={() => setInfo(null)}
            >
              {seatNodes}
              {coarse && !readOnly && (
                <g aria-hidden="true">
                  {seats.map((seat) => (
                    <rect key={seat.idx} data-i={seat.idx} x={seat.x - 8} y={seat.y - 9} width={16} height={18} fill="transparent" />
                  ))}
                </g>
              )}
            </g>
            <g className={s.glyphs} pointerEvents="none" aria-hidden="true">
              {marks.comp && <path d={marks.comp} className={s.compMark} />}
              {marks.sold && <path d={marks.sold} className={s.soldMark} />}
              {marks.mine && <path d={marks.mine} className={s.mineMark} />}
              {marks.used && <path d={marks.used} className={s.usedMark} />}
              {accSeats.map((a) => (
                <use key={a.idx} href={`#${wc}`} x={a.x - 5} y={a.y - 5} width="10" height="10" className={s.wcMark} />
              ))}
              {rings(suggested, s.ringSuggest)}
              {rings(warn, s.ringWarn)}
            </g>
          </g>
        </svg>
      </PanZoom>
      <span id={descId} className="sr-only">
        {t('seat.instructions')}
      </span>
    </>
  );
}

export const SectionView = memo(SectionViewImpl);
