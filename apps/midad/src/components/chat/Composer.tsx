import { useI18n } from '@pf/core/react/i18n';
import { useQuery } from '@pf/core/react/query';
import { navigate } from '@pf/core/react/router';
import { useEffect, useId, useLayoutEffect, useRef, useState, type FormEvent } from 'react';
import { api } from '../../api/services';
import { LIMITS } from '../../api/types';
import { prefs } from '../../state/prefs';
import { Icon } from '../Icon';
import { Dialog, Skeleton } from '../ui';
import { GenControls } from './GenControls';
import { iconFor, isCoarsePointer } from './util';
import s from './chat.module.css';

function TemplatePicker({ open, onClose }: { open: boolean; onClose: () => void }) {
  const { t, l } = useI18n();
  const q = useQuery(open ? 'tpl:all' : null, () => api.templates.list(), { staleMs: 600_000 });
  return (
    <Dialog open={open} onClose={onClose} title={t('chat.pickTemplate')}>
      <ul className={s.pickList}>
        {q.data
          ? q.data.map((tp) => (
              <li key={tp.id}>
                <button type="button" onClick={() => (onClose(), navigate(`/templates/${tp.id}`))}>
                  <Icon name={iconFor(tp.icon)} size={20} />
                  <span>
                    <b>{l(tp.name)}</b>
                    <small>{l(tp.description)}</small>
                  </span>
                </button>
              </li>
            ))
          : Array.from({ length: 6 }, (_, i) => (
              <li key={i}>
                <Skeleton h={52} r={12} />
              </li>
            ))}
      </ul>
    </Dialog>
  );
}

export function Composer({ onSend, onStop, busy, disabled, initial = '' }: { onSend: (text: string) => Promise<boolean>; onStop: () => void; busy: boolean; disabled?: boolean; initial?: string }) {
  const { t } = useI18n();
  const p = prefs.use();
  const [text, setText] = useState(initial);
  const [sending, setSending] = useState(false);
  const [styleOpen, setStyleOpen] = useState(false);
  const [pick, setPick] = useState(false);
  const ref = useRef<HTMLTextAreaElement>(null);
  const pop = useRef<HTMLDivElement>(null);
  const trigger = useRef<HTMLButtonElement>(null);
  const coarse = isCoarsePointer();
  const popId = useId();
  const over = text.length > LIMITS.promptMax;
  const canSend = !!text.trim() && !over && !busy && !sending && !disabled;

  // auto-grow up to ~8 lines
  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;
    el.style.height = 'auto';
    el.style.height = Math.min(el.scrollHeight, 200) + 'px';
  }, [text]);

  useEffect(() => {
    if (!styleOpen) return;
    pop.current?.querySelector<HTMLElement>('input:checked, input, select, button:not([aria-haspopup])')?.focus();
    const down = (e: PointerEvent) => !pop.current?.contains(e.target as Node) && setStyleOpen(false);
    document.addEventListener('pointerdown', down);
    return () => document.removeEventListener('pointerdown', down);
  }, [styleOpen]);

  const submit = async (e?: FormEvent) => {
    e?.preventDefault();
    if (!canSend) return;
    setSending(true);
    const ok = await onSend(text.trim());
    setSending(false);
    if (ok) setText('');
    ref.current?.focus();
  };

  return (
    <form className={s.composer} onSubmit={submit}>
      <label htmlFor="composer-input" className="sr-only">
        {t('chat.placeholder')}
      </label>
      <textarea
        id="composer-input"
        ref={ref}
        rows={1}
        value={text}
        placeholder={t('chat.placeholder')}
        aria-describedby="composer-hint"
        aria-invalid={over || undefined}
        onChange={(e) => setText(e.target.value)}
        enterKeyHint={coarse ? 'enter' : 'send'}
        onKeyDown={(e) => {
          if (e.key === 'Enter' && !e.shiftKey && !e.nativeEvent.isComposing && !coarse) {
            e.preventDefault();
            void submit();
          }
        }}
      />
      <div className={s.composerRow}>
        <div className={s.composerTools}>
          <div
            className={s.popWrap}
            ref={pop}
            onBlur={(e) => styleOpen && e.relatedTarget instanceof Node && !e.currentTarget.contains(e.relatedTarget) && setStyleOpen(false)}
            onKeyDown={(e) => {
              if (e.key !== 'Escape' || !styleOpen) return;
              e.stopPropagation();
              setStyleOpen(false);
              trigger.current?.focus();
            }}
          >
            <button ref={trigger} type="button" className={s.styleBtn} aria-expanded={styleOpen} aria-haspopup="true" aria-controls={popId} onClick={() => setStyleOpen((o) => !o)}>
              <Icon name="sliders" size={18} />
              <span>
                {t(`tone.${p.tone}`)} · {t(`length.${p.length}`)}
              </span>
            </button>
            {styleOpen && (
              <div id={popId} className={s.popover} role="group" aria-label={t('chat.style')}>
                <GenControls idPrefix="composer" />
              </div>
            )}
          </div>
          <button type="button" className={s.styleBtn} onClick={() => setPick(true)}>
            <Icon name="file" size={18} />
            <span>{t('chat.templates')}</span>
          </button>
        </div>
        <span id="composer-hint" className={s.hint}>
          {t('chat.hint')}
        </span>
        <span className={`${s.counter} num ${over ? s.counterOver : ''}`} aria-live="off">
          {t('chat.counter', { n: text.length, max: LIMITS.promptMax })}
          {over && <span className="sr-only"> {t('chat.tooLong')}</span>}
        </span>
        {busy ? (
          <button type="button" className={`${s.sendBtn} ${s.stopBtn}`} onClick={onStop} aria-label={t('chat.stop')}>
            <Icon name="stop" size={18} />
            <span>{t('chat.stop')}</span>
          </button>
        ) : (
          <button type="submit" className={s.sendBtn} disabled={!canSend} aria-label={t('chat.send')}>
            <Icon name="send" size={18} />
            <span>{t('chat.send')}</span>
          </button>
        )}
      </div>
      <TemplatePicker open={pick} onClose={() => setPick(false)} />
    </form>
  );
}
