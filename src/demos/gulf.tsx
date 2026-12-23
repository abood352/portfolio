/**
 * Shared building blocks for the phone-style demos: device stage, tab bar, bottom sheet,
 * empty state and Saudi formatting helpers. Colors come from the CSS variables each demo
 * sets on its `.theme` root (--bg, --surface, --accent, ...).
 */
import { useCallback, useEffect, useId, useRef, useState, type ReactNode } from 'react';
import { trapTab } from '../lib/focusTrap';
import g from './gulf.module.css';
import { Icon, type IconName } from './icons';
import { Link } from './ui';

/** Phone app frame: a 400px device beside an optional brand `aside` (900px+), full screen below. `className` is the demo theme class; `overlay` hosts Sheet/Dialog/Toast; `scrollKey` resets scroll. */
export function PhoneStage({
  className,
  aside,
  tabs,
  overlay,
  scrollKey,
  children,
}: {
  className?: string;
  aside?: ReactNode;
  tabs?: ReactNode;
  overlay?: ReactNode;
  scrollKey?: string;
  children: ReactNode;
}) {
  return (
    <div className={`${g.stage} ${className ?? ''}`}>
      {aside && <aside className={g.aside}>{aside}</aside>}
      <div className={g.device}>
        <div key={scrollKey} className={g.scroll} data-demo-scroll>
          {children}
        </div>
        {tabs}
        {overlay}
      </div>
    </div>
  );
}

/** Bottom tab bar of real links; pass it to `PhoneStage tabs`. */
export function TabBar<T extends string>({
  items,
  current,
  href,
  go,
}: {
  items: { id: T; label: string; icon: IconName; count?: number }[];
  current: T;
  href: (id: T) => string;
  go: (id: T) => void;
}) {
  return (
    <nav className={g.tabs} aria-label="أقسام التطبيق">
      {items.map((item) => (
        <Link key={item.id} to={href(item.id)} go={() => go(item.id)} current={current === item.id} className={g.tab}>
          <span className={g.tabIcon}>
            <Icon name={item.icon} size={22} />
            {!!item.count && <span className={g.badge}>{item.count}</span>}
          </span>
          <span>{item.label}</span>
        </Link>
      ))}
    </nav>
  );
}

/** Modal bottom sheet (Escape and backdrop close, focus trapped and restored). Render it in `PhoneStage overlay`. */
export function Sheet({ title, onClose, children }: { title: string; onClose: () => void; children: ReactNode }) {
  const panel = useRef<HTMLDivElement>(null);
  const body = useRef<HTMLDivElement>(null);
  const titleId = useId();
  const close = useRef(onClose);
  useEffect(() => {
    close.current = onClose;
  }, [onClose]);
  useEffect(() => {
    const previous = document.activeElement as HTMLElement | null;
    const first = body.current?.querySelector<HTMLElement>('input, select, textarea, button, a[href]');
    (first ?? panel.current)?.focus({ preventScroll: true });
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.stopPropagation();
        close.current();
      } else if (panel.current) {
        trapTab(e, panel.current);
      }
    };
    window.addEventListener('keydown', onKey, true);
    return () => {
      window.removeEventListener('keydown', onKey, true);
      previous?.focus?.({ preventScroll: true });
    };
  }, []);
  return (
    <div className={g.sheetBack} onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      <div className={g.sheet} role="dialog" aria-modal="true" aria-labelledby={titleId} tabIndex={-1} ref={panel}>
        <div className={g.sheetHead}>
          <h3 id={titleId}>{title}</h3>
          <button type="button" className={g.sheetClose} onClick={onClose} aria-label="إغلاق">
            <Icon name="x" />
          </button>
        </div>
        <div ref={body}>{children}</div>
      </div>
    </div>
  );
}

/** Empty state: icon, title, optional hint and action. */
export function Empty({ icon, title, hint, action }: { icon: IconName; title: string; hint?: string; action?: ReactNode }) {
  return (
    <div className={g.empty}>
      <Icon name={icon} size={32} />
      <strong>{title}</strong>
      {hint && <p>{hint}</p>}
      {action}
    </div>
  );
}

/** Saudi riyal amount with Latin digits: `1,250 ر.س`. */
export const sar = (n: number, digits = 0) =>
  `${n.toLocaleString('en-US', { minimumFractionDigits: digits, maximumFractionDigits: digits })} ر.س`;

// date-only strings are parsed as local time, so they never shift a day
const toDate = (iso: string) => new Date(iso.length === 10 ? `${iso}T00:00:00` : iso);

/** Gregorian date in Arabic with Latin digits (default: day + long month). */
export const gDate = (iso: string, opts: Intl.DateTimeFormatOptions = { day: 'numeric', month: 'long' }) =>
  new Intl.DateTimeFormat('ar-SA-u-ca-gregory-nu-latn', opts).format(toDate(iso));

/** Hijri (Umm al-Qura) date in Arabic with Latin digits. */
export const hijri = (iso: string) =>
  new Intl.DateTimeFormat('ar-SA-u-ca-islamic-umalqura-nu-latn', { day: 'numeric', month: 'long', year: 'numeric' }).format(toDate(iso));

/** 12-hour time from minutes after midnight: `4:30 م`, `9:05 ص`. */
export function timeLabel(minutesFromMidnight: number) {
  const h = Math.floor(minutesFromMidnight / 60) % 24;
  const m = String(minutesFromMidnight % 60).padStart(2, '0');
  return `${h % 12 || 12}:${m} ${h < 12 ? 'ص' : 'م'}`;
}

/** Arabic count + noun with correct agreement: 1 → `one`, 2 → `two`, 3-10 → `n few`, otherwise `n many`. */
export const arCount = (n: number, one: string, two: string, few: string, many: string) =>
  n === 1 ? one : n === 2 ? two : n % 100 >= 3 && n % 100 <= 10 ? `${n} ${few}` : `${n} ${many}`;

/** `[pending, run]`: fake network delay. `run(fn, ms)` calls `fn` after `ms`; calls made while pending are ignored. */
export function usePending() {
  const [pending, setPending] = useState(false);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  useEffect(
    () => () => {
      if (timer.current) clearTimeout(timer.current);
      timer.current = null;
    },
    [],
  );
  const run = useCallback((fn: () => void, ms = 700) => {
    if (timer.current) return;
    setPending(true);
    timer.current = setTimeout(() => {
      timer.current = null;
      setPending(false);
      fn();
    }, ms);
  }, []);
  return [pending, run] as const;
}
