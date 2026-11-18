import { sar } from '@pf/core/format';
import { useI18n } from '@pf/core/react/i18n';
import { useState } from 'react';
import type { EventDetail, GaPick, Tier } from '../api/types';
import type { Section } from '../api/venues';
import { Icon } from '../components/Icon';
import { Button, Qty } from '../components/ui';
import p from './panels.module.css';

/** A standing zone has no seats: pick how many places. Standing places and seats cannot be mixed in one order. */
export function GaPanel({ event, sec, tier, free, current, onSet, embedded }: { event: EventDetail; sec: Section; tier: Tier; free: number; current: GaPick | null; onSet: (g: GaPick | null) => void; embedded?: boolean }) {
  const { t, l, lang } = useI18n();
  const max = Math.max(1, Math.min(event.maxPerOrder, free));
  const mine = current?.sectionId === sec.id ? current : null;
  const [qty, setQty] = useState(mine?.qty ?? Math.min(2, max));
  return (
    <div className={embedded ? p.gaEmbedded : `${p.card} ${p.ga}`}>
      {!embedded && (
        <div>
          <h2>{l(sec.name)}</h2>
          <p className={p.sub}>
            {t('map.tierN', { n: tier.n })} · {l(tier.name)} · <span className="num">{sar(tier.price, lang)}</span>
          </p>
        </div>
      )}
      <p className={p.sub}>
        <Icon name="users" size={16} /> {t('ga.note')} · {t('unit.places', { n: free })}
      </p>
      <div className={p.gaRow}>
        <Qty value={qty} onChange={(n) => setQty(Math.min(max, Math.max(1, n)))} max={max} />
        <b className="num">{sar(tier.price * qty, lang)}</b>
      </div>
      <div className={p.row}>
        <Button onClick={() => onSet({ sectionId: sec.id, qty })} disabled={free === 0}>
          <Icon name="check" size={18} /> {mine ? t('ga.update') : t('ga.add')}
        </Button>
        {mine && (
          <Button variant="quiet" onClick={() => onSet(null)}>
            {t('common.delete')}
          </Button>
        )}
      </div>
    </div>
  );
}
