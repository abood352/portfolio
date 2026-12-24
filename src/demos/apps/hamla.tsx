import '@fontsource/rubik/400.css';
import '@fontsource/rubik/500.css';
import '@fontsource/rubik/600.css';
import '@fontsource/noto-kufi-arabic/600.css';
import { useState, type ReactNode } from 'react';
import { arCount, gDate, sar, timeLabel, usePending } from '../gulf';
import { Icon } from '../icons';
import { addDays, fmt, todayIso, uid, usePersisted, useRoute, useTitle, useToast, useStartBlank } from '../kit';
import { Dialog, Link, Toast } from '../ui';
import x from './hamla.module.css';

/* ───────── جهات الاتصال (بيانات وهمية ثابتة) ───────── */
const cities = ['الرياض', 'جدة', 'الدمام', 'مكة المكرمة', 'أبها', 'تبوك', 'بريدة'];
const genders = ['رجال', 'نساء'];
const tiers = ['جديد', 'متكرر', 'VIP'];

interface Contact {
  name: string;
  phone: string;
  email: string;
  city: string;
  gender: string;
  tier: string;
  orders: number;
  spend: number;
  lastDays: number;
}

function hash(text: string) {
  let h = 2166136261;
  for (let i = 0; i < text.length; i++) h = Math.imul(h ^ text.charCodeAt(i), 16777619);
  return h >>> 0;
}
const unit = (text: string) => (hash(text) % 10000) / 10000;
const tierOf = (orders: number) => (orders > 12 ? tiers[2] : orders > 3 ? tiers[1] : tiers[0]);

const firstMen = ['محمد', 'عبدالله', 'فهد', 'سلطان', 'خالد', 'تركي', 'ناصر', 'سعد', 'ماجد', 'ريان'];
const firstWomen = ['نورة', 'سارة', 'ريم', 'هند', 'لطيفة', 'منيرة', 'أمل', 'شهد', 'العنود', 'دانة'];
const families = ['العتيبي', 'القحطاني', 'الشهري', 'الدوسري', 'الحربي', 'الغامدي', 'المطيري', 'الزهراني', 'السبيعي', 'العنزي', 'البقمي', 'الأحمدي'];

const sampleContacts: Contact[] = Array.from({ length: 3187 }, (_, i) => {
  const r = (k: string) => unit(`${k}-${i}-hamla`);
  const orders = i === 0 ? 17 : Math.floor(r('o') * r('o2') * 24);
  const gender = i === 0 || r('g') < 0.46 ? genders[0] : genders[1];
  const firsts = gender === genders[0] ? firstMen : firstWomen;
  const first = firsts[Math.floor(r('n') * firsts.length)];
  return {
    name: i === 0 ? 'عبدالرحمن بن محمد آل الشيخ القحطاني' : `${first} ${families[Math.floor(r('f') * families.length)]}`,
    phone: i && r('p') < 0.04 ? '' : `+9665${String(hash(`m-${i}`) % 100000000).padStart(8, '0')}`,
    email: i && r('e') < 0.07 ? '' : `c${10400 + i}@example.com`,
    city: i && r('nc') < 0.03 ? '' : cities[Math.floor(r('c') * r('c2') * cities.length)],
    gender,
    tier: tierOf(orders),
    orders,
    spend: Math.round(orders * (60 + r('s') * 260)),
    lastDays: Math.floor(r('l') * r('l2') * 365),
  };
});

/* ───────── استيراد العملاء ───────── */
const westernDigits = (v: string) => v.replace(/[٠-٩]/g, (d) => String(d.charCodeAt(0) - 0x660));
function parseContacts(text: string) {
  const list: Contact[] = [];
  const rejected: { line: number; why: string }[] = [];
  const seen = new Set<string>();
  text.split(/\r?\n/).forEach((raw, i) => {
    if (!raw.trim() || (i === 0 && /الجوال|الاسم/.test(raw))) return;
    const sep = raw.includes('\t') ? '\t' : raw.includes(';') ? ';' : /,|،/;
    const [name = '', rawPhone = '', email = '', city = '', orders = '', spend = '', last = ''] = raw.split(sep).map((v) => westernDigits(v.trim().replace(/^"|"$/g, '')));
    const digits = rawPhone.replace(/[\s\-()]/g, '');
    const m = /^(?:\+?966|00966|0)?(5\d{8})$/.exec(digits);
    const phone = m ? `+966${m[1]}` : '';
    const mail = /^\S+@\S+\.\S+$/.test(email) ? email.toLowerCase() : '';
    const reject = (why: string) => rejected.push({ line: i + 1, why });
    if (digits && !phone) return reject('رقم جوال غير صالح. صحّحه بصيغة 05xxxxxxxx');
    if (!phone && !mail) return reject('بلا جوال ولا بريد. أضف أحدهما');
    if ((phone && seen.has(phone)) || (mail && seen.has(mail))) return reject('مكرر. استُبعد');
    if (phone) seen.add(phone);
    if (mail) seen.add(mail);
    const n = Math.max(0, Math.floor(Number(orders) || 0));
    const when = /^\d{4}-\d{2}-\d{2}$/.test(last) ? Date.parse(last) : NaN;
    // Excel pastes amounts with thousands separators, e.g. 1,284.50
    const total = Number(spend.replace(/[,٬]/g, '').replace('٫', '.')) || 0;
    list.push({ name, phone, email: mail, city, gender: '', tier: tierOf(n), orders: n, spend: Math.max(0, total), lastDays: Number.isNaN(when) ? -1 : Math.max(0, Math.round((Date.parse(todayIso()) - when) / 864e5)) });
  });
  return { list, rejected };
}
const citiesOf = (list: Contact[]) => [...new Set(list.map((c) => c.city).filter(Boolean))];
const lastOrder = (c: Contact) => (c.lastDays < 0 || !c.orders ? '' : addDays(todayIso(), -c.lastDays));

function toCsv(list: Contact[]) {
  const cell = (v: string | number) => {
    const text = String(v);
    // Leading = + - @ would run as a formula in spreadsheet apps (phone numbers are safe)
    const safe = /^[=+\-@]/.test(text) && !/^\+\d+$/.test(text) ? `'${text}` : text;
    return `"${safe.replace(/"/g, '""')}"`;
  };
  const rows = list.map((c) => [c.name, c.phone, c.email, c.city, c.orders, c.spend, lastOrder(c)]);
  return [['الاسم', 'الجوال', 'البريد', 'المدينة', 'الطلبات', 'الإجمالي', 'آخر طلب'], ...rows].map((row) => row.map(cell).join(',')).join('\r\n');
}

/* ───────── قواعد الشرائح ───────── */
type Field = 'city' | 'gender' | 'tier' | 'orders' | 'spend' | 'lastDays';
type Op = 'is' | 'not' | 'gte' | 'lte';
interface Rule {
  id: string;
  field: Field;
  op: Op;
  value: string;
}
interface Segment {
  id: string;
  name: string;
  match: 'all' | 'any';
  rules: Rule[];
}

const fields: Record<Field, { label: string; options?: string[]; unit?: string; start: string }> = {
  city: { label: 'المدينة', options: cities, start: 'الرياض' },
  gender: { label: 'القسم', options: genders, start: 'نساء' },
  tier: { label: 'نوع العميل', options: tiers, start: 'متكرر' },
  orders: { label: 'عدد الطلبات', unit: 'طلب', start: '3' },
  spend: { label: 'إجمالي الشراء', unit: 'ر.س', start: '500' },
  lastDays: { label: 'أيام منذ آخر طلب', unit: 'يوم', start: '60' },
};
const opLabel: Record<Op, string> = { is: 'هو', not: 'ليس', gte: 'على الأقل', lte: 'على الأكثر' };
const opsFor = (f: Field): Op[] => (fields[f].options ? ['is', 'not'] : ['gte', 'lte']);
const ruleValid = (r: Rule) => !!fields[r.field].options || (r.value.trim() !== '' && Number(r.value) >= 0);

