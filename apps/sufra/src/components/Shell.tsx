import { amount } from '@pf/core/format';
import { useI18n } from '@pf/core/react/i18n';
import { invalidate, useQuery } from '@pf/core/react/query';
import { Link, navigate, useLocation } from '@pf/core/react/router';
import { useTheme } from '@pf/core/react/theme';
import { toast } from '@pf/core/react/toast';
import { useEffect, useRef, useState } from 'react';
import { api } from '../api/services';
import { districts } from '../api/geo';
import type { Point } from '../api/types';
import { cartCount, useCart } from '../state/cart';
import { useQuote } from '../state/quote';
import { useUser } from '../state/session';
import { useWhere, where } from '../state/where';
import { Icon, type IconName } from './Icon';
import { districtAt, MapView } from './MapView';
import { Button, Dialog, Field } from './ui';
import s from './shell.module.css';

export function Brand() {
  const { t } = useI18n();
  return (
    <Link to="/" className={s.brand} aria-label={t('app.name') + ' — ' + t('nav.home')}>
      <svg viewBox="0 0 40 40" width="38" height="38" aria-hidden="true">
        <rect width="40" height="40" rx="13" fill="var(--accent)" />
        <path d="M8 22h24a12 12 0 0 1-24 0z" fill="var(--on-accent)" />
        <path d="M14 17c0-3 3-3 3-6M20 17c0-3 3-3 3-6M26 17c0-3 3-3 3-6" stroke="var(--on-accent)" strokeWidth="2.4" fill="none" strokeLinecap="round" />
      </svg>
      <b>{t('app.name')}</b>
    </Link>
  );
}

function LocationPill() {
  const { t, l } = useI18n();
  const w = useWhere();
  const [open, setOpen] = useState(false);
  return (
    <>
      <button className={s.loc} onClick={() => setOpen(true)} aria-haspopup="dialog">
        <Icon name="pin" size={18} />
        <span>
          <small>{t('nav.deliverTo')}</small>
          <b>{w.label || l(districts.find((d) => d.name.ar === w.district)?.name ?? { ar: w.district, en: w.district })}</b>
        </span>
        <Icon name="chevron-down" size={16} />
      </button>
      <LocationSheet open={open} onClose={() => setOpen(false)} />
    </>
  );
}

/** Pick a saved address, or drop a pin on the map (and save it when signed in). */
export function LocationSheet({ open, onClose }: { open: boolean; onClose: () => void }) {
  const { t, l } = useI18n();
  const user = useUser();
  const w = useWhere();
  const saved = useQuery(user && open ? 'addresses' : null, api.me.addresses);
  const [pin, setPin] = useState<Point | null>(null);
  const [label, setLabel] = useState('');
  const [street, setStreet] = useState('');
  const [details, setDetails] = useState('');
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    if (open) setPin(null);
  }, [open]);
  const district = pin ? districtAt(pin) : null;

  return (
    <Dialog open={open} onClose={onClose} title={t('loc.title')} wide>
      <div className={s.locGrid}>
        <div className={s.locList}>
          {user && saved.data && saved.data.length > 0 && (
            <>
              <h3>{t('loc.saved')}</h3>
              {saved.data.map((a) => (
                <button
                  key={a.id}
                  className={s.addr}
                  aria-pressed={w.addressId === a.id}
                  onClick={() => {
                    where.useAddress(a);
                    invalidate('restaurants');
                    onClose();
                  }}
                >
                  <Icon name={a.label.includes('عمل') || /work/i.test(a.label) ? 'store' : 'home'} size={20} />
                  <span>
                    <b>{a.label}</b>
                    <small>
                      {a.district} · {a.street}
                    </small>
                  </span>
                </button>
              ))}
            </>
          )}
          <h3>{t('loc.pin')}</h3>
          <p className={s.muted}>{pin && district ? t('loc.district', { name: l(district) }) : t('loc.pinHint')}</p>
          {pin && district && user && (
            <form
              className={s.locForm}
              onSubmit={async (e) => {
                e.preventDefault();
                setBusy(true);
                try {
                  const a = await api.me.addAddress({ label: label || l(district), district: district.ar, street, details, location: pin });
                  invalidate('addresses');
                  where.useAddress(a);
                  invalidate('restaurants');
                  toast(t('loc.saved.ok'));
                  onClose();
                } catch {
                  toast(t('error.generic'), { tone: 'err' });
                } finally {
                  setBusy(false);
                }
              }}
            >
              <Field label={t('loc.label')} placeholder={t('loc.labelHint')} value={label} onChange={(e) => setLabel(e.target.value)} />
              <Field label={t('loc.street')} value={street} onChange={(e) => setStreet(e.target.value)} />
              <Field label={t('loc.details')} value={details} onChange={(e) => setDetails(e.target.value)} />
              <Button type="submit" loading={busy} block>
                {t('loc.save')}
              </Button>
            </form>
          )}
          {pin && district && !user && (
            <Button
              block
              onClick={() => {
                where.usePoint(pin, district.ar);
                invalidate('restaurants');
                onClose();
              }}
            >
              {t('loc.use')}
            </Button>
          )}
        </div>
        <MapView className={s.locMap} label={t('loc.pinHint')} onPick={setPin} pins={[{ at: pin ?? w.at, kind: pin ? 'pick' : 'home' }]} />
      </div>
    </Dialog>
  );
}

