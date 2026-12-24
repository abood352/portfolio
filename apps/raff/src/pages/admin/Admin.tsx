import { useI18n } from '@pf/core/react/i18n';
import { Link, navigate, usePageMeta } from '@pf/core/react/router';
import { useTheme } from '@pf/core/react/theme';
import { toast } from '@pf/core/react/toast';
import { Icon, type IconName } from '../../components/Icon';
import { Button, EmptyState } from '../../components/ui';
import { session, useUser } from '../../state/session';
import Coupons from './Coupons';
import Customers from './Customers';
import Orders from './Orders';
import Overview from './Overview';
import Products from './Products';
import a from './admin.module.css';

const SECTIONS: [string, IconName][] = [
  ['overview', 'chart'],
  ['orders', 'box'],
  ['products', 'grid'],
  ['coupons', 'tag'],
  ['customers', 'users'],
];

export default function Admin({ params }: { params: { section?: string } }) {
  const { t, lang, setLang } = useI18n();
  const user = useUser();
  const { theme, toggle } = useTheme('raff-theme', { light: '#fbf5e9', dark: '#1b1814' });
  const section = SECTIONS.some(([s]) => s === params.section) ? params.section! : 'overview';
  usePageMeta(`${t(`admin.${section}`)} · ${t('admin.title')}`, t('app.name'));

  if (!user || user.role !== 'admin')
    return (
      <div className="container" style={{ paddingBlock: 64 }}>
        <EmptyState
          title={t('admin.forbidden.title')}
          body={t('admin.forbidden.body')}
          action={<Button onClick={() => navigate('/login?next=%2Fadmin')}>{t('nav.login')}</Button>}
        />
      </div>
    );

  return (
    <div className={a.shell}>
      <aside className={a.side}>
        <Link to="/admin" className={a.brand}>
          <svg viewBox="0 0 40 40" width="30" height="30" aria-hidden="true">
            <rect width="40" height="40" rx="8" fill="var(--accent)" />
            <path fill="var(--on-accent)" d="M16 9h8v3c3 1.5 5 4.5 5 8 0 2.5-1 4.5-2.5 6h-13C12 24.5 11 22.5 11 20c0-3.5 2-6.5 5-8zM6 27h28v3.5H6z" />
            <path fill="#fbf5e9" d="M22 32h9v4h-9z" />
          </svg>
          <span>
            <b>{t('app.name')}</b>
            <small>{t('admin.title')}</small>
          </span>
        </Link>
        <nav className={a.nav} aria-label={t('admin.title')}>
          {SECTIONS.map(([id, icon]) => (
            <Link key={id} to={id === 'overview' ? '/admin' : `/admin/${id}`} aria-current={section === id ? 'page' : undefined}>
              <Icon name={icon} size={19} /> <span>{t(`admin.${id}`)}</span>
            </Link>
          ))}
        </nav>
        <div className={a.sideFoot}>
          <Link to="/" className={a.sideLink}>
            <Icon name="store" size={18} /> <span>{t('admin.toStore')}</span>
          </Link>
          <div className={a.sideToggles}>
            <button onClick={() => setLang(lang === 'ar' ? 'en' : 'ar')} aria-label={t('nav.langLabel')}>
              {lang === 'ar' ? 'EN' : 'ع'}
            </button>
            <button onClick={toggle} aria-label={theme === 'dark' ? t('nav.theme.light') : t('nav.theme.dark')}>
              <Icon name={theme === 'dark' ? 'sun' : 'moon'} size={18} />
            </button>
            <button
              onClick={async () => {
                await session.logout();
                toast(t('auth.loggedOut'), { tone: 'info' });
                navigate('/');
              }}
              aria-label={t('auth.logout')}
            >
              <Icon name="logout" size={18} />
            </button>
          </div>
        </div>
      </aside>
      <div className={a.main} key={section}>
        {section === 'overview' && <Overview />}
        {section === 'orders' && <Orders />}
        {section === 'products' && <Products />}
        {section === 'coupons' && <Coupons />}
        {section === 'customers' && <Customers />}
      </div>
    </div>
  );
}