function passes(c: Contact, r: Rule) {
  const v = c[r.field];
  if (r.field === 'lastDays' && c.lastDays < 0) return false;
  if (r.op === 'is') return v === r.value;
  if (r.op === 'not') return v !== r.value;
  return r.op === 'gte' ? Number(v) >= Number(r.value) : Number(v) <= Number(r.value);
}
function membersOf(seg: Segment, contacts: Contact[] = sampleContacts) {
  const rules = seg.rules.filter(ruleValid);
  if (!rules.length) return contacts;
  return contacts.filter((c) => (seg.match === 'all' ? rules.every((r) => passes(c, r)) : rules.some((r) => passes(c, r))));
}

const seedSegments = (): Segment[] => [
  { id: 'all', name: 'كل المشتركين', match: 'all', rules: [] },
  { id: 'loyal', name: 'متكررو الرياض', match: 'all', rules: [{ id: 'r1', field: 'city', op: 'is', value: 'الرياض' }, { id: 'r2', field: 'orders', op: 'gte', value: '4' }] },
  { id: 'sleep', name: 'بلا طلب منذ 90 يوماً', match: 'all', rules: [{ id: 'r3', field: 'lastDays', op: 'gte', value: '90' }, { id: 'r4', field: 'orders', op: 'gte', value: '1' }] },
  { id: 'vip', name: 'VIP', match: 'any', rules: [{ id: 'r5', field: 'spend', op: 'gte', value: '2500' }, { id: 'r6', field: 'tier', op: 'is', value: 'VIP' }] },
];

/* ───────── الحملات ───────── */
type Channel = 'email' | 'sms';
type Status = 'draft' | 'scheduled' | 'sent';
type BlockType = 'head' | 'text' | 'button' | 'image' | 'coupon' | 'divider';
interface Block {
  id: string;
  type: BlockType;
  text: string;
  url?: string;
}
interface Campaign {
  segmentName?: string;
  noStats?: boolean;
  no: number;
  id: string;
  name: string;
  channel: Channel;
  segmentId: string;
  status: Status;
  date: string;
  minutes: number;
  ab: boolean;
  split: number;
  subjectA: string;
  subjectB: string;
  blocks: Block[];
  sms: string;
  reach: number;
}

const blockMeta: Record<BlockType, { label: string; start: string }> = {
  head: { label: 'عنوان', start: 'عنوان' },
  text: { label: 'فقرة', start: 'نص الفقرة' },
  image: { label: 'صورة', start: 'وصف الصورة' },
  button: { label: 'زر', start: 'تسوّق' },
  coupon: { label: 'قسيمة', start: 'WELCOME15' },
  divider: { label: 'فاصل', start: '' },
};
const statusLabel: Record<Status, string> = { draft: 'مسودة', scheduled: 'مجدولة', sent: 'أُرسلت' };
const regNo = (c: Campaign) => `ص-${String(c.no).padStart(4, '0')}`;
const channelLabel: Record<Channel, string> = { email: 'بريد إلكتروني', sms: 'رسالة نصية' };
const times = [540, 660, 780, 990, 1110, 1200, 1290];

const reachOf = (members: Contact[], channel: Channel) => members.filter((m) => (channel === 'email' ? m.email : m.phone)).length;
const mk = (type: BlockType, text: string, id: string): Block => ({ id, type, text });
const seedCampaigns = (): Campaign[] => {
  const t = todayIso();
  const base = { ab: false, split: 50, subjectB: '', blocks: [], sms: '' };
  const old = (id: string, no: number, name: string, days: number, minutes: number, reach: number, segmentName: string, segmentId: string, sms: string): Campaign => ({
    ...base, id, no, name, minutes, reach, segmentName, segmentId, sms, subjectA: '', channel: 'sms', status: 'sent', date: addDays(t, -days),
  });
  const segs = seedSegments();
  const sentTo = (i: number, channel: Channel) => ({ segmentId: segs[i].id, segmentName: segs[i].name, status: 'sent' as const, channel, reach: reachOf(membersOf(segs[i]), channel) });
  return [
    {
      ...base, id: 'c-winter', no: 115, minutes: 1230, name: 'شتاء: معاطف وأوشحة', ...sentTo(0, 'email'), date: addDays(t, -9), ab: true,
      subjectA: 'وصلت تشكيلة الشتاء', subjectB: 'معاطف الصوف من 289 ر.س',
      blocks: [mk('image', 'معطف صوفي', 'b1'), mk('head', 'الشتاء في متجر سديم', 'b2'), mk('text', 'معاطف وأوشحة بخامات ثقيلة ومقاسات من الصغير حتى الواسع جداً.', 'b3'), mk('button', 'شاهد التشكيلة', 'b4')],
    },
    {
      ...base, id: 'c-back', no: 118, minutes: 780, name: 'استرجاع 90 يوم BACK15', ...sentTo(2, 'sms'), date: addDays(t, -4),
      subjectA: '', sms: 'خصم 15% على طلبك من متجر سديم برمز BACK15 حتى الخميس. للإلغاء أرسل STOP',
    },
    {
      ...base, id: 'c-vip', no: 123, minutes: 1200, name: 'VIP وصول مبكر 24 ساعة', channel: 'email', segmentId: 'vip', status: 'scheduled', date: addDays(t, 3), reach: 0,
      subjectA: 'طلبك قبل الطرح بيوم: EARLY20',
      blocks: [mk('head', 'وصول مبكر 24 ساعة', 'b5'), mk('text', 'الإصدار الجديد متاح لك قبل طرحه بيوم. الخصم 20% بالرمز أدناه.', 'b6'), mk('coupon', 'EARLY20', 'b7'), mk('button', 'تسوّق', 'b8')],
    },
    {
      ...base, id: 'c-riyadh', no: 125, minutes: 990, name: 'فرع الياسمين: رسالة الافتتاح', channel: 'sms', segmentId: 'loyal', status: 'draft', date: addDays(t, 6), reach: 0,
      subjectA: '', sms: 'نفتتح فرع الياسمين الخميس 4 العصر. خصم 20% بالفرع 3 أيام. للإلغاء أرسل STOP',
    },
    {
      ...base, id: 'c-sizes', no: 120, minutes: 1110, name: 'مقاسات رجعت للمخزون', channel: 'sms', segmentId: 'loyal', status: 'draft', date: addDays(t, -2), reach: 0,
      subjectA: '', sms: 'رجعت مقاسات المعاطف في متجر سديم. للإلغاء أرسل STOP',
    },
    {
      ...base, id: 'c-autumn', no: 109, minutes: 660, name: 'خريف: أطقم قطنية', ...sentTo(1, 'sms'), date: addDays(t, -23),
      subjectA: '', sms: 'أطقم قطنية من 149 ر.س في متجر سديم. للإلغاء أرسل STOP',
    },
    {
      ...base, id: 'c-shoes', no: 104, minutes: 1290, name: 'أحذية: مقاسات محدودة', ...sentTo(3, 'email'), date: addDays(t, -41),
      subjectA: 'أحذية جلدية بمقاسات محدودة',
      blocks: [mk('head', 'أحذية جلدية', 'b9'), mk('text', 'المقاسات من 37 إلى 45. التوصيل خلال 3 أيام عمل.', 'b10'), mk('button', 'عرض المقاسات', 'b11')],
    },
    old('c-ship', 112, 'توصيل مجاني فوق 299', 17, 1170, 2968, 'كل المشتركين', 'all', 'التوصيل مجاني للطلبات فوق 299 ر.س حتى السبت. للإلغاء أرسل STOP'),
    old('c-jeddah', 108, 'تصفية فرع جدة', 26, 960, 412, 'عملاء جدة', 'g-jeddah', 'تصفية في فرع جدة من الأربعاء إلى الجمعة. للإلغاء أرسل STOP'),
    old('c-school', 101, 'العودة للمدارس', 58, 690, 1093, 'كل المشتركين', 'all', 'ملابس المدارس وصلت متجر سديم. للإلغاء أرسل STOP'),
    old('c-summer', 97, 'تخفيضات آخر الصيف', 73, 1260, 2791, 'كل المشتركين', 'all', 'خصم حتى 40% على قطع الصيف في متجر سديم. للإلغاء أرسل STOP'),
  ];
};

