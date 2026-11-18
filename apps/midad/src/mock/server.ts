import { signMockToken } from '@pf/core/auth';
import { createDb, newId, type MockDb } from '@pf/core/db';
import { createMockServer, fail, paginate, q1, type MockRequest } from '@pf/core/mock';
import { invalidate } from '@pf/core/react/query';
import { now } from '../api/clock';
import { readDev, writeDev } from '../api/dev';
import { generate } from '../api/generator';
import { checkSafety, validatePrompt } from '../api/safety';
import { chunkWords, countTokens, normalize, titleOf, wordCount } from '../api/text';
import { getTemplate, promptOf, runTemplate, TEMPLATES, validateFields } from '../api/templates';
import { toPlain } from '../api/blocks';
import { applyAction } from '../api/tone';
import {
  CHAT_ACTIONS,
  DEFAULT_GEN,
  DIALECTS,
  LENGTHS,
  LIMITS,
  TONES,
  type ActionResult,
  type ChatAction,
  type Conversation,
  type ConversationDetail,
  type Doc,
  type DocAiResult,
  type DocExport,
  type DocVersion,
  type GenSettings,
  type GuestStatus,
  type Message,
  type StreamChunks,
  type StreamHandle,
  type Usage,
  type UsageBrief,
  type User,
  type UserSettings,
} from '../api/types';
import { addDays, nextRiyadhMidnight, riyadhDate, today } from '../api/util';
import { DEMO, DEMO_PRO, defaultSettings, isDemoId, seed, SEED_VERSION, type Db, type DbConv, type DbDoc, type DbMessage, type DbUser } from './seed';

/**
 * Midad's simulated backend. Conventions as the other apps: `fail(status, CODE, message, details)`,
 * sign-in by phone/email + one-time code 1234, per-route `auth`.
 *
 * Visitors without an account ("guests") may chat: they identify with a client-generated `guest` id (query or body)
 * and may send 3 messages in total (403 GUEST_LIMIT). Signed-in users get a daily quota (429 QUOTA_EXCEEDED with
 * `resetAt`): free 20, pro 500. Refused, invalid and empty prompts never count.
 *
 * Streaming: /chat/send validates, charges and stores a `pending` answer; /chat/stream hands the answer out in
 * word chunks (optionally "dropping" half-way); /chat/commit records how much the client received (done / stopped).
 *
 * The database refreshes when the day changes (`refreshDemo`): demo accounts and their chats are rebuilt relative to the
 * new day while everything visitors created (accounts, conversations, documents, usage) is kept.
 */
let db: MockDb<Db>;

export async function createMidadServer() {
  db = createDb<Db>('midad', SEED_VERSION, seed);
  refreshDemo();
  db.onExternalChange(() => invalidate(''));
  return createMockServer(routes);
}
export function resetMidadDb() {
  db?.reset();
}
export { DEMO, DEMO_PRO };

function refreshDemo() {
  if (db.data.seededOn === today()) return;
  const fresh = seed();
  const old = db.data;
  const keepOwner = (id: string) => !isDemoId(id);
  const convIds = new Set(old.conversations.filter((c) => keepOwner(c.ownerId)).map((c) => c.id));
  const docIds = new Set(old.docs.filter((d) => keepOwner(d.ownerId)).map((d) => d.id));
  fresh.users.push(...old.users.filter((u) => keepOwner(u.id)));
  fresh.conversations.push(...old.conversations.filter((c) => convIds.has(c.id)));
  fresh.messages.push(...old.messages.filter((m) => convIds.has(m.conversationId)));
  fresh.docs.push(...old.docs.filter((d) => docIds.has(d.id)));
  fresh.versions.push(...old.versions.filter((v) => docIds.has(v.docId)));
  fresh.usage.push(...old.usage.filter((u) => keepOwner(u.ownerId) && u.ts > now() - 8 * 864e5));
  for (const [k, v] of Object.entries(old.settings)) if (keepOwner(k)) fresh.settings[k] = v;
  fresh.guests = old.guests;
  fresh.otps = old.otps.filter((o) => o.expiresAt > now());
  db.commit((d) => Object.assign(d, fresh));
}

const AUTH = { auth: true as const };
const nowIso = () => new Date(now()).toISOString();

/* ───────── identity, quota ───────── */

const GUEST_RE = /^g-[a-z0-9]{6,24}$/;
const userRec = (req: MockRequest) => db.data.users.find((u) => u.id === req.user?.sub) ?? fail(401, 'UNAUTHENTICATED', 'Gone');
const publicUser = (u: DbUser): User => ({ ...u });

/** the account id, or the guest id when signed out; a missing/invalid guest id is a 401 */
function ownerOf(req: MockRequest): string {
  if (req.user) return userRec(req).id;
  const g = q1(req.query.guest) ?? (req.body as { guest?: string } | undefined)?.guest;
  if (typeof g === 'string' && GUEST_RE.test(g)) return g;
  return fail(401, 'UNAUTHENTICATED', 'Sign in or send a guest id');
}
const isGuest = (owner: string) => owner.startsWith('g-');

