import { useI18n } from '@pf/core/react/i18n';
import { invalidate, useQuery } from '@pf/core/react/query';
import { Link, navigate, usePageMeta } from '@pf/core/react/router';
import { useTheme } from '@pf/core/react/theme';
import { toast } from '@pf/core/react/toast';
import { useEffect, useState } from 'react';
import { api } from '../api/services';
import { Icon } from '../components/Icon';
import { RestaurantCard } from '../components/RestaurantCard';
import { LocationSheet } from '../components/Shell';
import { Button, EmptyState, Skeleton } from '../components/ui';
import { session, useUser } from '../state/session';
import { toWhere, useWhere, where } from '../state/where';
import p from './pages.module.css';

export default function Account() {
  const { t, lang, setLang } = useI18n();
  const user = useUser();
  const w = useWhere();
  const { theme, toggle } = useTheme('sufra-theme', { light: '#fff8ee', dark: '#17110d' });
  const [loc, setLoc] = useState(false);
  const addresses = useQuery(user ? 'addresses' : null, api.me.addresses);
  const favs = useQuery(user ? `favorites:${JSON.stringify(toWhere(w))}` : null, () => api.me.favorites(toWhere(w)));
  usePageMeta(t('account.title'), t('app.name'));
  useEffect(() => {
    if (!user) navigate('/login?next=%2Faccount', { replace: true });
  }, [user]);
  if (!user) return null;

  return (
    <div className={`container ${p.account}`}>
      <header className={p.accountHead}>
        <span className={p.bigAvatar}>{user.name.slice(0, 1)}</span>
        <div>
          <h1>{user.name}</h1>
          <p className={`${p.muted} num`} dir="ltr">
            {user.phone}
          </p>
        </div>
      </header>

      <div className={p.settings}>
        <button onClick={() => setLang(lang === 'ar' ? 'en' : 'ar')}>
          <Icon name="globe" size={20} /> <span>{lang === 'ar' ? 'English' : 'العربية'}</span>
        </button>
        <button onClick={toggle}>
          <Icon name={theme === 'dark' ? 'sun' : 'moon'} size={20} /> <span>{theme === 'dark' ? t('nav.theme.light') : t('nav.theme.dark')}</span>
        </button>
        {user.role === 'partner' && (
          <Link to="/partner">
            <Icon name="chef" size={20} /> <span>{t('nav.partner')}</span>
          </Link>
        )}
        <button
          onClick={async () => {
            await session.logout();
            where.reset();
            invalidate('');
            toast(t('auth.loggedOut'), { tone: 'info' });
            navigate('/');
          }}
        >
          <Icon name="logout" size={20} /> <span>{t('auth.logout')}</span>
        </button>
      </div>

      <section className={p.section}>
        <header className={p.listHead}>
          <h2>{t('account.addresses')}</h2>
          <Button size="sm" variant="outline" onClick={() => setLoc(true)}>
            <Icon name="plus" size={16} /> {t('account.addAddress')}
          </Button>
        </header>
        {!addresses.data ? (
          <Skeleton h={80} r={18} />
        ) : (
          <ul className={p.addrList}>
            {addresses.data.map((a) => (
              <li key={a.id} data-on={w.addressId === a.id || undefined}>
                <button onClick={() => where.useAddress(a)} className={p.addrPick}>
                  <Icon name="pin" size={20} />
                  <span>
                    <b>{a.label}</b>
                    <small>
                      {a.district} · {a.street} {a.details && `· ${a.details}`}
                    </small>
                  </span>
                </button>
                <button
                  className={p.iconBtn}
                  aria-label={t('common.delete')}
                  onClick={async () => {
                    await api.me.removeAddress(a.id).catch(() => null);
                    if (w.addressId === a.id) where.reset();
                    invalidate('addresses');
                    toast(t('account.removed'), { tone: 'info' });
                  }}
                >
                  <Icon name="trash" size={18} />
                </button>
              </li>
            ))}
          </ul>
        )}
      </section>

      <section className={p.section}>
        <h2>{t('account.favorites')}</h2>
        {!favs.data ? (
          <Skeleton h={160} r={22} />
        ) : favs.data.length === 0 ? (
          <EmptyState title={t('account.favorites')} body={t('account.noFavorites')} />
        ) : (
          <div className={p.grid}>
            {favs.data.map((r, i) => (
              <RestaurantCard key={r.id} r={r} index={i} />
            ))}
          </div>
        )}
      </section>
      <LocationSheet open={loc} onClose={() => setLoc(false)} />
    </div>
  );
}
