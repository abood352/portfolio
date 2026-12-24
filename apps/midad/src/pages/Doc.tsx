import { ApiError } from '@pf/core/http';
import { useI18n } from '@pf/core/react/i18n';
import { useQuery } from '@pf/core/react/query';
import { Link, usePageMeta } from '@pf/core/react/router';
import { toast } from '@pf/core/react/toast';
import { useCallback, useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { toPlain } from '../api/blocks';
import { api } from '../api/services';
import { wordCount } from '../api/text';
import { LIMITS, type ChatAction, type Doc as DocT, type DocAiResult, type DocVersion } from '../api/types';
import { AiPreview } from '../components/docs/AiPreview';
import { download, errText, useOnline } from '../components/docs/lib';
import { VersionPanel } from '../components/docs/VersionPanel';
import { Icon } from '../components/Icon';
import { Button, Dialog, EmptyState, ErrorState, Skeleton } from '../components/ui';
import { useRequireUser } from '../state/guard';
import s from './DocsEditor.module.css';

const ACTIONS: ChatAction[] = ['shorten', 'expand', 'formalize', 'rephrase', 'fix', 'translate'];
type Status = 'saved' | 'saving' | 'unsaved' | 'offline' | 'error';
const draftKey = (id: string) => `midad-draft-${id}`;
/** a local draft remembers which server copy (updatedAt) it was written on top of */
interface Draft {
  title: string;
  text: string;
  base?: string;
}
/** a failed save that retrying cannot fix (a 4xx answer), as opposed to being offline or a 5xx */
const permanent = (e: unknown) => e instanceof ApiError && e.status >= 400 && e.status < 500;
const mod = (e: KeyboardEvent) => e.ctrlKey || e.metaKey;

export default function Doc({ params }: { params: { id: string } }) {
  const id = params.id;
  const { t, lang, dir } = useI18n();
  const user = useRequireUser(`/docs/${id}`);
  const online = useOnline();

  const [phase, setPhase] = useState<'loading' | 'ready' | 'missing' | 'error'>('loading');
  const [loadErr, setLoadErr] = useState<ApiError>();
  const [title, setTitle] = useState('');
  const [text, setText] = useState('');
  const [status, setStatus] = useState<Status>('saved');
  const [sel, setSel] = useState({ start: 0, end: 0 });
  const [aiBusy, setAiBusy] = useState<ChatAction | null>(null);
  const [preview, setPreview] = useState<DocAiResult | null>(null);
  const [lastAi, setLastAi] = useState<{ before: string; after: string } | null>(null);
  const [revBusy, setRevBusy] = useState(false);
  const [panel, setPanel] = useState(false);
  const [restoring, setRestoring] = useState<string | null>(null);
  const [menu, setMenu] = useState(false);
  const [help, setHelp] = useState(false);
  const [announce, setAnnounce] = useState('');
  const [conflict, setConflict] = useState<Draft | null>(null);

  const taRef = useRef<HTMLTextAreaElement>(null);
  const histBtn = useRef<HTMLButtonElement>(null);
  const latest = useRef({ title: '', text: '' });
  const server = useRef({ title: '', text: '' });
  /** updatedAt of the server copy the editor is based on */
  const base = useRef('');
  /** the last value the server refused for each field: not sent again until it changes */
  const rejected = useRef<{ title?: string; text?: string }>({});
  const reportSave = useRef<(e: unknown) => void>(() => {});
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);
  const running = useRef<Promise<boolean> | null>(null);

  usePageMeta(title || t('docs.untitled'), t('app.name'));

  const vq = useQuery<DocVersion[]>(panel ? `docs:${id}:versions` : null, () => api.docs.versions(id), { staleMs: 0 });

  const adopt = useCallback((d: DocT) => {
    server.current = { title: d.title, text: d.content };
    latest.current = { title: d.title, text: d.content };
    base.current = d.updatedAt;
    rejected.current = {};
    setTitle(d.title);
    setText(d.content);
    try {
      localStorage.removeItem(draftKey(d.id));
    } catch {
      /* ignore */
    }
    setStatus('saved');
  }, []);

  /* load (and recover an unsaved local draft) */
  useEffect(() => {
    if (!user) return;
    let alive = true;
    setPhase('loading');
    api.docs
      .get(id)
      .then((d) => {
        if (!alive) return;
        let raw: string | null = null;
        try {
          raw = localStorage.getItem(draftKey(id)); // read before adopt() clears it
        } catch {
          /* ignore */
        }
        adopt(d);
        setPhase('ready');
        try {
          const dr = raw ? (JSON.parse(raw) as Draft) : null;
          if (dr && typeof dr.text === 'string' && typeof dr.title === 'string' && (dr.text !== d.content || dr.title !== d.title)) {
            if (dr.base && dr.base !== d.updatedAt) {
              // the document changed on the server after this draft was started: ask which one to keep
              localStorage.setItem(draftKey(id), raw!);
              setConflict(dr);
              return;
            }
            latest.current = { title: dr.title, text: dr.text };
            setTitle(dr.title);
            setText(dr.text);
            setStatus('unsaved');
            schedule();
          }
        } catch {
          /* ignore */
        }
      })
      .catch((e: ApiError) => {
        if (!alive) return;
        setLoadErr(e);
        setPhase(e.status === 404 ? 'missing' : 'error');
      });
    return () => {
      alive = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [id, user?.id]);

  /** Saves until the server has what the editor has. One loop at a time; new edits are picked up by the next round. */
  const flush = useCallback((): Promise<boolean> => {
    clearTimeout(timer.current);
    if (!running.current) {
      running.current = (async () => {
        try {
          for (;;) {
            const cur = latest.current;
            const same = cur.text === server.current.text && (cur.title === server.current.title || !cur.title.trim());
            if (same) {
              try {
                localStorage.removeItem(draftKey(id));
              } catch {
                /* ignore */
              }
              setStatus('saved');
              return true;
            }
            const needText = cur.text !== server.current.text && cur.text !== rejected.current.text;
            const needTitle = !!cur.title.trim() && cur.title !== server.current.title && cur.title !== rejected.current.title;
            if (!needText && !needTitle) {
              // only values the server already refused are left: stop here instead of retrying forever
              setStatus('error');
              return false;
            }
            setStatus('saving');
            let transient = false;
            // content and title are saved separately so one failing does not block the other
            for (const field of ['text', 'title'] as const) {
              if (field === 'text' ? !needText : !needTitle) continue;
              try {
                const d = await api.docs.save(id, field === 'text' ? { content: cur.text } : { title: cur.title });
                if (field === 'text') server.current = { ...server.current, text: d.content };
                else server.current = { ...server.current, title: d.title };
                base.current = d.updatedAt;
              } catch (e) {
                if (permanent(e)) {
                  rejected.current = { ...rejected.current, [field]: field === 'text' ? cur.text : cur.title };
                  reportSave.current(e);
                } else transient = true;
              }
            }
            if (transient) {
              setStatus(!navigator.onLine ? 'offline' : 'error');
              return false;
            }
          }
        } finally {
          running.current = null;
        }
      })();
    }
    return running.current;
  }, [id]);

  function schedule() {
    clearTimeout(timer.current);
    timer.current = setTimeout(() => void flush(), 900);
  }

  const edit = (patch: Partial<{ title: string; text: string }>) => {
    latest.current = { ...latest.current, ...patch };
    try {
      localStorage.setItem(draftKey(id), JSON.stringify({ ...latest.current, base: base.current } satisfies Draft));
    } catch {
      /* ignore */
    }
    setStatus('unsaved');
    schedule();
  };

  /* retry when the connection returns, or periodically while a save is failing */
  useEffect(() => {
    if (status !== 'offline' && status !== 'error') return;
    if (online && status === 'offline') void flush();
    const tm = setTimeout(() => void flush(), 7000);
    return () => clearTimeout(tm);
  }, [status, online, flush]);

  /* flush on leaving */
  useEffect(() => {
    const out = () => void flush();
    const vis = () => document.visibilityState === 'hidden' && out();
    window.addEventListener('pagehide', out);
    document.addEventListener('visibilitychange', vis);
    return () => {
      window.removeEventListener('pagehide', out);
      document.removeEventListener('visibilitychange', vis);
      void flush();
    };
  }, [flush]);

  const say = (m: string) => setAnnounce(m);
  const fail = (e: unknown) => toast(errText(t, e, lang), { tone: 'err' });
  reportSave.current = fail;
  /** why a pre-action save did not go through */
  const notSaved = () => toast(!navigator.onLine || status === 'offline' ? t('docs.offlineMsg') : t('docs.saveFailed'), { tone: 'err' });

  const keepMine = () => {
    if (!conflict) return;
    latest.current = { title: conflict.title, text: conflict.text };
    setTitle(conflict.title);
    setText(conflict.text);
    setConflict(null);
    setStatus('unsaved');
    schedule();
  };
  const useServer = () => {
    try {
      localStorage.removeItem(draftKey(id));
    } catch {
      /* ignore */
    }
    setConflict(null);
    say(t('docs.conflict.usedServer'));
  };

  const hasSel = text.slice(sel.start, sel.end).trim().length > 0;
  const canUndo = !!lastAi && text === lastAi.after;

  async function runAction(action: ChatAction) {
    if (aiBusy) return;
    if (!hasSel) {
      toast(t('docs.selectHint'), { tone: 'info' });
      taRef.current?.focus();
      return;
    }
    setAiBusy(action);
    setPreview(null);
    try {
      if (!(await flush())) {
        notSaved();
        return;
      }
      const before = latest.current.text;
      const beforeTitle = latest.current.title;
      const r = await api.docs.ai(id, { action, start: sel.start, end: sel.end });
      server.current = { title: r.doc.title, text: r.doc.content };
      base.current = r.doc.updatedAt;
      if (latest.current.text !== before || latest.current.title !== beforeTitle) {
        // the user typed while the AI worked: keep what they typed (it is saved next), do not overwrite it with the server text
        if (latest.current.title === beforeTitle) latest.current = { ...latest.current, title: r.doc.title };
        setStatus('unsaved');
        schedule();
        toast(t('docs.aiSkipped'), { tone: 'info' });
        if (panel) vq.refetch();
        return;
      }
      latest.current = { title: r.doc.title, text: r.doc.content };
      setTitle(r.doc.title);
      setText(r.doc.content);
      setStatus('saved');
      setSel({ start: 0, end: 0 });
      setPreview(r);
      setLastAi({ before, after: r.doc.content });
      say(t('docs.aiDone'));
      if (panel) vq.refetch();
    } catch (e) {
      fail(e);
    } finally {
      setAiBusy(null);
    }
  }

  async function revert() {
    if (revBusy) return;
    if (!lastAi || !canUndo) {
      // nothing left to undo (the text was edited since): rejecting still closes the preview
      setPreview(null);
      taRef.current?.focus();
      return;
    }
    setRevBusy(true);
    try {
      const d = await api.docs.save(id, { content: lastAi.before });
      adopt(d);
      setLastAi(null);
      setPreview(null);
      say(t('docs.undone'));
      toast(t('docs.undone'));
      if (panel) vq.refetch();
      taRef.current?.focus();
    } catch (e) {
      fail(e);
    } finally {
      setRevBusy(false);
    }
  }

  async function snapshot() {
    if (!(await flush())) return notSaved();
    try {
      await api.docs.save(id, { snapshot: true });
      toast(t('docs.snapshotDone'));
      if (panel) vq.refetch();
    } catch (e) {
      fail(e);
    }
  }

  async function restore(v: DocVersion) {
    setRestoring(v.id);
    try {
      if (!(await flush())) return notSaved();
      const d = await api.docs.restore(id, v.id);
      adopt(d);
      setLastAi(null);
      setPreview(null);
      toast(t('docs.restored'));
      vq.refetch();
    } catch (e) {
      fail(e);
    } finally {
      setRestoring(null);
    }
  }

  async function exportAs(kind: 'copy' | 'txt' | 'md') {
    setMenu(false);
    try {
      if (kind === 'copy') {
        await navigator.clipboard.writeText(latest.current.text);
        toast(t('common.copied'));
        return;
      }
      if (!(await flush())) return notSaved();
      const f = await api.docs.export(id, kind);
      download(f.filename, f.mime, f.content);
      toast(t('docs.exported', { name: f.filename }));
    } catch (e) {
      fail(e);
    }
  }

  const closePanel = () => {
    setPanel(false);
    histBtn.current?.focus();
  };

  /* keyboard shortcuts */
  const kb = useRef<(e: KeyboardEvent) => void>(() => {});
  kb.current = (e) => {
    // AltGr is reported as Ctrl+Alt on Windows: never treat it as a shortcut, so typing characters on AltGr layouts keeps working
    if (!mod(e) || phase !== 'ready' || e.isComposing || e.getModifierState('AltGraph') || e.altKey) return;
    if (document.querySelector('dialog[open]')) return;
    if (e.code === 'KeyS' && !e.shiftKey) (e.preventDefault(), void snapshot());
    else if (e.shiftKey && e.code === 'KeyU') (e.preventDefault(), void revert());
    else if (e.shiftKey && e.code === 'KeyH') (e.preventDefault(), panel ? closePanel() : setPanel(true));
    else if (e.code === 'Slash') (e.preventDefault(), setHelp(true));
    else if (e.ctrlKey && !e.metaKey && e.shiftKey && /^Digit[1-6]$/.test(e.code)) (e.preventDefault(), void runAction(ACTIONS[Number(e.code.slice(5)) - 1]));
  };
  useEffect(() => {
    const h = (e: KeyboardEvent) => kb.current(e);
    window.addEventListener('keydown', h);
    return () => window.removeEventListener('keydown', h);
  }, []);

  if (!user) return null;

  if (phase === 'loading')
    return (
      <div className="container" style={{ paddingBlock: 28, display: 'grid', gap: 14 }} aria-busy="true">
        <Skeleton w="50%" h={34} r={10} />
        <Skeleton h={320} r={18} />
      </div>
    );
  if (phase === 'missing')
    return (
      <div className="container" style={{ paddingBlock: 48 }}>
        <EmptyState
          art={<Icon name="file" size={40} />}
          title={t('docs.missing')}
          action={
            <Link to="/docs" className={s.linkBtn}>
              {t('docs.title')}
            </Link>
          }
        />
      </div>
    );
  if (phase === 'error')
    return (
      <div className="container" style={{ paddingBlock: 48 }}>
        <ErrorState error={loadErr} onRetry={() => location.reload()} />
      </div>
    );

  const words = wordCount(text);
  const statusText = { saved: t('docs.saved'), saving: t('docs.saving'), unsaved: t('docs.unsaved'), offline: t('docs.offline'), error: t('docs.saveFailed') }[status];
  const isMac = typeof navigator !== 'undefined' && /Mac|iPhone|iPad/.test(navigator.platform);
  const M = isMac ? '⌘' : 'Ctrl';

  return (
    <div className={s.page}>
      <div className={s.bar}>
        <Link to="/docs" className={s.iconBtn} aria-label={t('docs.back')}>
          <Icon name="arrow-start" size={20} />
        </Link>
        <input
          className={s.title}
          value={title}
          maxLength={LIMITS.titleMax}
          dir="auto"
          aria-label={t('docs.titleLabel')}
          placeholder={t('docs.untitled')}
          readOnly={!!aiBusy || revBusy || !!conflict}
          onChange={(e) => {
            setTitle(e.target.value);
            edit({ title: e.target.value });
          }}
          onBlur={() => {
            if (!title.trim()) {
              setTitle(server.current.title);
              edit({ title: server.current.title });
            }
          }}
        />
        <span className={`${s.status} ${s['st_' + status]}`}>
          <span className={s.dot} aria-hidden="true" />
          {statusText}
          {(status === 'offline' || status === 'error') && (
            <button onClick={() => void flush()} className={s.retry}>
              {t('common.retry')}
            </button>
          )}
        </span>
        <button ref={histBtn} className={`${s.iconBtn} ${panel ? s.on : ''}`} onClick={() => (panel ? closePanel() : setPanel(true))} aria-expanded={panel} aria-label={t('docs.history')} title={`${t('docs.history')} (${M}+Shift+H)`}>
          <Icon name="history" size={20} />
        </button>
        <button className={s.iconBtn} onClick={() => void snapshot()} aria-label={t('docs.snapshot')} title={`${t('docs.snapshot')} (${M}+S)`}>
          <Icon name="check" size={20} />
        </button>
        <div
          className={s.menuWrap}
          onBlur={(e) => !e.currentTarget.contains(e.relatedTarget as Node) && setMenu(false)}
          onKeyDown={(e) => e.key === 'Escape' && menu && (e.stopPropagation(), setMenu(false))}
        >
          <button className={`${s.iconBtn} ${menu ? s.on : ''}`} onClick={() => setMenu((m) => !m)} aria-expanded={menu} aria-haspopup="true" aria-label={t('docs.export')} title={t('docs.export')}>
            <Icon name="download" size={20} />
          </button>
          {menu && (
            <div className={s.menu} role="group" aria-label={t('docs.export')}>
              <button onClick={() => void exportAs('copy')}>
                <Icon name="copy" size={18} /> {t('docs.export.copy')}
              </button>
              <button onClick={() => void exportAs('txt')}>
                <Icon name="file" size={18} /> {t('docs.export.txt')}
              </button>
              <button onClick={() => (setMenu(false), window.print())}>
                <Icon name="file" size={18} /> {t('docs.export.print')}
              </button>
              <button onClick={() => void exportAs('md')}>
                <Icon name="file" size={18} /> {t('docs.export.md')}
              </button>
            </div>
          )}
        </div>
        <button className={s.iconBtn} onClick={() => setHelp(true)} aria-label={t('docs.shortcuts')} title={`${t('docs.shortcuts')} (${M}+/)`}>
          <Icon name="info" size={20} />
        </button>
      </div>

      {conflict && (
        <div className={s.conflict} role="alert">
          <div>
            <b>{t('docs.conflict.title')}</b>
            <p>{t('docs.conflict.body')}</p>
          </div>
          <Button size="sm" onClick={keepMine}>
            {t('docs.conflict.mine')}
          </Button>
          <Button size="sm" variant="ghost" onClick={useServer}>
            {t('docs.conflict.server')}
          </Button>
        </div>
      )}

      <div className={s.canvas}>
        <textarea
          ref={taRef}
          className={s.paper}
          value={text}
          dir={text.trim() ? 'auto' : dir}
          maxLength={LIMITS.docMax}
          spellCheck
          lang={lang}
          readOnly={!!aiBusy || revBusy || !!conflict}
          aria-busy={!!aiBusy}
          aria-label={t('docs.editorLabel')}
          aria-describedby="doc-hint"
          placeholder={t('docs.placeholder')}
          onChange={(e) => {
            setText(e.target.value);
            edit({ text: e.target.value });
            setSel({ start: e.target.selectionStart, end: e.target.selectionEnd });
          }}
          onSelect={(e) => setSel({ start: e.currentTarget.selectionStart, end: e.currentTarget.selectionEnd })}
        />
      </div>

      <div className={s.dock}>
        {preview && <AiPreview result={preview} busy={revBusy} onAccept={() => (setPreview(null), taRef.current?.focus())} onReject={() => void revert()} />}
        <div className={s.actions} role="toolbar" aria-label={t('docs.actions')} onMouseDown={(e) => e.target instanceof HTMLElement && e.target.closest('button') && e.preventDefault()}>
          {ACTIONS.map((a, i) => (
            <button key={a} className={s.act} disabled={!!aiBusy} aria-disabled={!hasSel || undefined} aria-busy={aiBusy === a} onClick={() => void runAction(a)} title={`Ctrl+Shift+${i + 1}`}>
              {aiBusy === a ? <span className={s.spin} aria-hidden="true" /> : null}
              {t(`action.${a}`)}
            </button>
          ))}
        </div>
        <div className={s.meta}>
          <span id="doc-hint">{hasSel ? t('docs.selected', { n: text.slice(sel.start, sel.end).length }) : t('docs.selectHint')}</span>
          <span className={`${s.counts} num`}>
            {t('common.words', { n: words })} · {t('docs.chars', { n: text.length })}
            {text.length > LIMITS.docMax * 0.9 && <b> / {LIMITS.docMax}</b>}
          </span>
          {canUndo && (
            <Button variant="ghost" size="sm" onClick={() => void revert()} loading={revBusy}>
              <Icon name="repeat" size={16} /> {t('docs.undoAi')}
            </Button>
          )}
        </div>
      </div>

      {createPortal(
        <article className="print-sheet" dir="rtl" lang="ar">
          <h1>{title}</h1>
          <p>{new Intl.DateTimeFormat('ar-SA-u-ca-gregory-nu-latn', { dateStyle: 'long' }).format(new Date())}</p>
          <div>{toPlain(text)}</div>
        </article>,
        document.body,
      )}

      <p className="sr-only" role="status" aria-live="polite">
        {announce || statusText}
      </p>

      {panel && <VersionPanel versions={vq.data} loading={vq.status === 'loading'} failed={vq.status === 'error' && !vq.data} current={text} busyId={restoring} onRestore={(v) => void restore(v)} onRetry={vq.refetch} onClose={closePanel} />}

      <Dialog open={help} onClose={() => setHelp(false)} title={t('docs.shortcuts')}>
        <dl className={s.keys}>
          {(
            [
              [`${M}+S`, 'docs.snapshot'],
              [`${M}+Shift+H`, 'docs.history'],
              [`${M}+Shift+U`, 'docs.undoAi'],
              ['Ctrl+Shift+1…6', 'docs.actions'],
              [`${M}+/`, 'docs.shortcuts'],
              ['Esc', 'docs.keyEsc'],
            ] as const
          ).map(([k, label]) => (
            <div key={k}>
              <dt>
                <kbd className="ltr">{k}</kbd>
              </dt>
              <dd>{t(label)}</dd>
            </div>
          ))}
        </dl>
        <p className={s.keysNote}>{t('docs.keysNote')}</p>
      </Dialog>
    </div>
  );
}
