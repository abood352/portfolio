import { useI18n } from '@pf/core/react/i18n';
import { useEffect, useMemo, useRef } from 'react';
import type { DocAiResult } from '../../api/types';
import { Icon } from '../Icon';
import { Button } from '../ui';
import { diffWords } from './diff';
import s from './docs.module.css';

/** The result of an AI action on a selection: a word diff with accept / reject. The edit is already saved; reject puts the old text back. */
export function AiPreview({ result, busy, onAccept, onReject }: { result: DocAiResult; busy: boolean; onAccept: () => void; onReject: () => void }) {
  const { t } = useI18n();
  const parts = useMemo(() => diffWords(result.original, result.replacement), [result]);
  const ref = useRef<HTMLElement>(null);
  useEffect(() => ref.current?.focus(), [result]);
  return (
    <section ref={ref} tabIndex={-1} className={s.preview} aria-labelledby="ai-prev-h" onKeyDown={(e) => e.key === 'Escape' && !busy && onReject()}>
      {result.changes > 0 && (
        <b className={`${s.mark} num`} aria-hidden="true">
          {result.changes}
        </b>
      )}
      <header>
        <h2 id="ai-prev-h">
          {t(`action.${result.action}`)}
        </h2>
        <span className={s.legend} aria-hidden="true">
          <del>{t('docs.diff.removed')}</del> <ins>{t('docs.diff.added')}</ins>
        </span>
      </header>
      <p className={s.diff} dir="auto" aria-label={t('docs.diff.label')}>
        {parts.map((p, i) =>
          p.kind === 'same' ? (
            <span key={i}>{p.text}</span>
          ) : p.kind === 'del' ? (
            <del key={i}>
              <span className="sr-only">{t('docs.diff.removed')}: </span>
              {p.text}
            </del>
          ) : (
            <ins key={i}>
              <span className="sr-only">{t('docs.diff.added')}: </span>
              {p.text}
            </ins>
          ),
        )}
      </p>
      <footer>
        <small>{result.changes > 0 ? t('docs.diff.changes', { n: result.changes }) : ''}</small>
        <Button variant="ghost" size="sm" onClick={onReject} loading={busy}>
          <Icon name="x" size={16} /> {t('docs.reject')}
        </Button>
        <Button size="sm" onClick={onAccept} disabled={busy}>
          <Icon name="check" size={16} /> {t('docs.accept')}
        </Button>
      </footer>
    </section>
  );
}
