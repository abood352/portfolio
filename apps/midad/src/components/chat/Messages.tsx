import { useI18n } from '@pf/core/react/i18n';
import { useEffect, useRef, useState, type FormEvent } from 'react';
import { toPlain } from '../../api/blocks';
import { CHAT_ACTIONS, type ChatAction, type Message } from '../../api/types';
import { Icon } from '../Icon';
import { MidadMark } from '../Shell';
import { Rich } from './Rich';
import type { useChatSession } from './useChatSession';
import { CopyButton, isCoarsePointer } from './util';
import s from './chat.module.css';

type Session = ReturnType<typeof useChatSession>;
const CHIPS = CHAT_ACTIONS.filter((a) => a !== 'continue');

function Branches({ m, onSwitch }: { m: Message; onSwitch: (id: string) => void }) {
  const { t } = useI18n();
  const n = m.siblings.length;
  if (n < 2) return null;
  const i = Math.max(0, m.siblings.indexOf(m.id));
  return (
    <div className={s.branches} role="group" aria-label={t('chat.branch', { i: i + 1, n })}>
      <button type="button" className={s.tool} disabled={i <= 0} onClick={() => onSwitch(m.siblings[i - 1])} aria-label={t('chat.prevVersion')}>
        <Icon name="chevron-start" size={16} />
      </button>
      <span className="num" dir="ltr" aria-hidden="true">
        {i + 1} / {n}
      </span>
      <button type="button" className={s.tool} disabled={i >= n - 1} onClick={() => onSwitch(m.siblings[i + 1])} aria-label={t('chat.nextVersion')}>
        <Icon name="chevron-end" size={16} />
      </button>
    </div>
  );
}

