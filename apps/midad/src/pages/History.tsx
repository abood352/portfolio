import { useI18n } from '@pf/core/react/i18n';
import { useQuery } from '@pf/core/react/query';
import { Link, usePageMeta } from '@pf/core/react/router';
import { dismiss, toast } from '@pf/core/react/toast';
import { useEffect, useMemo, useRef, useState } from 'react';
import { addDays, riyadhDate, today } from '../api/util';
import { api } from '../api/services';
import type { Conversation } from '../api/types';
import { errText, relTime, useDebounced } from '../components/docs/lib';
import { Icon } from '../components/Icon';
import { Button, Dialog, EmptyState, ErrorState, Field, Skeleton } from '../components/ui';
import s from './History.module.css';

const UNDO_MS = 6000;
type Tab = 'active' | 'archived';
type Group = 'pinned' | 'today' | 'yesterday' | 'week' | 'older';
const ORDER: Group[] = ['pinned', 'today', 'yesterday', 'week', 'older'];

async function loadAll(archived: boolean, q: string): Promise<Conversation[]> {
  const first = await api.conversations.list({ archived, q, page: 1, limit: 50 });
  const out = [...first.items];
  for (let p = 2; p <= Math.min(first.pages, 6); p++) out.push(...(await api.conversations.list({ archived, q, page: p, limit: 50 })).items);
  return out;
}

