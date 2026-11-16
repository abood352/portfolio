import { USE_MOCK } from '@pf/core/env';
import { saudiMobile } from '@pf/core/format';
import type { ApiError } from '@pf/core/http';
import { useI18n } from '@pf/core/react/i18n';
import { Link, navigate, useLocation, usePageMeta } from '@pf/core/react/router';
import { toast } from '@pf/core/react/toast';
import { useState } from 'react';
import { Icon } from '../components/Icon';
import { Button, Field } from '../components/ui';
import { session } from '../state/session';
import { wishlist } from '../state/wishlist';
import p from './pages.module.css';

export default function Auth({ params }: { params: { path: string } }) {
  const { t } = useI18n();
  const { query } = useLocation();
  const register = params.path === '/register';
  const next = query.get('next') ?? '';
  const [form, setForm] = useState({ name: '', email: '', phone: '', password: '' });
  const [show, setShow] = useState(false);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [formError, setFormError] = useState('');
  const [busy, setBusy] = useState<string | null>(null);
  usePageMeta(register ? t('auth.register.title') : t('auth.login.title'), t('app.name'));

  const done = (user: { name: string; role: string }) => {
    wishlist.load();
    toast(t('auth.welcome', { name: user.name.split(' ')[0] }));
    navigate(next || (user.role === 'admin' ? '/admin' : '/account'), { replace: true });
  };

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    const errs: Record<string, string> = {};
    if (register && !form.name.trim()) errs.name = t('v.REQUIRED');
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(form.email)) errs.email = t('v.email');
    if (register && form.phone && !saudiMobile(form.phone)) errs.phone = t('v.phone');
    if (form.password.length < (register ? 8 : 1)) errs.password = register ? t('auth.password.hint') : t('v.REQUIRED');
    setErrors(errs);
    setFormError('');
    if (Object.keys(errs).length) return;
    setBusy('form');
    try {
      const user = register ? await session.register({ ...form, phone: saudiMobile(form.phone) ?? '' }) : await session.login(form.email, form.password);
      done(user);
    } catch (err) {
      const ae = err as ApiError;
      if (ae.code === 'INVALID_CREDENTIALS' || ae.code === 'EMAIL_TAKEN') setFormError(t(`auth.${ae.code}`));
      else if (ae.details) setErrors(Object.fromEntries(Object.entries(ae.details).map(([k, v]) => [k, t(`v.${v}`)])));
      else setFormError(t('error.title'));
    } finally {
      setBusy(null);
    }
  };

  const demo = async (who: 'admin' | 'customer') => {
    setBusy(who);
    setFormError('');
    try {
      // demo credentials ship only with the mock backend chunk
      const { demoAccounts } = await import('../mock/seed');
      done(await session.login(demoAccounts[who].email, demoAccounts[who].password));
    } catch {
      setFormError(t('error.title'));
    } finally {
      setBusy(null);
    }
  };

  return (
    <div className={`container ${p.narrow}`}>
      <form className={p.authCard} onSubmit={submit} noValidate>
        <span className={p.authIcon}>
          <Icon name="user" size={26} />
        </span>
        <h1>{register ? t('auth.register.title') : t('auth.login.title')}</h1>
        <p className={p.muted}>{register ? t('auth.register.sub') : t('auth.login.sub')}</p>

        {USE_MOCK && !register && (
          <div className={p.demo}>
            <span>{t('auth.demo')}</span>
            <div>
              <Button type="button" variant="ghost" size="sm" loading={busy === 'customer'} onClick={() => demo('customer')}>
                <Icon name="user" size={16} /> {t('auth.demo.customer')}
              </Button>
              <Button type="button" variant="ghost" size="sm" loading={busy === 'admin'} onClick={() => demo('admin')}>
                <Icon name="chart" size={16} /> {t('auth.demo.admin')}
              </Button>
            </div>
          </div>
        )}

        {register && <Field label={t('auth.name')} autoComplete="name" value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} error={errors.name} />}
        <Field label={t('auth.email')} type="email" autoComplete="email" value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} error={errors.email} dir="ltr" />
        {register && (
          <Field label={`${t('auth.phone')} (${t('common.optional')})`} type="tel" autoComplete="tel" placeholder="05XXXXXXXX" value={form.phone} onChange={(e) => setForm({ ...form, phone: e.target.value })} error={errors.phone} dir="ltr" />
        )}
        <Field
          label={t('auth.password')}
          type={show ? 'text' : 'password'}
          autoComplete={register ? 'new-password' : 'current-password'}
          value={form.password}
          onChange={(e) => setForm({ ...form, password: e.target.value })}
          error={errors.password}
          hint={register ? t('auth.password.hint') : undefined}
          dir="ltr"
          suffix={
            <button type="button" className={p.peek} onClick={() => setShow((s) => !s)} aria-pressed={show}>
              {show ? t('auth.hide') : t('auth.show')}
            </button>
          }
        />
        {formError && (
          <p className={p.formError} role="alert">
            <Icon name="alert" size={16} /> {formError}
          </p>
        )}
        <Button type="submit" size="lg" block loading={busy === 'form'}>
          {register ? t('auth.register') : t('auth.login')}
        </Button>
        <Link to={(register ? '/login' : '/register') + (next ? `?next=${encodeURIComponent(next)}` : '')} className={p.switchLink}>
          {register ? t('auth.toLogin') : t('auth.toRegister')}
        </Link>
      </form>
    </div>
  );
}
