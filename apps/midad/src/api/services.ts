import { tokenStore } from '@pf/core/auth';
import { ApiError, http, request, type Query } from '@pf/core/http';
import type {
  ActionResult,
  ChatAction,
  Conversation,
  ConversationDetail,
  Doc,
  DocAiResult,
  DocExport,
  DocVersion,
  GenSettings,
  GuestStatus,
  Message,
  Paged,
  StreamChunks,
  StreamHandle,
  Template,
  TemplateCategory,
  Usage,
  UsageBrief,
  User,
  UserSettings,
} from './types';

const enc = encodeURIComponent;
const GUEST_KEY = 'midad-guest';

/** the anonymous visitor's id (kept in localStorage); signed-in requests never send it */
let memoryGuest: string | null = null;
export function guestId(): string {
  try {
    let g = localStorage.getItem(GUEST_KEY);
    if (!g) {
      g = memoryGuest ?? 'g-' + Math.random().toString(36).slice(2, 10) + Date.now().toString(36).slice(-4);
      localStorage.setItem(GUEST_KEY, g);
    }
    return g;
  } catch {
    // storage unavailable: keep one id for the whole page session so ownership and quota stay consistent
    return (memoryGuest ??= 'g-session' + Math.random().toString(36).slice(2, 8));
  }
}
const who = (): { guest?: string } => (tokenStore.get() ? {} : { guest: guestId() });

export class StreamInterrupted extends ApiError {
  constructor(public received: number) {
    super(0, 'STREAM_INTERRUPTED', 'The connection dropped while the answer was streaming');
  }
}

const sleep = (ms: number, signal?: AbortSignal) =>
  new Promise<void>((resolve, reject) => {
    if (signal?.aborted) return reject(new DOMException('Aborted', 'AbortError'));
    const t = setTimeout(resolve, ms);
    signal?.addEventListener('abort', () => (clearTimeout(t), reject(new DOMException('Aborted', 'AbortError'))), { once: true });
  });

const commit = (messageId: string, received: number, status: 'done' | 'stopped' | 'error') => http.post<Message>('/chat/commit', { messageId, received, status, ...who() });
/** commit with one retry; a failure after that is thrown so the caller can surface it */
const commitReliably = async (messageId: string, received: number, status: 'done' | 'stopped' | 'error') => {
  try {
    return await commit(messageId, received, status);
  } catch {
    return commit(messageId, received, status);
  }
};

/**
 * Streams an answer as an async iterator of word chunks (`POST /chat/stream`, then paced locally):
 *
 *   for await (const { chunk, index } of api.chat.stream(handle.message.id, { signal })) text += chunk;
 *
 * - aborting the signal ends the loop quietly; the partial text is saved as a `stopped` message
 * - a dropped connection throws StreamInterrupted(received); call again with `from: received` to resume
 * - finishing records the message as `done`
 */
async function* stream(messageId: string, opts: { signal?: AbortSignal; from?: number } = {}): AsyncGenerator<{ chunk: string; index: number }, void> {
  let received = opts.from ?? 0;
  let res: StreamChunks;
  try {
    res = await request<StreamChunks>('POST', '/chat/stream', { body: { messageId, from: received, ...who() }, signal: opts.signal });
  } catch (e) {
    if ((e as Error).name === 'AbortError') {
      // stopped while the request was in flight: the server may already have started it, so record the stop (nothing received yet)
      await commitReliably(messageId, received, 'stopped');
      return;
    }
    throw e;
  }
  try {
    for (const chunk of res.chunks) {
      await sleep(res.paceMs * (0.5 + Math.random()), opts.signal);
      yield { chunk, index: received };
      received++;
    }
  } catch (e) {
    if ((e as Error).name === 'AbortError') {
      await commitReliably(messageId, received, 'stopped');
      return;
    }
    throw e;
  }
  if (res.interrupted) {
    await commitReliably(messageId, received, 'error').catch(() => null); // the interruption itself is what we report
    throw new StreamInterrupted(received);
  }
  await commitReliably(messageId, received, 'done');
}

