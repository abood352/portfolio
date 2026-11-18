import { USE_MOCK } from '@pf/core/env';
import { useI18n } from '@pf/core/react/i18n';
import { invalidate, useQuery } from '@pf/core/react/query';
import { Link, navigate, usePageMeta } from '@pf/core/react/router';
import { toast } from '@pf/core/react/toast';
import { useState } from 'react';
import { api } from '../api/services';
import { Icon, type IconName } from '../components/Icon';
import { Badge, Button, Skeleton } from '../components/ui';
import { dateTime } from '../lib/fmt';
import { checkout } from '../state/checkout';
import { useRequireUser } from '../state/guard';
import { session } from '../state/session';
import p from './pages.module.css';

export default function Account() {
  const { t, l, lang } = useI18n();
  const user = useRequireUser('/account');
  const fan = user?.role === 'fan';
  const orders = useQuery(fan ? `orders:${user.id}` : null, () => api.orders.list(), { staleMs: 15_000 });
  const [busy, setBusy] = useState<string | null>(null);
  usePageMeta(t('account.title'), t('app.name'));
  if (!user) return null;

  const links: [string, IconName, string][] = fan
    ? [
        ['/tickets', 'receipt', t('nav.tickets')],
        ['/events', 'search', t('nav.events')],
      ]
    : [
        ['/organizer', 'chart', t('nav.organizer')],
        ['/organizer/scanner', 'qr', t('nav.scanner')],
      ];

  // switching between the two demo accounts is one tap: the demo is about both sides of the product
  const switchTo = async (who: 'fan' | 'organizer') => {
    setBusy(who);
    try {
      const { demoAccounts } = await import('../mock/seed');
      await session.logout();
      const r = await session.requestOtp(demoAccounts[who].phone);
      const u = await session.verify(r.requestId, r.devCode!);
      invalidate('');
      checkout.clear();
      toast(t('auth.welcome', { name: u.name.split(' ')[0] }));
      navigate(u.role === 'organizer' ? '/organizer' : '/', { replace: true });
    } finally {
      setBusy(null);
    }
  };

  return (
    <div className={p.mid}>
      <div className={p.row} style={{ gap: 16 }}>
        <span className={p.avatar} aria-hidden="true">
          {user.name.slice(0, 1)}
        </span>
        <div className={p.head}>
          <h1>{user.name}</h1>
          <p className="ltr" style={{ textAlign: 'start' }}>
            {user.phone}
          </p>
          <div className={p.row}>
            <Badge tone={fan ? 'neutral' : 'accent'}>{fan ? t('account.role.fan') : t('account.role.organizer')}</Badge>
            {user.organizerName && <span className={p.muted}>{l(user.organizerName)}</span>}
          </div>
        </div>
      </div>

      <ul className={p.links}>
        {links.map(([to, icon, label]) => (
          <li key={to}>
            <Link to={to}>
              <Icon name={icon} size={20} />
              <span>{label}</span>
              <Icon name="chevron-end" size={18} />
            </Link>
          </li>
        ))}
      </ul>

      {fan && (
        <section className={p.card} aria-labelledby="acc-orders">
          <h2 id="acc-orders">{t('account.orders')}</h2>
          {orders.status === 'loading' ? (
            <Skeleton h={64} r={14} />
          ) : orders.data && orders.data.length > 0 ? (
            <ul className={p.list}>
              {orders.data.slice(0, 6).map((o) => (
                <li key={o.id}>
                  <Link to={`/orders/${o.id}`} className={p.orderRow}>
                    <div>
                      <b>{l(o.event.title)}</b>
                      <small>
                        <span className="ltr num">{o.code}</span> · {dateTime(o.event.startsAt, lang)}
                      </small>
                    </div>
                    <Badge tone={o.status === 'refunded' ? 'warn' : 'green'}>{t(`order.status.${o.status}`)}</Badge>
                  </Link>
                </li>
              ))}
            </ul>
          ) : (
            <p className={p.muted}>{t('account.orders.none')}</p>
          )}
        </section>
      )}

      {USE_MOCK && (
        <section className={p.card} aria-labelledby="acc-switch">
          <h2 id="acc-switch">{t('account.switch')}</h2>
          <p className={p.muted}>{t('account.switch.body')}</p>
          <div className={p.row}>
            <Button variant={fan ? 'ghost' : 'outline'} size="sm" disabled={fan} loading={busy === 'fan'} onClick={() => switchTo('fan')}>
              <Icon name="user" size={16} /> {t('auth.demo.fan')}
            </Button>
            <Button variant={fan ? 'outline' : 'ghost'} size="sm" disabled={!fan} loading={busy === 'organizer'} onClick={() => switchTo('organizer')}>
              <Icon name="chart" size={16} /> {t('auth.demo.organizer')}
            </Button>
          </div>
        </section>
      )}

      <div>
        <Button
          variant="outline"
          loading={busy === 'out'}
          onClick={async () => {
            setBusy('out');
            await session.logout();
            invalidate('');
            checkout.clear();
            toast(t('account.signedOut'));
            navigate('/', { replace: true });
          }}
        >
          <Icon name="logout" size={18} /> {t('auth.logout')}
        </Button>
      </div>
    </div>
  );
}
