import { sar } from '@pf/core/format';
import { useI18n } from '@pf/core/react/i18n';
import { useState } from 'react';
import { api } from '../api/services';
import type { BestResult, EventDetail, Group } from '../api/types';
import { sectionOf, type Venue } from '../api/venues';
import { Icon } from '../components/Icon';
import { Button, Qty } from '../components/ui';
import { errText } from '../lib/fmt';
import p from './panels.module.css';

/**
 * "Best available": how many, which tier, wheelchair space or not. The server picks seats together (one row, else two
 * neighbouring rows); the result is only a suggestion, drawn on the map until the buyer accepts or tweaks it.
 */
export function BestPanel({
  event,
  venue,
  group,
  result,
  onResult,
  onAccept,
  onShow,
}: {
  event: EventDetail;
  venue: Venue;
  group: Group;
  result: BestResult | null;
  onResult: (r: BestResult | null) => void;
  onAccept: (r: BestResult) => void;
  onShow: (r: BestResult) => void;
}) {
  const { t, l, lang } = useI18n();
  const [count, setCount] = useState(2);
  const [tierId, setTierId] = useState('');
  const [accessible, setAccessible] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  const find = async () => {
    setBusy(true);
    setError('');
    onResult(null);
    try {
      onResult(await api.events.best(event.id, { count, tierId: tierId || undefined, group, accessible: accessible || undefined }));
    } catch (e) {
      setError(errText(e, t));
    } finally {
      setBusy(false);
    }
  };
  const secName = (id: string) => {
    const s = sectionOf(venue, id);
    return s ? l(s.name) : id;
  };
  const tier = result && event.tiers.find((x) => x.id === result.tierId);
  const rows = result ? [...new Set(result.seats.map((r) => r.split('.')[1].split('-')[0]))] : [];

  return (
    <section className={p.card} aria-labelledby="best-h">
      <h2 id="best-h">
        <Icon name="sparkle" size={18} /> {t('best.title')}
      </h2>
      <p className={p.sub}>{t('best.sub')}</p>
      <div className={p.bestRow}>
        <div className={p.fieldBox}>
          <span id="best-count">{t('best.count')}</span>
          <Qty value={count} onChange={(n) => setCount(Math.min(event.maxPerOrder, Math.max(1, n)))} max={event.maxPerOrder} />
        </div>
        <label className={p.fieldBox}>
          <span>{t('best.tier')}</span>
          <select value={tierId} onChange={(e) => setTierId(e.target.value)}>
            <option value="">{t('common.any')}</option>
            {event.tiers.map((x) => (
              <option key={x.id} value={x.id}>
                {t('map.tierN', { n: x.n })} · {l(x.name)} · {sar(x.price, lang)}
              </option>
            ))}
          </select>
        </label>
      </div>
      <label className={p.check}>
        <input type="checkbox" checked={accessible} onChange={(e) => setAccessible(e.target.checked)} />
        <span>
          <Icon name="child" size={16} /> {t('best.accessible')}
        </span>
      </label>
      <Button onClick={find} loading={busy} block variant="outline">
        <Icon name="search" size={18} /> {t('best.find')}
      </Button>
      <div aria-live="polite">
        {error && (
          <p className={`${p.note} ${p.noteDanger}`} role="alert">
            <Icon name="alert" size={18} /> {error}
          </p>
        )}
        {result && (
          <div className={p.suggest}>
            <b>{t('best.found')}</b>
            <p>
              {result.ga
                ? t('best.foundGa', { n: result.ga.qty, section: secName(result.sectionId) })
                : t('best.foundSeats', { n: result.seats.length, section: secName(result.sectionId), rows: rows.join(lang === 'ar' ? '، ' : ', ') })}
              {tier && <> · {l(tier.name)}</>} · <span className="num">{sar(result.price, lang)}</span>
            </p>
            {result.split && (
              <p className={p.noteInline}>
                <Icon name="info" size={16} /> {t('best.split')}
              </p>
            )}
            <div className={p.row}>
              <Button size="sm" onClick={() => onAccept(result)}>
                <Icon name="check" size={16} /> {t('best.accept')}
              </Button>
              <Button size="sm" variant="outline" onClick={() => onShow(result)}>
                <Icon name="map" size={16} /> {t('best.tweak')}
              </Button>
              <Button size="sm" variant="quiet" onClick={() => onResult(null)}>
                {t('common.cancel')}
              </Button>
            </div>
          </div>
        )}
      </div>
    </section>
  );
}

