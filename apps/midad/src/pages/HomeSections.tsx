import { useI18n } from '@pf/core/react/i18n';
import { Link } from '@pf/core/react/router';
import { Icon, type IconName } from '../components/Icon';
import s from './home.module.css';

const SHORTCUTS: [string, IconName][] = [
  ['email-formal', 'mail'],
  ['post-social', 'megaphone'],
  ['cover-letter', 'file'],
  ['summary-text', 'clipboard'],
  ['bio-short', 'user'],
  ['product-desc', 'tag'],
];

/** Everything below the first screen: the template index. */
export default function HomeSections() {
  const { t } = useI18n();
  return (
    <div className={s.sections}>
      <section className={`container ${s.phShortcuts} ${s.sec}`} aria-labelledby="h-sc">
        <div className={s.secHead}>
          <h2 id="h-sc">{t('home.sc.title')}</h2>
          <Link to="/templates" className={s.more}>
            {t('home.sc.all')} <Icon name="arrow-end" size={16} />
          </Link>
        </div>
        <ul className={s.shortcuts}>
          {SHORTCUTS.map(([id, icon]) => (
            <li key={id}>
              <Link to={`/templates/${id}`}>
                <Icon name={icon} size={22} />
                <span>{t(`home.sc.${id}`)}</span>
              </Link>
            </li>
          ))}
        </ul>
      </section>
    </div>
  );
}
