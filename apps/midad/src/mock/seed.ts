import { rng } from '@pf/core/db';
import { now } from '../api/clock';
import { generate } from '../api/generator';
import { countTokens } from '../api/text';
import { DEFAULT_GEN, type Feedback, type GenSettings, type MessageStatus, type Plan, type UserSettings } from '../api/types';
import { addDays, today } from '../api/util';

export const SEED_VERSION = 3;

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

export const DEMO = { id: 'u-demo', name: 'ليلى القحطاني', phone: '+966558301274', email: 'layla@example.com', plan: 'free' as Plan };
export const DEMO_PRO = { id: 'u-demo-pro', name: 'سلطان الدوسري', phone: '+966566666666', email: 'sultan@example.com', plan: 'pro' as Plan };
export const isDemoId = (id: string) => id.startsWith('u-demo');

export const defaultSettings = (): UserSettings => ({ language: 'ar', theme: 'system', tone: DEFAULT_GEN.tone, length: DEFAULT_GEN.length, dialect: DEFAULT_GEN.dialect });

const HOUR = 3600e3;
const iso = (ms: number) => new Date(ms).toISOString();

const MEETING_NOTES =
  'اجتماع مورّد التغليف، الأحد. حضر أبو فيصل من المورّد ومعنا ريم وماجد. سعر الكرتون المقاس الوسط يرتفع 6% من أول الشهر القادم. طلبنا تثبيت السعر القديم على الطلبية الحالية ووافق بشرط الدفع خلال 10 أيام. الدفعة المتأخرة من الأكياس (1,200 حبة) توصل الخميس إن شاء الله، غير مؤكد. ماجد يرسل له المقاسات الجديدة قبل الثلاثاء. موضوع الطباعة على الشريط اللاصق تأجل. ريم تراجع فاتورة الشهر الماضي لأن فيها فرق 340 ر.س.';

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
  convo(DEMO.id, 'رد على عميل: تأخر طلب رقم SO-4817', [{ p: 'اكتب رسالة للعميل عن تأخر الطلب رقم SO-4817 إلى يوم الخميس', s: { tone: 'formal' } }], 26);
  convo(DEMO.id, 'ملخص اجتماع المورّد (تغليف)', [{ p: `لخّص هذا النص: ${MEETING_NOTES}`, s: { tone: 'formal' } }], 50);
  convo(DEMO.id, 'متابعة فاتورة INV-2318 بمبلغ 4,286.50 ر.س', [{ p: 'اكتب رسالة لمتابعة سداد الفاتورة INV-2318 بمبلغ 4,286.50 ر.س', s: { tone: 'simple' } }, { p: 'اجعلها رسمية' }], 74);
  convo(DEMO.id, 'إعلان دوام رمضان لفرع حي الندى', [{ p: 'اكتب إعلان دوام رمضان لفرع حي الندى', s: { tone: 'friendly' } }], 120, { archived: true });
  convo(DEMO_PRO.id, 'قارن بين العمل الحر والوظيفة', [{ p: 'قارن بين العمل الحر والوظيفة', s: { length: 'long' } }], 5);

  const quote = [
    '# عرض سعر QT-0471',
    'المرسَل إليه: شركة أفق الإمداد للتجارة والخدمات اللوجستية المحدودة\nالموضوع: توريد مواد تغليف\nرقم المرجع: QT-0471',
    '- كرتون شحن مقاس وسط: 500 × 3.20 = 1,600.00 ر.س\n- أكياس تغليف مطبوعة: 1,200 × 0.85 = 1,020.00 ر.س\n- شريط لاصق: 96 × 4.50 = 432.00 ر.س',
    'المجموع قبل الضريبة: 3,052.00 ر.س\nضريبة القيمة المضافة 15%: 457.80 ر.س\nالإجمالي شامل الضريبة: 3,509.80 ر.س',
    'موعد التسليم: ____________\nصلاحية العرض: 14 يومًا من تاريخه.',
  ];
  const mkDoc = (ownerId: string, title: string, content: string, ageH: number) => {
    const id = `d-${ownerId}-${db.docs.length + 1}`;
    db.docs.push({ id, ownerId, title, content, createdAt: iso(now() - ageH * HOUR), updatedAt: iso(now() - (ageH - 1) * HOUR) });
    db.versions.push({ id: `${id}-v1`, docId: id, createdAt: iso(now() - ageH * HOUR), label: 'المسودة الأولى', source: 'manual', content: content.split('\n\n').slice(0, 2).join('\n\n') });
    db.versions.push({ id: `${id}-v2`, docId: id, createdAt: iso(now() - (ageH - 1) * HOUR), label: '', source: 'autosave', content });
  };
  mkDoc(DEMO.id, 'عرض سعر QT-0471 لشركة أفق الإمداد للتجارة والخدمات اللوجستية المحدودة', quote.join('\n\n'), 410);
  mkDoc(DEMO.id, 'مهام التشغيل', '# مهام التشغيل\n\n- متأخرة: تحصيل الفاتورة INV-2318 (4,286.50 ر.س)، المسؤول ماجد، استحقت قبل 9 أيام.\n- ريم: مراجعة فرق 340 ر.س مع مورّد التغليف.\n- ماجد: إرسال مقاسات الكرتون الجديدة قبل الثلاثاء.\n- ليلى: إبلاغ عميل الطلب SO-4817 بموعد التسليم.\n- نورة: جرد الأكياس بعد وصول 1,200 حبة.', 31);

  // drafts of uneven age and depth: unfinished, empty, long, English
  const draft = (title: string, content: string, ageH: number, versions: number) => {
    const id = `d-${DEMO.id}-${db.docs.length + 1}`;
    const updated = now() - ageH * HOUR;
    db.docs.push({ id, ownerId: DEMO.id, title, content, createdAt: iso(updated - versions * 7 * HOUR), updatedAt: iso(updated) });
    for (let v = 1; v <= versions; v++) {
      const cut = content.slice(0, Math.ceil((content.length * v) / versions));
      db.versions.push({ id: `${id}-v${v}`, docId: id, createdAt: iso(updated - (versions - v) * 7 * HOUR), label: v === 1 ? 'المسودة الأولى' : '', source: v === 1 ? 'manual' : 'autosave', content: cut });
    }
  };
  const para = 'يبدأ استلام البضاعة بمطابقة أمر الشراء مع إشعار التسليم، ثم عدّ الكراتين قبل توقيع السائق. أي نقص أو تلف يُكتب على الإشعار نفسه وتُلتقط له صورة، ولا يُقبل الاعتراض بعد مغادرة المندوب. تُرتّب الأصناف حسب تاريخ الانتهاء، الأقدم في الأمام.';
  draft('', 'نقاط للاتصال مع المالك:\nالإيجار\nصيانة المكيف', 2, 1);
  draft('خطاب اعتذار لعميل', '', 9, 1);
  draft('دليل استلام المستودع', ['# دليل استلام المستودع', ...Array.from({ length: 27 }, (_, i) => `## البند ${i + 1}\n${para}`)].join('\n\n'), 53, 7);
  draft('Supplier follow-up (English)', 'Dear Mr. Haddad,\n\nThe second batch of printed bags (1,200 pcs) has not arrived yet. Could you confirm a delivery date before Thursday?\n\nRegards,\nLayla', 97, 3);
  draft('محضر اجتماع المورّد', MEETING_NOTES, 171, 4);
  draft('إعلان وظيفة: أمين مستودع', 'مطلوب أمين مستودع في حي السلي بالرياض. الدوام من 8 صباحًا إلى 5 مساءً، الأحد إلى الخميس.\n\nالراتب: يحدد بعد المقابلة', 268, 2);
  draft('رد على شكوى SO-4790', 'السيد ماجد،\n\nوصلتنا ملاحظتك عن الكرتون المتضرر (14 من 200). سنرسل البديل مع طلبية الأسبوع القادم.', 388, 5);
  draft('سياسة الإرجاع', 'يقبل الإرجاع خلال 7 أيام من الاستلام بشرط سلامة التغليف. المطبوع حسب الطلب لا يُرجع.', 577, 6);
  draft('أفكار منشور العيد', '- خصم على أكياس الهدايا\n- صورة للفريق\n- ؟', 838, 1);

  // message counts per day for the usage chart (today's are the real seeded chats + a few more)
  const r = rng(77);
  for (const u of [DEMO, DEMO_PRO]) {
    const todayCount = u.id === DEMO.id ? 6 : 3;
    for (let k = 0; k < todayCount; k++) db.usage.push({ ownerId: u.id, ts: now() - (k + 1) * 600e3, kind: 'chat', tokens: 120 + Math.floor(r() * 300) });
    for (let d = 1; d <= 6; d++) {
      const at = Date.parse(`${addDays(today(), -d)}T12:00:00+03:00`);
      const c = new Date(at).getUTCDay() === 5 ? 1 : [11, 4, 9, 14, 6, 8][d - 1];
      const base = Date.parse(`${addDays(today(), -d)}T12:00:00+03:00`);
      for (let k = 0; k < c; k++) db.usage.push({ ownerId: u.id, ts: base + k * 60e3, kind: r() < 0.8 ? 'chat' : 'action', tokens: 100 + Math.floor(r() * 400) });
    }
  }
  return db;
}
