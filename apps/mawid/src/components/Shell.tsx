import { useI18n } from '@pf/core/react/i18n';
import { Link, useLocation } from '@pf/core/react/router';
import { useTheme } from '@pf/core/react/theme';
import { useUser } from '../state/session';
import { Icon, type IconName } from './Icon';
import s from './shell.module.css';

export function Brand() {
  const { t } = useI18n();
  return (
    <Link to="/" className={s.brand}>
      <svg viewBox="0 0 40 40" width="38" height="38" aria-hidden="true">
        <rect width="40" height="40" rx="4" fill="var(--accent)" />
        <path d="M11 11h18v18H11zM11 17h18M17 17v12" fill="none" stroke="var(--on-accent)" strokeWidth="2.4" />
      </svg>
      <span>
        <b>{t('app.name')}</b>
        <small>{t('app.tagline')}</small>
      </span>
    </Link>
  );
}

export function Header() {
  const { t, lang, setLang } = useI18n();
  const { theme, toggle } = useTheme('mawid-theme', { light: '#ffffff', dark: '#15181b' });
  const user = useUser();
  const { path } = useLocation();
  const reception = user?.role === 'reception';
  return (
    <header className={s.header}>
      <div className={s.row}>
        <Brand />
        <nav className={s.nav} aria-label={t('nav.main')}>
          <Link to="/doctors" aria-current={path === '/doctors' || path.startsWith('/doctor/') || path === '/book' ? 'page' : undefined}>
            {t('nav.doctors')}
          </Link>
          {!reception && (
            <Link to="/appointments" aria-current={path.startsWith('/appointments') ? 'page' : undefined}>
              {t('nav.appointments')}
            </Link>
          )}
          {!reception && (
            <Link to="/family" aria-current={path === '/family' ? 'page' : undefined}>
              {t('nav.family')}
            </Link>
          )}
          {reception && (
            <Link to="/clinic" aria-current={path.startsWith('/clinic') ? 'page' : undefined}>
              <Icon name="columns" size={16} /> {t('nav.reception')}
            </Link>
          )}
        </nav>
        <div className={s.actions}>
          <button className={s.iconBtn} onClick={() => setLang(lang === 'ar' ? 'en' : 'ar')} aria-label={t('nav.langLabel')} title={t('nav.langLabel')}>
            <b className={s.lang}>{lang === 'ar' ? 'EN' : 'ع'}</b>
          </button>
          <button className={s.iconBtn} onClick={toggle} aria-label={theme === 'dark' ? t('nav.theme.light') : t('nav.theme.dark')}>
            <Icon name={theme === 'dark' ? 'sun' : 'moon'} />
          </button>
          {user ? (
            <Link to="/account" className={s.user}>
              <span aria-hidden="true">{user.name.slice(0, 1)}</span>
              <b>{user.name.split(' ')[0]}</b>
            </Link>
          ) : (
            <Link to="/login" className={s.login}>
              {t('nav.login')}
            </Link>
          )}
        </div>
      </div>
    </header>
  );
}

/** Thumb-reach navigation on phones; hidden on pages that carry their own bottom action bar. */
export function TabBar() {
  const { t } = useI18n();
  const { path } = useLocation();
  const user = useUser();
  const reception = user?.role === 'reception';
  if (path.startsWith('/doctor/') || path === '/book') return null;
  const tabs: [string, IconName, string, boolean][] = [
    ['/', 'home', t('nav.home'), path === '/'],
    ['/doctors', 'search', t('nav.doctors'), path === '/doctors'],
    reception ? ['/clinic', 'columns', t('nav.reception'), path.startsWith('/clinic')] : ['/appointments', 'calendar', t('nav.appointments'), path.startsWith('/appointments')],
    [user ? '/account' : '/login', 'user', user ? t('nav.account') : t('nav.login'), path === '/account' || path === '/login' || path === '/family'],
  ];
  return (
    <nav className={s.tabbar} aria-label={t('nav.main')}>
      {tabs.map(([to, icon, label, on]) => (
        <Link key={to} to={to} aria-current={on ? 'page' : undefined}>
          <Icon name={icon} size={22} />
          <span>{label}</span>
        </Link>
      ))}
    </nav>
  );
}

export function Footer() {
  const { t } = useI18n();
  return (
    <footer className={s.footer}>
      <div className={`container ${s.footerRow}`}>
        <Brand />
        <p>{t('footer.about')}</p>
        <a href="/">{t('footer.portfolio')} ↗</a>
      </div>
    </footer>
  );
}
