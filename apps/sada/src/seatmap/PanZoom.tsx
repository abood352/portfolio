import { useI18n } from '@pf/core/react/i18n';
import { useCallback, useEffect, useImperativeHandle, useLayoutEffect, useRef, useState, type ReactNode, type Ref } from 'react';
import { Icon } from '../components/Icon';
import s from './seatmap.module.css';

export interface PanZoomApi {
  zoomIn(): void;
  zoomOut(): void;
  reset(): void;
  /** zoom to an absolute scale (px per content unit, clamped to the allowed range), centring this content point */
  zoomTo(scale: number, x: number, y: number): void;
  /** scroll the view so that this point of the content is on screen */
  ensureVisible(x: number, y: number): void;
  /** content point -> pixel position inside the container */
  toScreen(x: number, y: number): { x: number; y: number };
}

interface Props {
  /** size of the content in its own units (an svg drawn at width x height) */
  w: number;
  h: number;
  /** how far past "fit" the visitor can zoom */
  maxZoom?: number;
  label: string;
  className?: string;
  children: ReactNode;
  /** absolutely positioned layer above the content (tooltips, hints) */
  overlay?: ReactNode;
  apiRef?: Ref<PanZoomApi>;
  /** changing this re-fits the view (another section was opened) */
  resetKey?: string;
  /** called whenever the view moves, so floating tooltips can hide */
  onMove?: () => void;
  /** shows a pill with this text (dismissed on the first move, or after a few seconds) */
  hint?: string;
}

/**
 * A pan / zoom viewport: wheel and +/- buttons zoom, dragging pans, two fingers pinch. The content is laid out once
 * at its natural size and moved with a CSS transform, so the (large) SVG inside is never re-rendered while moving.
 * A drag that moved is not delivered to the content as a click, so panning never selects a seat.
 */
