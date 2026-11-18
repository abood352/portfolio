import { rng } from '@pf/core/db';
import { now } from '../api/clock';
import { generate } from '../api/generator';
import { countTokens } from '../api/text';
import { DEFAULT_GEN, type Feedback, type GenSettings, type MessageStatus, type Plan, type UserSettings } from '../api/types';
import { addDays, today } from '../api/util';

export const SEED_VERSION = 1;

export interface DbUser {
  id: string;
  name: string;
  phone?: string;
  email?: string;
  plan: Plan;
  createdAt: string;
}
export interface DbMessage {
  id: string;
  conversationId: string;
  parentId: string | null;
  role: 'user' | 'assistant';
  content: string;
  /** the complete answer, held by the "server" while it is streamed out; never sent to the client */
  full: string;
  status: MessageStatus;
  createdAt: string;
  variant: number;
  settings: GenSettings;
  feedback: Feedback | null;
  tokens: number;
  templateId?: string;
  templateValues?: Record<string, string>;
}
export interface DbConv {
  id: string;
  ownerId: string;
  title: string;
  pinned: boolean;
  archived: boolean;
  createdAt: string;
  updatedAt: string;
  activeLeafId: string | null;
}
export interface DbDoc {
  id: string;
  ownerId: string;
  title: string;
  content: string;
  createdAt: string;
  updatedAt: string;
}
export interface DbVersion {
  id: string;
  docId: string;
  createdAt: string;
  label: string;
  source: 'autosave' | 'manual' | 'ai' | 'restore';
  content: string;
}
export interface DbUsage {
  ownerId: string;
  ts: number;
  kind: string;
  tokens: number;
}
export interface DbOtp {
  requestId: string;
  identifier: string;
  code: string;
  expiresAt: number;
  attempts: number;
}
export interface Db {
  seededOn: string;
  users: DbUser[];
  otps: DbOtp[];
  conversations: DbConv[];
  messages: DbMessage[];
  docs: DbDoc[];
  versions: DbVersion[];
  usage: DbUsage[];
  settings: Record<string, UserSettings>;
  /** messages sent by visitors without an account, by guest id */
  guests: Record<string, number>;
}

export const DEMO = { id: 'u-demo', name: 'ليلى القحطاني', phone: '+966555555555', email: 'layla@example.com', plan: 'free' as Plan };
export const DEMO_PRO = { id: 'u-demo-pro', name: 'سلطان الدوسري', phone: '+966566666666', email: 'sultan@example.com', plan: 'pro' as Plan };
export const isDemoId = (id: string) => id.startsWith('u-demo');

export const defaultSettings = (): UserSettings => ({ language: 'ar', theme: 'system', tone: DEFAULT_GEN.tone, length: DEFAULT_GEN.length, dialect: DEFAULT_GEN.dialect });

const HOUR = 3600e3;
const iso = (ms: number) => new Date(ms).toISOString();

const ARTICLE =
  'يشهد الاقتصاد السعودي تحوّلًا ملحوظًا في السنوات الأخيرة بفضل تنويع مصادر الدخل. فقد ارتفعت مساهمة القطاعات غير النفطية في الناتج المحلي بصورة واضحة. وتقود السياحة والترفيه والخدمات اللوجستية هذا النمو. كما تدعم المشاريع الكبرى فرص العمل وتجذب الاستثمارات الأجنبية. ويرى الخبراء أن استمرار الإصلاحات وتطوير المهارات سيعزّزان هذا المسار في المرحلة القادمة.';

