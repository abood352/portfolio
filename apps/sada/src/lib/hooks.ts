import { useEffect, useRef, useState, useSyncExternalStore } from 'react';
import { serverNow } from './serverClock';

/** A media query; false on the server so prerendered HTML is the mobile-first layout. */
export function useMedia(query: string) {
  return useSyncExternalStore(
    (l) => {
      const m = matchMedia(query);
      m.addEventListener('change', l);
      return () => m.removeEventListener('change', l);
    },
    () => matchMedia(query).matches,
    () => false,
  );
}

export const useReducedMotion = () => useMedia('(prefers-reduced-motion: reduce)');

export function useDebounced<T>(value: T, ms = 350) {
  const [v, setV] = useState(value);
  useEffect(() => {
    const id = setTimeout(() => setV(value), ms);
    return () => clearTimeout(id);
  }, [value, ms]);
  return v;
}

/** Counts from 0 up to `target` (ease-out). With reduced motion it jumps straight to the target. */
export function useCountUp(target: number, run = true, ms = 1400) {
  const reduced = useReducedMotion();
  const [v, setV] = useState(0);
  useEffect(() => {
    if (!run) return;
    if (reduced) return setV(target);
    let raf = 0;
    const t0 = performance.now();
    const tick = (now: number) => {
      const p = Math.min(1, (now - t0) / ms);
      setV(Math.round(target * (1 - Math.pow(1 - p, 3))));
      if (p < 1) raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [target, run, reduced, ms]);
  return run ? v : 0;
}

/** true one frame after mount: lets CSS transitions (rings, bars) animate from their empty state */
export function useMountedFlag() {
  const [on, setOn] = useState(false);
  useEffect(() => {
    const id = requestAnimationFrame(() => setOn(true));
    return () => cancelAnimationFrame(id);
  }, []);
  return on;
}

/** Runs `fn` once on the first render where `cond` is true (celebrations on `?new=1`). */
export function useOnce(cond: boolean, fn: () => void) {
  const done = useRef(false);
  useEffect(() => {
    if (cond && !done.current) {
      done.current = true;
      fn();
    }
  });
}

/** Arrow-key navigation for role="tablist" (ids must be `tab-<key>`); mirrors in RTL. */
export function tabKeyHandler<T extends string>(order: T[], cur: T, go: (k: T) => void, rtl: boolean) {
  return (e: KeyboardEvent | React.KeyboardEvent) => {
    const dir = e.key === 'ArrowRight' ? 1 : e.key === 'ArrowLeft' ? -1 : 0;
    if (!dir) return;
    e.preventDefault();
    const next = order[(order.indexOf(cur) + (rtl ? -dir : dir) + order.length) % order.length];
    go(next);
    requestAnimationFrame(() => document.getElementById(`tab-${next}`)?.focus());
  };
}

/** The current server time (device clock corrected by the offset learned from hold/queue responses), re-read every `ms`. Only call it where the data (an event) already exists: it is client-only state. */
export function useNow(ms = 1000) {
  const [n, setN] = useState(() => serverNow());
  useEffect(() => {
    setN(serverNow());
    const id = setInterval(() => setN(serverNow()), ms);
    return () => clearInterval(id);
  }, [ms]);
  return n;
}

/** Eases a number toward `target` (the queue position ticking down); with reduced motion it jumps. */
export function useTween(target: number, ms = 900) {
  const reduced = useReducedMotion();
  const [v, setV] = useState(target);
  const from = useRef(target);
  useEffect(() => {
    if (reduced) return setV(target);
    const start = from.current;
    const t0 = performance.now();
    let raf = 0;
    const tick = (t: number) => {
      const p = Math.min(1, (t - t0) / ms);
      const val = Math.round(start + (target - start) * (1 - Math.pow(1 - p, 3)));
      from.current = val;
      setV(val);
      if (p < 1) raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [target, reduced, ms]);
  return v;
}
