import type { ApiError } from '@pf/core/http';
import { invalidate } from '@pf/core/react/query';
import { navigate } from '@pf/core/react/router';
import { toast } from '@pf/core/react/toast';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { api } from '../../api/services';
import type { ChatAction, ConversationDetail, Message, StreamHandle, UsageBrief } from '../../api/types';
import { chatRun } from '../../state/chat';
import { prefs } from '../../state/prefs';
import { useUser } from '../../state/session';
import { classify, type Problem } from './util';

/** The turn being written: it replaces everything after `keep` messages of the saved branch. */
export interface Pending {
  keep: number;
  user: Message | null;
  bot: Message;
}
export interface Row {
  msg: Message;
  live?: boolean;
}
export interface ActionOut {
  action: ChatAction;
  text: string;
  changes: number;
}

/**
 * All the state of the conversation screen: the saved branch, the turn being streamed, send problems,
 * quota, and every per-message action. The page and its components only render this.
 */
export function useChatSession(routeId: string | undefined, tr: (k: string) => string) {
  const user = useUser();
  const run = chatRun.use();
  const [detail, setDetail] = useState<ConversationDetail | null>(null);
  const [loading, setLoading] = useState(!!routeId);
  const [loadErr, setLoadErr] = useState<ApiError | null>(null);
  const [tick, setTick] = useState(0);
  const [pending, setPending] = useState<Pending | null>(null);
  const [problem, setProblem] = useState<Problem | null>(null);
  const [usage, setUsage] = useState<UsageBrief | null>(null);
  const [overrides, setOverrides] = useState<Record<string, string>>({});
  const [results, setResults] = useState<Record<string, ActionOut>>({});
  const [busy, setBusy] = useState<{ id: string; action: ChatAction } | null>(null);
  const [announce, setAnnounce] = useState('');

  const detailRef = useRef(detail);
  detailRef.current = detail;
  const convRef = useRef<string | null>(routeId ?? null);
  const token = useRef(0);
  const handleRef = useRef<StreamHandle | null>(null);
  const retryRef = useRef<(() => void) | null>(null);
  /** a send / regenerate / edit request is in flight: further ones (double click, suggestion + ?q=) are ignored */
  const sendingRef = useRef(false);

  /* load the conversation named by the route (a conversation we just created is already in `detail`) */
  useEffect(() => {
    convRef.current = routeId ?? null;
    setProblem(null);
    if (!routeId) {
      token.current++;
      chatRun.reset();
      setDetail(null);
      setPending(null);
      setLoadErr(null);
      setLoading(false);
      return;
    }
    if (detailRef.current?.id === routeId) return;
    token.current++;
    chatRun.reset();
    setPending(null);
    setLoading(true);
    setLoadErr(null);
    let live = true;
    api.conversations
      .get(routeId)
      .then((d) => live && (setDetail(d), setLoading(false)))
      .catch((e) => live && (setLoadErr(e), setLoading(false)));
    return () => {
      live = false;
    };
  }, [routeId, tick]);

  /* leaving the screen stops the answer being written */
  useEffect(() => () => chatRun.reset(), []);

  /* the visitor's remaining trial messages */
  useEffect(() => {
    if (user) return setUsage(null);
    let live = true;
    api.auth.guest().then((g) => live && setUsage({ plan: 'guest', ...g })).catch(() => null);
    return () => {
      live = false;
    };
  }, [user]);

  const reload = useCallback(async (cid: string) => {
    const d = await api.conversations.get(cid);
    if (convRef.current === cid) setDetail(d);
  }, []);

  const finish = useCallback(
    async (tok: number, cid: string) => {
      if (token.current !== tok) return;
      const st = chatRun.get().status;
      if (st === 'interrupted' || st === 'error') return; // stays on screen with resume / retry
      if (st === 'done') setAnnounce(tr('chat.done'));
      try {
        await reload(cid);
        if (token.current === tok) setPending(null);
      } catch {
        /* the streamed text stays visible */
      }
      invalidate('convs');
    },
    [reload, tr],
  );

  const startRun = useCallback(
    (h: StreamHandle, keep: number, userMsg: Message | null) => {
      const tok = ++token.current;
      const cid = h.conversationId;
      handleRef.current = h;
      if (detailRef.current?.id !== cid) {
        const stub: ConversationDetail = { id: cid, title: tr('chat.new'), pinned: false, archived: false, createdAt: h.message.createdAt, updatedAt: h.message.createdAt, messageCount: 0, preview: '', messages: [], activeLeafId: null };
        detailRef.current = stub;
        convRef.current = cid;
        setDetail(stub);
        navigate(`/chat/${cid}`, { replace: true, transition: false, keepScroll: true });
      }
      setPending({ keep, user: userMsg, bot: h.message });
      setUsage(h.usage);
      setAnnounce(tr('chat.thinking'));
      invalidate('convs');
      void chatRun.start(h).then(() => finish(tok, cid));
    },
    [finish, tr],
  );

  const fail = useCallback((e: unknown, again?: () => void) => {
    const p = classify(e);
    if (p.kind === 'other' && again) retryRef.current = again;
    setProblem(p);
    if (p.kind === 'quota') setUsage((u) => (u ? { ...u, remaining: 0 } : u));
    if (p.kind === 'guest') setUsage((u) => (u ? { ...u, remaining: 0 } : { plan: 'guest', limit: 3, used: 3, remaining: 0 }));
  }, []);

  /** returns true when accepted (the composer clears itself) */
  const send = useCallback(
    async (content: string): Promise<boolean> => {
      if (sendingRef.current) return false;
      sendingRef.current = true;
      setProblem(null);
      try {
        const h = await api.chat.send({ content, conversationId: convRef.current ?? undefined, settings: prefs.get() });
        startRun(h, detailRef.current?.messages.length ?? 0, h.userMessage);
        return true;
      } catch (e) {
        fail(e, () => void send(content));
        return false;
      } finally {
        sendingRef.current = false;
      }
    },
    [fail, startRun],
  );

  const regenerate = useCallback(
    async (messageId: string) => {
      const i = detailRef.current?.messages.findIndex((m) => m.id === messageId) ?? -1;
      if (i < 0 || sendingRef.current) return;
      sendingRef.current = true;
      setProblem(null);
      try {
        startRun(await api.chat.regenerate(messageId), i, null);
      } catch (e) {
        fail(e, () => void regenerate(messageId));
      } finally {
        sendingRef.current = false;
      }
    },
    [fail, startRun],
  );

  const edit = useCallback(
    async (messageId: string, content: string): Promise<boolean> => {
      const i = detailRef.current?.messages.findIndex((m) => m.id === messageId) ?? -1;
      if (i < 0 || sendingRef.current) return false;
      sendingRef.current = true;
      setProblem(null);
      try {
        const h = await api.chat.edit(messageId, content);
        startRun(h, i, h.userMessage);
        return true;
      } catch (e) {
        fail(e);
        return false;
      } finally {
        sendingRef.current = false;
      }
    },
    [fail, startRun],
  );

  const stop = useCallback(() => chatRun.stop(), []);
  const resume = useCallback(() => {
    const cid = convRef.current;
    const tok = token.current;
    if (cid) void chatRun.resume().then(() => finish(tok, cid));
  }, [finish]);
  /** an answer that failed before streaming began: write the same message again from the start */
  const retryStream = useCallback(() => {
    const h = handleRef.current;
    const cid = convRef.current;
    if (!h || !cid) return;
    const tok = ++token.current;
    void chatRun.start(h).then(() => finish(tok, cid));
  }, [finish]);

  const switchBranch = useCallback(async (siblingId: string) => {
    const cid = convRef.current;
    if (!cid) return;
    try {
      const d = await api.conversations.branch(cid, siblingId);
      if (convRef.current === cid) setDetail(d);
    } catch (e) {
      void e;
      toast(tr('error.title'), { tone: 'err' });
    }
  }, [tr]);

  const feedback = useCallback(
    async (m: Message, value: 'up' | 'down' | null, reason?: string) => {
      try {
        const next = await api.chat.feedback(m.id, value, reason);
        setDetail((d) => (d ? { ...d, messages: d.messages.map((x) => (x.id === next.id ? { ...x, feedback: next.feedback } : x)) } : d));
        return true;
      } catch {
        toast(tr('error.title'), { tone: 'err' });
        return false;
      }
    },
    [tr],
  );

  const runAction = useCallback(
    async (m: Message, action: ChatAction) => {
      setBusy({ id: m.id, action });
      try {
        const r = await api.chat.action(m.id, action);
        setResults((x) => ({ ...x, [m.id]: { action, text: r.text, changes: r.changes } }));
      } catch (e) {
        const p = classify(e);
        if (p.kind === 'quota' || p.kind === 'guest') fail(e);
        else toast(tr('error.title'), { tone: 'err' });
      } finally {
        setBusy(null);
      }
    },
    [fail, tr],
  );
  const applyResult = useCallback(
    (m: Message, mode: 'replace' | 'append') => {
      const r = results[m.id];
      if (!r) return;
      setOverrides((o) => ({ ...o, [m.id]: mode === 'replace' ? r.text : `${o[m.id] ?? m.content}\n\n${r.text}` }));
      setResults(({ [m.id]: _drop, ...rest }) => rest);
    },
    [results],
  );
  const dismissResult = useCallback((id: string) => setResults(({ [id]: _drop, ...rest }) => rest), []);
  const restore = useCallback((id: string) => setOverrides(({ [id]: _drop, ...rest }) => rest), []);

  const patchConv = useCallback((c: { id: string; title: string }) => setDetail((d) => (d && d.id === c.id ? { ...d, title: c.title } : d)), []);

  const rows: Row[] = useMemo(() => {
    const base = detail?.messages ?? [];
    if (!pending) return base.map((msg) => ({ msg }));
    const out: Row[] = base.slice(0, pending.keep).map((msg) => ({ msg }));
    if (pending.user) out.push({ msg: pending.user });
    out.push({ msg: pending.bot, live: true });
    return out;
  }, [detail, pending]);

  const streaming = !!pending && (run.status === 'streaming' || run.status === 'idle');
  const guestDone = !user && ((usage?.plan === 'guest' && usage.remaining <= 0 && !pending) || problem?.kind === 'guest');
  const quotaOut = problem?.kind === 'quota';
  const quotaResetAt = problem?.kind === 'quota' ? (problem.resetAt ?? '') : null;

  /* the quota lock lifts by itself: when the reset time passes, when usage is refetched (focus) with messages left, or after a plan change */
  useEffect(() => {
    if (quotaResetAt === null || !user) return;
    let live = true;
    const lift = () => setProblem((p) => (p?.kind === 'quota' ? null : p));
    const check = () =>
      api.usage
        .get()
        .then((u) => {
          if (!live || u.remaining <= 0) return;
          setUsage(u);
          lift();
        })
        .catch(() => null);
    void check();
    const ms = quotaResetAt ? Date.parse(quotaResetAt) - Date.now() : NaN;
    const timer = Number.isFinite(ms) ? setTimeout(() => (lift(), void check()), Math.min(Math.max(ms, 0) + 500, 2 ** 31 - 1)) : undefined;
    const onVisible = () => document.visibilityState === 'visible' && void check();
    window.addEventListener('focus', onVisible);
    document.addEventListener('visibilitychange', onVisible);
    return () => {
      live = false;
      clearTimeout(timer);
      window.removeEventListener('focus', onVisible);
      document.removeEventListener('visibilitychange', onVisible);
    };
  }, [quotaResetAt, user, user?.plan]);

  return {
    user, run, detail, loading, loadErr, reloadConv: () => (setLoadErr(null), setTick((n) => n + 1)),
    rows, pending, streaming, problem, setProblem, retry: () => retryRef.current?.(), usage, guestDone, quotaOut,
    overrides, results, busy, announce,
    send, regenerate, edit, stop, resume, retryStream, switchBranch, feedback, runAction, applyResult, dismissResult, restore, patchConv,
  };
}
