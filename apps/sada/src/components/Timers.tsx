import { useI18n } from '@pf/core/react/i18n';
import { useEffect, useRef, type ReactNode } from 'react';
import { clock, splitMs } from '../lib/fmt';
import { useNow } from '../lib/hooks';
import s from './timers.module.css';

/** A progress ring (0..1). The stroke eases second by second unless the visitor prefers reduced motion. */
export function Ring({ value, size = 56, stroke = 5, tone = 'accent', children }: { value: number; size?: number; stroke?: number; tone?: 'accent' | 'warn' | 'danger' | 'green'; children?: ReactNode }) {
  const r = (size - stroke) / 2;
  const c = 2 * Math.PI * r;
  const v = Math.min(1, Math.max(0, value));
  return (
    <span className={`${s.ring} ${s['tone_' + tone]}`} style={{ width: size, height: size }}>
      <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`} aria-hidden="true">
        <circle cx={size / 2} cy={size / 2} r={r} className={s.track} strokeWidth={stroke} fill="none" />
        <circle cx={size / 2} cy={size / 2} r={r} className={s.bar} strokeWidth={stroke} fill="none" strokeDasharray={c} strokeDashoffset={c * (1 - v)} strokeLinecap="round" transform={`rotate(-90 ${size / 2} ${size / 2})`} />
      </svg>
      <span className={s.center}>{children}</span>
    </span>
  );
}

/**
 * The 8-minute seat hold: a ring and mm:ss. It tells screen readers only twice (at 1 minute and at 10 seconds),
 * not every second, and calls `onExpire` once when the time is up.
 */
export function HoldTimer({ expiresAt, total = 8 * 60e3, onExpire, size = 56, label = true }: { expiresAt: number; total?: number; onExpire?: () => void; size?: number; label?: boolean }) {
  const { t } = useI18n();
  const now = useNow(1000);
  const left = expiresAt - now;
  const fired = useRef(false);
  useEffect(() => {
    fired.current = false;
  }, [expiresAt]);
  useEffect(() => {
    if (left <= 0 && !fired.current) {
      fired.current = true;
      onExpire?.();
    }
  });
  const tone = left <= 10_000 ? 'danger' : left <= 60_000 ? 'warn' : 'accent';
  const live = left <= 0 ? '' : left <= 10_000 ? t('hold.live10') : left <= 60_000 ? t('hold.live60') : '';
  return (
    <span className={s.hold}>
      <Ring value={left / total} size={size} tone={tone}>
        <b className="num">{clock(left)}</b>
      </Ring>
      {label && <span className={s.holdLabel}>{t('hold.timer')}</span>}
      <span className="sr-only" role="status" aria-live="polite">
        {live}
      </span>
    </span>
  );
}

/** Days / hours / minutes / seconds to a moment (coming-soon events count down to the sale opening). */
export function Countdown({ to, now }: { to: number; now: number }) {
  const { t } = useI18n();
  const { d, h, m, s: sec } = splitMs(to - now);
  const cells: [number, string][] = [
    [d, 'cd.d'],
    [h, 'cd.h'],
    [m, 'cd.m'],
    [sec, 'cd.s'],
  ];
  return (
    <span className={s.cd} role="timer" aria-label={`${d} ${t('cd.d')} ${h} ${t('cd.h')} ${m} ${t('cd.m')}`}>
      {cells.map(([v, k]) => (
        <span key={k} aria-hidden="true">
          <b className="num">{String(v).padStart(2, '0')}</b>
          <small>{t(k)}</small>
        </span>
      ))}
    </span>
  );
}