function usedToday(owner: string) {
  const d = today();
  return db.data.usage.filter((u) => u.ownerId === owner && riyadhDate(u.ts) === d).length;
}
function brief(owner: string): UsageBrief {
  if (isGuest(owner)) {
    const used = db.data.guests[owner] ?? 0;
    return { plan: 'guest', limit: LIMITS.guest, used, remaining: Math.max(0, LIMITS.guest - used) };
  }
  const plan = db.data.users.find((u) => u.id === owner)?.plan ?? 'free';
  const limit = LIMITS[plan];
  const used = usedToday(owner);
  return { plan, limit, used, remaining: Math.max(0, limit - used), resetAt: new Date(nextRiyadhMidnight(now())).toISOString() };
}
/** throws 403/429 when the owner is out of messages, otherwise records one use */
function charge(owner: string, kind: string, tokens = 0) {
  const b = brief(owner);
  if (b.remaining <= 0) {
    if (b.plan === 'guest') fail(403, 'GUEST_LIMIT', 'Guests can send 3 messages; sign up to continue', { limit: String(b.limit), used: String(b.used) });
    fail(429, 'QUOTA_EXCEEDED', 'Daily message limit reached', { plan: b.plan, limit: String(b.limit), used: String(b.used), resetAt: b.resetAt! });
  }
  db.commit((d) => {
    if (isGuest(owner)) d.guests[owner] = (d.guests[owner] ?? 0) + 1;
    d.usage.push({ ownerId: owner, ts: now(), kind, tokens });
    d.usage = d.usage.filter((u) => u.ts > now() - 8 * 864e5);
  });
}

/* ───────── conversations & messages ───────── */

const convOf = (req: MockRequest, id: string): DbConv => {
  const owner = ownerOf(req);
  const c = db.data.conversations.find((x) => x.id === id);
  if (!c) return fail(404, 'CONVERSATION_NOT_FOUND', 'No such conversation');
  if (c.ownerId !== owner) return fail(403, 'FORBIDDEN', 'Not your conversation');
  return c;
};
const msgOf = (req: MockRequest, id: string) => {
  const m = db.data.messages.find((x) => x.id === id) ?? fail(404, 'MESSAGE_NOT_FOUND', 'No such message');
  convOf(req, m.conversationId);
  return m;
};

/** a streamed answer nobody finished reading (tab closed) is completed by the "server" after a minute */
function settle(convId: string) {
  const stale = db.data.messages.filter((m) => m.conversationId === convId && (m.status === 'streaming' || m.status === 'pending') && Date.parse(m.createdAt) < now() - 60_000);
  if (!stale.length) return;
  db.commit(() =>
    stale.forEach((m) => {
      m.content = m.full;
      m.status = 'done';
      m.tokens = countTokens(m.full);
    }),
  );
}

function publicMessage(m: DbMessage): Message {
  const siblings = db.data.messages
    .filter((x) => x.conversationId === m.conversationId && x.parentId === m.parentId && x.role === m.role)
    .sort((a, b) => a.createdAt.localeCompare(b.createdAt) || a.variant - b.variant)
    .map((x) => x.id);
  // eslint-disable-next-line @typescript-eslint/no-unused-vars
  const { full, templateValues, ...rest } = m;
  const hidden = m.status === 'pending' || m.status === 'streaming';
  return { ...rest, content: hidden ? '' : m.content, siblings };
}

function path(c: DbConv): DbMessage[] {
  const out: DbMessage[] = [];
  let cur = db.data.messages.find((m) => m.id === c.activeLeafId);
  while (cur) {
    out.unshift(cur);
    const pid: string | null = cur.parentId;
    cur = pid ? db.data.messages.find((m) => m.id === pid) : undefined;
  }
  return out;
}
const countOf = (c: DbConv) => db.data.messages.filter((m) => m.conversationId === c.id).length;
function summary(c: DbConv): Conversation {
  const last = [...path(c)].reverse().find((m) => m.role === 'assistant' && m.status !== 'pending');
  return { id: c.id, title: c.title, pinned: c.pinned, archived: c.archived, createdAt: c.createdAt, updatedAt: c.updatedAt, messageCount: countOf(c), preview: toPlain(last?.content ?? '').slice(0, 110) };
}

/** the deepest descendant along the newest children: where "switch branch" lands */
function leafFrom(m: DbMessage): DbMessage {
  let cur = m;
  for (;;) {
    const kids = db.data.messages.filter((x) => x.parentId === cur.id).sort((a, b) => a.createdAt.localeCompare(b.createdAt));
    if (!kids.length) return cur;
    cur = kids[kids.length - 1];
  }
}

function settingsFrom(req: MockRequest, given: unknown): GenSettings {
  const base: GenSettings = { ...DEFAULT_GEN };
  if (req.user) {
    const s = db.data.settings[req.user.sub];
    if (s) Object.assign(base, { tone: s.tone, length: s.length, dialect: s.dialect });
  }
  const g = (given ?? {}) as Partial<GenSettings>;
  const bad: Record<string, string> = {};
  if (g.tone !== undefined && !TONES.includes(g.tone)) bad.tone = 'INVALID';
  if (g.length !== undefined && !LENGTHS.includes(g.length)) bad.length = 'INVALID';
  if (g.dialect !== undefined && !DIALECTS.includes(g.dialect)) bad.dialect = 'INVALID';
  if (Object.keys(bad).length) fail(422, 'VALIDATION', 'Invalid settings', bad);
  return { ...base, ...g };
}

