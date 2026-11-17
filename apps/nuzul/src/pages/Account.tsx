import { date } from '@pf/core/format';
import { useI18n } from '@pf/core/react/i18n';
import { Link, navigate, usePageMeta } from '@pf/core/react/router';
import { toast } from '@pf/core/react/toast';
import { Icon } from '../components/Icon';
import { Button } from '../components/ui';
import { session } from '../state/session';
import p from './pages.module.css';
import { useRequireUser } from './Trips';

export default function Account() {
  const { t, lang } = useI18n();
  usePageMeta(t('nav.account'), t('app.name'));
  const user = useRequireUser('/account');
  if (!user) return null;
  return (
    <div className={`container ${p.page}`} style={{ maxWidth: 640 }}>
      <div className={p.accountHead}>
        <span className={p.avatar} aria-hidden="true">
          {user.name.slice(0, 1)}
        </span>
        <div>
          <h1>{user.name}</h1>
          <p>
            {user.role === 'host' ? t('acc.host') : t('acc.guest')} · {t('acc.since', { date: date(user.createdAt, lang, { month: 'long', year: 'numeric' }) })}
          </p>
        </div>
      </div>
      <p className={p.sub}>
        <Icon name="phone" size={14} /> <span className="num ltr">{user.phone}</span>
      </p>
      <nav className={p.accountLinks}>
        {user.role === 'host' && (
          <Link to="/host">
            <Icon name="key" size={18} /> {t('nav.host')} <Icon name="chevron-end" size={16} />
          </Link>
        )}
        <Link to="/trips">
          <Icon name="calendar" size={18} /> {t('nav.trips')} <Icon name="chevron-end" size={16} />
        </Link>
        <Link to="/saved">
          <Icon name="heart" size={18} /> {t('nav.saved')} <Icon name="chevron-end" size={16} />
        </Link>
      </nav>
      <Button
        variant="outline"
        onClick={async () => {
          // leave first, so this page's signed-out guard doesn't bounce to the login screen
          navigate('/');
          await session.logout();
          toast(t('auth.loggedOut'), { tone: 'info' });
        }}
      >
        <Icon name="logout" size={16} /> {t('auth.logout')}
      </Button>
    </div>
  );
}