export default function History(_props: { params: Record<string, string> }) {
  const { t, lang } = useI18n();
  usePageMeta(t('history.title'), t('app.name'));
  const [tab, setTab] = useState<Tab>('active');
  const [search, setSearch] = useState('');
  const dq = useDebounced(search, 250);
  const q = useQuery<Conversation[]>(`history:${tab}:${dq}`, () => loadAll(tab === 'archived', dq), { staleMs: 0 });

  /** ids hidden while their deletion waits for the undo window */
  const [hidden, setHidden] = useState<Set<string>>(new Set());
  const pending = useRef(new Map<string, ReturnType<typeof setTimeout>>());
  /** undo toasts raised by this page (dismissed when it unmounts) */
  const toasts = useRef(new Set<number>());
  const [selecting, setSelecting] = useState(false);
  const [picked, setPicked] = useState<Set<string>>(new Set());
  const [confirm, setConfirm] = useState<string[] | null>(null);
  const [rename, setRename] = useState<Conversation | null>(null);
  const [name, setName] = useState('');
  const [busy, setBusy] = useState(false);
  const [announce, setAnnounce] = useState('');

  const items = useMemo(() => (q.data ?? []).filter((c) => !hidden.has(c.id)), [q.data, hidden]);

  /** pending deletions are committed when the page goes away */
  useEffect(() => {
    const map = pending.current;
    const tIds = toasts.current;
    return () => {
      tIds.forEach(dismiss);
      tIds.clear();
      for (const [id, tm] of map) {
        clearTimeout(tm);
        void api.conversations.remove(id).catch(() => null);
      }
      map.clear();
    };
  }, []);

  /** a deleted id stays hidden until a refetch no longer returns it (so it cannot flash back before the list updates) */
  useEffect(() => {
    if (!q.data) return;
    const present = new Set(q.data.map((c) => c.id));
    setHidden((h) => {
      const next = new Set([...h].filter((id) => pending.current.has(id) || present.has(id)));
      return next.size === h.size ? h : next;
    });
  }, [q.data]);

  const groups = useMemo(() => {
    const t0 = today();
    const y = addDays(t0, -1);
    const w = addDays(t0, -7);
    const g: Record<Group, Conversation[]> = { pinned: [], today: [], yesterday: [], week: [], older: [] };
    for (const c of items) {
      const d = riyadhDate(Date.parse(c.updatedAt));
      g[c.pinned ? 'pinned' : d >= t0 ? 'today' : d === y ? 'yesterday' : d > w ? 'week' : 'older'].push(c);
    }
    return ORDER.filter((k) => g[k].length).map((k) => [k, g[k]] as const);
  }, [items]);

  const mutate = async (c: Conversation, patch: { pinned?: boolean; archived?: boolean }, msg: string) => {
    try {
      await api.conversations.update(c.id, patch);
      toast(msg);
      setAnnounce(msg);
      q.refetch();
    } catch (e) {
      toast(errText(t, e, lang), { tone: 'err' });
    }
  };

  /** hide now, delete for real after the undo window */
  function softDelete(ids: string[]) {
    setHidden((h) => new Set([...h, ...ids]));
    setPicked(new Set());
    setSelecting(false);
    const tms = ids.map((id) => {
      const tm = setTimeout(async () => {
        pending.current.delete(id);
        try {
          await api.conversations.remove(id);
        } catch (e) {
          toast(errText(t, e, lang), { tone: 'err' });
          setHidden((h) => (h.delete(id), new Set(h))); // not deleted: show it again
        }
        q.refetch(); // the id is un-hidden by the effect above once the refetched list no longer has it
      }, UNDO_MS);
      pending.current.set(id, tm);
      return tm;
    });
    const msg = t('history.deleted', { n: ids.length });
    setAnnounce(msg);
    const toastId = toast(msg, {
      ms: UNDO_MS,
      action: {
        label: t('history.undo'),
        run: () => {
          tms.forEach(clearTimeout);
          ids.forEach((id) => pending.current.delete(id));
          setHidden((h) => {
            const n = new Set(h);
            ids.forEach((id) => n.delete(id));
            return n;
          });
          setAnnounce(t('history.restored'));
        },
      },
    });
    toasts.current.add(toastId);
  }

  async function bulkArchive() {
    setBusy(true);
    const ids = [...picked];
    try {
      const res = await Promise.allSettled(ids.map((id) => api.conversations.update(id, { archived: tab === 'active' })));
      const failed = ids.filter((_, i) => res[i].status === 'rejected');
      const ok = ids.length - failed.length;
      if (ok) toast(t(tab === 'active' ? 'history.archivedN' : 'history.unarchivedN', { n: ok }));
      if (failed.length) {
        const first = res.find((r): r is PromiseRejectedResult => r.status === 'rejected');
        toast(errText(t, first?.reason, lang), { tone: 'err' });
        setPicked(new Set(failed)); // the ones that did not move stay selected for another try
      } else {
        setPicked(new Set());
        setSelecting(false);
      }
    } finally {
      q.refetch(); // some may have changed even when others failed
      setBusy(false);
    }
  }

  async function doRename() {
    if (!rename) return;
    setBusy(true);
    try {
      await api.conversations.update(rename.id, { title: name });
      setRename(null);
      toast(t('history.renamed'));
      q.refetch();
    } catch (e) {
      toast(errText(t, e, lang), { tone: 'err' });
    } finally {
      setBusy(false);
    }
  }

  const toggle = (id: string) =>
    setPicked((p) => {
      const n = new Set(p);
      n.has(id) ? n.delete(id) : n.add(id);
      return n;
    });
  const allPicked = items.length > 0 && items.every((c) => picked.has(c.id));
  const searching = dq.trim().length > 0;
  const none = q.status === 'success' && !items.length;

  return (
    <div className="container">
      <header className={s.head}>
        <h1>{t('history.title')}</h1>
        {items.length > 0 && (
          <Button variant={selecting ? 'primary' : 'ghost'} size="sm" onClick={() => (setSelecting((v) => !v), setPicked(new Set()))} aria-pressed={selecting}>
            <Icon name="check" size={16} /> {selecting ? t('history.done') : t('history.select')}
          </Button>
        )}
      </header>

      <div className={s.tools}>
        <label className={s.search}>
          <span className="sr-only">{t('history.search')}</span>
          <Icon name="search" size={18} />
          <input type="search" value={search} onChange={(e) => setSearch(e.target.value)} placeholder={t('history.search')} enterKeyHint="search" />
        </label>
        <div className={s.tabs} role="group" aria-label={t('history.title')}>
          {(['active', 'archived'] as Tab[]).map((k) => (
            <button key={k} aria-pressed={tab === k} onClick={() => (setTab(k), setPicked(new Set()))}>
              {t(k === 'active' ? 'history.active' : 'history.archived')}
            </button>
          ))}
        </div>
      </div>

      {selecting && (
        <div className={s.bulk} role="region" aria-label={t('history.bulk')}>
          <label className={s.check}>
            <input type="checkbox" checked={allPicked} onChange={() => setPicked(allPicked ? new Set() : new Set(items.map((c) => c.id)))} />
            <span>{t('history.selectAll')}</span>
          </label>
          <b className="num" aria-live="polite">
            {t('history.selected', { n: picked.size })}
          </b>
          <Button variant="ghost" size="sm" disabled={!picked.size} loading={busy} onClick={() => void bulkArchive()}>
            <Icon name="archive" size={16} /> {t(tab === 'active' ? 'history.archive' : 'history.unarchive')}
          </Button>
          <Button variant="danger" size="sm" disabled={!picked.size} onClick={() => setConfirm([...picked])}>
            <Icon name="trash" size={16} /> {t('common.delete')}
          </Button>
        </div>
      )}

      {q.status === 'loading' && !q.data && (
        <div className={s.skels} aria-hidden="true">
          {[0, 1, 2, 3, 4].map((i) => (
            <Skeleton key={i} h={78} r={16} />
          ))}
        </div>
      )}
      {q.status === 'error' && !q.data && <ErrorState error={q.error} onRetry={q.refetch} />}
      {none && (
        <EmptyState
          art={<Icon name={searching ? 'search' : tab === 'archived' ? 'archive' : 'chat'} size={40} />}
          title={searching ? t('history.noResults') : tab === 'archived' ? t('history.emptyArchived') : t('history.empty')}
          body={searching ? t('history.noResultsBody') : tab === 'active' ? t('history.emptyBody') : undefined}
          action={
            !searching && tab === 'active' ? (
              <Link to="/chat" className={s.cta}>
                <Icon name="plus" size={18} /> {t('chat.new')}
              </Link>
            ) : undefined
          }
        />
      )}

      {groups.map(([g, list]) => (
        <section key={g} className={s.group} aria-labelledby={`g-${g}`}>
          <h2 id={`g-${g}`}>
            {g === 'pinned' && <Icon name="pin" size={16} />} {t(`history.g.${g}`)}
          </h2>
          <ul>
            {list.map((c) => (
              <li key={c.id} className={`${s.row} ${picked.has(c.id) ? s.picked : ''}`}>
                {selecting && (
                  <label className={s.pick}>
                    <input type="checkbox" checked={picked.has(c.id)} onChange={() => toggle(c.id)} />
                    <span className="sr-only">{c.title}</span>
                  </label>
                )}
                {selecting ? (
                  <button className={s.body} onClick={() => toggle(c.id)} aria-hidden="true" tabIndex={-1}>
                    <Body c={c} lang={lang} />
                  </button>
                ) : (
                  <Link to={`/chat/${c.id}`} className={s.body}>
                    <Body c={c} lang={lang} />
                  </Link>
                )}
                {!selecting && (
                  <div className={s.acts}>
                    <button onClick={() => (setRename(c), setName(c.title))} aria-label={`${t('history.rename')}: ${c.title}`}>
                      <Icon name="edit" size={18} />
                    </button>
                    {tab === 'active' && (
                      <button onClick={() => void mutate(c, { pinned: !c.pinned }, t(c.pinned ? 'history.unpinned' : 'history.pinnedDone'))} aria-pressed={c.pinned} aria-label={`${t(c.pinned ? 'history.unpin' : 'history.pin')}: ${c.title}`}>
                        <Icon name="pin" size={18} />
                      </button>
                    )}
                    <button onClick={() => void mutate(c, { archived: tab === 'active' }, t(tab === 'active' ? 'history.archivedOne' : 'history.unarchivedOne'))} aria-label={`${t(tab === 'active' ? 'history.archive' : 'history.unarchive')}: ${c.title}`}>
                      <Icon name="archive" size={18} />
                    </button>
                    <button className={s.danger} onClick={() => setConfirm([c.id])} aria-label={`${t('common.delete')}: ${c.title}`}>
                      <Icon name="trash" size={18} />
                    </button>
                  </div>
                )}
              </li>
            ))}
          </ul>
        </section>
      ))}

      <p className="sr-only" role="status" aria-live="polite">
        {announce}
      </p>

      <Dialog open={!!confirm} onClose={() => setConfirm(null)} title={t('common.delete')}>
        <div className={s.confirm}>
          <p>{confirm && confirm.length > 1 ? t('history.deleteAskN', { n: confirm.length }) : t('history.deleteAsk')}</p>
          <small>{t('history.undoNote')}</small>
          <div className={s.confirmRow}>
            <Button variant="ghost" onClick={() => setConfirm(null)}>
              {t('common.cancel')}
            </Button>
            <Button
              variant="danger"
              onClick={() => {
                if (confirm) softDelete(confirm);
                setConfirm(null);
              }}
            >
              <Icon name="trash" size={18} /> {t('common.delete')}
            </Button>
          </div>
        </div>
      </Dialog>

      <Dialog open={!!rename} onClose={() => setRename(null)} title={t('history.rename')}>
        <form
          className={s.confirm}
          onSubmit={(e) => {
            e.preventDefault();
            void doRename();
          }}
        >
          <Field label={t('history.titleLabel')} value={name} onChange={(e) => setName(e.target.value)} maxLength={80} dir="auto" autoFocus required />
          <div className={s.confirmRow}>
            <Button type="button" variant="ghost" onClick={() => setRename(null)}>
              {t('common.cancel')}
            </Button>
            <Button type="submit" loading={busy} disabled={!name.trim()}>
              {t('common.save')}
            </Button>
          </div>
        </form>
      </Dialog>
    </div>
  );
}

function Body({ c, lang }: { c: Conversation; lang: string }) {
  const { t } = useI18n();
  return (
    <>
      <b dir="auto">{c.title}</b>
      <span dir="auto">{c.preview}</span>
      <small>
        {relTime(c.updatedAt, lang)} · {t('common.messages', { n: c.messageCount })}
      </small>
    </>
  );
}
