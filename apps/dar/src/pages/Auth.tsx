import { useI18n } from '@pf/core/react/i18n';
import { navigate, usePageMeta, useLocation } from '@pf/core/react/router';
import { toast } from '@pf/core/react/toast';
import { useEffect, useRef, useState } from 'react';
import type { NafathStart } from '../api/types';
import { Icon } from '../components/Icon';
import { Button, Field } from '../components/ui';
import { session, useUser } from '../state/session';
import p from './pages.module.css';

const DEMO = { seeker: '1048217721', agent: '1033904518' };

/**
 * Sign-in with the national digital identity, simulated: enter the ID, the screen shows a
 * two-digit number, the user taps the same number in their identity app. The mock approves
 * by itself after a few seconds; production swaps the provider behind the same two endpoints.
 */
export default function Auth() {
  const { t } = useI18n();
  usePageMeta(t('auth.title'), t('app.name'));
  const { query } = useLocation();
  const next = query.get('next');
  const user = useUser();
  const [id, setId] = useState('');
  const [err, setErr] = useState<string>();
  const [busy, setBusy] = useState(false);
  const [req, setReq] = useState<NafathStart | null>(null);
  const [failed, setFailed] = useState(false);
  const [left, setLeft] = useState(0);
  const abort = useRef<AbortController | null>(null);

  useEffect(() => () => abort.current?.abort(), []);
  useEffect(() => {
    if (!req) return;
    const end = Date.now() + req.expiresIn * 1000;
    setLeft(req.expiresIn);
    const timer = setInterval(() => setLeft(Math.max(0, Math.round((end - Date.now()) / 1000))), 1000);
    return () => clearInterval(timer);
  }, [req]);

  // already signed in (e.g. back button) → leave
  useEffect(() => {
    if (user && !req) navigate(next ?? (user.role === 'agent' ? '/agent' : '/'), { replace: true });
  }, [user, req, next]);

  const start = async (nationalId: string) => {
    if (!/^[12]\d{9}$/.test(nationalId)) return setErr(t('v.nationalId'));
    setErr(undefined);
    setBusy(true);
    setFailed(false);
    try {
      const r = await session.nafathStart(nationalId);
      setReq(r);
      abort.current?.abort();
      const ctl = new AbortController();
      abort.current = ctl;
      const u = await session.nafathPoll(r.requestId, ctl.signal);
      toast(t('auth.welcome', { name: u.name.split(' ')[0] }));
      navigate(next ?? (u.role === 'agent' ? '/agent' : '/'), { replace: true });
    } catch (e) {
      if ((e as Error).name === 'AbortError') return;
      if ((e as { status?: number }).status === 422) setErr(t('v.nationalId'));
      else setFailed(true);
      setReq(null);
    } finally {
      setBusy(false);
    }
  };

  const reset = () => {
    abort.current?.abort();
    setReq(null);
    setFailed(false);
    setBusy(false);
  };

  return (
    <div className={`container ${p.auth}`}>
      <div className={p.authCard}>
        <span className={p.authBadge} aria-hidden="true">
          <Icon name="shield" size={28} />
        </span>
        <h1>{t('auth.title')}</h1>

        {!req ? (
          <>
            <p className={p.authSub}>{t('auth.sub')}</p>
            {failed && (
              <p className={p.authErr} role="alert">
                {t('auth.expired')}
              </p>
            )}
            <form
              onSubmit={(e) => {
                e.preventDefault();
                start(id.trim());
              }}
              className={p.form}
            >
              <Field label={t('auth.id')} value={id} onChange={(e) => (setId(e.target.value.replace(/\D/g, '').slice(0, 10)), setErr(undefined))} inputMode="numeric" autoComplete="off" dir="ltr" error={err} placeholder="1xxxxxxxxx" />
              <Button type="submit" loading={busy} block size="lg">
                {t('auth.start')}
              </Button>
            </form>
            <div className={p.demo}>
              <p>{t('auth.demo')}</p>
              <div>
                <Button variant="outline" onClick={() => (setId(DEMO.seeker), start(DEMO.seeker))} disabled={busy}>
                  <Icon name="user" size={16} /> {t('auth.demo.seeker')}
                </Button>
                <Button variant="outline" onClick={() => (setId(DEMO.agent), start(DEMO.agent))} disabled={busy}>
                  <Icon name="key" size={16} /> {t('auth.demo.agent')}
                </Button>
              </div>
            </div>
          </>
        ) : (
          <div className={p.nafath} aria-live="polite">
            <p>{t('auth.pick')}</p>
            <div className={p.phone} aria-hidden="true">
              <div className={p.phoneScreen}>
                <Icon name="shield" size={18} />
                <div className={p.phoneNums}>
                  {[req.number - 7 > 9 ? req.number - 7 : req.number + 11, req.number, req.number + 23 > 99 ? req.number - 23 : req.number + 23].map((n, i) => (
                    <span key={i} data-on={n === req.number || undefined} className="num">
                      {n}
                    </span>
                  ))}
                </div>
              </div>
            </div>
            <b className={`${p.bigNumber} num`} aria-label={String(req.number)}>
              {req.number}
            </b>
            <p className={p.waiting}>
              <span className={p.dots} aria-hidden="true">
                <i />
                <i />
                <i />
              </span>
              {t('auth.waiting')} <span className="num">({left})</span>
            </p>
            <p className={p.demoNote}>{t('auth.demoNote')}</p>
            <Button variant="quiet" onClick={reset}>
              {t('auth.restart')}
            </Button>
          </div>
        )}
      </div>
    </div>
  );
}