/* ───────── العدّاد العربي للرسائل النصية ───────── */
const latinOnly = /^[A-Za-z0-9 @$_!"#%&'()*+,\-./:;<=>?\r\n]*$/;
function smsStats(text: string) {
  const unicode = !latinOnly.test(text);
  const single = unicode ? 70 : 160;
  const multi = unicode ? 67 : 153;
  const len = text.length;
  const parts = len === 0 ? 0 : len <= single ? 1 : Math.ceil(len / multi);
  const size = parts <= 1 ? single : multi;
  const left = Math.max(1, parts) * size - len;
  return { unicode, len, parts, left, size };
}
const PART_PRICE = 0.09;

/* ───────── أرقام التقرير (محاكاة ثابتة لكل حملة) ───────── */
interface Stage {
  key: string;
  label: string;
  count: number;
  lostNote: string;
}
function funnelOf(c: Campaign): Stage[] {
  const r = (k: string, min: number, span: number) => min + unit(`${c.id}-${k}`) * span;
  const sent = c.reach;
  const delivered = Math.round(sent * r('d', 0.93, 0.05));
  const opened = Math.round(delivered * r('o', 0.34, 0.18));
  const clicked = Math.round((c.channel === 'email' ? opened : delivered) * r('k', c.channel === 'email' ? 0.22 : 0.09, 0.14));
  const bought = Math.round(clicked * r('b', 0.12, 0.14));
  const stages: Stage[] = [
    { key: 'sent', label: 'المرسلة', count: sent, lostNote: '' },
    { key: 'delivered', label: 'التسليم', count: delivered, lostNote: c.channel === 'email' ? 'لم يُسلَّم: عنوان غير صالح أو صندوق ممتلئ' : 'لم يُسلَّم: رقم مغلق أو خارج الخدمة' },
  ];
  if (c.channel === 'email') stages.push({ key: 'opened', label: 'الفتح', count: opened, lostNote: 'لم يفتح' });
  stages.push(
    { key: 'clicked', label: 'النقر', count: clicked, lostNote: 'لم ينقر' },
    { key: 'bought', label: 'الشراء', count: bought, lostNote: 'لم يشترِ' },
  );
  return stages;
}
const revenueOf = (c: Campaign) => {
  const st = funnelOf(c);
  return Math.round(st[st.length - 1].count * (140 + unit(`${c.id}-basket`) * 120));
};
const pct = (part: number, whole: number) => (whole ? (part / whole) * 100 : 0);

/* ───────── مكوّنات مشتركة ───────── */
const pages = ['campaigns', 'audience', 'compose', 'report'] as const;
type Page = (typeof pages)[number];
type Go = (p: Page, param?: string) => void;
type Href = (p: Page, param?: string) => string;
type Show = (text: string, tone?: 'ok' | 'err') => void;
const navItems: { id: Page; label: string }[] = [
  { id: 'campaigns', label: 'الحملات' },
  { id: 'audience', label: 'الجمهور' },
  { id: 'report', label: 'التقارير' },
];

function Head({ title, sub, children }: { title: string; sub?: ReactNode; children?: ReactNode }) {
  return (
    <header className={x.head}>
      <div>
        <h1>{title}</h1>
        {sub && <p>{sub}</p>}
      </div>
      {children && <div className={x.row}>{children}</div>}
    </header>
  );
}

function Blank({ title, hint, action }: { title: string; hint?: string; action?: ReactNode }) {
  return (
    <div className={x.blank}>
      <strong>{title}</strong>
      {hint && <p>{hint}</p>}
      {action}
    </div>
  );
}

/** Dispatch stamp: the state of one entry in the outgoing register. */
function Stamp({ c, large }: { c: Campaign; large?: boolean }) {
  return (
    <span className={`${x.status} ${large ? x.statusLarge : ''}`} data-st={c.status}>
      <b>{c.status === 'scheduled' && c.date < todayIso() ? 'فات موعدها' : statusLabel[c.status]}</b>
      {c.status !== 'draft' && <span>{gDate(c.date, { day: 'numeric', month: 'short' })}{c.status === 'scheduled' && `، ${timeLabel(c.minutes)}`}</span>}
    </span>
  );
}

function Missing({ what, href, go }: { what: string; href: string; go: () => void }) {
  return (
    <>
      <Head title={`لم نجد ${what}`} />
      <Blank title="ربما حُذف أو تغيّر الرابط" action={<Link to={href} go={go} className={x.primary}>العودة إلى القائمة</Link>} />
    </>
  );
}

function Choice<T extends string>({ label, value, options, onChange }: { label: string; value: T; options: { id: T; label: string; count?: number }[]; onChange: (v: T) => void }) {
  return (
    <div className={x.choice} role="group" aria-label={label}>
      {options.map((o) => (
        <button key={o.id} type="button" aria-pressed={value === o.id} onClick={() => onChange(o.id)}>
          {o.label}
          {o.count !== undefined && <small>{fmt(o.count)}</small>}
        </button>
      ))}
    </div>
  );
}

/* ───────── قائمة الحملات ───────── */
function Campaigns({ list, segments, count, deleted, onUndo, go, href, onNew }: { list: Campaign[]; segments: Segment[]; count: number; deleted: Campaign | null; onUndo: () => void; go: Go; href: Href; onNew: (ch: Channel) => void }) {
  const [filter, setFilter] = useState<'all' | Status>('all');
  const [q, setQ] = useState('');
  const shown = list.filter((c) => (filter === 'all' || c.status === filter) && `${c.name} ${regNo(c)}`.includes(q.trim())).sort((a, b) => b.no - a.no);
  const sent = list.filter((c) => c.status === 'sent' && !c.noStats);
  const revenue = sent.reduce((a, c) => a + revenueOf(c), 0);
  const countOf = (st: Status) => list.filter((c) => c.status === st).length;
  const reached = shown.reduce((a, c) => a + (c.status === 'sent' ? c.reach : 0), 0);
  return (
    <>
      <Head title="سجل الصادر">
        <button type="button" className={x.primary} onClick={() => onNew('email')}>
          <Icon name="plus" /> حملة بريد
        </button>
        <button type="button" className={x.btn} onClick={() => onNew('sms')}>
          <Icon name="message" /> رسالة نصية
        </button>
      </Head>
      {deleted && (
        <p className={x.undoBar} role="status">
          حُذفت «{deleted.name}»
          <button type="button" className={x.btn} onClick={onUndo}>تراجع</button>
        </p>
      )}
      <div className={x.toolbar}>
        <Choice label="تصفية حسب الحالة" value={filter} onChange={setFilter} options={[{ id: 'all', label: 'الكل', count: list.length }, { id: 'draft', label: 'المسودات', count: countOf('draft') }, { id: 'scheduled', label: 'المجدولة', count: countOf('scheduled') }, { id: 'sent', label: 'المرسلة', count: countOf('sent') }]} />
        <input className={`${x.input} ${x.search}`} type="search" aria-label="ابحث باسم الحملة أو رقمها" placeholder="ابحث بالاسم أو الرقم" value={q} onChange={(e) => setQ(e.target.value)} />
      </div>
      {shown.length === 0 ? (
        <Blank
          title={q ? 'لا توجد حملة بهذا الاسم أو الرقم' : 'لا توجد حملات هنا بعد'}
          action={list.length === 0 ? <button type="button" className={x.primary} onClick={() => onNew('email')}>حملة بريد</button> : <button type="button" className={x.btn} onClick={() => { setQ(''); setFilter('all'); }}>مسح البحث والتصفية</button>}
        />
      ) : (
        <div className={x.sheet}>
          <table className={x.register}>
            <thead>
              <tr><th>الرقم</th><th>الحملة</th><th>القناة</th><th>الشريحة</th><th>الموعد</th><th>المستلمون</th><th>المشترون</th><th>الحالة</th></tr>
            </thead>
            <tbody>
              {shown.map((c) => {
                const seg = segments.find((g) => g.id === c.segmentId);
                const stages = c.status === 'sent' && !c.noStats ? funnelOf(c) : null;
                const overdue = c.status !== 'sent' && c.date < todayIso();
                const to: Page = c.status === 'sent' ? 'report' : 'compose';
                return (
                  <tr key={c.id}>
                    <td className={x.no}>{regNo(c)}</td>
                    <td className={x.name}><Link to={href(to, c.id)} go={() => go(to, c.id)} className={x.nameLink}>{c.name || 'حملة بلا اسم'}</Link></td>
                    <td>{channelLabel[c.channel]}</td>
                    <td>{(c.status === 'sent' ? c.segmentName : undefined) ?? seg?.name ?? 'شريحة محذوفة'}{c.status === 'sent' && !seg && <small> (محذوفة)</small>}</td>
                    <td className={overdue ? x.overdue : undefined}>{overdue && 'فات: '}{gDate(c.date, { day: 'numeric', month: 'short' })}، {timeLabel(c.minutes)}</td>
                    <td data-label="المستلمون">{c.status === 'sent' ? fmt(c.reach) : 'لم تُرسل'}</td>
                    <td data-label="المشترون">{stages ? fmt(stages[stages.length - 1].count) : c.status === 'sent' ? 'لا توجد' : 'لم تُرسل'}</td>
                    <td className={x.stampCell}><Stamp c={c} /></td>
                  </tr>
                );
              })}
            </tbody>
          </table>
          <p className={x.totals}>
            <span>المستلمون في المعروض: <strong>{fmt(reached)}</strong></span>
            {sent.length > 0 && <span>مبيعات الحملات: <strong>{sar(revenue)}</strong></span>}
            <span>المشتركون: <strong>{fmt(count)}</strong></span>
          </p>
        </div>
      )}
    </>
  );
}

/* ───────── باني الشرائح ───────── */
function Audience({ contacts, imported, onImport, segments, setSegments, seg, used, go, href, show }: {
  contacts: Contact[];
  imported: boolean;
  onImport: (list: Contact[]) => void;
  segments: Segment[];
  setSegments: (fn: (list: Segment[]) => Segment[]) => void;
  seg: Segment;
  used: number;
  go: Go;
  href: Href;
  show: Show;
}) {
  const [removed, setRemoved] = useState<{ seg: string; rule: Rule; at: number } | null>(null);
  const [asking, setAsking] = useState('');
  const members = membersOf(seg, contacts);
  const cityList = citiesOf(contacts);
  const [importing, setImporting] = useState(false);
  const [raw, setRaw] = useState('');
  const parsed = importing ? parseContacts(raw) : null;
  const exportCsv = () => {
    const url = URL.createObjectURL(new Blob(['\uFEFF' + toCsv(members)], { type: 'text/csv;charset=utf-8' }));
    const a = document.createElement('a');
    a.href = url;
    a.download = `hamla-${seg.id}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };
  const copyNumbers = () => {
    const numbers = members.map((m) => m.phone).filter(Boolean);
    navigator.clipboard.writeText(numbers.join('\n')).then(
      () => show(`نُسخت الأرقام: ${fmt(numbers.length)}`),
      () => show('تعذر النسخ. استخدم تصدير CSV', 'err'),
    );
  };
  const locked = seg.id === 'all';
  const patch = (next: Partial<Segment>) => setSegments((list) => list.map((g) => (g.id === seg.id ? { ...g, ...next } : g)));
  const patchRule = (id: string, next: Partial<Rule>) => patch({ rules: seg.rules.map((r) => (r.id === id ? { ...r, ...next } : r)) });
  const byCity = cityList.map((city) => ({ city, n: members.filter((m) => m.city === city).length })).sort((a, b) => b.n - a.n);
  const avgSpend = members.length ? members.reduce((a, m) => a + m.spend, 0) / members.length : 0;
  const create = () => {
    const id = `g-${uid()}`;
    setSegments((list) => [...list, { id, name: 'شريحة بدون اسم', match: 'all', rules: [{ id: uid(), field: 'city', op: 'is', value: cityList[0] ?? 'جدة' }] }]);
    go('audience', id);
  };
  const removeRule = (rule: Rule) => {
    setRemoved({ seg: seg.id, rule, at: seg.rules.indexOf(rule) });
    patch({ rules: seg.rules.filter((r) => r.id !== rule.id) });
  };
  const undo = () => {
    if (!removed) return;
    const rules = [...seg.rules];
    rules.splice(removed.at, 0, removed.rule);
    patch({ rules });
    setRemoved(null);
  };
  const removeSegment = () => {
    if (used) return show('الشريحة مستخدمة في مسودة أو حملة مجدولة. غيّر شريحتها ثم احذف', 'err');
    setSegments((list) => list.filter((g) => g.id !== seg.id));
    go('audience', 'all');
    show('حُذفت الشريحة');
  };
  return (
    <>
      <Head title="الجمهور" sub={imported ? 'قائمة مستوردة من ملفك' : contacts.length ? 'قائمة المتجر' : 'لا يوجد مشتركون بعد'}>
        <button type="button" className={x.btn} onClick={() => setImporting(true)}>
          <Icon name="plus" /> استيراد عملائي
        </button>
        <button type="button" className={x.primary} onClick={create}>
          <Icon name="plus" /> شريحة جديدة
        </button>
      </Head>
      <div className={x.split}>
        <nav className={x.segments} aria-label="الشرائح المحفوظة">
          {segments.map((g) => (
            <Link key={g.id} to={href('audience', g.id)} go={() => go('audience', g.id)} current={g.id === seg.id} className={x.segLink}>
              <span>{g.name}</span>
              <small>{fmt(membersOf(g, contacts).length)}</small>
            </Link>
          ))}
        </nav>
        <label className={`${x.field} ${x.segSelect}`}>
          <span>الشريحة المعروضة</span>
          <select className={x.input} value={seg.id} onChange={(e) => go('audience', e.target.value)}>
            {segments.map((g) => (
              <option key={g.id} value={g.id}>{g.name} ({fmt(membersOf(g, contacts).length)})</option>
            ))}
          </select>
        </label>
        <section className={x.panel} aria-label="قواعد الشريحة">
          {locked ? (
            <p className={x.note}>تضم كل المشتركين ولا تقبل قواعد.</p>
          ) : (
            <>
              <label className={x.field}>
                <span>اسم الشريحة</span>
                <input className={x.input} value={seg.name} maxLength={40} aria-invalid={!seg.name.trim()} onChange={(e) => patch({ name: e.target.value })} />
                {!seg.name.trim() && <em className={x.err}>اكتب اسماً للشريحة</em>}
              </label>
              <div className={x.matchRow}>
                <span>يدخل الشريحة من يحقق</span>
                <Choice label="طريقة الجمع بين القواعد" value={seg.match} onChange={(match) => patch({ match })} options={[{ id: 'all', label: 'كل القواعد' }, { id: 'any', label: 'أي قاعدة' }]} />
              </div>
              {seg.rules.length === 0 && <Blank title="لا توجد قواعد" />}
              <ol className={x.rules}>
                {seg.rules.map((r, i) => {
                  const f = fields[r.field];
                  return (
                    <li key={r.id}>
                      <b>{i === 0 ? 'إذا' : seg.match === 'all' ? 'و' : 'أو'}</b>
                      <select className={x.input} aria-label={`حقل القاعدة ${i + 1}`} value={r.field} onChange={(e) => { const field = e.target.value as Field; patchRule(r.id, { field, op: opsFor(field)[0], value: field === 'city' ? (cityList[0] ?? '') : fields[field].start }); }}>
                        {(Object.keys(fields) as Field[]).map((k) => (
                          <option key={k} value={k}>{fields[k].label}</option>
                        ))}
                      </select>
                      <select className={x.input} aria-label={`شرط القاعدة ${i + 1}`} value={r.op} onChange={(e) => patchRule(r.id, { op: e.target.value as Op })}>
                        {opsFor(r.field).map((o) => (
                          <option key={o} value={o}>{opLabel[o]}</option>
                        ))}
                      </select>
                      {f.options ? (
                        <select className={x.input} aria-label={`قيمة القاعدة ${i + 1}`} value={r.value} onChange={(e) => patchRule(r.id, { value: e.target.value })}>
                          {(r.field === 'city' ? [...new Set([...cityList, r.value])] : f.options).map((o) => (
                            <option key={o}>{o}</option>
                          ))}
                        </select>
                      ) : (
                        <span className={x.unitInput}>
                          <input className={x.input} type="text" inputMode="numeric" aria-label={`قيمة القاعدة ${i + 1} (${f.unit})`} aria-invalid={!ruleValid(r)} value={r.value} onChange={(e) => patchRule(r.id, { value: e.target.value.replace(/[٠-٩]/g, (d) => String(d.charCodeAt(0) - 0x660)) })} />
                          <small>{f.unit}</small>
                        </span>
                      )}
                      <button type="button" className={x.iconBtn} aria-label={`حذف القاعدة ${i + 1}`} onClick={() => removeRule(r)}>
                        <Icon name="trash" />
                      </button>
                      {!ruleValid(r) && <em className={x.err}>القيمة ليست رقماً. القاعدة متجاهلة</em>}
                    </li>
                  );
                })}
              </ol>
              <div className={x.row}>
                <button type="button" className={x.btn} disabled={seg.rules.length >= 6} onClick={() => patch({ rules: [...seg.rules, { id: uid(), field: 'orders', op: 'gte', value: '3' }] })}>
                  <Icon name="plus" /> أضف قاعدة
                </button>
                {removed?.seg === seg.id && (
                  <button type="button" className={x.btn} onClick={undo}>
                    <Icon name="refresh" /> تراجع عن الحذف
                  </button>
                )}
                <button type="button" className={x.danger} onClick={() => (asking === seg.id ? removeSegment() : setAsking(seg.id))}>{asking === seg.id ? 'تأكيد الحذف' : 'حذف الشريحة'}</button>
              </div>
            </>
          )}
        </section>
        <aside className={x.count} aria-label="نتيجة الشريحة">
          <p aria-live="polite">
            <strong>{fmt(members.length)}</strong> مشترك من {fmt(contacts.length)}
          </p>
          {members.length === 0 ? (
            <p className={x.note}>لا يوجد مشترك يطابق القواعد.</p>
          ) : (
            <>
              <p className={x.note}>متوسط شراء المشترك {sar(avgSpend)}</p>
              <table className={x.cityTable}>
                <thead>
                  <tr><th>المدينة</th><th>العدد</th><th>النسبة</th></tr>
                </thead>
                <tbody>
                  {byCity.filter((c) => c.n > 0).map((c) => (
                    <tr key={c.city}>
                      <td>{c.city}</td>
                      <td>{fmt(c.n)}</td>
                      <td>{pct(c.n, members.length).toFixed(1)}%</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </>
          )}
        </aside>
      </div>
      <section className={`${x.panel} ${x.members}`} aria-label="أعضاء الشريحة">
        <div className={x.membersHead}>
          <h2>الأعضاء: <span className={x.num}>{fmt(members.length)}</span></h2>
          <div className={x.row}>
            <button type="button" className={x.btn} disabled={!members.length} onClick={exportCsv}>تصدير CSV</button>
            <button type="button" className={x.btn} disabled={!members.length} onClick={copyNumbers}>نسخ الأرقام</button>
          </div>
        </div>
        {members.length === 0 ? (
          <Blank title="لا يوجد أعضاء" />
        ) : (
          <div className={x.tableWrap} tabIndex={0} role="region" aria-label="جدول الأعضاء">
            <table className={x.table}>
              <thead>
                <tr><th>الاسم</th><th>الجوال</th><th>البريد</th><th>المدينة</th><th>الطلبات</th><th>الإجمالي</th><th>آخر طلب</th></tr>
              </thead>
              <tbody>
                {members.slice(0, 50).map((m, i) => (
                  <tr key={`${m.phone}|${m.email}|${i}`}>
                    <td>{m.name || 'بلا اسم'}</td>
                    <td><bdi dir="ltr">{m.phone || 'غير مسجل'}</bdi></td>
                    <td><bdi>{m.email || 'غير مسجل'}</bdi></td>
                    <td>{m.city || 'غير محددة'}</td>
                    <td>{fmt(m.orders)}</td>
                    <td>{sar(m.spend)}</td>
                    <td>{lastOrder(m) ? gDate(lastOrder(m), { day: 'numeric', month: 'short', year: 'numeric' }) : 'لا يوجد'}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
        {members.length > 50 && <p className={x.note}>يظهر أول 50. ملف CSV يضم الكل.</p>}
      </section>
      {parsed && (
        <Dialog title="استيراد عملائي" onClose={() => setImporting(false)}>
          <label className={x.field}>
            <span>الصق الصفوف من Excel أو CSV: الاسم، الجوال، البريد، المدينة، الطلبات، الإجمالي، آخر طلب (2026-03-15)</span>
            <textarea className={`${x.input} ${x.area}`} rows={7} value={raw} onChange={(e) => setRaw(e.target.value)} />
          </label>
          <p className={x.note} aria-live="polite">صالح: {fmt(parsed.list.length)}. مرفوض: {fmt(parsed.rejected.length)}.</p>
          {parsed.rejected.length > 0 && (
            <ul className={x.rejected}>
              {parsed.rejected.slice(0, 6).map((row) => (
                <li key={row.line}>سطر {row.line}: {row.why}</li>
              ))}
              {parsed.rejected.length > 6 && <li>وأسطر مرفوضة أخرى: {fmt(parsed.rejected.length - 6)}</li>}
            </ul>
          )}
          <p className={x.note}>يحل الملف محل قائمة المشتركين الحالية ويحذف حملاتها وتقاريرها. تبقى البيانات في هذا المتصفح.</p>
          <div className={x.row}>
            <button type="button" className={x.primary} disabled={!parsed.list.length} onClick={() => { onImport(parsed.list); setImporting(false); setRaw(''); }}>استورد</button>
            <button type="button" className={x.btn} onClick={() => setImporting(false)}>إلغاء</button>
          </div>
        </Dialog>
      )}
    </>
  );
}

/* ───────── معاينة البريد ───────── */
function Picture({ label }: { label: string }) {
  return (
    <svg viewBox="0 0 320 140" className={x.picture} role="img" aria-label={label || 'صورة توضيحية'}>
      <rect width="320" height="140" fill="#ECE5D3" />
      <path d="M135 22l-30 12-16 34 17 7 9-17v62h90V58l9 17 17-7-16-34-30-12-25 22zM160 44v76" fill="none" stroke="#5C5E4E" strokeWidth="2" strokeLinejoin="round" />
    </svg>
  );
}

function Preview({ c, device, selected, onSelect }: { c: Campaign; device: 'desktop' | 'mobile'; selected: string; onSelect: (id: string) => void }) {
  const [unsub, setUnsub] = useState(false);
  return (
    <div className={`${x.mail} ${device === 'mobile' ? x.mailPhone : ''}`}>
      <div className={x.mailHead}>
        <small>من: متجر سديم</small>
        <strong>{c.subjectA || 'بلا عنوان بعد'}</strong>
      </div>
      {c.blocks.length === 0 && <p className={x.note}>الرسالة فارغة.</p>}
      {c.blocks.map((b) => (
        <button key={b.id} type="button" className={x.block} aria-pressed={selected === b.id} aria-label={`تحرير كتلة ${blockMeta[b.type].label}`} onClick={() => onSelect(b.id)}>
          {b.type === 'head' && <span className={x.bHead}>{b.text}</span>}
          {b.type === 'text' && <span className={x.bText}>{b.text}</span>}
          {b.type === 'button' && <span className={x.bButton}>{b.text}</span>}
          {b.type === 'image' && <Picture label={b.text} />}
          {b.type === 'coupon' && <span className={x.bCoupon}>رمز الخصم <bdi>{b.text}</bdi></span>}
          {b.type === 'divider' && <span className={x.bLine} />}
        </button>
      ))}
      <p className={x.mailFoot}>
        وصلتك هذه الرسالة لأنك مشترك في متجر سديم.{' '}
        <button type="button" className={x.unsub} aria-expanded={unsub} onClick={() => setUnsub(!unsub)}>إلغاء الاشتراك</button>
      </p>
      {unsub && <p className={x.mailFoot} role="status">يفتح للمستلم صفحة تأكيد ثم يُستبعد من الإرسال.</p>}
    </div>
  );
}

/* ───────── محرر المحتوى ───────── */
function EmailContent({ c, patch }: { c: Campaign; patch: (p: Partial<Campaign>) => void }) {
  const [device, setDevice] = useState<'desktop' | 'mobile'>('desktop');
  const [selected, setSelected] = useState('');
  const [removed, setRemoved] = useState<{ block: Block; at: number } | null>(null);
  const block = c.blocks.find((b) => b.id === selected);
  const index = block ? c.blocks.indexOf(block) : -1;
  const add = (type: BlockType) => {
    const b = mk(type, blockMeta[type].start, uid());
    patch({ blocks: [...c.blocks, b] });
    setSelected(b.id);
  };
  const move = (by: number) => {
    const next = [...c.blocks];
    [next[index], next[index + by]] = [next[index + by], next[index]];
    patch({ blocks: next });
  };
  const remove = () => {
    if (!block) return;
    setRemoved({ block, at: index });
    patch({ blocks: c.blocks.filter((b) => b.id !== block.id) });
    setSelected('');
  };
  const undo = () => {
    if (!removed) return;
    const next = [...c.blocks];
    next.splice(removed.at, 0, removed.block);
    patch({ blocks: next });
    setRemoved(null);
  };
  return (
    <div className={x.editor}>
      <section className={x.panel} aria-label="العنوان والكتل">
        <label className={x.field}>
          <span>عنوان الرسالة {c.ab && '(النسخة أ)'}</span>
          <input className={x.input} maxLength={80} value={c.subjectA} aria-invalid={!c.subjectA.trim()} onChange={(e) => patch({ subjectA: e.target.value })} />
          {!c.subjectA.trim() && <em className={x.err}>العنوان مطلوب</em>}
        </label>
        <label className={x.check}>
          <input type="checkbox" checked={c.ab} onChange={(e) => patch({ ab: e.target.checked })} />
          اختبار عنوانين (A/B)
        </label>
        {c.ab && (
          <div className={x.abBox}>
            <label className={x.field}>
              <span>عنوان النسخة ب</span>
              <input className={x.input} maxLength={80} value={c.subjectB} aria-invalid={!c.subjectB.trim()} onChange={(e) => patch({ subjectB: e.target.value })} />
              {!c.subjectB.trim() && <em className={x.err}>اكتب عنواناً ثانياً للاختبار</em>}
            </label>
            <label className={x.field}>
              <span>النسخة أ {c.split}% والنسخة ب {100 - c.split}%</span>
              <input type="range" className={x.range} min={10} max={90} step={5} value={c.split} onChange={(e) => patch({ split: Number(e.target.value) })} />
            </label>
          </div>
        )}
        <h2>أضف كتلة</h2>
        <div className={x.addRow}>
          {(Object.keys(blockMeta) as BlockType[]).map((t) => (
            <button key={t} type="button" onClick={() => add(t)}>
              + {blockMeta[t].label}
            </button>
          ))}
        </div>
        {block ? (
          <div className={x.inspector}>
            <strong>تحرير: {blockMeta[block.type].label}</strong>
            {block.type !== 'divider' && (
              <label className={x.field}>
                <span>{block.type === 'image' ? 'النص البديل' : block.type === 'coupon' ? 'رمز القسيمة' : 'النص'}</span>
                <textarea className={`${x.input} ${x.area}`} rows={3} maxLength={220} value={block.text} onChange={(e) => patch({ blocks: c.blocks.map((b) => (b.id === block.id ? { ...b, text: e.target.value } : b)) })} />
              </label>
            )}
            {block.type === 'button' && (
              <label className={x.field}>
                <span>رابط الزر</span>
                <input className={x.input} type="url" dir="ltr" placeholder="https://" value={block.url ?? ''} aria-invalid={!!block.url && !/^https?:\/\/\S+\.\S+/.test(block.url)} onChange={(e) => patch({ blocks: c.blocks.map((b) => (b.id === block.id ? { ...b, url: e.target.value } : b)) })} />
                {!!block.url && !/^https?:\/\/\S+\.\S+/.test(block.url) && <em className={x.err}>الرابط غير صالح. ابدأه بـ https://</em>}
              </label>
            )}
            <div className={x.row}>
              <button type="button" className={x.btn} disabled={index <= 0} onClick={() => move(-1)}>لأعلى</button>
              <button type="button" className={x.btn} disabled={index >= c.blocks.length - 1} onClick={() => move(1)}>لأسفل</button>
              <button type="button" className={x.danger} onClick={remove}>حذف الكتلة</button>
            </div>
          </div>
        ) : (
          <p className={x.note}>اختر كتلة من المعاينة.</p>
        )}
        {removed && (
          <button type="button" className={x.btn} onClick={undo}>
            <Icon name="refresh" /> استرجاع الكتلة المحذوفة
          </button>
        )}
      </section>
      <section className={x.stage} aria-label="معاينة الرسالة">
        <Choice label="حجم المعاينة" value={device} onChange={setDevice} options={[{ id: 'desktop', label: 'سطح المكتب' }, { id: 'mobile', label: 'الجوال' }]} />
        <Preview c={c} device={device} selected={selected} onSelect={setSelected} />
      </section>
    </div>
  );
}

function SmsContent({ c, patch, reach }: { c: Campaign; patch: (p: Partial<Campaign>) => void; reach: number }) {
  const st = smsStats(c.sms);
  return (
    <div className={x.editor}>
      <section className={x.panel} aria-label="نص الرسالة">
        <label className={x.field}>
          <span>نص الرسالة</span>
          <textarea className={`${x.input} ${x.area}`} rows={6} maxLength={335} value={c.sms} aria-invalid={!c.sms.trim()} onChange={(e) => patch({ sms: e.target.value })} />
          {!c.sms.trim() && <em className={x.err}>اكتب نص الرسالة</em>}
        </label>
        <p className={x.counter} aria-live="polite">
          {arCount(st.len, 'حرف واحد', 'حرفان', 'أحرف', 'حرفاً')}، {arCount(st.parts, 'جزء واحد', 'جزآن', 'أجزاء', 'جزءاً')}، المتبقي {st.left}
        </p>
        <p className={x.note}>
          {st.unicode ? 'النص يحوي حروفاً عربية: سعة الرسالة الواحدة 70 حرفاً، وعند التقسيم 67 حرفاً للجزء.' : 'نص لاتيني: سعة الرسالة الواحدة 160 حرفاً، وعند التقسيم 153 حرفاً للجزء.'}
        </p>
        <p className={x.cost}>التكلفة: <strong>{arCount(st.parts, 'جزء واحد', 'جزآن', 'أجزاء', 'جزءاً')} × {fmt(reach)} رقم = {sar(st.parts * reach * PART_PRICE, 2)}</strong> ({PART_PRICE} ر.س للجزء)</p>
      </section>
      <section className={x.stage} aria-label="معاينة على الجوال">
        <div className={x.phone}>
          <small>SADEEM-AD</small>
          {c.sms.trim() ? <p>{c.sms}</p> : <p className={x.ghost}>لا يوجد نص</p>}
        </div>
      </section>
    </div>
  );
}

/* ───────── شاشة الإعداد ───────── */
function Compose({ c, contacts, imported, segments, update, onDelete, onCopy, go, href, show }: {
  c: Campaign;
  contacts: Contact[];
  imported: boolean;
  segments: Segment[];
  update: (id: string, p: Partial<Campaign>) => void;
  onDelete: (c: Campaign) => void;
  onCopy: (c: Campaign) => void;
  go: Go;
  href: Href;
  show: Show;
}) {
  const [confirm, setConfirm] = useState<'send' | 'delete' | null>(null);
  const [tried, setTried] = useState(false);
  const [pending, run] = usePending();
  const patch = (p: Partial<Campaign>) => update(c.id, p);
  const seg = segments.find((g) => g.id === c.segmentId);
  const reach = seg ? reachOf(membersOf(seg, contacts), c.channel) : 0;
  if (c.status !== 'draft') {
    return (
      <>
        <Head title={c.name} sub={`${regNo(c)}، ${channelLabel[c.channel]}`}>
          <Stamp c={c} large />
        </Head>
        <div className={x.panel}>
          {c.status === 'scheduled' && c.date < todayIso() ? (
            <>
              <p className={x.big}>لم تُرسل. موعدها {gDate(c.date)} مضى. حدد موعداً جديداً.</p>
              <div className={x.row}>
                <button type="button" className={x.primary} onClick={() => patch({ status: 'draft' })}>تعديل الموعد</button>
              </div>
            </>
          ) : c.status === 'scheduled' ? (
            <>
              <p className={x.big}>مجدولة: {gDate(c.date, { weekday: 'long', day: 'numeric', month: 'long' })}، {timeLabel(c.minutes)} بتوقيت الرياض، المستلمون {fmt(reach)}.</p>
              <div className={x.row}>
                <button type="button" className={x.primary} onClick={() => { patch({ status: 'draft' }); show('أُلغيت الجدولة'); }}>إلغاء الجدولة والتعديل</button>
                <Link to={href('campaigns')} go={() => go('campaigns')} className={x.btn}>كل الحملات</Link>
              </div>
            </>
          ) : (
            <>
              <p className={x.big}>أُرسلت يوم {gDate(c.date)} ولا يمكن تعديلها.</p>
              <div className={x.row}>
                <Link to={href('report', c.id)} go={() => go('report', c.id)} className={x.primary}>عرض التقرير</Link>
                <button type="button" className={x.btn} onClick={() => onCopy(c)}>نسخة جديدة منها</button>
              </div>
            </>
          )}
        </div>
      </>
    );
  }

  const problems: string[] = [];
  if (!c.name.trim()) problems.push('اسم الحملة فارغ');
  if (reach === 0) problems.push('الشريحة المختارة لا تضم أحداً');
  if (c.channel === 'email') {
    if (!c.subjectA.trim()) problems.push('عنوان الرسالة مطلوب');
    if (c.ab && !c.subjectB.trim()) problems.push('عنوان النسخة ب مطلوب');
    if (!c.blocks.length) problems.push('الرسالة بلا محتوى');
  } else if (!c.sms.trim()) problems.push('نص الرسالة مطلوب');
  const late = c.date < todayIso();
  if (late) problems.push('موعد الإرسال في الماضي');
  const submit = (kind: 'schedule' | 'send') => {
    setTried(true);
    const blocking = kind === 'send' ? problems.filter((p) => p !== 'موعد الإرسال في الماضي') : problems;
    if (blocking.length) return show(blocking[0], 'err');
    if (kind === 'send') return setConfirm('send');
    run(() => {
      patch({ status: 'scheduled', reach, segmentName: seg?.name });
      show('جُدولت الحملة');
      go('campaigns');
    });
  };
  const send = () => {
    setConfirm(null);
    run(() => {
      patch({ status: 'sent', date: todayIso(), reach, segmentName: seg?.name, noStats: imported });
      show('أُرسلت');
      go('report', c.id);
    }, 1100);
  };
  return (
    <>
      <Head title={c.name.trim() || 'حملة بلا اسم'} sub={`${regNo(c)}، مسودة ${channelLabel[c.channel]}، حفظ تلقائي`}>
        <button type="button" className={x.danger} onClick={() => setConfirm('delete')}>
          <Icon name="trash" /> حذف المسودة
        </button>
      </Head>
      <section className={x.section}>
        <h2>المستلمون</h2>
        <div className={x.formGrid}>
          <label className={x.field}>
            <span>اسم الحملة (لا يراه العملاء)</span>
            <input className={x.input} maxLength={50} value={c.name} aria-invalid={!c.name.trim()} onChange={(e) => patch({ name: e.target.value })} />
            {!c.name.trim() && <em className={x.err}>الاسم مطلوب</em>}
          </label>
          <label className={x.field}>
            <span>الشريحة المستهدفة</span>
            <select className={x.input} value={c.segmentId} onChange={(e) => patch({ segmentId: e.target.value })}>
              {!seg && <option value={c.segmentId}>شريحة محذوفة</option>}
              {segments.map((g) => (
                <option key={g.id} value={g.id}>{g.name}</option>
              ))}
            </select>
          </label>
        </div>
        <p className={x.big}>المستلمون: <strong>{fmt(reach)}</strong></p>
        <div className={x.row}>
          <Link to={href('audience', seg?.id)} go={() => go('audience', seg?.id)} className={x.btn}>تعديل قواعد الشريحة</Link>
        </div>
      </section>

      <section className={x.section}>
        <h2>المحتوى</h2>
        {c.channel === 'email' ? <EmailContent c={c} patch={patch} /> : <SmsContent c={c} patch={patch} reach={reach} />}
      </section>

      <section className={x.section}>
        <h2>الموعد</h2>
          <div className={x.formGrid}>
            <label className={x.field}>
              <span>يوم الإرسال</span>
              <input className={x.input} type="date" min={todayIso()} value={c.date} aria-invalid={late} onChange={(e) => e.target.value && patch({ date: e.target.value })} />
              {late && <em className={x.err}>اختر اليوم أو يوماً بعده</em>}
            </label>
            <label className={x.field}>
              <span>الساعة بتوقيت الرياض</span>
              <select className={x.input} value={c.minutes} onChange={(e) => patch({ minutes: Number(e.target.value) })}>
                {times.map((t) => (
                  <option key={t} value={t}>{timeLabel(t)}</option>
                ))}
              </select>
            </label>
          </div>
          <div className={x.review}>
            <h3>قبل الإرسال</h3>
            {problems.length === 0 ? (
              <p className={x.ready}><Icon name="check" /> جاهزة: المستلمون {fmt(reach)}{c.ab && c.channel === 'email' ? '، اختبار عنوانين' : ''}</p>
            ) : (
              <ul className={tried ? x.problems : x.pendingList}>
                {problems.map((p) => (
                  <li key={p}><Icon name="alert" /> {p}</li>
                ))}
              </ul>
            )}
          </div>
          <div className={x.row}>
            <button type="button" className={x.primary} disabled={pending} onClick={() => submit('schedule')}>
              <Icon name="calendar" /> {pending ? 'جارٍ التنفيذ' : 'جدول'}
            </button>
            <button type="button" className={x.btn} disabled={pending} onClick={() => submit('send')}>
              <Icon name="send" /> أرسل الآن
            </button>
          </div>
      </section>

      {confirm === 'send' && (
        <Dialog title="إرسال الحملة الآن؟" onClose={() => setConfirm(null)}>
          <p>المستلمون {fmt(reach)}. لا يمكن التراجع بعد الإرسال.</p>
          <div className={x.row}>
            <button type="button" className={x.primary} onClick={send}>أرسل الآن</button>
            <button type="button" className={x.btn} onClick={() => setConfirm(null)}>تراجع</button>
          </div>
        </Dialog>
      )}
      {confirm === 'delete' && (
        <Dialog title="حذف المسودة؟" onClose={() => setConfirm(null)}>
          <p>ستُحذف «{c.name}». يمكنك التراجع من قائمة الحملات.</p>
          <div className={x.row}>
            <button type="button" className={x.danger} onClick={() => onDelete(c)}>احذف المسودة</button>
            <button type="button" className={x.btn} onClick={() => setConfirm(null)}>إبقاؤها</button>
          </div>
        </Dialog>
      )}
    </>
  );
}

/* ───────── التقرير ───────── */
function Report({ c, list, go, onCopy, show }: { c: Campaign; list: Campaign[]; go: Go; onCopy: (c: Campaign) => void; show: Show }) {
  const stages = funnelOf(c);
  const bought = stages[stages.length - 1].count;
  // Variant opens always add up to the funnel's open count
  const opened = stages.find((st) => st.key === 'opened')?.count ?? 0;
  const delivered = stages[1].count;
  const sentA = Math.round((delivered * c.split) / 100);
  const sentB = delivered - sentA;
  const weightA = sentA * (0.9 + unit(`${c.id}-a`) * 0.2);
  const weightB = sentB * (0.9 + unit(`${c.id}-b`) * 0.2);
  const openedA = Math.min(sentA, Math.round((opened * weightA) / Math.max(1, weightA + weightB)));
  const openA = pct(openedA, sentA);
  const openB = pct(opened - openedA, sentB);
  const winner = openA >= openB ? 'a' : 'b';
  const copySummary = () => {
    const at = (key: string) => fmt(stages.find((st) => st.key === key)?.count ?? 0);
    const text = [`*${c.name}*`, `التاريخ: ${gDate(c.date, { day: 'numeric', month: 'long', year: 'numeric' })}`, `المرسلة: ${at('sent')}`, `التسليم: ${at('delivered')}`, `النقر: ${at('clicked')}`, `الشراء: ${at('bought')}`, `المبيعات: ${sar(revenueOf(c))}`].join('\n');
    navigator.clipboard.writeText(text).then(
      () => show('نُسخ الملخص'),
      () => show('تعذر النسخ. اسمح بالوصول إلى الحافظة', 'err'),
    );
  };
  return (
    <>
      <Head title={`تقرير: ${c.name}`} sub={`${regNo(c)}، ${channelLabel[c.channel]}`}>
        <Stamp c={c} large />
        <button type="button" className={x.btn} onClick={copySummary}>
          <Icon name="copy" /> نسخ الملخص
        </button>
        <button type="button" className={x.btn} onClick={() => onCopy(c)}>
          <Icon name="copy" /> كرر الحملة
        </button>
      </Head>
      <label className={`${x.field} ${x.picker}`}>
        <span>الحملة</span>
        <select className={x.input} value={c.id} onChange={(e) => go('report', e.target.value)}>
          {list.map((o) => (
            <option key={o.id} value={o.id}>{regNo(o)}، {o.name}</option>
          ))}
        </select>
      </label>
      <section className={x.sheet} aria-label="مسار التحويل">
        <table className={x.stages}>
          <thead>
            <tr><th>المرحلة</th><th>العدد</th><th>من المرسل</th><th>توقفوا</th><th>السبب</th></tr>
          </thead>
          <tbody>
            {stages.map((st, i) => (
              <tr key={st.key}>
                <th scope="row">{st.label}</th>
                <td data-label="العدد">{fmt(st.count)}</td>
                <td data-label="من المرسل">
                  {pct(st.count, stages[0].count).toFixed(1)}%
                  <i className={x.bar} style={{ inlineSize: `${pct(st.count, stages[0].count)}%` }} />
                </td>
                <td data-label="توقفوا">{i ? fmt(stages[i - 1].count - st.count) : ''}</td>
                <td className={x.why}>{st.lostNote}</td>
              </tr>
            ))}
          </tbody>
        </table>
        <p className={x.totals}>
          <span>{arCount(bought, 'مشترٍ واحد', 'مشتريان', 'مشترين', 'مشترياً')} من كل {fmt(stages[0].count)} {stages[0].count % 100 >= 3 && stages[0].count % 100 <= 10 ? 'رسائل' : 'رسالة'}</span>
          <span>المبيعات: <strong>{sar(revenueOf(c))}</strong></span>
        </p>
      </section>
      {c.channel === 'email' && c.ab && (
        <section className={x.panel} aria-label="نتيجة اختبار العنوان">
          <h2>اختبار العنوان</h2>
          <ul className={x.variants}>
            {([['a', 'أ', c.subjectA, openA, c.split], ['b', 'ب', c.subjectB, openB, 100 - c.split]] as const).map(([key, letter, subject, rate, share]) => (
              <li key={key} data-win={winner === key}>
                <span>النسخة {letter}، {share}% من الجمهور</span>
                <strong>{subject}</strong>
                <b>{rate.toFixed(1)}%</b>
                <small>{winner === key ? 'الأعلى فتحاً' : 'معدل الفتح'}</small>
              </li>
            ))}
          </ul>
        </section>
      )}
    </>
  );
}
/* ───────── التطبيق ───────── */
const pageTitle: Record<Page, string> = { campaigns: 'الحملات', audience: 'الجمهور', compose: 'إعداد حملة', report: 'التقرير' };

export default function Hamla() {
  const { page, param, go, href } = useRoute('hamla', pages, 'campaigns');
  const [campaigns, setCampaigns] = usePersisted('hamla:campaigns:v2', seedCampaigns);
  const [segments, setSegments] = usePersisted('hamla:segments:v2', seedSegments);
  const [own, setOwn] = usePersisted<Contact[] | null>('hamla:contacts:v2', null);
  const contacts = own ?? sampleContacts;
  const [deleted, setDeleted] = useState<Campaign | null>(null);
  const [toast, show] = useToast();
  useTitle(`${pageTitle[page]} | حملة`);
  const update = (id: string, p: Partial<Campaign>) => setCampaigns((list) => list.map((c) => (c.id === id ? { ...c, ...p } : c)));
  const add = (c: Campaign) => {
    setCampaigns((list) => [c, ...list]);
    go('compose', c.id);
  };
  const nextNo = () => Math.max(0, ...campaigns.map((c) => c.no), deleted?.no ?? 0) + 1;
  const create = (channel: Channel) =>
    add({ id: `c-${uid()}`, no: nextNo(), name: channel === 'email' ? 'حملة بريد جديدة' : 'رسالة جديدة', channel, segmentId: 'all', status: 'draft', date: addDays(todayIso(), 1), minutes: 1110, ab: false, split: 50, subjectA: '', subjectB: '', blocks: [], sms: '', reach: 0 });
  const copy = (c: Campaign) => {
    add({ ...c, id: `c-${uid()}`, no: nextNo(), name: `${c.name} (نسخة)`, status: 'draft', date: addDays(todayIso(), 1), reach: 0 });
    show('أُنشئت مسودة جديدة');
  };
  const remove = (c: Campaign) => {
    setCampaigns((list) => list.filter((o) => o.id !== c.id));
    setDeleted(c);
    go('campaigns');
  };
  const undoRemove = () => {
    if (deleted) setCampaigns((list) => [deleted, ...list]);
    setDeleted(null);
  };
  const importContacts = (list: Contact[]) => {
    setOwn(list);
    setCampaigns([]);
    setDeleted(null);
    show(`استُورد المشتركون: ${fmt(list.length)}`);
  };
  // drop the seeded subscribers, segments and campaigns; imported contacts and the visitor's own work stay
  useStartBlank(() => {
    const seededCampaigns = new Set(seedCampaigns().map((c) => c.id));
    const seededSegments = new Set(seedSegments().filter((g) => g.id !== 'all').map((g) => g.id));
    setOwn((list) => list ?? []);
    setSegments((list) => list.filter((g) => !seededSegments.has(g.id)));
    setCampaigns((list) => list.filter((c) => !seededCampaigns.has(c.id)).map((c) => (seededSegments.has(c.segmentId) ? { ...c, segmentId: 'all' } : c)));
    setDeleted(null);
  });
  const backList = <Missing what="هذه الحملة" href={href('campaigns')} go={() => go('campaigns')} />;
  let view: ReactNode;
  if (page === 'campaigns') view = <Campaigns list={campaigns} count={contacts.length} deleted={deleted} onUndo={undoRemove} segments={segments} go={go} href={href} onNew={create} />;
  else if (page === 'audience') {
    const seg = segments.find((g) => g.id === (param || 'loyal')) ?? (param ? undefined : segments[0]);
    view = seg ? (
      <Audience contacts={contacts} imported={!!own?.length} onImport={importContacts} segments={segments} setSegments={setSegments} seg={seg} used={campaigns.filter((c) => c.status !== 'sent' && c.segmentId === seg.id).length} go={go} href={href} show={show} />
    ) : (
      <Missing what="هذه الشريحة" href={href('audience', 'all')} go={() => go('audience', 'all')} />
    );
  } else if (page === 'compose') {
    const c = param ? campaigns.find((o) => o.id === param) : campaigns.find((o) => o.status === 'draft');
    view = c ? <Compose key={c.id} c={c} contacts={contacts} imported={!!own?.length} segments={segments} update={update} onDelete={remove} onCopy={copy} go={go} href={href} show={show} /> : backList;
  } else {
    const sent = campaigns.filter((c) => c.status === 'sent');
    const c = param ? sent.find((o) => o.id === param) : sent[0];
    const none = (
      <>
        <Head title={c ? `تقرير: ${c.name}` : 'التقارير'} />
        <Blank title="لا توجد نتائج" hint={c ? 'لا تتوفر نتائج للحملات المرسلة إلى القائمة المستوردة.' : 'لم تُرسل حملة بعد.'} action={<Link to={href('campaigns')} go={() => go('campaigns')} className={x.primary}>الحملات</Link>} />
      </>
    );
    if (!c) view = param ? backList : none;
    else view = c.noStats ? none : <Report key={c.id} c={c} list={sent.filter((o) => !o.noStats)} go={go} onCopy={copy} show={show} />;
  }

  const current: Page = page === 'compose' ? 'campaigns' : page;
  return (
    <div className={x.theme}>
      <header className={x.bar52}>
        <span className={x.brand}>حملة</span>
        <nav aria-label="أقسام حملة">
          {navItems.map((n) => (
            <Link key={n.id} to={href(n.id)} go={() => go(n.id)} current={current === n.id} className={x.tab}>
              {n.label}
            </Link>
          ))}
        </nav>
        <span className={x.store}>متجر سديم</span>
      </header>
      <main className={x.main}>
        {view}
      </main>
      <Toast toast={toast} />
    </div>
  );
}
