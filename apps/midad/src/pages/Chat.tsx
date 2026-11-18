import { useI18n } from '@pf/core/react/i18n';
import { Link, navigate, setQuery, useLocation, usePageMeta } from '@pf/core/react/router';
import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { LIMITS } from '../api/types';
import { Composer } from '../components/chat/Composer';
import { MessageRow } from '../components/chat/Messages';
import { Sidebar } from '../components/chat/Sidebar';
import { useChatSession } from '../components/chat/useChatSession';
import { GuestPrompt, LimitNotice } from '../components/chat/util';
import { Icon } from '../components/Icon';
import { Button, EmptyState, ErrorState, Skeleton } from '../components/ui';
import s from './chat.module.css';

const SUGGESTIONS = ['home.try.s1', 'home.try.s2', 'home.try.s3'];

/** #/chat and #/chat/:id — conversation list, streamed answers with branches, quick actions and the composer. */
export default function Chat({ params }: { params: { id?: string; path: string } }) {
  const { t } = useI18n();
  const { query } = useLocation();
  const c = useChatSession(params.id, t);
  const [drawer, setDrawer] = useState(false);
  const [seed, setSeed] = useState({ n: 0, text: '' });
  /* the sidebar is a drawer under 861px: the rest of the page is inert while it is open, and it closes if the window grows */
  useEffect(() => {
    if (!drawer) return;
    const mq = matchMedia('(max-width: 860px)');
    const onChange = () => !mq.matches && setDrawer(false);
    onChange();
    mq.addEventListener('change', onChange);
    return () => mq.removeEventListener('change', onChange);
  }, [drawer]);
  usePageMeta(c.detail && params.id ? c.detail.title : t('chat.title'), t('app.name'));

  /* stick to the bottom while an answer streams, unless the reader scrolled up */
  const scroller = useRef<HTMLDivElement>(null);
  const stick = useRef(true);
  const [away, setAway] = useState(false);
  const onScroll = () => {
    const el = scroller.current;
    if (!el) return;
    const gap = el.scrollHeight - el.scrollTop - el.clientHeight;
    stick.current = gap < 80;
    setAway((was) => (was === gap > 240 ? was : gap > 240));
  };
  const toBottom = useCallback((smooth = false) => {
    const el = scroller.current;
    if (el) el.scrollTo({ top: el.scrollHeight, behavior: smooth && !matchMedia('(prefers-reduced-motion: reduce)').matches ? 'smooth' : 'instant' });
  }, []);
  useLayoutEffect(() => {
    if (stick.current) toBottom();
  }, [c.run.text, c.rows.length, c.problem, c.run.status, toBottom]);
  useEffect(() => {
    stick.current = true;
  }, [c.detail?.id]);

  const send = useCallback(
    (text: string) => {
      stick.current = true;
      return c.send(text);
    },
    [c.send], // eslint-disable-line react-hooks/exhaustive-deps -- `send` is stable
  );

  /* /chat?q=… from the home page: send it once, then clear the parameter so a reload does not repeat it */
  const q = query.get('q');
  const sentQ = useRef(false);
  useEffect(() => {
    if (!q || sentQ.current || params.id) return;
    sentQ.current = true;
    const text = q.slice(0, LIMITS.promptMax);
    setQuery({ q: null });
    void send(text).then((ok) => ok || setSeed((x) => ({ n: x.n + 1, text })));
    // eslint-disable-next-line react-hooks/exhaustive-deps -- once on arrival
  }, []);

  const newChat = () => navigate('/chat', { transition: false });
  const empty = !c.loading && !c.loadErr && c.rows.length === 0;
  const guestLeft = !c.user && c.usage?.plan === 'guest' && c.usage.remaining > 0 ? c.usage.remaining : 0;
  const notFound = c.loadErr?.status === 404;

  return (
    <div className={s.layout}>
      <Sidebar
        open={drawer}
        onClose={() => setDrawer(false)}
        activeId={params.id}
        onNew={newChat}
        onChanged={c.patchConv}
        onDeleted={(id) => id === params.id && newChat()}
      />
      <section className={s.main} aria-label={t('chat.title')} inert={drawer || undefined}>
        <div className={s.bar}>
          <button type="button" className={`${s.barBtn} ${s.menuBtn}`} onClick={() => setDrawer(true)} aria-label={t('chat.listOpen')} aria-expanded={drawer}>
            <Icon name="menu" size={22} />
          </button>
          <h1 className={s.barTitle}>{c.detail && params.id ? c.detail.title : t('chat.title')}</h1>
          <button type="button" className={`${s.barBtn} ${s.menuBtn}`} onClick={newChat} aria-label={t('chat.new')}>
            <Icon name="plus" size={22} />
          </button>
        </div>

        <div className={s.scroller} ref={scroller} onScroll={onScroll}>
          <div className={s.thread} aria-live="off">
            {c.loading && (
              <div className={s.threadSkel} aria-hidden="true">
                <Skeleton w="55%" h={44} r={16} />
                <Skeleton h={120} r={16} />
                <Skeleton w="45%" h={44} r={16} />
              </div>
            )}
            {c.loadErr &&
              (notFound ? (
                <EmptyState title={t('chat.notFound')} action={<Button onClick={newChat}>{t('chat.new')}</Button>} />
              ) : (
                <ErrorState error={c.loadErr} onRetry={c.reloadConv} />
              ))}
            {empty && (
              <div className={s.welcome}>
                <h2>{t('chat.empty.title')}</h2>
                <p>{t('chat.empty.body')}</p>
                <div className={s.suggest}>
                  {SUGGESTIONS.map((k) => (
                    <button key={k} type="button" disabled={c.guestDone || c.quotaOut} onClick={() => send(t(k))}>
                      {t(k)}
                    </button>
                  ))}
                </div>
              </div>
            )}
            {c.rows.map((r) => (
              <MessageRow key={r.msg.id} m={r.msg} live={!!r.live} c={c} locked={c.streaming} />
            ))}
          </div>
        </div>
        {away && (
          <button type="button" className={s.jump} onClick={() => ((stick.current = true), toBottom(true))}>
            <Icon name="chevron-down" size={18} /> {t('chat.jump')}
          </button>
        )}

        <div className={s.dock}>
          <div className={s.dockInner}>
            {c.problem && !(c.guestDone && c.problem.kind === 'guest') && <LimitNotice problem={c.problem} onRetry={c.retry} maxChars={LIMITS.promptMax} />}
            {c.guestDone ? (
              <GuestPrompt next={params.path} />
            ) : (
              <>
                {guestLeft > 0 && (
                  <p className={s.guestLine}>
                    <span>{t('chat.guestLeft', { n: guestLeft })}</span>
                    <Link to={`/login?next=${encodeURIComponent(params.path)}`}>{t('chat.guestSignup')}</Link>
                  </p>
                )}
                <Composer key={seed.n} initial={seed.text} onSend={send} onStop={c.stop} busy={c.streaming} disabled={c.quotaOut} />
              </>
            )}
          </div>
        </div>
        <div className="sr-only" role="status" aria-live="polite">
          {c.announce}
        </div>
      </section>
    </div>
  );
}
