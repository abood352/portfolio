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
const FEATURES: [string, IconName][] = [
  ['home.f1', 'sliders'],
  ['home.f2', 'file'],
  ['home.f3', 'pen'],
];
const STEPS: [string, IconName][] = [
  ['home.how.1', 'chat'],
  ['home.how.2', 'sliders'],
  ['home.how.3', 'sparkle'],
];

/** Everything below the first screen: template shortcuts, features, how it works, plans and a closing call to action. */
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

      <section className={`container ${s.phFeatures} ${s.sec}`} aria-labelledby="h-feat">
        <h2 id="h-feat" className="sr-only">
          {t('home.feat.title')}
        </h2>
        <div className={s.features}>
          {FEATURES.map(([k, icon]) => (
            <article key={k}>
              <Icon name={icon} size={26} />
              <h3>{t(`${k}.title`)}</h3>
              <p>{t(`${k}.body`)}</p>
            </article>
          ))}
        </div>
      </section>

      <section className={`container ${s.phHow} ${s.sec}`} aria-labelledby="h-how">
        <h2 id="h-how">{t('home.how.title')}</h2>
        <ol className={s.steps}>
          {STEPS.map(([k, icon], i) => (
            <li key={k}>
              <span className={`${s.stepNo} num`} aria-hidden="true">
                {i + 1}
              </span>
              <Icon name={icon} size={22} />
              <h3>{t(`${k}.title`)}</h3>
              <p>{t(`${k}.body`)}</p>
            </li>
          ))}
        </ol>
      </section>

      <section className={`container ${s.phPlans} ${s.sec}`} aria-labelledby="h-plan">
        <div className={s.secHead}>
          <div>
            <h2 id="h-plan">{t('home.plan.title')}</h2>
            <p className={s.sub}>{t('home.plan.lead')}</p>
          </div>
        </div>
        <div className={s.plans}>
          {(['free', 'pro'] as const).map((p) => (
            <article key={p} className={`${s.plan} ${p === 'pro' ? s.planPro : ''}`}>
              <header>
                <h3>{t(`home.plan.${p}`)}</h3>
                {p === 'pro' && <span className={s.badge}>{t('home.plan.badge')}</span>}
              </header>
              <p className={s.planLimit}>{t(`home.plan.${p}.limit`)}</p>
              <ul>
                {[1, 2, 3].map((n) => (
                  <li key={n}>
                    <Icon name="check" size={18} />
                    {t(`home.plan.${p}.${n}`)}
                  </li>
                ))}
              </ul>
              <Link to={p === 'free' ? '/chat' : '/usage'} className={p === 'pro' ? s.planBtnSolid : s.planBtn}>
                {t(`home.plan.cta.${p}`)}
              </Link>
            </article>
          ))}
        </div>
        <p className={s.demoNote}>{t('home.plan.demo')}</p>
      </section>

      <section className={`container ${s.phCta} ${s.sec}`} aria-labelledby="h-cta">
        <div className={s.cta}>
          <div>
            <h2 id="h-cta">{t('home.cta.title')}</h2>
            <p>{t('home.cta.body')}</p>
          </div>
          <Link to="/chat" className={s.ctaBtn}>
            {t('home.cta.btn')} <Icon name="arrow-end" size={18} />
          </Link>
        </div>
      </section>
    </div>
  );
}
