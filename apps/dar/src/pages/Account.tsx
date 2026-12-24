import { date } from '@pf/core/format';
import { useI18n } from '@pf/core/react/i18n';
import { Link, navigate, usePageMeta } from '@pf/core/react/router';
import { toast } from '@pf/core/react/toast';
import { Icon } from '../components/Icon';
import { localPhone } from '../components/format';
import { Button } from '../components/ui';
import { session } from '../state/session';
import p from './pages.module.css';
import { useRequireUser } from './Saved';

export default function Account() {
  const { t, lang } = useI18n();
  usePageMeta(t('nav.account'), t('app.name'));
  const user = useRequireUser('/account');
  if (!user) return null;
  return (
    <div className={`container ${p.page}`} style={{ maxWidth: 640 }}>
      <div className={p.accountHead}>
        <span className={p.avatar}>{user.name.slice(0, 1)}</span>
        <div>
          <h1>{user.name}</h1>
          <p>{user.role === 'agent' ? t('acc.agent') : t('acc.seeker')}</p>
        </div>
      </div>
      <dl className={p.facts}>
        <div>
          <dt>{t('auth.id')}</dt>
          <dd className="num ltr">{user.nationalId}</dd>
        </div>
        <div>
          <dt>{t('acc.phone')}</dt>
          <dd className="num ltr">{user.phone ? localPhone(user.phone) : t('acc.noPhone')}</dd>
        </div>
        <div>
          <dt>{t('acc.since')}</dt>
          <dd>{date(user.createdAt, lang)}</dd>
        </div>
        <div>
          <dt>{t('acc.verified')}</dt>
          <dd>
            <Icon name="shield" size={16} /> {t('acc.verifiedBy')}
          </dd>
        </div>
      </dl>
      <form
        key={user.id}
        className="account-form"
        onSubmit={async (e) => {
          e.preventDefault();
          const f = new FormData(e.currentTarget);
          try {
            await session.update({ name: String(f.get('name')), phone: String(f.get('phone')) });
            toast(t('acc.saved'));
          } catch {
            toast(t('acc.invalid'), { tone: 'err' });
          }
        }}
      >
        <label htmlFor="acc-name">{t('acc.name')}</label>
        <input id="acc-name" name="name" defaultValue={user.name} required />
        <label htmlFor="acc-phone">{t('acc.phone')}</label>
        <input id="acc-phone" name="phone" type="tel" inputMode="numeric" dir="ltr" defaultValue={localPhone(user.phone)} placeholder="05xxxxxxxx" />
        <Button type="submit">{t('common.save')}</Button>
      </form>
      <nav className={p.accountLinks}>
        {user.role === 'agent' && (
          <Link to="/agent">
            <Icon name="key" size={18} /> {t('nav.agent')} <Icon name="chevron-end" size={16} />
          </Link>
        )}
        <Link to="/saved">
          <Icon name="heart" size={18} /> {t('nav.saved')} <Icon name="chevron-end" size={16} />
        </Link>
        <Link to="/viewings">
          <Icon name="calendar" size={18} /> {t('nav.viewings')} <Icon name="chevron-end" size={16} />
        </Link>
      </nav>
      <Button
        variant="outline"
        onClick={async () => {
          // leave first, so the signed-out guard on this page doesn't bounce to the login screen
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
