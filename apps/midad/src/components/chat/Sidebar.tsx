import { useI18n } from '@pf/core/react/i18n';
import { invalidate, useQuery } from '@pf/core/react/query';
import { Link } from '@pf/core/react/router';
import { toast } from '@pf/core/react/toast';
import { useEffect, useRef, useState, type FormEvent } from 'react';
import { api } from '../../api/services';
import type { Conversation } from '../../api/types';
import { Icon } from '../Icon';
import { Button, Dialog, ErrorState, Skeleton } from '../ui';
import s from './chat.module.css';

function Item({ c, active, onNavigate, onChanged, onDelete }: { c: Conversation; active: boolean; onNavigate: () => void; onChanged: (c: Conversation) => void; onDelete: (c: Conversation) => void }) {
  const { t } = useI18n();
  const [renaming, setRenaming] = useState(false);
  const [title, setTitle] = useState(c.title);
  const input = useRef<HTMLInputElement>(null);
  /** set once a rename is finished (saved or cancelled) so Enter + blur, or Escape + blur, never run twice */
  const settled = useRef(false);
  useEffect(() => {
    if (renaming) input.current?.select();
  }, [renaming]);

  const save = async (e?: FormEvent) => {
    e?.preventDefault();
    if (settled.current) return;
    settled.current = true;
    const next = title.trim();
    setRenaming(false);
    if (!next || next === c.title) return setTitle(c.title);
    try {
      onChanged(await api.conversations.update(c.id, { title: next }));
    } catch {
      setTitle(c.title);
      toast(t('error.title'), { tone: 'err' });
    }
  };
  const pin = async () => {
    try {
      onChanged(await api.conversations.update(c.id, { pinned: !c.pinned }));
    } catch {
      toast(t('error.title'), { tone: 'err' });
    }
  };

  if (renaming)
    return (
      <li className={s.convItem}>
        <form onSubmit={save} className={s.renameForm}>
          <label className="sr-only" htmlFor={`rn-${c.id}`}>
            {t('chat.renameLabel')}
          </label>
          <input id={`rn-${c.id}`} ref={input} value={title} maxLength={80} onChange={(e) => setTitle(e.target.value)} onBlur={() => save()}
            onKeyDown={(e) => {
              if (e.key !== 'Escape') return;
              e.stopPropagation();
              settled.current = true;
              setTitle(c.title);
              setRenaming(false);
            }}
          />
        </form>
      </li>
    );
  return (
    <li className={`${s.convItem} ${active ? s.convActive : ''}`}>
      <Link to={`/chat/${c.id}`} className={s.convLink} aria-current={active ? 'page' : undefined} onClick={onNavigate}>
        {c.pinned && <Icon name="pin" size={14} className={s.pinMark} label={t('chat.pinned')} />}
        <span className={s.convTitle}>{c.title}</span>
      </Link>
      <span className={s.convActions}>
        <button type="button" className={s.tool} onClick={pin} aria-label={`${c.pinned ? t('chat.unpin') : t('chat.pin')}: ${c.title}`} title={c.pinned ? t('chat.unpin') : t('chat.pin')} aria-pressed={c.pinned}>
          <Icon name="pin" size={16} />
        </button>
        <button type="button" className={s.tool} onClick={() => ((settled.current = false), setTitle(c.title), setRenaming(true))} aria-label={`${t('chat.rename')}: ${c.title}`} title={t('chat.rename')}>
          <Icon name="edit" size={16} />
        </button>
        <button type="button" className={s.tool} onClick={() => onDelete(c)} aria-label={`${t('chat.delete')}: ${c.title}`} title={t('chat.delete')}>
          <Icon name="trash" size={16} />
        </button>
      </span>
    </li>
  );
}

