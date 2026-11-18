import { useI18n } from '@pf/core/react/i18n';
import { useEffect, useRef } from 'react';
import type { DocVersion } from '../../api/types';
import { wordCount } from '../../api/text';
import { Icon } from '../Icon';
import { Button, EmptyState, ErrorState, Skeleton } from '../ui';
import { relTime } from './lib';
import s from './docs.module.css';

export function VersionPanel({
  versions,
  loading,
  failed,
  current,
  busyId,
  onRestore,
  onRetry,
  onClose,
}: {
  versions: DocVersion[] | undefined;
  loading: boolean;
  failed: boolean;
  current: string;
  busyId: string | null;
  onRestore: (v: DocVersion) => void;
  onRetry: () => void;
  onClose: () => void;
}) {
  const { t, lang } = useI18n();
  const ref = useRef<HTMLElement>(null);
  useEffect(() => ref.current?.focus(), []);
  return (
    <aside ref={ref} tabIndex={-1} className={s.panel} aria-labelledby="ver-h" onKeyDown={(e) => e.key === 'Escape' && onClose()}>
      <header>
        <h2 id="ver-h">{t('docs.history')}</h2>
        <button className={s.close} onClick={onClose} aria-label={t('common.close')}>
          <Icon name="x" size={20} />
        </button>
      </header>
      {loading && !versions ? (
        <div className={s.skels} aria-hidden="true">
          {[0, 1, 2, 3].map((i) => (
            <Skeleton key={i} h={64} r={12} />
          ))}
        </div>
      ) : failed ? (
        <ErrorState compact onRetry={onRetry} />
      ) : !versions?.length ? (
        <EmptyState title={t('docs.noVersions')} />
      ) : (
        <ol className={s.versions}>
          {versions.map((v) => {
            const same = v.content === current;
            return (
              <li key={v.id}>
                <div>
                  <b>{v.label || t(`docs.version.${v.source}`)}</b>
                  <small>
                    {relTime(v.createdAt, lang)} · {t('common.words', { n: v.words || wordCount(v.content) })}
                    {same ? ` · ${t('docs.version.current')}` : ''}
                  </small>
                  <span className={s.vsnip} dir="auto">
                    {v.content.slice(0, 90)}
                  </span>
                </div>
                <Button variant="outline" size="sm" disabled={same || busyId !== null} loading={busyId === v.id} onClick={() => onRestore(v)}>
                  {t('docs.restore')}
                </Button>
              </li>
            );
          })}
        </ol>
      )}
    </aside>
  );
}
