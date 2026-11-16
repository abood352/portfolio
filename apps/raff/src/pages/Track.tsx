import type { ApiError } from '@pf/core/http';
import { useI18n } from '@pf/core/react/i18n';
import { navigate, usePageMeta } from '@pf/core/react/router';
import { useState } from 'react';
import { api } from '../api/services';
import { Icon } from '../components/Icon';
import { Button, Field } from '../components/ui';
import p from './pages.module.css';

export default function Track() {
  const { t } = useI18n();
  usePageMeta(t('order.lookup.title'), t('app.name'));
  const [number, setNumber] = useState('');
  const [email, setEmail] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  return (
    <div className={`container ${p.narrow}`}>
      <form
        className={p.authCard}
        onSubmit={async (e) => {
          e.preventDefault();
          setBusy(true);
          setError('');
          const n = number.trim().toUpperCase().replace(/^(?!RF-)/, 'RF-');
          try {
            await api.orders.get(n, email.trim());
            navigate(`/order/${n}?email=${encodeURIComponent(email.trim())}`);
          } catch (err) {
            setError((err as ApiError).status === 404 ? t('order.lookup.notFound') : t('error.title'));
          } finally {
            setBusy(false);
          }
        }}
      >
        <span className={p.authIcon}>
          <Icon name="truck" size={26} />
        </span>
        <h1>{t('order.lookup.title')}</h1>
        <p className={p.muted}>{t('order.lookup.body')}</p>
        <Field label={t('order.lookup.number')} placeholder="RF-10350" value={number} onChange={(e) => setNumber(e.target.value)} required dir="ltr" />
        <Field label={t('auth.email')} type="email" value={email} onChange={(e) => setEmail(e.target.value)} required dir="ltr" autoComplete="email" />
        {error && (
          <p className={p.formError} role="alert">
            {error}
          </p>
        )}
        <Button type="submit" size="lg" block loading={busy}>
          {t('order.lookup.submit')}
        </Button>
      </form>
    </div>
  );
}
