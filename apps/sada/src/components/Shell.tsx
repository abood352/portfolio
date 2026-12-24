import { useI18n } from '@pf/core/react/i18n';
import { Link, useLocation } from '@pf/core/react/router';
import { useTheme } from '@pf/core/react/theme';
import { useEffect, useState } from 'react';
import { useUser } from '../state/session';
import { Icon, type IconName } from './Icon';
import s from './shell.module.css';

/** The mark: a ticket stub whose notch lets three sound-wave arcs out (an echo, صدى). */
export function SadaMark({ size = 36 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 40 40" aria-hidden="true" className={s.mark}>
      <rect width="40" height="40" fill="var(--accent)" />
      <path d="M9 14a2 2 0 0 1 2-2h18a2 2 0 0 1 2 2v3.200a2.800 2.800 0 0 0 0 5.600V26a2 2 0 0 1-2 2H11a2 2 0 0 1-2-2v-3.200a2.800 2.800 0 0 0 0-5.600z" fill="var(--on-accent)" opacity="0.16" />
      <g fill="none" stroke="var(--on-accent)" strokeWidth="2.400" strokeLinecap="round">
        <path d="M17 15.500a6.500 6.500 0 0 1 0 9" />
        <path d="M21.500 12.500a11 11 0 0 1 0 15" />
        <path d="M26 9.500a15.500 15.500 0 0 1 0 21" />
      </g>
      <circle cx="12.600" cy="20" r="2.400" fill="var(--gold)" />
    </svg>
  );
}

export function Brand() {
  const { t } = useI18n();
  return (
    <Link to="/" className={s.brand}>
      <SadaMark size={38} />
      <span>
        <b>{t('app.name')}</b>
        <small>{t('app.tagline')}</small>
      </span>
    </Link>
  );
}

const inEvent = (path: string) => /^\/events\/[^/]+(\/(seats|queue))?$/.test(path);
/** Routes with their own bottom action bar hide the tab bar. */
export const hidesTabBar = (path: string) => inEvent(path) || path.startsWith('/checkout/') || /^\/tickets\/[^/]+$/.test(path);
export const hidesFooter = (path: string) => /^\/events\/[^/]+\/(seats|queue)$/.test(path) || path.startsWith('/checkout/') || /^\/tickets\/[^/]+$/.test(path) || path.startsWith('/organizer');

export function Header() {
  const { t, lang, setLang } = useI18n();
  const { theme, toggle } = useTheme('sada-theme', { light: '#ffffff', dark: '#141414' });
  const user = useUser();
  const { path } = useLocation();
  const [scrolled, setScrolled] = useState(false);
  useEffect(() => {
    const on = () => setScrolled(window.scrollY > 4);
    on();
    window.addEventListener('scroll', on, { passive: true });
    return () => window.removeEventListener('scroll', on);
  }, []);
  const organizer = user?.role === 'organizer';
  const cur = (on: boolean) => (on ? 'page' : undefined);
  return (
    <header className={`${s.header} ${scrolled ? s.scrolled : ''}`}>
      <div className={s.row}>
        <Brand />
        <nav className={s.nav} aria-label={t('nav.main')}>
          {!organizer && (
            <Link to="/events" aria-current={cur(path.startsWith('/events'))}>
              {t('nav.events')}
            </Link>
          )}
          {user && !organizer && (
            <Link to="/tickets" aria-current={cur(path.startsWith('/tickets') || path.startsWith('/orders'))}>
              {t('nav.tickets')}
            </Link>
          )}
          {organizer && (
            <Link to="/organizer" className={s.orgLink} aria-current={cur(path.startsWith('/organizer'))}>
              <Icon name="chart" size={16} /> {t('nav.organizer')}
            </Link>
          )}
        </nav>
        <div className={s.actions}>
          <button className={s.iconBtn} onClick={() => setLang(lang === 'ar' ? 'en' : 'ar')} aria-label={`${lang === 'ar' ? 'EN' : 'ع'}: ${t('nav.langLabel')}`} title={t('nav.langLabel')}>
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

export function TabBar() {
  const { t } = useI18n();
  const { path } = useLocation();
  const user = useUser();
  if (hidesTabBar(path)) return null;
  const organizer = user?.role === 'organizer';
  const tabs: [string, IconName, string, boolean][] = organizer
    ? [
        ['/organizer', 'chart', t('nav.organizer'), path === '/organizer' || path.startsWith('/organizer/event')],
        ['/organizer/scanner', 'qr', t('nav.scanner'), path === '/organizer/scanner'],
        ['/account', 'user', t('nav.account'), path === '/account'],
      ]
    : [
        ['/', 'home', t('nav.home'), path === '/'],
        ['/events', 'search', t('nav.events'), path === '/events'],
        ['/tickets', 'receipt', t('nav.tickets'), path.startsWith('/tickets') || path.startsWith('/orders')],
        [user ? '/account' : '/login', 'user', user ? t('nav.account') : t('nav.login'), path === '/account' || path === '/login'],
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
        <Link to="/login?as=organizer">{t('org.call.cta')}</Link>
        <a href="/">{t('footer.portfolio')} ↗</a>
      </div>
    </footer>
  );
}
