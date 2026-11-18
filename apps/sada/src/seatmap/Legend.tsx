import { useI18n } from '@pf/core/react/i18n';
import { useId } from 'react';
import s from './seatmap.module.css';
import l from './panels.module.css';

type Key = 'f' | 'h' | 's' | 'm' | 'u' | 'sug' | 'acc' | 'comp';

/** A key to the seat symbols. Every state has its own shape, so the legend works without colour vision. */
export function Legend({ keys = ['f', 'h', 's', 'm', 'sug', 'acc', 'comp'] }: { keys?: Key[] }) {
  const { t } = useI18n();
  const id = useId().replace(/:/g, '');
  return (
    <ul className={l.legend} aria-label={t('map.legend')}>
      {keys.map((k) => (
        <li key={k}>
          <svg width="22" height="22" viewBox="0 0 22 22" aria-hidden="true">
            <defs>
              <pattern id={`${id}h`} width="5" height="5" patternUnits="userSpaceOnUse" patternTransform="rotate(45)">
                <rect width="5" height="5" fill="var(--seat-held)" />
                <path d="M0 0v5" stroke="var(--text)" strokeWidth="1.7" opacity="0.65" />
              </pattern>
            </defs>
            {k === 'f' && <rect x="4" y="4" width="14" height="14" rx="4" className={s.v_f} />}
            {k === 'h' && <rect x="4" y="4" width="14" height="14" rx="4" className={s.v_h} fill={`url(#${id}h)`} />}
            {k === 's' && (
              <>
                <rect x="4" y="4" width="14" height="14" rx="4" className={s.v_s} />
                <path d="M8 8l6 6M14 8l-6 6" stroke="var(--text-2)" strokeWidth="1.6" strokeLinecap="round" />
              </>
            )}
            {k === 'm' && (
              <>
                <rect x="4" y="4" width="14" height="14" rx="4" className={s.v_m} />
                <path d="M7.5 11.3l2.6 3 4.5-6" fill="none" stroke="var(--on-accent)" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" />
              </>
            )}
            {k === 'u' && (
              <>
                <rect x="4" y="4" width="14" height="14" rx="4" className={s.v_u} />
                <path d="M7.5 11.3l2.6 3 4.5-6" fill="none" stroke="#fff" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" />
              </>
            )}
            {k === 'sug' && (
              <>
                <rect x="4" y="4" width="14" height="14" rx="4" className={s.v_f} />
                <rect x="1.5" y="1.5" width="19" height="19" rx="6" className={s.ringSuggest} />
              </>
            )}
            {k === 'acc' && (
              <>
                <rect x="4" y="4" width="14" height="14" rx="4" className={`${s.v_f} ${s.acc}`} />
                <g fill="none" stroke="var(--seat-acc)" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round">
                  <circle cx="10.800" cy="7.800" r="1" fill="var(--seat-acc)" />
                  <path d="M10.800 9.500V12h2.800l1 2.400M10.800 11h2.400M9 11.400a2.800 2.800 0 1 0 4 3.200" />
                </g>
              </>
            )}
            {k === 'comp' && (
              <>
                <rect x="4" y="4" width="14" height="14" rx="4" className={s.v_f} />
                <path d="M12 5.400h4.400v4.400z" fill="var(--seat-acc)" />
              </>
            )}
          </svg>
          {t(`legend.${k}`)}
        </li>
      ))}
    </ul>
  );
}