export function Header() {
  const { t, lang, setLang } = useI18n();
  const { theme, toggle } = useTheme('sufra-theme', { light: '#fff8ee', dark: '#17110d' });
  const user = useUser();
  const c = useCart();
  const count = cartCount(c);
  const { path } = useLocation();
  const [scrolled, setScrolled] = useState(false);
  const countRef = useRef<HTMLSpanElement>(null);
  const prev = useRef(count);
  useEffect(() => {
    const on = () => setScrolled(window.scrollY > 6);
    on();
    window.addEventListener('scroll', on, { passive: true });
    return () => window.removeEventListener('scroll', on);
  }, []);
  useEffect(() => {
    if (count > prev.current) countRef.current?.animate([{ transform: 'scale(1)' }, { transform: 'scale(1.6)' }, { transform: 'scale(1)' }], { duration: 460, delay: 450, easing: 'cubic-bezier(.34,1.56,.64,1)' });
    prev.current = count;
  }, [count]);

  return (
    <header className={`${s.header} ${scrolled ? s.scrolled : ''}`}>
      <div className={`container ${s.row}`}>
        <Brand />
        <LocationPill />
        <nav className={s.nav} aria-label={t('nav.home')}>
          <Link to="/" aria-current={path === '/' ? 'page' : undefined}>
            {t('nav.home')}
          </Link>
          <Link to="/search" aria-current={path === '/search' ? 'page' : undefined}>
            {t('nav.search')}
          </Link>
          <Link to="/orders" aria-current={path.startsWith('/orders') || path.startsWith('/track') ? 'page' : undefined}>
            {t('nav.orders')}
          </Link>
          {user?.role === 'partner' && (
            <Link to="/partner" className={s.partnerLink} target="_blank" rel="noopener">
              <Icon name="chef" size={16} /> {t('nav.partner')}
            </Link>
          )}
        </nav>
        <div className={s.actions}>
          <button className={`${s.iconBtn} ${s.hideSm}`} onClick={() => setLang(lang === 'ar' ? 'en' : 'ar')} aria-label={t('nav.langLabel')} title={t('nav.langLabel')}>
            <b className={s.lang}>{lang === 'ar' ? 'EN' : 'ع'}</b>
          </button>
          <button className={s.iconBtn} onClick={toggle} aria-label={theme === 'dark' ? t('nav.theme.light') : t('nav.theme.dark')}>
            <Icon name={theme === 'dark' ? 'sun' : 'moon'} />
          </button>
          <Link to={user ? '/account' : '/login'} className={`${s.iconBtn} ${s.hideSm}`} aria-label={user ? t('nav.account') : t('nav.login')}>
            {user ? <span className={s.avatar}>{user.name.slice(0, 1)}</span> : <Icon name="user" />}
          </Link>
          <Link to="/cart" id="cart-button" className={`${s.iconBtn} ${s.cartBtn}`} aria-label={`${t('nav.cart')} (${count})`}>
            <Icon name="bag" />
            <span ref={countRef} className={`${s.count} num`} data-empty={count === 0 || undefined} aria-hidden="true">
              {count}
            </span>
          </Link>
        </div>
      </div>
    </header>
  );
}

export function TabBar() {
  const { t } = useI18n();
  const { path } = useLocation();
  const user = useUser();
  const tabs: [string, IconName, string, boolean][] = [
    ['/', 'home', t('nav.home'), path === '/' || path.startsWith('/r/')],
    ['/search', 'search', t('nav.search'), path === '/search'],
    ['/orders', 'receipt', t('nav.orders'), path.startsWith('/orders') || path.startsWith('/track')],
    [user ? (user.role === 'partner' ? '/partner' : '/account') : '/login', user?.role === 'partner' ? 'chef' : 'user', user?.role === 'partner' ? t('nav.partner') : t('nav.account'), path === '/account' || path === '/login' || path.startsWith('/partner')],
  ];
  return (
    <nav className={s.tabbar} aria-label={t('nav.home')}>
      {tabs.map(([to, icon, label, on]) => (
        <Link key={to} to={to} aria-current={on ? 'page' : undefined}>
          <Icon name={icon} size={22} />
          <span>{label}</span>
        </Link>
      ))}
    </nav>
  );
}

/** Floating "view cart" bar on browse screens. */
export function CartBar() {
  const { t, l, lang } = useI18n();
  const c = useCart();
  const { path } = useLocation();
  const { quote } = useQuote();
  const count = cartCount(c);
  if (!count || path === '/cart' || path.startsWith('/track') || path.startsWith('/partner') || path === '/login') return null;
  return (
    <div className={s.cartBar}>
      <button onClick={() => navigate('/cart')} className={s.cartBarBtn}>
        <span className={`${s.cartBarCount} num`}>{count}</span>
        <span className={s.cartBarText}>
          <b>{t('cart.view')}</b>
          <small>{c.restaurantName ? t('cart.from', { name: l(c.restaurantName) }) : ''}</small>
        </span>
        <b className="num">{quote ? `${amount(quote.subtotal, lang)} ${t('common.sar')}` : '…'}</b>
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
        <small>{t('common.vat')}</small>
        <a href="/">{t('footer.portfolio')} ↗</a>
      </div>
    </footer>
  );
}
