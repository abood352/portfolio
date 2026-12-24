import { toast } from '@pf/core/react/toast';
import { useI18n } from '@pf/core/react/i18n';
import { Link, navigate, useLocation } from '@pf/core/react/router';
import { useTheme } from '@pf/core/react/theme';
import { useEffect, useState } from 'react';
import { compare, useCompare } from '../state/compare';
import { useUser } from '../state/session';
import { propsLabel } from './format';
import { Icon } from './Icon';
import s from './shell.module.css';

export function Brand() {
  const { t } = useI18n();
  return (
    <Link to="/" className={s.brand} aria-label={`${t('app.name')}، ${t('nav.home')}`}>
      <svg viewBox="0 0 32 32" width="28" height="28" aria-hidden="true">
        <rect x="4" y="4" width="24" height="24" fill="none" stroke="var(--text)" strokeWidth="1.5" />
        <rect x="24" y="4" width="4" height="24" fill="var(--accent)" />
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
  const { theme, toggle } = useTheme('dar-theme', { light: '#f7f4ec', dark: '#171916' });
  const user = useUser();
  const { path, query } = useLocation();
  const [scrolled, setScrolled] = useState(false);
  useEffect(() => {
    const on = () => setScrolled(window.scrollY > 4);
    on();
    window.addEventListener('scroll', on, { passive: true });
    return () => window.removeEventListener('scroll', on);
  }, []);
  const agent = user?.role === 'agent';
  // "/" jumps to search, "N" opens a new listing for agents; never while typing or in a dialog
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const el = e.target as HTMLElement;
      if (e.ctrlKey || e.metaKey || e.altKey || el.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(el.tagName) || document.querySelector('dialog[open]')) return;
      if (e.key === '/') {
        e.preventDefault();
        const target = Array.from(document.querySelectorAll<HTMLElement>('[data-hotkey-search], .filter-side input')).find((n) => n.offsetParent !== null);
        if (target) target.focus();
        else navigate('/search?purpose=sale');
      } else if (agent && e.code === 'KeyN') {
        e.preventDefault();
        navigate('/agent/new');
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [agent]);
  const purpose = path === '/search' ? query.get('purpose') : null;
  return (
    <header className={`${s.header} ${scrolled ? s.scrolled : ''}`}>
      <div className={s.row}>
        <Brand />
        <nav className={s.nav} aria-label={t('nav.home')}>
          <Link to="/search?purpose=sale" aria-current={purpose === 'sale' ? 'page' : undefined}>
            {t('nav.buy')}
          </Link>
          <Link to="/search?purpose=rent" aria-current={purpose === 'rent' ? 'page' : undefined}>
            {t('nav.rent')}
          </Link>
          <Link to="/saved" aria-current={path === '/saved' ? 'page' : undefined}>
            {t('nav.saved')}
          </Link>
          <Link to="/viewings" aria-current={path === '/viewings' ? 'page' : undefined}>
            {t('nav.viewings')}
          </Link>
          {user?.role === 'agent' && (
            <Link to="/agent" className={s.agent}>
              <Icon name="key" size={16} /> {t('nav.agent')}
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
            <Link to="/account" className={s.user} aria-label={t('nav.account')}>
              <span>{user.name.slice(0, 1)}</span>
              <b>{user.name.split(' ')[0]}</b>
            </Link>
          ) : (
            <Link to="/login" className={s.login}>
              {t('nav.login')}
            </Link>
          )}
        </div>
      </div>
      <nav className={s.mobileNav} aria-label={t('nav.home')}>
        <Link to="/search?purpose=sale" aria-current={purpose === 'sale' ? 'page' : undefined}>
          <Icon name="home" size={18} /> {t('nav.buy')}
        </Link>
        <Link to="/search?purpose=rent" aria-current={purpose === 'rent' ? 'page' : undefined}>
          <Icon name="key" size={18} /> {t('nav.rent')}
        </Link>
        <Link to="/saved" aria-current={path === '/saved' ? 'page' : undefined}>
          <Icon name="heart" size={18} /> {t('nav.saved')}
        </Link>
        <Link to={user?.role === 'agent' ? '/agent' : '/viewings'} aria-current={path === '/viewings' || path.startsWith('/agent') ? 'page' : undefined}>
          <Icon name="calendar" size={18} /> {user?.role === 'agent' ? t('ag.leads') : t('nav.viewings')}
        </Link>
      </nav>
    </header>
  );
}

/** Floating tray for the comparison (up to three). */
export function CompareTray() {
  const { t, lang } = useI18n();
  const { ids } = useCompare();
  const { path } = useLocation();
  if (!ids.length || path === '/compare' || path.startsWith('/agent')) return null;
  return (
    <div className={s.tray} role="region" aria-label={t('cmp.title')}>
      <span className={s.trayDots} aria-hidden="true">
        {[0, 1, 2].map((i) => (
          <i key={i} data-on={i < ids.length || undefined} />
        ))}
      </span>
      <b>{`${t('card.compare')}: ${propsLabel(ids.length, lang)}`}</b>
      <button className={s.trayGo} onClick={() => navigate('/compare')} disabled={ids.length < 2}>
        <Icon name="columns" size={16} /> {t('cmp.open')}
      </button>
      <button className={s.trayClear} onClick={() => {
        const undo = compare.clear();
        toast(t('cmp.cleared'), { tone: 'info', action: { label: t('common.undo'), run: undo } });
      }} aria-label={t('cmp.clear')}>
        <Icon name="x" size={16} />
      </button>
    </div>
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