/** the assistant text before message `userMsg` (what a follow-up like "اختصرها" refers to) */
function previousAnswer(userMsg: DbMessage): string | undefined {
  let cur = userMsg.parentId ? db.data.messages.find((m) => m.id === userMsg.parentId) : undefined;
  while (cur && !(cur.role === 'assistant' && cur.status !== 'refused' && cur.full)) cur = cur.parentId ? db.data.messages.find((m) => m.id === cur!.parentId) : undefined;
  return cur?.full;
}

interface Turn {
  conv: DbConv;
  parentId: string | null;
  prompt: string;
  settings: GenSettings;
  templateId?: string;
  templateValues?: Record<string, string>;
  /** edit/regenerate reuse an existing user message */
  reuseUser?: DbMessage;
  variant?: number;
  kind: string;
}

/** shared by send, template run, regenerate and edit: user message → charge → pending answer */
function startTurn(owner: string, t: Turn): StreamHandle {
  const refusal = checkSafety(t.prompt, t.variant ?? 0);
  if (!refusal) charge(owner, t.kind);
  const at = nowIso();
  const user: DbMessage =
    t.reuseUser ?? {
      id: newId('m-'),
      conversationId: t.conv.id,
      parentId: t.parentId,
      role: 'user',
      content: t.prompt,
      full: t.prompt,
      status: 'done',
      createdAt: at,
      variant: t.variant ?? 0,
      settings: t.settings,
      feedback: null,
      tokens: countTokens(t.prompt),
      templateId: t.templateId,
      templateValues: t.templateValues,
    };
  const prev = previousAnswer(user);
  const text = refusal ? refusal.text : t.templateId ? runTemplate(t.templateId, t.templateValues ?? {}, t.settings, t.variant ?? 0) : generate(t.prompt, t.settings, t.variant ?? 0, prev);
  const bot: DbMessage = {
    id: newId('m-'),
    conversationId: t.conv.id,
    parentId: user.id,
    role: 'assistant',
    content: refusal ? text : '',
    full: text,
    status: refusal ? 'refused' : 'pending',
    createdAt: new Date(now() + 1).toISOString(),
    variant: t.variant ?? 0,
    settings: t.settings,
    feedback: null,
    tokens: refusal ? countTokens(text) : 0,
    templateId: t.templateId,
  };
  db.commit((d) => {
    if (!t.reuseUser) d.messages.push(user);
    d.messages.push(bot);
    const c = d.conversations.find((x) => x.id === t.conv.id)!;
    c.activeLeafId = bot.id;
    c.updatedAt = at;
  });
  return { conversationId: t.conv.id, userMessage: publicMessage(user), message: publicMessage(bot), refused: refusal ? true : undefined, usage: brief(owner) };
}

function newConv(owner: string, title: string): DbConv {
  const c: DbConv = { id: newId('c-'), ownerId: owner, title: title.slice(0, LIMITS.titleMax), pinned: false, archived: false, createdAt: nowIso(), updatedAt: nowIso(), activeLeafId: null };
  db.commit((d) => {
    d.conversations.push(c);
    if (isGuest(owner)) d.guests[owner] ??= 0; // the guest record that later lets a login adopt these chats
  });
  return c;
}

/** the ids a regenerate/edit needs: the user message that an assistant message answers */
function promptMsgOf(bot: DbMessage) {
  return db.data.messages.find((m) => m.id === bot.parentId) ?? fail(409, 'ORPHAN_MESSAGE', 'This message has no prompt');
}
const nextVariant = (m: DbMessage) => 1 + Math.max(...db.data.messages.filter((x) => x.conversationId === m.conversationId && x.parentId === m.parentId && x.role === m.role).map((x) => x.variant));

/* ───────── documents ───────── */

