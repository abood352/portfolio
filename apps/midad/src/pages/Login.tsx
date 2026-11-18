import { ApiError } from '@pf/core/http';
import { useI18n } from '@pf/core/react/i18n';
import { Link, navigate, useLocation, usePageMeta } from '@pf/core/react/router';
import { toast } from '@pf/core/react/toast';
import { useEffect, useRef, useState, type FormEvent } from 'react';
import { api } from '../api/services';
import { errText } from '../components/docs/lib';
import { Icon } from '../components/Icon';
import { Button, Field } from '../components/ui';
import { safeNext } from '../state/guard';
import { session, useUser } from '../state/session';
import s from './Login.module.css';

const FA = /^(?:\+9665|009665|05|5)\d{8}$/;
const valid = (raw: string) => {
  const v = raw.replace(/[\s-]/g, '');
  return /^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(v) || FA.test(v);
};
const DEMOS = [
  { id: '0555555555', key: 'auth.demoFree' },
  { id: '0566666666', key: 'auth.demoPro' },
] as const;
const RESEND_S = 30;

interface Otp {
  requestId: string;
  isNew: boolean;
  devCode?: string;
}

export default function Login(_props: { params: Record<string, string> }) {
  const { t, lang } = useI18n();
  usePageMeta(t('login.title'), t('app.name'));
  const user = useUser();
  const { query } = useLocation();
  const next = safeNext(query.get('next')) ?? '/chat';

  const [identifier, setIdentifier] = useState('');
  const [otp, setOtp] = useState<Otp | null>(null);
  const [code, setCode] = useState('');
  const [name, setName] = useState('');
  const [errs, setErrs] = useState<{ identifier?: string; code?: string; name?: string }>({});
  const [busy, setBusy] = useState(false);
  const [left, setLeft] = useState(0);
  const [guestUsed, setGuestUsed] = useState(0);
  const codeRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (user) return;
    api.auth.guest().then((g) => setGuestUsed(g.used), () => null);
  }, [user]);

  useEffect(() => {
    if (left <= 0) return;
    const id = setTimeout(() => setLeft((n) => n - 1), 1000);
    return () => clearTimeout(id);
  }, [left]);

  useEffect(() => {
    if (otp) codeRef.current?.querySelector('input')?.focus();
  }, [otp]);

  const msg = (k: string | undefined) => (k ? t(`auth.err.${k}`) : undefined);

  async function request(idv: string, prefill = false) {
    if (!valid(idv)) return setErrs({ identifier: t('auth.err.identifier') });
    setBusy(true);
    setErrs({});
    try {
      const r = await api.auth.requestOtp(idv);
      setOtp(r);
      setCode(prefill ? (r.devCode ?? '') : '');
      setLeft(RESEND_S);
    } catch (e) {
      if (e instanceof ApiError && e.details?.identifier) setErrs({ identifier: t('auth.err.identifier') });
      else toast(errText(t, e, lang), { tone: 'err' });
    } finally {
      setBusy(false);
    }
  }

  async function verify(e: FormEvent) {
    e.preventDefault();
    if (!otp) return;
    const bad: typeof errs = {};
    if (!/^\d{4}$/.test(code.trim())) bad.code = t('auth.err.code');
    if (otp.isNew && !name.trim()) bad.name = t('auth.err.name');
    if (Object.keys(bad).length) return setErrs(bad);
    setBusy(true);
    setErrs({});
    try {
      const u = await session.verify(otp.requestId, code.trim(), otp.isNew ? name.trim() : undefined);
      toast(t('login.welcome', { name: u.name }));
      navigate(next, { replace: true });
    } catch (e2) {
      if (e2 instanceof ApiError && e2.code === 'OTP_INVALID') setErrs({ code: t('err.OTP_INVALID') });
      else if (e2 instanceof ApiError && e2.details?.name) setErrs({ name: msg(e2.details.name === 'TOO_LONG' ? 'nameLong' : 'name') });
      else if (e2 instanceof ApiError && (e2.code === 'OTP_EXPIRED' || e2.code === 'OTP_LOCKED' || e2.code === 'OTP_NOT_FOUND')) {
        setErrs({ code: t(e2.code === 'OTP_LOCKED' ? 'err.OTP_LOCKED' : 'err.OTP_EXPIRED') });
        setLeft(0);
      } else toast(errText(t, e2, lang), { tone: 'err' });
    } finally {
      setBusy(false);
    }
  }

  if (user)
    return (
      <div className={`container ${s.wrap}`}>
        <section className={s.card}>
          <h1>{t('auth.already', { name: user.name })}</h1>
          <div className={s.row}>
            <Link to={next} className={s.cta}>
              {t('auth.continue')}
            </Link>
            <Button variant="ghost" onClick={() => void session.logout()}>
              {t('login.logout')}
            </Button>
          </div>
        </section>
      </div>
    );

  return (
    <div className={`container ${s.wrap}`}>
      <section className={s.card} aria-labelledby="login-h">
        <h1 id="login-h">{t('login.title')}</h1>
        <p className={s.lead}>{otp ? t('auth.sentTo', { to: identifier }) : t('login.lead')}</p>

        {guestUsed > 0 && (
          <p className={s.notice} role="note">
            <Icon name="info" size={18} /> <span>{t('auth.migrate', { n: guestUsed })}</span>
          </p>
        )}

        {!otp ? (
          <form
            noValidate
            className={s.form}
            onSubmit={(e) => {
              e.preventDefault();
              void request(identifier);
            }}
          >
            <Field
              label={t('login.identifier')}
              value={identifier}
              onChange={(e) => setIdentifier(e.target.value)}
              error={errs.identifier}
              hint={t('auth.identifierHint')}
              inputMode="email"
              autoComplete="username"
              dir="ltr"
              autoFocus
              required
            />
            <Button type="submit" block loading={busy}>
              {t('login.send')}
            </Button>
            <div className={s.demos}>
              <b>{t('auth.demoTitle')}</b>
              <div>
                {DEMOS.map((d) => (
                  <button
                    type="button"
                    key={d.id}
                    disabled={busy}
                    onClick={() => {
                      setIdentifier(d.id);
                      void request(d.id, true);
                    }}
                  >
                    <Icon name="user" size={18} />
                    <span>
                      {t(d.key)}
                      <small className="ltr">{d.id}</small>
                    </span>
                  </button>
                ))}
              </div>
            </div>
          </form>
        ) : (
          <form noValidate className={s.form} onSubmit={verify}>
            <div ref={codeRef}>
              <Field
                label={t('login.code')}
                value={code}
                onChange={(e) => setCode(e.target.value.replace(/\D/g, '').slice(0, 4))}
                error={errs.code}
                hint={t('login.hint', { code: '1234' })}
                inputMode="numeric"
                autoComplete="one-time-code"
                maxLength={4}
                dir="ltr"
                required
              />
            </div>
            {!code && (
              <button type="button" className={s.link} onClick={() => setCode(otp.devCode ?? '1234')}>
                {t('auth.useDemoCode')}
              </button>
            )}
            {otp.isNew && <Field label={t('login.name')} value={name} onChange={(e) => setName(e.target.value)} error={errs.name} autoComplete="name" maxLength={60} required />}
            <Button type="submit" block loading={busy}>
              {t('login.verify')}
            </Button>
            <div className={s.row}>
              <button type="button" className={s.link} onClick={() => (setOtp(null), setErrs({}))}>
                {t('auth.changeId')}
              </button>
              <button type="button" className={s.link} disabled={left > 0 || busy} onClick={() => void request(identifier)}>
                {left > 0 ? t('auth.resendIn', { s: left }) : t('auth.resend')}
              </button>
            </div>
          </form>
        )}
      </section>
    </div>
  );
}