function UserMessage({ m, c, locked }: { m: Message; c: Session; locked: boolean }) {
  const { t } = useI18n();
  const [editing, setEditing] = useState(false);
  const [text, setText] = useState(m.content);
  const ref = useRef<HTMLTextAreaElement>(null);
  useEffect(() => {
    if (editing) {
      ref.current?.focus();
      ref.current?.setSelectionRange(text.length, text.length);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps -- focus once when editing starts
  }, [editing]);
  const submit = async (e: FormEvent) => {
    e.preventDefault();
    if (!text.trim() || text === m.content) return setEditing(false);
    if (await c.edit(m.id, text.trim())) setEditing(false);
  };
  return (
    <article className={`${s.msg} ${s.user}`} aria-label={t('chat.you')}>
      {editing ? (
        <form className={s.editForm} onSubmit={submit}>
          <label className="sr-only" htmlFor={`edit-${m.id}`}>
            {t('chat.editing')}
          </label>
          <textarea
            id={`edit-${m.id}`}
            ref={ref}
            value={text}
            rows={3}
            maxLength={4000}
            enterKeyHint={isCoarsePointer() ? 'enter' : 'send'}
            onChange={(e) => setText(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Escape') setEditing(false);
              if (e.key === 'Enter' && !e.shiftKey && !e.nativeEvent.isComposing && !isCoarsePointer()) submit(e);
            }}
          />
          <div className={s.editRow}>
            <button type="button" className={s.btnGhost} onClick={() => (setText(m.content), setEditing(false))}>
              {t('common.cancel')}
            </button>
            <button type="submit" className={s.btnSolid} disabled={!text.trim()}>
              {t('chat.sendEdit')}
            </button>
          </div>
        </form>
      ) : (
        <>
          <div className={s.userBubble}>{m.content}</div>
          <div className={s.tools}>
            <Branches m={m} onSwitch={c.switchBranch} />
            <CopyButton text={() => m.content} label={t('common.copy')} />
            {!locked && (
              <button type="button" className={s.tool} onClick={() => (setText(m.content), setEditing(true))} aria-label={t('chat.edit')} title={t('chat.edit')}>
                <Icon name="edit" size={18} />
              </button>
            )}
          </div>
        </>
      )}
    </article>
  );
}

function Feedback({ m, c }: { m: Message; c: Session }) {
  const { t } = useI18n();
  const [asking, setAsking] = useState(false);
  const [reason, setReason] = useState('');
  const [thanks, setThanks] = useState(false);
  const v = m.feedback?.value;
  const downBtn = useRef<HTMLButtonElement>(null);
  /** close the reason form and put focus back on the thumb-down button that opened it */
  const closeAsk = () => {
    setAsking(false);
    setReason('');
    requestAnimationFrame(() => downBtn.current?.focus());
  };
  const up = async () => {
    setAsking(false);
    await c.feedback(m, v === 'up' ? null : 'up');
  };
  const down = async () => {
    if (v === 'down') {
      setAsking(false);
      return void (await c.feedback(m, null));
    }
    if (await c.feedback(m, 'down')) setAsking(true);
  };
  const sendReason = async (e: FormEvent) => {
    e.preventDefault();
    if (reason.trim() && (await c.feedback(m, 'down', reason.trim()))) setThanks(true);
    closeAsk();
  };
  return (
    <>
      <button type="button" className={s.tool} aria-pressed={v === 'up'} onClick={up} aria-label={t('chat.like')} title={t('chat.like')}>
        <Icon name="thumb" size={18} />
      </button>
      <button ref={downBtn} type="button" className={s.tool} aria-pressed={v === 'down'} onClick={down} aria-label={t('chat.dislike')} title={t('chat.dislike')}>
        <Icon name="thumb" size={18} className={s.thumbDown} />
      </button>
      {asking && (
        <form className={s.reason} onSubmit={sendReason} onKeyDown={(e) => e.key === 'Escape' && (e.stopPropagation(), closeAsk())}>
          <label className="sr-only" htmlFor={`why-${m.id}`}>
            {t('chat.reason')}
          </label>
          <input id={`why-${m.id}`} value={reason} maxLength={300} onChange={(e) => setReason(e.target.value)} placeholder={t('chat.reason')} autoFocus />
          <button type="submit" className={s.btnSolid} disabled={!reason.trim()}>
            {t('chat.reasonSend')}
          </button>
        </form>
      )}
      <span className={s.thanks} role="status">
        {thanks && !asking ? t('chat.thanks') : ''}
      </span>
    </>
  );
}

function BotMessage({ m, live, c }: { m: Message; live: boolean; c: Session }) {
  const { t } = useI18n();
  const { run } = c;
  const text = live ? run.text : (c.overrides[m.id] ?? m.content);
  const status = live ? (run.status === 'idle' ? 'streaming' : run.status) : m.status;
  const writing = live && status === 'streaming';
  const ready = !live && (m.status === 'done' || m.status === 'stopped');
  const out = c.results[m.id];
  const busyHere = c.busy?.id === m.id;
  return (
    <article className={`${s.msg} ${s.bot}`} aria-label={t('chat.bot')} aria-busy={writing || undefined}>
      <div className={s.botHead}>
        <MidadMark size={24} />
        <b>{t('chat.bot')}</b>
        {c.overrides[m.id] && <span className={s.tag}>{t('chat.edited')}</span>}
      </div>
      <div className={`${s.botBody} ${status === 'refused' ? s.refused : ''}`}>
        {writing && !text && (
          <p className={s.thinking}>
            <span className={s.dots} aria-hidden="true" />
            {t('chat.thinking')}
          </p>
        )}
        {text && <Rich md={text} live={writing} />}
        {status === 'refused' && <p className={s.note}><Icon name="shield" size={16} /> {t('chat.refusedNote')}</p>}
        {status === 'stopped' && !writing && <p className={s.note}>{t('chat.stopped')}</p>}
        {live && status === 'interrupted' && (
          <div className={`${s.note} ${s.noteWarn}`} role="alert">
            <Icon name="cloud-off" size={18} />
            <span>{t('chat.interrupted')}</span>
            <button type="button" className={s.btnSolid} onClick={c.resume}>
              <Icon name="play" size={16} /> {t('chat.resume')}
            </button>
          </div>
        )}
        {live && status === 'error' && (
          <div className={`${s.note} ${s.noteWarn}`} role="alert">
            <Icon name="alert" size={18} />
            <span>{t('chat.errored')}</span>
            <button type="button" className={s.btnSolid} onClick={c.retryStream}>
              <Icon name="refresh" size={16} /> {t('chat.retryStream')}
            </button>
          </div>
        )}
        {!live && (m.status === 'error' || m.status === 'pending' || m.status === 'streaming') && (
          <div className={`${s.note} ${s.noteWarn}`} role="status">
            <Icon name="alert" size={18} />
            <span>{m.status === 'error' ? t('chat.errored') : t('chat.unfinished')}</span>
            <button type="button" className={s.btnSolid} onClick={() => c.regenerate(m.id)}>
              <Icon name="refresh" size={16} /> {t('chat.regenerate')}
            </button>
          </div>
        )}
      </div>

      {ready && (
        <>
          <div className={s.tools}>
            <Branches m={m} onSwitch={c.switchBranch} />
            <CopyButton text={() => toPlain(text)} label={t('common.copy')} />
            <button type="button" className={s.tool} onClick={() => c.regenerate(m.id)} disabled={c.streaming} aria-label={t('chat.regenerate')} title={t('chat.regenerate')}>
              <Icon name="refresh" size={18} />
            </button>
            <Feedback m={m} c={c} />
            {c.overrides[m.id] && (
              <button type="button" className={s.linkBtn} onClick={() => c.restore(m.id)}>
                {t('chat.restore')}
              </button>
            )}
          </div>
          {m.status === 'done' && (
            <div className={s.chips} role="group" aria-label={t('chat.actions')}>
              {CHIPS.map((a: ChatAction) => (
                <button key={a} type="button" className={s.chip} disabled={!!c.busy || c.quotaOut} aria-busy={(busyHere && c.busy?.action === a) || undefined} onClick={() => c.runAction(m, a)}>
                  {busyHere && c.busy?.action === a ? t('chat.actionRunning') : t(`action.${a}`)}
                </button>
              ))}
            </div>
          )}
          {out && (
            <section className={s.result} aria-label={t('chat.actionDone', { action: t(`action.${out.action}`) })}>
              <header>
                <b>{t('chat.actionDone', { action: t(`action.${out.action}`) })}</b>
                {out.changes > 0 && <span className={s.tag}>{t('chat.changes', { n: out.changes })}</span>}
              </header>
              <Rich md={out.text} />
              <div className={s.resultBtns}>
                <button type="button" className={s.btnSolid} onClick={() => c.applyResult(m, 'replace')}>
                  {t('chat.replace')}
                </button>
                <button type="button" className={s.btnGhost} onClick={() => c.applyResult(m, 'append')}>
                  {t('chat.append')}
                </button>
                <CopyButton text={() => toPlain(out.text)} label={t('common.copy')} />
                <button type="button" className={s.linkBtn} onClick={() => c.dismissResult(m.id)}>
                  {t('chat.dismiss')}
                </button>
              </div>
            </section>
          )}
        </>
      )}
    </article>
  );
}

/** One conversation turn: the user's message or the assistant's answer (live while streaming). */
export function MessageRow({ m, live, c, locked }: { m: Message; live: boolean; c: Session; locked: boolean }) {
  return m.role === 'user' ? <UserMessage m={m} c={c} locked={locked} /> : <BotMessage m={m} live={live} c={c} />;
}
