import { useI18n } from '@pf/core/react/i18n';
import { Link, useLocation } from '@pf/core/react/router';
import { useTheme } from '@pf/core/react/theme';
import { useEffect, useState } from 'react';
import { useUser } from '../state/session';
import { Icon, type IconName } from './Icon';
import s from './shell.module.css';

/** The mark: a reed-pen nib drawing a line of ink on an indigo tile. */
export function MidadMark({ size = 36 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 40 40" aria-hidden="true">
      <rect width="40" height="40" rx="12" fill="var(--accent)" />
      <path d="M26.500 8.500 31.500 13.500 17 28l-6.500 1.500L12 23z" fill="var(--amber)" />
      <path d="M26.500 8.500 31.500 13.500 29.500 15.500 24.500 10.500z" fill="var(--on-accent)" opacity="0.85" />
      <path d="M9 32.500c4-2 7 1.500 11 0s6-1 11 0" fill="none" stroke="var(--on-accent)" strokeWidth="2" strokeLinecap="round" />
    </svg>
  );
}

export function Brand() {
  const { t } = useI18n();
  return (
    <Link to="/" className={s.brand}>
      <MidadMark size={38} />
      <span>
        <b>{t('app.name')}</b>
        <small>{t('app.tagline')}</small>
      </span>
    </Link>
  );
}

const inEditor = (path: string) => /^\/docs\/[^/]+$/.test(path);
const inChat = (path: string) => path === '/chat' || path.startsWith('/chat/');
/** Routes with their own bottom bar (the composer, the editor toolbar) hide the tab bar. */
export const hidesTabBar = (path: string) => inChat(path) || inEditor(path);
export const hidesFooter = (path: string) => inChat(path) || inEditor(path);

export function Header() {
  const { t, lang, setLang } = useI18n();
  const { theme, toggle } = useTheme('midad-theme', { light: '#f7f1e6', dark: '#0f1226' });
  const user = useUser();
  const { path } = useLocation();
  const [scrolled, setScrolled] = useState(false);
  useEffect(() => {
    const on = () => setScrolled(window.scrollY > 4);
    on();
    window.addEventListener('scroll', on, { passive: true });
    return () => window.removeEventListener('scroll', on);
  }, []);
  const cur = (on: boolean) => (on ? 'page' : undefined);
  const links: [string, string, boolean][] = [
    ['/chat', t('nav.chat'), inChat(path)],
    ['/templates', t('nav.templates'), path.startsWith('/templates')],
    ['/docs', t('nav.docs'), path.startsWith('/docs')],
    ['/history', t('nav.history'), path === '/history'],
    ['/usage', t('nav.usage'), path === '/usage'],
  ];
  return (
    <header className={`${s.header} ${scrolled ? s.scrolled : ''}`}>
      <div className={s.row}>
        <Brand />
        <nav className={s.nav} aria-label={t('nav.main')}>
          {links.map(([to, label, on]) => (
            <Link key={to} to={to} aria-current={cur(on)}>
              {label}
            </Link>
          ))}
        </nav>
        <div className={s.actions}>
          <button className={s.iconBtn} onClick={() => setLang(lang === 'ar' ? 'en' : 'ar')} aria-label={`${lang === 'ar' ? 'EN' : 'ع'} — ${t('nav.langLabel')}`} title={t('nav.langLabel')}>
            <b className={s.lang}>{lang === 'ar' ? 'EN' : 'ع'}</b>
          </button>
          <button className={s.iconBtn} onClick={toggle} aria-label={theme === 'dark' ? t('nav.theme.light') : t('nav.theme.dark')}>
            <Icon name={theme === 'dark' ? 'sun' : 'moon'} />
          </button>
          {user ? (
            <Link to="/settings" className={s.user}>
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
  const tabs: [string, IconName, string, boolean][] = [
    ['/', 'home', t('nav.home'), path === '/'],
    ['/chat', 'chat', t('nav.chat'), inChat(path)],
    ['/templates', 'file', t('nav.templates'), path.startsWith('/templates')],
    ['/docs', 'pen', t('nav.docs'), path.startsWith('/docs')],
    [user ? '/settings' : '/login', 'user', user ? t('nav.account') : t('nav.login'), path === '/settings' || path === '/login' || path === '/history' || path === '/usage'],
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
