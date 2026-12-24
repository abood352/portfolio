import { useI18n } from '@pf/core/react/i18n';
import { useState } from 'react';
import { MAX_ORDER, PLAN_TYPES, PLANS, schedule } from '../../api/plans';
import { round2, today } from '../../api/util';
import { Button, Field } from '../../components/ui';
import { copyText } from '../../lib/export';
import { dateMedium, sar } from '../../lib/fmt';
import p from '../pages.module.css';

/** Counter quote: staff types a price and reads or sends the customer every plan that fits it. */
export default function Quote() {
  const { t, l, lang } = useI18n();
  const [raw, setRaw] = useState('');
  const total = round2(Number(raw.replace(/,/g, '')));
  const valid = total > 0 && total <= MAX_ORDER;
  const plans = valid ? PLAN_TYPES.filter((id) => total >= PLANS[id].min && total <= (PLANS[id].max ?? MAX_ORDER)) : [];
  const lines = (id: (typeof PLAN_TYPES)[number]) => schedule(id, total, today()).map((x) => `${dateMedium(x.dueDate, lang)}: ${sar(x.amount, lang)}`);
  const message = () => [t('quote.msg', { amount: sar(total, lang) }), ...plans.map((id) => `\n${l(PLANS[id].name)}\n${lines(id).join('\n')}`)].join('\n');

  return (
    <section className={`${p.card} quote`} aria-labelledby="m-quote">
      <h2 id="m-quote">{t('quote.title')}</h2>
      <Field label={t('quote.amount')} inputMode="decimal" dir="ltr" value={raw} onChange={(e) => setRaw(e.target.value)} error={raw && (!valid || !plans.length) ? t('quote.invalid', { max: sar(MAX_ORDER, lang) }) : undefined} />
      {plans.length > 0 && (
        <>
          <ul className="quote-plans">
            {plans.map((id) => (
              <li key={id}>
                <b>{l(PLANS[id].name)}</b>
                <ol>
                  {lines(id).map((line) => (
                    <li key={line} className="num">
                      {line}
                    </li>
                  ))}
                </ol>
              </li>
            ))}
          </ul>
          <Button variant="outline" onClick={() => copyText(message(), t)}>
            {t('quote.copy')}
          </Button>
        </>
      )}
    </section>
  );
}