export function PanZoom({ w, h, maxZoom = 8, label, className = '', children, overlay, apiRef, resetKey, onMove, hint }: Props) {
  const { t } = useI18n();
  const box = useRef<HTMLDivElement>(null);
  const inner = useRef<HTMLDivElement>(null);
  const q = useRef({ s: 1, x: 0, y: 0, fit: 1, atFit: true, cw: 0, ch: 0 });
  const [level, setLevel] = useState<'min' | 'mid' | 'max'>('min');
  const [dragging, setDragging] = useState(false);
  const moveRef = useRef(onMove);
  moveRef.current = onMove;
  const [wheelHint, setWheelHint] = useState(false);
  const [hintOn, setHintOn] = useState(true);
  const engaged = useRef(false);
  const wheelTimer = useRef(0);
  useEffect(() => () => window.clearTimeout(wheelTimer.current), []);
  useEffect(() => {
    setHintOn(true);
    const id = window.setTimeout(() => setHintOn(false), 7000);
    return () => window.clearTimeout(id);
  }, [resetKey, hint]);

  const clampView = () => {
    const v = q.current;
    const sw = w * v.s;
    const sh = h * v.s;
    v.x = sw <= v.cw ? (v.cw - sw) / 2 : Math.min(0, Math.max(v.cw - sw, v.x));
    v.y = sh <= v.ch ? (v.ch - sh) / 2 : Math.min(0, Math.max(v.ch - sh, v.y));
  };
  const apply = useCallback((smooth = false) => {
    const v = q.current;
    const el = inner.current;
    if (!el) return;
    if (smooth && !matchMedia('(prefers-reduced-motion: reduce)').matches) {
      el.style.transition = 'transform 200ms cubic-bezier(0.16, 1, 0.3, 1)';
      window.setTimeout(() => {
        if (inner.current) inner.current.style.transition = '';
      }, 230);
    }
    el.style.transform = `translate(${v.x}px, ${v.y}px) scale(${v.s})`;
    setLevel(v.s <= v.fit * 1.02 ? 'min' : v.s >= v.fit * maxZoom * 0.98 ? 'max' : 'mid');
    moveRef.current?.();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [maxZoom]);

  const fit = useCallback(
    (smooth = false) => {
      const v = q.current;
      v.fit = Math.min(v.cw / w, v.ch / h) || 1;
      v.s = v.fit;
      v.atFit = true;
      v.x = 0;
      v.y = 0;
      clampView();
      apply(smooth);
    },
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [w, h, apply],
  );

  const zoomAt = useCallback(
    (factor: number, px: number, py: number, smooth = false) => {
      const v = q.current;
      const ns = Math.min(v.fit * maxZoom, Math.max(v.fit, v.s * factor));
      const r = ns / v.s;
      v.x = px - (px - v.x) * r;
      v.y = py - (py - v.y) * r;
      v.s = ns;
      v.atFit = Math.abs(ns - v.fit) < 1e-3;
      clampView();
      apply(smooth);
    },
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [maxZoom, apply, w, h],
  );

  useImperativeHandle(
    apiRef,
    () => ({
      zoomIn: () => zoomAt(1.5, q.current.cw / 2, q.current.ch / 2, true),
      zoomOut: () => zoomAt(1 / 1.5, q.current.cw / 2, q.current.ch / 2, true),
      reset: () => fit(true),
      zoomTo(scale, x, y) {
        const v = q.current;
        v.s = Math.min(v.fit * maxZoom, Math.max(v.fit, scale));
        v.atFit = Math.abs(v.s - v.fit) < 1e-3;
        v.x = v.cw / 2 - x * v.s;
        v.y = v.ch / 2 - y * v.s;
        clampView();
        apply(true);
      },
      ensureVisible(x, y) {
        const v = q.current;
        const pad = 36;
        const sx = v.x + x * v.s;
        const sy = v.y + y * v.s;
        if (sx < pad) v.x += pad - sx;
        else if (sx > v.cw - pad) v.x -= sx - (v.cw - pad);
        if (sy < pad) v.y += pad - sy;
        else if (sy > v.ch - pad) v.y -= sy - (v.ch - pad);
        clampView();
        apply(true);
      },
      toScreen: (x, y) => ({ x: q.current.x + x * q.current.s, y: q.current.y + y * q.current.s }),
    }),
    [zoomAt, fit, apply, maxZoom],
  );

  // measure, and keep "fit" when the container resizes (rotation, sidebar opening)
  useLayoutEffect(() => {
    const el = box.current;
    if (!el) return;
    const measure = () => {
      const v = q.current;
      const r = el.getBoundingClientRect();
      v.cw = r.width;
      v.ch = r.height;
      if (v.atFit) fit();
      else {
        v.fit = Math.min(v.cw / w, v.ch / h) || 1;
        v.s = Math.max(v.s, v.fit);
        clampView();
        apply();
      }
    };
    measure();
    const ro = new ResizeObserver(measure);
    ro.observe(el);
    return () => ro.disconnect();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [w, h, fit, apply]);

  useLayoutEffect(() => {
    if (resetKey !== undefined) fit();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [resetKey]);

  // wheel zoom needs a non-passive listener; it only takes over with Ctrl / Cmd (or after the map was clicked),
  // otherwise the page keeps scrolling and a small hint explains how to zoom
  useEffect(() => {
    const el = box.current;
    if (!el) return;
    const onWheel = (e: WheelEvent) => {
      if (!(e.ctrlKey || e.metaKey || engaged.current)) {
        setWheelHint(true);
        window.clearTimeout(wheelTimer.current);
        wheelTimer.current = window.setTimeout(() => setWheelHint(false), 1800);
        return;
      }
      e.preventDefault();
      const r = el.getBoundingClientRect();
      const pinch = e.ctrlKey && e.deltaMode === 0 && Math.abs(e.deltaY) < 30; // a trackpad pinch sends small deltas
      zoomAt(Math.exp(-e.deltaY * (pinch ? 0.01 : 0.0016)), e.clientX - r.left, e.clientY - r.top);
    };
    el.addEventListener('wheel', onWheel, { passive: false });
    return () => el.removeEventListener('wheel', onWheel);
  }, [zoomAt]);

  const pointers = useRef(new Map<number, { x: number; y: number }>());
  const pan = useRef<{ px: number; py: number; x: number; y: number; moved: boolean } | null>(null);
  const pinch = useRef<{ d: number; s: number } | null>(null);
  const suppress = useRef(false);

  const onDown = (e: React.PointerEvent) => {
    engaged.current = true;
    if ((e.target as Element).closest('button')) return;
    pointers.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
    const v = q.current;
    if (pointers.current.size === 1) pan.current = { px: e.clientX, py: e.clientY, x: v.x, y: v.y, moved: false };
    if (pointers.current.size === 2) {
      const [a, b] = [...pointers.current.values()];
      pinch.current = { d: Math.hypot(a.x - b.x, a.y - b.y) || 1, s: v.s };
      pan.current = null;
    }
  };
  const onMovePtr = (e: React.PointerEvent) => {
    const p = pointers.current.get(e.pointerId);
    if (!p) return;
    const v = q.current;
    const prev = { ...p };
    p.x = e.clientX;
    p.y = e.clientY;
    if (pointers.current.size === 2 && pinch.current) {
      const [a, b] = [...pointers.current.values()];
      const d = Math.hypot(a.x - b.x, a.y - b.y) || 1;
      const r = box.current!.getBoundingClientRect();
      suppress.current = true;
      zoomAt((pinch.current.s * (d / pinch.current.d)) / v.s, (a.x + b.x) / 2 - r.left, (a.y + b.y) / 2 - r.top);
      v.x += (e.clientX - prev.x) / 2;
      v.y += (e.clientY - prev.y) / 2;
      clampView();
      apply();
      return;
    }
    const st = pan.current;
    if (!st) return;
    const dx = e.clientX - st.px;
    const dy = e.clientY - st.py;
    if (!st.moved && Math.hypot(dx, dy) > 6) {
      st.moved = true;
      try {
        box.current?.setPointerCapture(e.pointerId);
      } catch {
        /* the pointer is gone */
      }
      setDragging(true);
      setHintOn(false);
    }
    if (st.moved) {
      v.x = st.x + dx;
      v.y = st.y + dy;
      clampView();
      apply();
    }
  };
  const onUp = (e: React.PointerEvent) => {
    pointers.current.delete(e.pointerId);
    if (pan.current?.moved) suppress.current = true;
    if (pointers.current.size < 2) pinch.current = null;
    if (pointers.current.size === 0) {
      pan.current = null;
      setDragging(false);
      window.setTimeout(() => (suppress.current = false), 0);
    }
  };

  return (
    <div
      ref={box}
      className={`${s.pz} ${dragging ? s.dragging : ''} ${className}`}
      role="group"
      aria-label={label}
      onPointerDown={onDown}
      onPointerMove={onMovePtr}
      onPointerUp={onUp}
      onPointerCancel={onUp}
      onPointerLeave={(e) => {
        if (e.pointerType === 'mouse') engaged.current = false;
      }}
      onClickCapture={(e) => {
        if (suppress.current) {
          e.stopPropagation();
          e.preventDefault();
          suppress.current = false;
        }
      }}
    >
      <div ref={inner} className={s.pzInner} style={{ width: w, height: h }}>
        {children}
      </div>
      {overlay}
      {wheelHint && (
        <div className={s.wheelHint} aria-hidden="true">
          {t('map.zoomHint')}
        </div>
      )}
      {hint && hintOn && (
        <div className={s.touchHint} aria-hidden="true">
          {hint}
        </div>
      )}
      <div className={s.zoomBtns}>
        <button type="button" onClick={() => zoomAt(1.5, q.current.cw / 2, q.current.ch / 2, true)} aria-label={t('map.zoomIn')} disabled={level === 'max'}>
          <Icon name="plus" size={18} />
        </button>
        <button type="button" onClick={() => zoomAt(1 / 1.5, q.current.cw / 2, q.current.ch / 2, true)} aria-label={t('map.zoomOut')} disabled={level === 'min'}>
          <Icon name="minus" size={18} />
        </button>
        <button type="button" onClick={() => fit(true)} aria-label={t('map.reset')} disabled={level === 'min'}>
          <Icon name="refresh" size={18} />
        </button>
      </div>
    </div>
  );
}