const docOf = (req: MockRequest, id: string): DbDoc => {
  const d = db.data.docs.find((x) => x.id === id) ?? fail(404, 'DOC_NOT_FOUND', 'No such document');
  if (d.ownerId !== req.user!.sub) fail(403, 'FORBIDDEN', 'Not your document');
  return d;
};
const versionsOf = (id: string) => db.data.versions.filter((v) => v.docId === id).sort((a, b) => a.createdAt.localeCompare(b.createdAt));
const publicDoc = (d: DbDoc): Doc => ({ id: d.id, title: d.title, content: d.content, createdAt: d.createdAt, updatedAt: d.updatedAt, words: wordCount(d.content), versions: versionsOf(d.id).length });
const publicVersion = (v: { id: string; docId: string; createdAt: string; label: string; source: DocVersion['source']; content: string }): DocVersion => ({ ...v, words: wordCount(v.content) });
const MAX_VERSIONS = 50;
function snapshot(d: DbDoc, source: DocVersion['source'], label = '') {
  db.commit((x) => {
    x.versions.push({ id: newId('v-'), docId: d.id, createdAt: nowIso(), label, source, content: d.content });
    const mine = x.versions.filter((v) => v.docId === d.id);
    if (mine.length > MAX_VERSIONS) {
      // oldest autosaves go first; manual and "before AI" snapshots are only dropped when nothing else is left
      const over = mine.length - MAX_VERSIONS;
      const drop = new Set<string>();
      for (const v of mine) if (drop.size < over && v.source === 'autosave') drop.add(v.id);
      for (const v of mine) if (drop.size < over && !drop.has(v.id) && v.source !== 'manual' && v.source !== 'ai') drop.add(v.id);
      for (const v of mine) if (drop.size < over && !drop.has(v.id)) drop.add(v.id);
      x.versions = x.versions.filter((v) => !drop.has(v.id));
    }
  });
}
const cleanTitle = (t: unknown, fallback = 'مستند بلا عنوان') => {
  if (t === undefined || t === null) return fallback;
  if (typeof t !== 'string' || !t.trim()) return fail(422, 'VALIDATION', 'Title cannot be empty', { title: 'REQUIRED' });
  if (t.trim().length > LIMITS.titleMax) return fail(422, 'VALIDATION', 'Title too long', { title: 'TOO_LONG', max: String(LIMITS.titleMax) });
  return t.trim();
};
const cleanDocContent = (c: unknown) => {
  if (typeof c !== 'string') return fail(422, 'VALIDATION', 'Content must be text', { content: 'INVALID' });
  if (c.length > LIMITS.docMax) return fail(422, 'VALIDATION', 'Document too long', { content: 'TOO_LONG', max: String(LIMITS.docMax), length: String(c.length) });
  return c;
};

/* ───────── routes ───────── */

const FA = /^(?:\+9665|009665|05|5)\d{8}$/;
const identifierOf = (raw: unknown): string | null => {
  const s = String(raw ?? '').replace(/[\s-]/g, '').trim();
  if (/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(s)) return s.toLowerCase();
  if (FA.test(s)) return '+966' + s.replace(/^(?:\+966|00966|0)/, '');
  return null;
};

