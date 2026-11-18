import { date } from '@pf/core/format';
import { useI18n } from '@pf/core/react/i18n';
import { Link, navigate, usePageMeta } from '@pf/core/react/router';
import { toast } from '@pf/core/react/toast';
import { Icon } from '../components/Icon';
import { Button } from '../components/ui';
import { session } from '../state/session';
import { useRequireUser } from '../state/guard';
import p from './pages.module.css';

export default function Account() {
  const { t, lang } = useI18n();
  usePageMeta(t('nav.account'), t('app.name'));
  const user = useRequireUser('/account');
  if (!user) return null;
  const reception = user.role === 'reception';
  return (
    <div className={`container ${p.page}`} style={{ maxWidth: 640 }}>
      <div className={p.accountHead}>
        <span className={p.avatar} aria-hidden="true">
          {user.name.slice(0, 1)}
        </span>
        <div>
          <h1>{user.name}</h1>
          <p>
            {reception ? t('acc.reception') : t('acc.patient')} · {t('acc.since', { date: date(user.createdAt, lang, { month: 'long', year: 'numeric' }) })}
          </p>
        </div>
      </div>
      <p className={p.sub}>
        <Icon name="phone" size={14} /> <span className="num ltr">{user.phone}</span>
      </p>
      <nav className={p.accountLinks} aria-label={t('nav.account')}>
        {reception ? (
          <Link to="/clinic">
            <Icon name="columns" size={18} /> {t('nav.reception')} <Icon name="chevron-end" size={16} />
          </Link>
        ) : (
          <>
            <Link to="/appointments">
              <Icon name="calendar" size={18} /> {t('nav.appointments')} <Icon name="chevron-end" size={16} />
            </Link>
            <Link to="/family">
              <Icon name="users" size={18} /> {t('nav.family')} <Icon name="chevron-end" size={16} />
            </Link>
          </>
        )}
        <Link to="/doctors">
          <Icon name="stethoscope" size={18} /> {t('nav.doctors')} <Icon name="chevron-end" size={16} />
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
