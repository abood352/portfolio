import { amount } from '@pf/core/format';
import { useI18n } from '@pf/core/react/i18n';
import { useQuery } from '@pf/core/react/query';
import { Link, navigate, useLocation } from '@pf/core/react/router';
import { useTheme } from '@pf/core/react/theme';
import { useEffect, useId, useRef, useState } from 'react';
import { api } from '../api/services';
import { cart, cartCount, useCart } from '../state/cart';
import { useUser } from '../state/session';
import { useWishlist } from '../state/wishlist';
import { Icon } from './Icon';
import { ProductArt } from './ProductArt';
import s from './layout.module.css';

export function Logo() {
  const { t } = useI18n();
  return (
    <Link to="/" className={s.logo} aria-label={t('app.name') + ' — ' + t('nav.home')}>
      <svg viewBox="0 0 40 40" width="34" height="34" aria-hidden="true">
        <rect width="40" height="40" rx="11" fill="var(--accent)" />
        <path d="M9 25h22M12 25V15a8 8 0 0 1 16 0v10" fill="none" stroke="var(--on-accent)" strokeWidth="3.2" strokeLinecap="round" />
        <path d="M9 31h22" stroke="var(--on-accent)" strokeWidth="3.2" strokeLinecap="round" />
      </svg>
      <span>
        <b>{t('app.name')}</b>
        <small>{t('app.tagline')}</small>
      </span>
    </Link>
  );
}

function Search({ onDone }: { onDone?: () => void }) {
  const { t, l, lang } = useI18n();
  const { path, query } = useLocation();
  const [q, setQ] = useState(path === '/shop' ? (query.get('q') ?? '') : '');
  const [debounced, setDebounced] = useState('');
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(-1);
  const listId = useId();
  useEffect(() => {
    const timer = setTimeout(() => setDebounced(q.trim()), 220);
    return () => clearTimeout(timer);
  }, [q]);
  const sugg = useQuery(debounced.length >= 2 ? `suggest:${debounced}` : null, () => api.catalog.suggest(debounced), { staleMs: 60_000 });
  const items = sugg.data ?? [];

  const submit = (value = q) => {
    setOpen(false);
    onDone?.();
    navigate(`/shop${value.trim() ? `?q=${encodeURIComponent(value.trim())}` : ''}`);
  };

  return (
    <form
      className={s.search}
      role="search"
      onSubmit={(e) => {
        e.preventDefault();
        if (active >= 0 && items[active]) {
          setOpen(false);
          onDone?.();
          navigate(`/p/${items[active].slug}`);
        } else submit();
      }}
    >
      <Icon name="search" size={18} />
      <input
        type="search"
        value={q}
        placeholder={t('nav.search')}
        aria-label={t('nav.searchLabel')}
        role="combobox"
        aria-expanded={open && items.length > 0}
        aria-controls={listId}
        aria-activedescendant={active >= 0 ? `${listId}-${active}` : undefined}
        autoComplete="off"
        onChange={(e) => {
          setQ(e.target.value);
          setOpen(true);
          setActive(-1);
        }}
        onFocus={() => setOpen(true)}
        onBlur={() => setTimeout(() => setOpen(false), 150)}
        onKeyDown={(e) => {
          if (e.key === 'ArrowDown') {
            e.preventDefault();
            setActive((a) => Math.min(items.length - 1, a + 1));
          } else if (e.key === 'ArrowUp') {
            e.preventDefault();
            setActive((a) => Math.max(-1, a - 1));
          } else if (e.key === 'Escape') setOpen(false);
        }}
      />
      {open && items.length > 0 && (
        <ul className={s.suggest} id={listId} role="listbox">
          {items.map((it, i) => (
            <li key={it.slug} id={`${listId}-${i}`} role="option" aria-selected={i === active}>
              <Link to={`/p/${it.slug}`} onClick={() => onDone?.()}>
                <span className={s.suggestArt}>
                  <ProductArt kind={it.art} color={it.hex} />
                </span>
                <span>{l(it.name)}</span>
                <span className={`${s.suggestPrice} num`}>
                  {amount(it.price, lang)} {t('common.sar')}
                </span>
              </Link>
            </li>
          ))}
        </ul>
      )}
    </form>
  );
}