/** The service layer: the only file that knows endpoint paths. */
export const api = {
  auth: {
    requestOtp: (identifier: string) => http.post<{ requestId: string; expiresIn: number; devCode?: string; isNew: boolean }>('/auth/otp', { identifier }),
    verify: (requestId: string, code: string, name?: string) => http.post<{ token: string; user: User }>('/auth/verify', { requestId, code, name, guest: guestId() }),
    me: () => http.get<User>('/auth/me'),
    logout: () => http.post<null>('/auth/logout'),
    guest: () => http.get<GuestStatus>('/guest', who()),
  },
  conversations: {
    list: (q: { q?: string; archived?: boolean; page?: number; limit?: number } = {}) => http.get<Paged<Conversation>>('/conversations', { ...who(), ...q, q: q.q?.trim() || undefined, archived: q.archived ? 'true' : undefined } as Query),
    create: (title?: string) => http.post<Conversation>('/conversations', { title, ...who() }),
    get: (id: string) => http.get<ConversationDetail>(`/conversations/${enc(id)}`, who()),
    update: (id: string, patch: { title?: string; pinned?: boolean; archived?: boolean }) => http.patch<Conversation>(`/conversations/${enc(id)}`, { ...patch, ...who() }),
    remove: (id: string) => request<null>('DELETE', `/conversations/${enc(id)}`, { query: who() }),
    branch: (id: string, messageId: string) => http.post<ConversationDetail>(`/conversations/${enc(id)}/branch`, { messageId, ...who() }),
  },
  chat: {
    send: (body: { content: string; conversationId?: string; parentId?: string | null; settings?: Partial<GenSettings> }) => http.post<StreamHandle>('/chat/send', { ...body, ...who() }),
    stream,
    regenerate: (messageId: string) => http.post<StreamHandle>(`/messages/${enc(messageId)}/regenerate`, who()),
    edit: (messageId: string, content: string) => http.post<StreamHandle>(`/messages/${enc(messageId)}/edit`, { content, ...who() }),
    feedback: (messageId: string, value: 'up' | 'down' | null, reason?: string) => http.post<Message>(`/messages/${enc(messageId)}/feedback`, { value, reason, ...who() }),
    action: (messageId: string, action: ChatAction) => http.post<ActionResult>(`/messages/${enc(messageId)}/action`, { action, ...who() }),
  },
  templates: {
    list: (q: { category?: TemplateCategory; q?: string } = {}) => http.get<Template[]>('/templates', { ...q, q: q.q?.trim() || undefined }),
    get: (id: string) => http.get<Template>(`/templates/${enc(id)}`),
    run: (id: string, values: Record<string, string>, opts: { conversationId?: string; settings?: Partial<GenSettings> } = {}) => http.post<StreamHandle>(`/templates/${enc(id)}/run`, { values, ...opts, ...who() }),
  },
  settings: {
    get: () => http.get<UserSettings>('/settings'),
    update: (patch: Partial<UserSettings>) => http.put<UserSettings>('/settings', patch),
  },
  usage: {
    get: () => http.get<Usage>('/usage'),
    setPlan: (plan: 'free' | 'pro') => http.post<User>('/plan', { plan }),
    /** demo helper: set today's used counter */
    setUsed: (used: number) => http.post<UsageBrief>('/dev/quota', { used }),
  },
  docs: {
    list: () => http.get<Doc[]>('/docs'),
    create: (body: { title?: string; content?: string } = {}) => http.post<Doc>('/docs', body),
    get: (id: string) => http.get<Doc>(`/docs/${enc(id)}`),
    save: (id: string, patch: { title?: string; content?: string; snapshot?: boolean; label?: string }) => http.patch<Doc>(`/docs/${enc(id)}`, patch),
    remove: (id: string) => http.del<null>(`/docs/${enc(id)}`),
    versions: (id: string) => http.get<DocVersion[]>(`/docs/${enc(id)}/versions`),
    restore: (id: string, versionId: string) => http.post<Doc>(`/docs/${enc(id)}/versions/${enc(versionId)}/restore`),
    ai: (id: string, body: { action: ChatAction; start: number; end: number }) => http.post<DocAiResult>(`/docs/${enc(id)}/ai`, body),
    export: (id: string, format: 'txt' | 'md') => http.get<DocExport>(`/docs/${enc(id)}/export`, { format }),
  },
};
