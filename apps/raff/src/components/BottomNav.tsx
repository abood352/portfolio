import { useI18n } from '@pf/core/react/i18n';
import { Link, useLocation } from '@pf/core/react/router';
import { cart, cartCount, useCart } from '../state/cart';
import { useUser } from '../state/session';
import { Icon, type IconName } from './Icon';
import s from './layout.module.css';

/** Phone tab bar; hidden from 900px up, where the header carries the same links. */
export function BottomNav() {
  const { t } = useI18n();
  const { path } = useLocation();
  const count = cartCount(useCart());
  const user = useUser();
  const item = (to: string, icon: IconName, label: string, on: boolean) => (
    <Link to={to} aria-current={on ? 'page' : undefined}>
      <Icon name={icon} size={20} />
      {label}
    </Link>
  );
  const orders = path === '/track' || path.startsWith('/order/') || path === '/account' || path === '/account/orders';

  return (
    <nav className={s.bottomNav} aria-label={t('nav.menu')} data-bottomnav>
      {item('/', 'store', t('nav.home'), path === '/')}
      {item('/shop', 'grid', t('nav.shop'), path === '/shop')}
      <button onClick={() => cart.open()}>
        <Icon name="bag" size={20} />
        <span>
          {t('nav.cart')}
          {count > 0 && <b className="num">{count}</b>}
        </span>
      </button>
      {item(user ? '/account' : '/track', 'box', t('nav.orders'), orders)}
      {item(user ? '/account/addresses' : '/login', 'user', t('nav.account'), path === '/login' || path === '/register' || (path.startsWith('/account/') && path !== '/account/orders'))}
    </nav>
  );
}