const routes = {
  /* auth */
  'POST /auth/otp': ({ body }: MockRequest<{ identifier: string }>) => {
    const id = identifierOf(body?.identifier) ?? fail(422, 'VALIDATION', 'A Saudi mobile number or an email is required', { identifier: 'INVALID' });
    const recent = db.data.otps.filter((o) => o.identifier === id && o.expiresAt - 240_000 > now());
    if (recent.length >= 3) fail(429, 'RATE_LIMITED', 'Too many codes requested, try again in a minute');
    const otp = { requestId: newId('otp_'), identifier: id, code: '1234', expiresAt: now() + 300_000, attempts: 0 };
    db.commit((d) => {
      d.otps = d.otps.filter((o) => o.expiresAt > now());
      d.otps.push(otp);
    });
    return { requestId: otp.requestId, expiresIn: 300, devCode: otp.code, isNew: !db.data.users.some((u) => u.phone === id || u.email === id) };
  },
  'POST /auth/verify': ({ body }: MockRequest<{ requestId: string; code: string; name?: string; guest?: string }>) => {
    const otp = db.data.otps.find((o) => o.requestId === body?.requestId) ?? fail(404, 'OTP_NOT_FOUND', 'Request a new code');
    if (otp.expiresAt < now()) fail(410, 'OTP_EXPIRED', 'Code expired');
    if (otp.attempts >= 5) fail(429, 'OTP_LOCKED', 'Too many attempts');
    if (otp.code !== String(body.code)) {
      db.commit(() => void otp.attempts++);
      fail(401, 'OTP_INVALID', 'Wrong code', { code: 'INVALID' });
    }
    let user = db.data.users.find((u) => u.phone === otp.identifier || u.email === otp.identifier);
    if (!user) {
      const name = body.name?.trim();
      if (!name) fail(422, 'VALIDATION', 'Name required for new accounts', { name: 'REQUIRED' });
      if (name!.length > 60) fail(422, 'VALIDATION', 'Name too long', { name: 'TOO_LONG' });
      const u: DbUser = { id: newId('u-'), name: name!, plan: 'free', createdAt: nowIso(), ...(otp.identifier.includes('@') ? { email: otp.identifier } : { phone: otp.identifier }) };
      db.commit((d) => {
        d.users.push(u);
        d.settings[u.id] = defaultSettings();
      });
      user = u;
    }
    const uid = user.id;
    const g = body.guest;
    db.commit((d) => {
      d.otps = d.otps.filter((o) => o.requestId !== otp.requestId);
      // chats started as a guest follow the visitor into the new account (their messages count as today's usage).
      // Only a guest id that has a record here (created when this browser first chatted) is merged, so a guessed id steals nothing.
      // The guest counter is kept (not deleted) so logging out does not hand back fresh free messages;
      // `merged:<id>` remembers how much was already carried over so a second login does not count it twice.
      if (g && GUEST_RE.test(g) && d.guests[g] !== undefined) {
        d.conversations.forEach((c) => c.ownerId === g && (c.ownerId = uid));
        const used = d.guests[g] ?? 0;
        const carried = d.guests['merged:' + g] ?? 0;
        for (let i = 0; i < Math.max(0, used - carried); i++) d.usage.push({ ownerId: uid, ts: now(), kind: 'chat', tokens: 0 });
        d.guests['merged:' + g] = used;
      }
    });
    return { token: signMockToken({ sub: user.id, role: 'user', name: user.name }), user: publicUser(user) };
  },
  'GET /auth/me': [(req: MockRequest) => publicUser(userRec(req)), AUTH],
  'POST /auth/logout': [() => null, AUTH],
  'GET /guest': (req: MockRequest): GuestStatus => {
    const b = brief(ownerOf(req));
    return { limit: b.limit, used: b.used, remaining: b.remaining };
  },

  /* conversations */
  'GET /conversations': (req: MockRequest) => {
    const owner = ownerOf(req);
    const archived = q1(req.query.archived) === 'true';
    const tokens = normalize(q1(req.query.q) ?? '').split(' ').filter(Boolean);
    let list = db.data.conversations.filter((c) => c.ownerId === owner && c.archived === archived);
    if (tokens.length) {
      list = list.filter((c) => {
        const hay = normalize(c.title + ' ' + db.data.messages.filter((m) => m.conversationId === c.id).map((m) => m.content).join(' '));
        return tokens.every((t) => hay.includes(t));
      });
    }
    list.sort((a, b) => Number(b.pinned) - Number(a.pinned) || b.updatedAt.localeCompare(a.updatedAt));
    const page = paginate(list.map(summary), req.query, 30);
    return page;
  },
  'POST /conversations': (req: MockRequest<{ title?: string }>) => {
    const owner = ownerOf(req);
    return summary(newConv(owner, cleanTitle(req.body?.title, 'محادثة جديدة')));
  },
  'GET /conversations/:id': (req: MockRequest): ConversationDetail => {
    const c = convOf(req, req.params.id);
    settle(c.id);
    return { ...summary(c), activeLeafId: c.activeLeafId, messages: path(c).map(publicMessage) };
  },
  'PATCH /conversations/:id': (req: MockRequest<{ title?: string; pinned?: boolean; archived?: boolean }>) => {
    const c = convOf(req, req.params.id);
    const b = req.body ?? {};
    const title = b.title === undefined ? c.title : cleanTitle(b.title);
    for (const k of ['pinned', 'archived'] as const) if (b[k] !== undefined && typeof b[k] !== 'boolean') fail(422, 'VALIDATION', `${k} must be true or false`, { [k]: 'INVALID' });
    db.commit(() => {
      c.title = title;
      if (b.pinned !== undefined) c.pinned = b.pinned;
      if (b.archived !== undefined) c.archived = b.archived;
      if (c.archived) c.pinned = false;
    });
    return summary(c);
  },
  'DELETE /conversations/:id': (req: MockRequest) => {
    const c = convOf(req, req.params.id);
    db.commit((d) => {
      d.conversations = d.conversations.filter((x) => x.id !== c.id);
      d.messages = d.messages.filter((m) => m.conversationId !== c.id);
    });
    return null;
  },
  'POST /conversations/:id/branch': (req: MockRequest<{ messageId: string }>) => {
    const c = convOf(req, req.params.id);
    const m = db.data.messages.find((x) => x.id === req.body?.messageId && x.conversationId === c.id) ?? fail(404, 'MESSAGE_NOT_FOUND', 'No such message');
    db.commit(() => void (c.activeLeafId = leafFrom(m).id));
    return { ...summary(c), activeLeafId: c.activeLeafId, messages: path(c).map(publicMessage) } satisfies ConversationDetail;
  },

  /* chat */
  'POST /chat/send': (req: MockRequest<{ conversationId?: string; content: string; parentId?: string | null; settings?: Partial<GenSettings> }>) => {
    const owner = ownerOf(req);
    const b = req.body ?? ({} as never);
    const bad = validatePrompt(b.content);
    if (bad) fail(422, 'VALIDATION', bad.content === 'TOO_LONG' ? `Messages are limited to ${LIMITS.promptMax} characters` : 'Write something first', bad);
    const settings = settingsFrom(req, b.settings);
    const conv = b.conversationId ? convOf(req, b.conversationId) : null;
    if (conv && b.parentId && !db.data.messages.some((m) => m.id === b.parentId && m.conversationId === conv.id)) fail(404, 'MESSAGE_NOT_FOUND', 'Unknown parent message');
    // the conversation is created only once the message is accepted, so a refusal-free failure leaves nothing behind
    const refusal = checkSafety(b.content);
    if (!refusal && brief(owner).remaining <= 0) charge(owner, 'chat');
    const c = conv ?? newConv(owner, titleOf(b.content));
    return startTurn(owner, { conv: c, parentId: conv ? (b.parentId === undefined ? c.activeLeafId : b.parentId) : null, prompt: b.content.trim(), settings, kind: 'chat' });
  },
  'POST /chat/stream': (req: MockRequest<{ messageId: string; from?: number }>) => {
    const m = msgOf(req, String(req.body?.messageId));
    if (m.role !== 'assistant') fail(422, 'VALIDATION', 'Only answers stream', { messageId: 'INVALID' });
    if (m.status === 'stopped') fail(409, 'NOT_READY', 'This answer was stopped');
    const from = Math.max(0, Math.floor(Number(req.body?.from) || 0));
    const all = chunkWords(m.full);
    if (from > all.length) fail(422, 'VALIDATION', 'from is past the end', { from: 'INVALID' });
    const dev = readDev();
    let to = all.length;
    let interrupted = false;
    if (dev.streamFail && from === 0 && all.length > 6) {
      to = Math.ceil(all.length / 2);
      interrupted = true;
      writeDev({ streamFail: false });
    }
    if (m.status === 'pending') db.commit(() => void (m.status = 'streaming'));
    const res: StreamChunks = { messageId: m.id, from, chunks: all.slice(from, to), total: all.length, interrupted: interrupted || undefined, paceMs: dev.paceMs };
    return res;
  },
  'POST /chat/commit': (req: MockRequest<{ messageId: string; received: number; status: 'done' | 'stopped' | 'error' }>) => {
    const m = msgOf(req, String(req.body?.messageId));
    const st = req.body?.status;
    if (!['done', 'stopped', 'error'].includes(st)) fail(422, 'VALIDATION', 'Invalid status', { status: 'INVALID' });
    const all = chunkWords(m.full);
    const n = Math.min(all.length, Math.max(0, Math.floor(Number(req.body?.received) || 0)));
    if (m.status === 'stopped' && st !== 'stopped') return publicMessage(m); // a stopped answer never completes later
    db.commit(() => {
      m.content = st === 'done' ? m.full : all.slice(0, n).join('');
      m.status = st;
      m.tokens = countTokens(m.content);
    });
    return publicMessage(m);
  },
  'POST /messages/:id/regenerate': (req: MockRequest) => {
    const owner = ownerOf(req);
    const bot = msgOf(req, req.params.id);
    if (bot.role !== 'assistant') fail(422, 'VALIDATION', 'Only answers can be regenerated', { id: 'INVALID' });
    const user = promptMsgOf(bot);
    const conv = convOf(req, bot.conversationId);
    return startTurn(owner, { conv, parentId: user.parentId, reuseUser: user, prompt: user.content, settings: user.settings, templateId: user.templateId, templateValues: user.templateValues, variant: nextVariant(bot), kind: 'regenerate' });
  },
  'POST /messages/:id/edit': (req: MockRequest<{ content: string }>) => {
    const owner = ownerOf(req);
    const m = msgOf(req, req.params.id);
    if (m.role !== 'user') fail(422, 'VALIDATION', 'Only your own messages can be edited', { id: 'INVALID' });
    const bad = validatePrompt(req.body?.content);
    if (bad) fail(422, 'VALIDATION', bad.content === 'TOO_LONG' ? `Messages are limited to ${LIMITS.promptMax} characters` : 'Write something first', bad);
    const conv = convOf(req, m.conversationId);
    return startTurn(owner, { conv, parentId: m.parentId, prompt: req.body.content.trim(), settings: m.settings, variant: nextVariant(m), kind: 'edit' });
  },
  'POST /messages/:id/feedback': (req: MockRequest<{ value: 'up' | 'down' | null; reason?: string }>) => {
    const m = msgOf(req, req.params.id);
    if (m.role !== 'assistant') fail(422, 'VALIDATION', 'Only answers take feedback', { id: 'INVALID' });
    const v = req.body?.value;
    if (v !== null && v !== 'up' && v !== 'down') fail(422, 'VALIDATION', 'value must be up, down or null', { value: 'INVALID' });
    const reason = typeof req.body?.reason === 'string' ? req.body.reason.trim() : '';
    if (reason.length > 300) fail(422, 'VALIDATION', 'Reason too long', { reason: 'TOO_LONG', max: '300' });
    db.commit(() => void (m.feedback = v ? { value: v, ...(reason ? { reason } : {}) } : null));
    return publicMessage(m);
  },
  'POST /messages/:id/action': (req: MockRequest<{ action: ChatAction }>) => {
    const owner = ownerOf(req);
    const m = msgOf(req, req.params.id);
    const action = req.body?.action;
    if (!CHAT_ACTIONS.includes(action)) fail(422, 'VALIDATION', 'Unknown action', { action: 'INVALID' });
    if (m.role !== 'assistant' || m.status === 'pending' || m.status === 'streaming' || !m.content.trim()) fail(409, 'NOT_READY', 'The answer is not finished yet');
    if (m.status === 'refused') fail(409, 'NOT_APPLICABLE', 'A refusal cannot be transformed');
    charge(owner, 'action');
    const r = applyAction(action, m.content, { variant: m.variant + 1, tone: m.settings.tone });
    return { action, text: r.text, changes: r.changes, tokens: countTokens(r.text) } satisfies ActionResult;
  },

  /* templates */
  'GET /templates': ({ query }: MockRequest) => {
    const cat = q1(query.category);
    const tokens = normalize(q1(query.q) ?? '').split(' ').filter(Boolean);
    return TEMPLATES.filter((t) => (!cat || t.category === cat) && tokens.every((k) => normalize(t.name.ar + ' ' + t.description.ar + ' ' + t.name.en).includes(k)));
  },
  'GET /templates/:id': ({ params }: MockRequest) => TEMPLATES.find((t) => t.id === params.id) ?? fail(404, 'TEMPLATE_NOT_FOUND', 'No such template'),
  'POST /templates/:id/run': (req: MockRequest<{ values: Record<string, string>; conversationId?: string; settings?: Partial<GenSettings> }>) => {
    const owner = ownerOf(req);
    const tpl = getTemplate(req.params.id) ?? fail(404, 'TEMPLATE_NOT_FOUND', 'No such template');
    const values = (req.body?.values ?? {}) as Record<string, string>;
    const bad = validateFields(tpl, values);
    if (bad) fail(422, 'VALIDATION', 'Check the highlighted fields', bad);
    const settings = settingsFrom(req, req.body?.settings);
    const prompt = promptOf(tpl, values);
    const conv = req.body?.conversationId ? convOf(req, req.body.conversationId) : null;
    if (!checkSafety(Object.values(values).join(' ')) && brief(owner).remaining <= 0) charge(owner, 'template');
    const c = conv ?? newConv(owner, tpl.name.ar);
    const clean = Object.fromEntries(Object.entries(values).map(([k, v]) => [k, String(v ?? '').trim()]));
    // a refused field content is refused as a prompt (the check runs on the stored prompt)
    return startTurn(owner, { conv: c, parentId: conv ? c.activeLeafId : null, prompt, settings, templateId: tpl.id, templateValues: clean, kind: 'template' });
  },

  /* settings, usage, plan */
  'GET /settings': [(req: MockRequest): UserSettings => db.data.settings[req.user!.sub] ?? defaultSettings(), AUTH],
  'PUT /settings': [
    (req: MockRequest<Partial<UserSettings>>): UserSettings => {
      const b = req.body ?? {};
      const bad: Record<string, string> = {};
      if (b.language !== undefined && !['ar', 'en'].includes(b.language)) bad.language = 'INVALID';
      if (b.theme !== undefined && !['light', 'dark', 'system'].includes(b.theme)) bad.theme = 'INVALID';
      if (b.tone !== undefined && !TONES.includes(b.tone)) bad.tone = 'INVALID';
      if (b.length !== undefined && !LENGTHS.includes(b.length)) bad.length = 'INVALID';
      if (b.dialect !== undefined && !DIALECTS.includes(b.dialect)) bad.dialect = 'INVALID';
      if (Object.keys(bad).length) fail(422, 'VALIDATION', 'Invalid settings', bad);
      const next = { ...(db.data.settings[req.user!.sub] ?? defaultSettings()), ...b };
      db.commit((d) => void (d.settings[req.user!.sub] = next));
      return next;
    },
    AUTH,
  ],
  'GET /usage': [
    (req: MockRequest): Usage => {
      const id = req.user!.sub;
      const mine = db.data.usage.filter((u) => u.ownerId === id);
      const days = Array.from({ length: 7 }, (_, i) => {
        const date = addDays(today(), i - 6);
        return { date, count: mine.filter((u) => riyadhDate(u.ts) === date).length };
      });
      const byKind: Record<string, number> = {};
      for (const u of mine) byKind[u.kind] = (byKind[u.kind] ?? 0) + 1;
      return {
        ...brief(id),
        days,
        tokens: mine.reduce((a, u) => a + u.tokens, 0) + db.data.messages.filter((m) => db.data.conversations.some((c) => c.id === m.conversationId && c.ownerId === id)).reduce((a, m) => a + m.tokens, 0),
        byKind,
        conversations: db.data.conversations.filter((c) => c.ownerId === id).length,
        documents: db.data.docs.filter((d) => d.ownerId === id).length,
      };
    },
    AUTH,
  ],
  'POST /plan': [
    (req: MockRequest<{ plan: 'free' | 'pro' }>) => {
      const p = req.body?.plan;
      if (p !== 'free' && p !== 'pro') fail(422, 'VALIDATION', 'plan must be free or pro', { plan: 'INVALID' });
      const u = userRec(req);
      db.commit(() => void (u.plan = p));
      return publicUser(u);
    },
    AUTH,
  ],
  /** demo helper: set today's used-message counter (to reach the 429 state without sending 20 messages) */
  'POST /dev/quota': [
    (req: MockRequest<{ used: number }>) => {
      const used = Math.max(0, Math.floor(Number(req.body?.used)));
      if (!Number.isFinite(used)) fail(422, 'VALIDATION', 'used must be a number', { used: 'INVALID' });
      const id = req.user!.sub;
      db.commit((d) => {
        d.usage = d.usage.filter((u) => !(u.ownerId === id && riyadhDate(u.ts) === today()));
        for (let i = 0; i < used; i++) d.usage.push({ ownerId: id, ts: now() - i * 1000, kind: 'chat', tokens: 0 });
      });
      return brief(id);
    },
    AUTH,
  ],

  /* documents */
  'GET /docs': [(req: MockRequest) => db.data.docs.filter((d) => d.ownerId === req.user!.sub).sort((a, b) => b.updatedAt.localeCompare(a.updatedAt)).map(publicDoc), AUTH],
  'POST /docs': [
    (req: MockRequest<{ title?: string; content?: string }>) => {
      const content = req.body?.content === undefined ? '' : cleanDocContent(req.body.content);
      const d: DbDoc = { id: newId('d-'), ownerId: req.user!.sub, title: cleanTitle(req.body?.title), content, createdAt: nowIso(), updatedAt: nowIso() };
      db.commit((x) => void x.docs.push(d));
      snapshot(d, 'manual', '');
      return publicDoc(d);
    },
    AUTH,
  ],
  'GET /docs/:id': [(req: MockRequest) => publicDoc(docOf(req, req.params.id)), AUTH],
  /** autosave: a version is kept when the text changed and the last one is older than a minute, or when `snapshot` is true */
  'PATCH /docs/:id': [
    (req: MockRequest<{ title?: string; content?: string; snapshot?: boolean; label?: string }>) => {
      const d = docOf(req, req.params.id);
      const b = req.body ?? {};
      const title = b.title === undefined ? d.title : cleanTitle(b.title);
      const content = b.content === undefined ? d.content : cleanDocContent(b.content);
      const changed = content !== d.content;
      const last = versionsOf(d.id).at(-1);
      const prevTitle = d.title;
      db.commit(() => {
        d.title = title;
        d.content = content;
        if (changed || title !== prevTitle) d.updatedAt = nowIso();
      });
      if (b.snapshot) snapshot(d, 'manual', String(b.label ?? '').slice(0, 60));
      else if (changed && (!last || Date.parse(last.createdAt) < now() - 60_000)) snapshot(d, 'autosave');
      return publicDoc(d);
    },
    AUTH,
  ],
  'DELETE /docs/:id': [
    (req: MockRequest) => {
      const d = docOf(req, req.params.id);
      db.commit((x) => {
        x.docs = x.docs.filter((y) => y.id !== d.id);
        x.versions = x.versions.filter((v) => v.docId !== d.id);
      });
      return null;
    },
    AUTH,
  ],
  'GET /docs/:id/versions': [(req: MockRequest) => versionsOf(docOf(req, req.params.id).id).reverse().map(publicVersion), AUTH],
  'POST /docs/:id/versions/:vid/restore': [
    (req: MockRequest) => {
      const d = docOf(req, req.params.id);
      const v = db.data.versions.find((x) => x.id === req.params.vid && x.docId === d.id) ?? fail(404, 'VERSION_NOT_FOUND', 'No such version');
      snapshot(d, 'restore', 'قبل الاستعادة');
      db.commit(() => {
        d.content = v.content;
        d.updatedAt = nowIso();
      });
      return publicDoc(d);
    },
    AUTH,
  ],
  /** apply an AI action to `content[start, end)`; the result replaces the range and a version is saved */
  'POST /docs/:id/ai': [
    (req: MockRequest<{ action: ChatAction; start: number; end: number }>): DocAiResult => {
      const d = docOf(req, req.params.id);
      const { action, start, end } = req.body ?? ({} as never);
      if (!CHAT_ACTIONS.includes(action)) fail(422, 'VALIDATION', 'Unknown action', { action: 'INVALID' });
      if (!Number.isInteger(start) || !Number.isInteger(end) || start < 0 || end > d.content.length || start >= end) fail(422, 'VALIDATION', 'Select a range inside the document', { range: 'INVALID' });
      const original = d.content.slice(start, end);
      if (validatePrompt(original)) fail(422, 'VALIDATION', 'The selection is empty', { range: 'EMPTY' });
      if (original.length > LIMITS.promptMax) fail(422, 'VALIDATION', 'Selection too long', { range: 'TOO_LONG', max: String(LIMITS.promptMax), length: String(original.length) });
      const r = applyAction(action, original, { variant: 1 });
      const newLen = d.content.length - original.length + r.text.length;
      if (newLen > LIMITS.docMax) fail(422, 'VALIDATION', `The result would make the document longer than ${LIMITS.docMax} characters`, { content: 'TOO_LONG', max: String(LIMITS.docMax), length: String(newLen) });
      charge(req.user!.sub, 'doc-ai');
      snapshot(d, 'ai', 'قبل التعديل الذكي');
      db.commit(() => {
        d.content = d.content.slice(0, start) + r.text + d.content.slice(end);
        d.updatedAt = nowIso();
      });
      return { action, start, end: start + r.text.length, original, replacement: r.text, changes: r.changes, doc: publicDoc(d), usage: brief(req.user!.sub) };
    },
    AUTH,
  ],
  'GET /docs/:id/export': [
    (req: MockRequest): DocExport => {
      const d = docOf(req, req.params.id);
      const fmt = q1(req.query.format) ?? 'md';
      if (fmt !== 'txt' && fmt !== 'md') fail(422, 'VALIDATION', 'format must be txt or md', { format: 'INVALID' });
      const name = (d.title.replace(/[\\/:*?"<>|]+/g, '').trim() || 'document').slice(0, 60);
      return fmt === 'md' ? { filename: `${name}.md`, mime: 'text/markdown;charset=utf-8', content: d.content } : { filename: `${name}.txt`, mime: 'text/plain;charset=utf-8', content: toPlain(d.content) };
    },
    AUTH,
  ],
} as const;