export function Header() {
  const { t, lang, setLang } = useI18n();
  const { theme, toggle } = useTheme('raff-theme', { light: '#f3ede2', dark: '#1a1613' });
  const c = useCart();
  const user = useUser();
  const liked = useWishlist();
  const count = cartCount(c);
  const [menu, setMenu] = useState(false);
  const [scrolled, setScrolled] = useState(false);
  const { path } = useLocation();
  const countRef = useRef<HTMLSpanElement>(null);

  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 8);
    onScroll();
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => window.removeEventListener('scroll', onScroll);
  }, []);
  useEffect(() => setMenu(false), [path]);
  useEffect(() => {
    if (!c.bump) return;
    countRef.current?.animate([{ transform: 'scale(1)' }, { transform: 'scale(1.5)' }, { transform: 'scale(1)' }], { duration: 420, delay: 600, easing: 'cubic-bezier(.34,1.45,.64,1)' });
  }, [c.bump]);

  const nav = [
    { to: '/', label: t('nav.home'), match: path === '/' },
    { to: '/shop', label: t('nav.shop'), match: path === '/shop' || path.startsWith('/p/') },
    { to: '/track', label: t('footer.track'), match: path === '/track' },
  ];

  return (
    <header className={`${s.header} ${scrolled ? s.headerScrolled : ''}`}>
      <div className={`container ${s.headerRow}`}>
        <button className={`${s.iconBtn} ${s.menuBtn}`} onClick={() => setMenu(true)} aria-label={t('nav.menu')} aria-expanded={menu}>
          <Icon name="menu" />
        </button>
        <Logo />
        <nav className={s.nav} aria-label={t('nav.menu')}>
          {nav.map((n) => (
            <Link key={n.to} to={n.to} aria-current={n.match ? 'page' : undefined}>
              {n.label}
            </Link>
          ))}
          {user?.role === 'admin' && (
            <Link to="/admin" className={s.adminLink}>
              <Icon name="chart" size={16} /> {t('nav.admin')}
            </Link>
          )}
        </nav>
        <div className={s.searchSlot}>
          <Search />
        </div>
        <div className={s.actions}>
          <button className={`${s.iconBtn} ${s.hideSm}`} onClick={() => setLang(lang === 'ar' ? 'en' : 'ar')} aria-label={t('nav.langLabel')} title={t('nav.langLabel')}>
            <span className={s.langTag} lang={lang === 'ar' ? 'en' : 'ar'}>
              {lang === 'ar' ? 'EN' : 'ع'}
            </span>
          </button>
          <button className={`${s.iconBtn} ${s.hideSm}`} onClick={toggle} aria-label={theme === 'dark' ? t('nav.theme.light') : t('nav.theme.dark')} title={theme === 'dark' ? t('nav.theme.light') : t('nav.theme.dark')}>
            <Icon name={theme === 'dark' ? 'sun' : 'moon'} />
          </button>
          <Link to="/account/wishlist" className={`${s.iconBtn} ${s.hideSm}`} aria-label={t('nav.wishlist')}>
            <Icon name="heart" />
            {liked.size > 0 && <span className={s.dot} aria-hidden="true" />}
          </Link>
          <Link to={user ? '/account' : '/login'} className={s.iconBtn} aria-label={user ? t('nav.account') : t('nav.login')}>
            {user ? <span className={s.avatar}>{user.name.slice(0, 1)}</span> : <Icon name="user" />}
          </Link>
          <button id="cart-button" className={`${s.iconBtn} ${s.cartBtn}`} onClick={() => cart.open()} aria-label={`${t('nav.cart')} (${count})`}>
            <Icon name="bag" />
            <span ref={countRef} className={`${s.count} num`} data-empty={count === 0 || undefined} aria-hidden="true">
              {count}
            </span>
          </button>
        </div>
      </div>
      <div className={`container ${s.searchMobile}`}>
        <Search />
      </div>

      {menu && (
        <div className={s.sheet} role="dialog" aria-modal="true" aria-label={t('nav.menu')}>
          <button className={s.sheetBackdrop} onClick={() => setMenu(false)} aria-label={t('common.close')} />
          <div className={s.sheetPanel}>
            <div className={s.sheetHead}>
              <Logo />
              <button className={s.iconBtn} onClick={() => setMenu(false)} aria-label={t('common.close')} autoFocus>
                <Icon name="x" />
              </button>
            </div>
            <nav className={s.sheetNav}>
              {nav.map((n) => (
                <Link key={n.to} to={n.to} aria-current={n.match ? 'page' : undefined}>
                  {n.label}
                  <Icon name="chevron-end" size={18} />
                </Link>
              ))}
              <Link to="/account/wishlist">
                {t('nav.wishlist')} <Icon name="chevron-end" size={18} />
              </Link>
              {user?.role === 'admin' && (
                <Link to="/admin">
                  {t('nav.admin')} <Icon name="chevron-end" size={18} />
                </Link>
              )}
            </nav>
            <div className={s.sheetToggles}>
              <button onClick={() => setLang(lang === 'ar' ? 'en' : 'ar')}>
                <Icon name="globe" size={18} /> {t('nav.lang')}
              </button>
              <button onClick={toggle}>
                <Icon name={theme === 'dark' ? 'sun' : 'moon'} size={18} /> {theme === 'dark' ? t('nav.theme.light') : t('nav.theme.dark')}
              </button>
            </div>
          </div>
        </div>
      )}
    </header>
  );
}
