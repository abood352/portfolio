import { useI18n } from '@pf/core/react/i18n';
import type { Listing } from '../api/types';

const EDGE = { north: 'borderTop', south: 'borderBottom', east: 'borderRight', west: 'borderLeft' } as const;

/**
 * Plot sketch in survey-plan convention: north up, east right. Physical borders on purpose,
 * so right-to-left layout never mirrors the plan. A corner plot's sides are unknown.
 */
export function PlotSketch({ facing, streetWidth }: { facing: Listing['facing']; streetWidth: number }) {
  const { t } = useI18n();
  const street = `${t('plot.street')} ${t('l.streetM', { n: streetWidth })}`;
  const label = facing === 'corner' ? t('facing.corner') : t(`facing.${facing}`);
  return (
    <figure className="plot" style={{ margin: 0 }}>
      <div className="plot-sq" style={facing === 'corner' ? undefined : { [EDGE[facing]]: '4px solid var(--accent)' }} aria-hidden="true" />
      <figcaption>
        <b>{label}</b>
        <br />
        <span className="num">{street}</span>
      </figcaption>
    </figure>
  );
}