/** The conversation list: search, pin / rename / delete, new chat. On phones it is a drawer (`open`). */
export function Sidebar({ open, onClose, activeId, onNew, onChanged, onDeleted }: { open: boolean; onClose: () => void; activeId?: string; onNew: () => void; onChanged: (c: Conversation) => void; onDeleted: (id: string) => void }) {
  const { t } = useI18n();
  const [term, setTerm] = useState('');
  const [q, setQ] = useState('');
  const [del, setDel] = useState<Conversation | null>(null);
  const [deleting, setDeleting] = useState(false);
  const ref = useRef<HTMLElement>(null);
  useEffect(() => {
    const id = setTimeout(() => setQ(term.trim()), 250);
    return () => clearTimeout(id);
  }, [term]);
  const list = useQuery(`convs:${q}`, () => api.conversations.list({ q, limit: 50 }), { staleMs: 10_000 });

  // the drawer takes focus when it opens, gives it back to the opener when it closes, and closes with Escape from anywhere
  const opener = useRef<HTMLElement | null>(null);
  useEffect(() => {
    if (!open) return;
    opener.current = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    ref.current?.querySelector<HTMLElement>('a, input, button')?.focus();
    const key = (e: KeyboardEvent) => {
      if (e.key !== 'Escape' || e.defaultPrevented || document.querySelector('dialog[open]')) return;
      onClose();
    };
    document.addEventListener('keydown', key);
    return () => {
      document.removeEventListener('keydown', key);
      const o = opener.current;
      opener.current = null;
      if (o?.isConnected) requestAnimationFrame(() => o.focus());
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps -- only when the drawer opens or closes
  }, [open]);

  const changed = (c: Conversation) => (onChanged(c), invalidate('convs'));
  const remove = async () => {
    if (!del) return;
    setDeleting(true);
    try {
      await api.conversations.remove(del.id);
      onDeleted(del.id);
      invalidate('convs');
      setDel(null);
    } catch {
      toast(t('error.title'), { tone: 'err' });
    } finally {
      setDeleting(false);
    }
  };

  const items = list.data?.items ?? [];
  return (
    <>
      {open && <button type="button" className={s.backdrop} tabIndex={-1} aria-label={t('chat.listClose')} onClick={onClose} />}
      <aside ref={ref} className={`${s.side} ${open ? s.sideOpen : ''}`} aria-label={t('chat.list')}>
        <div className={s.sideHead}>
          <Button block onClick={() => (onNew(), onClose())}>
            <Icon name="plus" size={18} /> {t('chat.new')}
          </Button>
          <button type="button" className={`${s.tool} ${s.sideClose}`} onClick={onClose} aria-label={t('chat.listClose')}>
            <Icon name="x" size={20} />
          </button>
        </div>
        <div className={s.searchWrap}>
          <Icon name="search" size={18} />
          <input type="search" value={term} onChange={(e) => setTerm(e.target.value)} placeholder={t('chat.search')} aria-label={t('chat.search')} />
        </div>
        <div className={s.convScroll}>
          {list.status === 'loading' && (
            <div className={s.convSkel} aria-hidden="true">
              {[0, 1, 2, 3, 4].map((i) => (
                <Skeleton key={i} h={44} r={12} />
              ))}
            </div>
          )}
          {list.status === 'error' && <ErrorState compact error={list.error} onRetry={list.refetch} />}
          {list.status === 'success' && items.length === 0 && <p className={s.convEmpty}>{q ? t('chat.noResults') : t('chat.noConvs')}</p>}
          {items.length > 0 && (
            <ul className={s.convList}>
              {items.map((c) => (
                <Item key={c.id} c={c} active={c.id === activeId} onNavigate={onClose} onChanged={changed} onDelete={setDel} />
              ))}
            </ul>
          )}
        </div>
      </aside>
      <Dialog open={!!del} onClose={() => setDel(null)} title={t('chat.delete')}>
        <p className={s.confirmText}>{t('chat.deleteAsk', { title: del?.title ?? '' })}</p>
        <div className={s.confirmRow}>
          <Button variant="ghost" onClick={() => setDel(null)}>
            {t('common.cancel')}
          </Button>
          <Button variant="danger" loading={deleting} onClick={remove}>
            {t('chat.delete')}
          </Button>
        </div>
      </Dialog>
    </>
  );
}
