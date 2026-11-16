import { useI18n } from '@pf/core/react/i18n';
import { Link } from '@pf/core/react/router';
import categories from '../mock/data/categories.json';
import { Logo } from './Header';
import { SaduBand } from './ui';
import s from './layout.module.css';

export function Footer() {
  const { t, l } = useI18n();
  return (
    <footer className={s.footer}>
      <SaduBand />
      <div className={`container ${s.footerGrid}`}>
        <div className={s.footerAbout}>
          <Logo />
          <p>{t('footer.about')}</p>
        </div>
        <div>
          <h3>{t('footer.crafts')}</h3>
          <ul>
            {categories.slice(0, 6).map((c) => (
              <li key={c.id}>
                <Link to={`/shop?category=${c.id}`}>{l(c.name)}</Link>
              </li>
            ))}
          </ul>
        </div>
        <div>
          <h3>{t('footer.help')}</h3>
          <ul>
            <li>
              <Link to="/track">{t('footer.track')}</Link>
            </li>
            <li>
              <Link to="/account">{t('nav.account')}</Link>
            </li>
            <li>
              <Link to="/shop?tag=sale">{t('tag.sale')}</Link>
            </li>
          </ul>
        </div>
        <div>
          <h3>{t('footer.pay')}</h3>
          <ul>
            <li>mada · Visa · Mastercard</li>
            <li>Apple Pay</li>
            <li>{t('checkout.pay.installments')}</li>
            <li>{t('checkout.pay.cod')}</li>
          </ul>
        </div>
      </div>
      <div className={`container ${s.footerBottom}`}>
        <span>{t('common.vatIncluded')}</span>
        <a href="/">{t('footer.portfolio')} ↗</a>
      </div>
    </footer>
  );
}