export function seed(): Db {
  const db: Db = { seededOn: today(), users: [], otps: [], conversations: [], messages: [], docs: [], versions: [], usage: [], settings: {}, guests: {} };
  for (const u of [DEMO, DEMO_PRO]) {
    db.users.push({ ...u, createdAt: iso(now() - 40 * 24 * HOUR) });
    db.settings[u.id] = defaultSettings();
  }

  let n = 0;
  /** a finished conversation of (prompt → generated answer) turns */
  const convo = (ownerId: string, title: string, turns: { p: string; s?: Partial<GenSettings>; fb?: Feedback }[], ageH: number, o: { pinned?: boolean; archived?: boolean } = {}) => {
    const cid = `c-${ownerId}-${++n}`;
    let parent: string | null = null;
    let at = now() - ageH * HOUR;
    let prev: string | undefined;
    for (const t of turns) {
      const s = { ...DEFAULT_GEN, ...t.s };
      const text = generate(t.p, s, 0, prev);
      const uid = `m-${cid}-${db.messages.length}`;
      db.messages.push({ id: uid, conversationId: cid, parentId: parent, role: 'user', content: t.p, full: t.p, status: 'done', createdAt: iso(at), variant: 0, settings: s, feedback: null, tokens: countTokens(t.p) });
      at += 20_000;
      const aid = `m-${cid}-${db.messages.length}`;
      db.messages.push({ id: aid, conversationId: cid, parentId: uid, role: 'assistant', content: text, full: text, status: 'done', createdAt: iso(at), variant: 0, settings: s, feedback: t.fb ?? null, tokens: countTokens(text) });
      parent = aid;
      prev = text;
      at += 60_000;
    }
    db.conversations.push({ id: cid, ownerId, title, pinned: !!o.pinned, archived: !!o.archived, createdAt: iso(now() - ageH * HOUR), updatedAt: iso(at), activeLeafId: parent });
  };

  convo(DEMO.id, 'بريد رسمي لطلب إجازة', [{ p: 'اكتب بريدًا رسميًا لطلب إجازة سنوية لمدة أسبوعين', s: { tone: 'formal' }, fb: { value: 'up' } }, { p: 'اختصرها' }], 3, { pinned: true });
  convo(DEMO.id, 'نصائح لتحسين النوم', [{ p: 'اعطني نصائح لتحسين النوم', s: { length: 'long' } }], 26);
  convo(DEMO.id, 'ملخص مقال عن الاقتصاد', [{ p: `لخّص هذا النص: ${ARTICLE}`, s: { tone: 'formal' } }], 50);
  convo(DEMO.id, 'دالة عكس نص', [{ p: 'اكتب دالة بالبايثون لعكس نص', s: { tone: 'simple' } }, { p: 'ترجم' }], 74);
  convo(DEMO.id, 'منشور إطلاق مقهى', [{ p: 'اكتب منشور انستقرام عن افتتاح مقهى جديد في الرياض', s: { tone: 'persuasive', length: 'long' } }], 120, { archived: true });
  convo(DEMO_PRO.id, 'قارن بين العمل الحر والوظيفة', [{ p: 'قارن بين العمل الحر والوظيفة', s: { length: 'long' } }], 5);

  const pieces = [
    '# القراءة عادة تُبنى\n\nالقراءة ليست موهبة تُمنح لقلّة، بل عادة تُبنى بالتدرّج. يكفي أن تبدأ بعشر صفحات كل يوم لتجد نفسك بعد شهر قد أنهيت كتابًا كاملًا.',
    '## كيف تبدأ؟\n\n- اختر كتابًا يهمّك فعلًا لا كتابًا يُقال إنه مهم.\n- خصّص وقتًا ثابتًا، ولو قبل النوم.\n- دوّن اقتباسًا واحدًا في كل جلسة.',
  ];
  const mkDoc = (ownerId: string, title: string, content: string, ageH: number) => {
    const id = `d-${ownerId}-${db.docs.length + 1}`;
    db.docs.push({ id, ownerId, title, content, createdAt: iso(now() - ageH * HOUR), updatedAt: iso(now() - (ageH - 1) * HOUR) });
    db.versions.push({ id: `${id}-v1`, docId: id, createdAt: iso(now() - ageH * HOUR), label: 'النسخة الأولى', source: 'manual', content: content.split('\n\n')[0] });
    db.versions.push({ id: `${id}-v2`, docId: id, createdAt: iso(now() - (ageH - 1) * HOUR), label: '', source: 'autosave', content });
  };
  mkDoc(DEMO.id, 'مقال عن القراءة', pieces.join('\n\n'), 30);
  mkDoc(DEMO.id, 'خطة الأسبوع', '# خطة الأسبوع\n\n1. إنهاء تقرير المبيعات\n2. اجتماع الفريق يوم الثلاثاء\n3. مراجعة العقد الجديد', 8);

  // message counts per day for the usage chart (today's are the real seeded chats + a few more)
  const r = rng(77);
  for (const u of [DEMO, DEMO_PRO]) {
    const todayCount = u.id === DEMO.id ? 6 : 3;
    for (let k = 0; k < todayCount; k++) db.usage.push({ ownerId: u.id, ts: now() - (k + 1) * 600e3, kind: 'chat', tokens: 120 + Math.floor(r() * 300) });
    for (let d = 1; d <= 6; d++) {
      const c = 2 + Math.floor(r() * 13);
      const base = Date.parse(`${addDays(today(), -d)}T12:00:00+03:00`);
      for (let k = 0; k < c; k++) db.usage.push({ ownerId: u.id, ts: base + k * 60e3, kind: r() < 0.8 ? 'chat' : 'action', tokens: 100 + Math.floor(r() * 400) });
    }
  }
  return db;
}
