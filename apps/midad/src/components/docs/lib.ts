import { ApiError } from '@pf/core/http';
import { useEffect, useState } from 'react';

type T = (key: string, vars?: Record<string, string | number>) => string;

/** A friendly message for a failed request: `err.<CODE>` when the dictionary has one, else the generic text. */
export function errText(t: T, e: unknown, lang: string): string {
  if (e instanceof ApiError) {
    const vars: Record<string, string> = { ...(e.details ?? {}), time: '' };
    const code = e.code === 'VALIDATION' && e.details?.range === 'TOO_LONG' ? 'TOO_LONG' : e.code === 'VALIDATION' && e.details?.range === 'EMPTY' ? 'EMPTY' : e.code;
    if (code === 'QUOTA_EXCEEDED') vars.time = resetLabel(lang);
    const key = `err.${code}`;
    const msg = t(key, vars);
    if (msg !== key) return msg;
    if (e.status === 0) return t('docs.offlineMsg');
  }
  return t('error.body');
}

/** "tomorrow 12:00 AM" style label for the next Riyadh midnight */
export function resetLabel(lang: string): string {
  const next = nextMidnight();
  return new Intl.DateTimeFormat(lang, { hour: 'numeric', minute: '2-digit', timeZone: 'Asia/Riyadh' }).format(next);
}
/** the next Riyadh midnight (UTC+3, no DST) as a Date */
export function nextMidnight(from = Date.now()): Date {
  const day = 864e5;
  const local = from + 3 * 3600e3;
  return new Date(Math.floor(local / day) * day + day - 3 * 3600e3);
}

export function useDebounced<V>(value: V, ms: number): V {
  const [v, setV] = useState(value);
  useEffect(() => {
    const id = setTimeout(() => setV(value), ms);
    return () => clearTimeout(id);
  }, [value, ms]);
  return v;
}

export function useOnline(): boolean {
  const [on, setOn] = useState(() => (typeof navigator === 'undefined' ? true : navigator.onLine));
  useEffect(() => {
    const up = () => setOn(true);
    const down = () => setOn(false);
    window.addEventListener('online', up);
    window.addEventListener('offline', down);
    return () => {
      window.removeEventListener('online', up);
      window.removeEventListener('offline', down);
    };
  }, []);
  return on;
}

export function download(filename: string, mime: string, content: string) {
  const url = URL.createObjectURL(new Blob([content], { type: mime }));
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 2000);
}

export function relTime(iso: string, lang: string): string {
  const diff = (Date.parse(iso) - Date.now()) / 1000;
  const rtf = new Intl.RelativeTimeFormat(lang, { numeric: 'auto' });
  const abs = Math.abs(diff);
  if (abs < 60) return rtf.format(0, 'second');
  if (abs < 3600) return rtf.format(Math.round(diff / 60), 'minute');
  if (abs < 86400) return rtf.format(Math.round(diff / 3600), 'hour');
  if (abs < 86400 * 30) return rtf.format(Math.round(diff / 86400), 'day');
  return new Intl.DateTimeFormat(lang, { dateStyle: 'medium' }).format(new Date(iso));
}
