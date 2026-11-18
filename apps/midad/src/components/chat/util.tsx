import { ApiError } from '@pf/core/http';
import { useI18n } from '@pf/core/react/i18n';
import { Link, useLocation } from '@pf/core/react/router';
import { toast } from '@pf/core/react/toast';
import { useCallback, useEffect, useRef, useState } from 'react';
import { ErrorState } from '../ui';
import { Icon, type IconName } from '../Icon';
import s from './chat.module.css';

/** Clipboard write with a textarea fallback for insecure contexts. */
export async function copyText(text: string): Promise<boolean> {
  try {
    await navigator.clipboard.writeText(text);
    return true;
  } catch {
    try {
      const ta = document.createElement('textarea');
      ta.value = text;
      ta.setAttribute('readonly', '');
      ta.style.cssText = 'position:fixed;inset-block-start:0;opacity:0';
      document.body.appendChild(ta);
      ta.select();
      const ok = document.execCommand('copy');
      ta.remove();
      return ok;
    } catch {
      return false;
    }
  }
}

/** `copied` flips to true for a moment after a successful copy (for the check-mark swap) and a toast confirms it. */
export function useCopy() {
  const { t } = useI18n();
  const [copied, setCopied] = useState(false);
  const timer = useRef<number>(0);
  useEffect(() => () => window.clearTimeout(timer.current), []);
  const copy = useCallback(
    async (text: string) => {
      const ok = await copyText(text);
      if (!ok) return toast(t('error.title'), { tone: 'err' });
      setCopied(true);
      toast(t('common.copied'));
      window.clearTimeout(timer.current);
      timer.current = window.setTimeout(() => setCopied(false), 1600);
    },
    [t],
  );
  return { copied, copy };
}

/** touch-first device: Enter in a text box inserts a newline and only the button sends */
export const isCoarsePointer = () => typeof matchMedia === 'function' && matchMedia('(pointer: coarse)').matches;

/** What went wrong with a send / run, in terms the UI reacts to. */
export type Problem = { kind: 'quota'; resetAt?: string } | { kind: 'guest' } | { kind: 'fields'; details: Record<string, string> } | { kind: 'other'; error?: ApiError };

export function classify(e: unknown): Problem {
  if (e instanceof ApiError) {
    if (e.status === 429 && e.code === 'QUOTA_EXCEEDED') return { kind: 'quota', resetAt: e.details?.resetAt };
    if (e.code === 'GUEST_LIMIT') return { kind: 'guest' };
    if (e.status === 422) return { kind: 'fields', details: e.details ?? {} };
    return { kind: 'other', error: e };
  }
  return { kind: 'other' };
}

/** « in 5 hours (12:00 AM) » */
export function resetText(iso: string | undefined, lang: string): string {
  if (!iso) return '';
  const at = new Date(iso);
  const mins = Math.max(1, Math.ceil((at.getTime() - Date.now()) / 60000));
  const rtf = new Intl.RelativeTimeFormat(lang, { numeric: 'always' });
  const rel = mins < 60 ? rtf.format(mins, 'minute') : rtf.format(Math.ceil(mins / 60), 'hour');
  const clock = new Intl.DateTimeFormat(lang, { hour: 'numeric', minute: '2-digit', timeZone: 'Asia/Riyadh' }).format(at);
  return `${rel} (${clock})`;
}

/** The banner for a refused send: quota (429), guest limit (403), bad fields (422) or a generic failure with retry. */
export function LimitNotice({ problem, onRetry, maxChars }: { problem: Problem; onRetry?: () => void; maxChars?: number }) {
  const { t, lang } = useI18n();
  const { path } = useLocation();
  if (problem.kind === 'quota')
    return (
      <div className={`${s.notice} ${s.noticeWarn}`} role="alert">
        <Icon name="clock" size={22} />
        <div>
          <b>{t('chat.quota.title')}</b>
          <p>
            {t('err.QUOTA_EXCEEDED', { time: resetText(problem.resetAt, lang) })} {t('chat.quota.hint')}
          </p>
        </div>
        <Link to="/usage" className={s.noticeBtn}>
          {t('chat.quotaUpgrade')}
        </Link>
      </div>
    );
  if (problem.kind === 'guest') return <GuestPrompt next={path} />;
  if (problem.kind === 'fields') {
    const code = Object.values(problem.details)[0];
    return (
      <div className={`${s.notice} ${s.noticeWarn}`} role="alert">
        <Icon name="alert" size={22} />
        <p>{code === 'TOO_LONG' ? t('err.TOO_LONG', { max: maxChars ?? 4000 }) : t('chat.fieldEmpty')}</p>
      </div>
    );
  }
  return (
    <div role="alert" className={s.noticeErr}>
      <ErrorState compact error={problem.error} onRetry={onRetry} />
    </div>
  );
}

/** Shown when a visitor has used the 3 free messages: sign in to continue. */
export function GuestPrompt({ next }: { next: string }) {
  const { t } = useI18n();
  return (
    <div className={`${s.notice} ${s.noticeAccent}`} role="region" aria-label={t('chat.guestDone.title')}>
      <Icon name="user-plus" size={24} />
      <div>
        <b>{t('chat.guestDone.title')}</b>
        <p>{t('chat.guestDone.body')}</p>
      </div>
      <Link to={`/login?next=${encodeURIComponent(next)}`} className={s.noticeBtn}>
        {t('chat.guestSignup')}
      </Link>
    </div>
  );
}

/** a copy button that swaps to a check mark */
export function CopyButton({ text, label, className = '' }: { text: () => string; label: string; className?: string }) {
  const { copied, copy } = useCopy();
  return (
    <button type="button" className={`${s.tool} ${className}`} onClick={() => copy(text())} aria-label={label} title={label}>
      <Icon name={copied ? 'check' : 'copy'} size={18} />
    </button>
  );
}


// the template icon names the library uses; anything else falls back to « file »
const TEMPLATE_ICONS = new Set(['mail', 'calendar', 'alert', 'megaphone', 'tag', 'sparkle', 'book', 'list', 'code', 'bolt', 'file', 'clipboard', 'user', 'door', 'heart']);
export const iconFor = (name: string): IconName => (TEMPLATE_ICONS.has(name) ? (name as IconName) : 'file');
