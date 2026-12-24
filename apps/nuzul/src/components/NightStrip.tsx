import { amount } from '@pf/core/format';
import { useI18n } from '@pf/core/react/i18n';

// 2024-01-06 is a Saturday: the strip runs Saturday to Friday, Thursday and Friday being weekend nights.
const DAYS = [6, 7, 8, 9, 10, 11, 12];

/** Nightly rate for each day of the week, so the weekend jump is visible at a glance. */
export function NightStrip({ weekday, weekend }: { weekday: number; weekend: number }) {
  const { t, lang } = useI18n();
  return (
    <>
      <ul className="strip num">
        {DAYS.map((d, i) => (
          <li key={d} className={i > 4 ? 'weekend' : 'weekday'}>
            <span>{new Date(2024, 0, d).toLocaleDateString(lang === 'ar' ? 'ar-SA-u-ca-gregory' : 'en-GB', { weekday: lang === 'ar' ? 'long' : 'short' }).replace(/^ال/, '')}</span>
            {amount(i > 4 ? weekend : weekday, lang)}
          </li>
        ))}
      </ul>
      <p className="strip-short num">
        <span>
          {t('host.weekday')}: <b>{amount(weekday, lang)}</b>
        </span>
        <span>
          {t('host.weekend')}: <b>{amount(weekend, lang)}</b>
        </span>
      </p>
    </>
  );
}
