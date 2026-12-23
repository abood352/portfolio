import '@fontsource/ibm-plex-sans-arabic/400.css';
import '@fontsource/ibm-plex-sans-arabic/500.css';
import '@fontsource/ibm-plex-sans-arabic/700.css';
import '@fontsource/reem-kufi/600.css';
import { useState, type ReactNode } from 'react';
import { arCount, Empty, gDate, sar, timeLabel, usePending } from '../gulf';
import { Icon, type IconName } from '../icons';
import { addDays, fmt, todayIso, uid, usePersisted, useRoute, useTitle, useToast } from '../kit';
import { Dialog, Link, s, Tag, Toast, type Tone } from '../ui';
import x from './hamla.module.css';

/* ───────── جهات الاتصال (بيانات وهمية ثابتة) ───────── */
const cities = ['الرياض', 'جدة', 'الدمام', 'مكة المكرمة', 'أبها', 'تبوك', 'بريدة'];
const genders = ['رجال', 'نساء'];
const tiers = ['جديد', 'دائم', 'مميز'];

interface Contact {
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

const contacts: Contact[] = Array.from({ length: 3200 }, (_, i) => {
  const r = (k: string) => unit(`${k}-${i}-hamla`);
  const orders = Math.floor(r('o') * r('o2') * 24);
  return {
    city: cities[Math.floor(r('c') * r('c2') * cities.length)],
    gender: genders[r('g') < 0.46 ? 0 : 1],
    tier: orders > 12 ? tiers[2] : orders > 3 ? tiers[1] : tiers[0],
    orders,
    spend: Math.round(orders * (60 + r('s') * 260)),
    lastDays: Math.floor(r('l') * r('l2') * 365),
  };
});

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
  gender: { label: 'الفئة', options: genders, start: 'نساء' },
  tier: { label: 'نوع العميل', options: tiers, start: 'دائم' },
  orders: { label: 'عدد الطلبات', unit: 'طلب', start: '3' },
  spend: { label: 'إجمالي الشراء', unit: 'ر.س', start: '500' },
  lastDays: { label: 'أيام منذ آخر طلب', unit: 'يوم', start: '60' },
};
const opLabel: Record<Op, string> = { is: 'هو', not: 'ليس', gte: 'على الأقل', lte: 'على الأكثر' };
const opsFor = (f: Field): Op[] => (fields[f].options ? ['is', 'not'] : ['gte', 'lte']);
const ruleValid = (r: Rule) => !!fields[r.field].options || (r.value.trim() !== '' && Number(r.value) >= 0);

function passes(c: Contact, r: Rule) {
  const v = c[r.field];
  if (r.op === 'is') return v === r.value;
  if (r.op === 'not') return v !== r.value;
  return r.op === 'gte' ? Number(v) >= Number(r.value) : Number(v) <= Number(r.value);
}
function membersOf(seg: Segment) {
  const rules = seg.rules.filter(ruleValid);
  if (!rules.length) return contacts;
  return contacts.filter((c) => (seg.match === 'all' ? rules.every((r) => passes(c, r)) : rules.some((r) => passes(c, r))));
}

const seedSegments = (): Segment[] => [
  { id: 'all', name: 'كل المشتركين', match: 'all', rules: [] },
  { id: 'loyal', name: 'عملاء الرياض الدائمون', match: 'all', rules: [{ id: 'r1', field: 'city', op: 'is', value: 'الرياض' }, { id: 'r2', field: 'orders', op: 'gte', value: '4' }] },
  { id: 'sleep', name: 'غابوا أكثر من ثلاثة أشهر', match: 'all', rules: [{ id: 'r3', field: 'lastDays', op: 'gte', value: '90' }, { id: 'r4', field: 'orders', op: 'gte', value: '1' }] },
  { id: 'vip', name: 'كبار المشترين', match: 'any', rules: [{ id: 'r5', field: 'spend', op: 'gte', value: '2500' }, { id: 'r6', field: 'tier', op: 'is', value: 'مميز' }] },
];

/* ───────── الحملات ───────── */
type Channel = 'email' | 'sms';
type Status = 'draft' | 'scheduled' | 'sent';
type BlockType = 'head' | 'text' | 'button' | 'image' | 'coupon' | 'divider';
interface Block {
  id: string;
  type: BlockType;
  text: string;
}
interface Campaign {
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

const blockMeta: Record<BlockType, { label: string; icon: IconName; start: string }> = {
  head: { label: 'عنوان', icon: 'doc', start: 'عنوان رسالتك' },
  text: { label: 'فقرة', icon: 'message', start: 'اكتب هنا ما تريد أن يعرفه عملاؤك.' },
  image: { label: 'صورة', icon: 'image', start: 'وصف الصورة' },
  button: { label: 'زر', icon: 'link', start: 'تسوّق الآن' },
  coupon: { label: 'قسيمة', icon: 'tag', start: 'WELCOME15' },
  divider: { label: 'فاصل', icon: 'minus', start: '' },
};
const statusMeta: Record<Status, { label: string; tone: Tone }> = {
  draft: { label: 'مسودة', tone: 'warn' },
  scheduled: { label: 'مجدولة', tone: 'info' },
  sent: { label: 'أُرسلت', tone: 'ok' },
};
const channelLabel: Record<Channel, string> = { email: 'بريد إلكتروني', sms: 'رسالة نصية' };
const times = [540, 660, 780, 990, 1110, 1200, 1290];

const mk = (type: BlockType, text: string, id: string): Block => ({ id, type, text });
const seedCampaigns = (): Campaign[] => {
  const t = todayIso();
  const base = { ab: false, split: 50, subjectB: '', blocks: [], sms: '', minutes: 1110 };
  return [
    {
      ...base, id: 'c-winter', name: 'تشكيلة الشتاء', channel: 'email', segmentId: 'all', status: 'sent', date: addDays(t, -9), reach: 3200, ab: true,
      subjectA: 'وصلت تشكيلة الشتاء', subjectB: 'دفّئ خزانتك قبل أن تبرد الأيام',
      blocks: [mk('image', 'معطف صوفي', 'b1'), mk('head', 'الشتاء في متجر سديم', 'b2'), mk('text', 'معاطف وأوشحة بخامات ثقيلة ومقاسات من الصغير حتى الواسع جداً.', 'b3'), mk('button', 'شاهد التشكيلة', 'b4')],
    },
    {
      ...base, id: 'c-back', name: 'اشتقنا إليكم', channel: 'sms', segmentId: 'sleep', status: 'sent', date: addDays(t, -4), reach: membersOf(seedSegments()[2]).length,
      subjectA: '', sms: 'اشتقنا إليك. خصم 15% على طلبك القادم من متجر سديم برمز BACK15 حتى نهاية الأسبوع.',
    },
    {
      ...base, id: 'c-vip', name: 'دعوة كبار المشترين', channel: 'email', segmentId: 'vip', status: 'scheduled', date: addDays(t, 3), reach: 0,
      subjectA: 'دعوة خاصة لك قبل الجميع',
      blocks: [mk('head', 'يوم مبكر لكبار عملائنا', 'b5'), mk('text', 'تسوّق الإصدار الجديد قبل طرحه للعموم بيوم كامل.', 'b6'), mk('coupon', 'EARLY20', 'b7'), mk('button', 'ادخل الآن', 'b8')],
    },
    {
      ...base, id: 'c-riyadh', name: 'افتتاح فرع الرياض', channel: 'sms', segmentId: 'loyal', status: 'draft', date: addDays(t, 6), reach: 0,
      subjectA: '', sms: 'نفتتح فرعنا الجديد في حي الياسمين هذا الخميس.',
    },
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
    { key: 'sent', label: 'أُرسلت', count: sent, lostNote: '' },
    { key: 'delivered', label: 'وصلت', count: delivered, lostNote: c.channel === 'email' ? 'عنوان غير صالح أو صندوق ممتلئ' : 'رقم مغلق أو خارج الخدمة' },
  ];
  if (c.channel === 'email') stages.push({ key: 'opened', label: 'فُتحت', count: opened, lostNote: 'لم يفتحوا الرسالة: جرّب عنواناً أقصر أو وقت إرسال آخر' });
  stages.push(
    { key: 'clicked', label: 'نقروا الرابط', count: clicked, lostNote: c.channel === 'email' ? 'فتحوا ولم ينقروا: اجعل الزر أوضح وأعلى' : 'لم ينقروا: قدّم سبباً واضحاً قبل الرابط' },
    { key: 'bought', label: 'اشتروا', count: bought, lostNote: 'نقروا ولم يشتروا: راجع صفحة المنتج' },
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
const navItems: { id: Page; label: string; icon: IconName }[] = [
  { id: 'campaigns', label: 'الحملات', icon: 'send' },
  { id: 'audience', label: 'الجمهور', icon: 'users' },
  { id: 'report', label: 'التقارير', icon: 'chart' },
];

function Head({ title, sub, children }: { title: string; sub?: ReactNode; children?: ReactNode }) {
  return (
    <header className={x.head}>
      <div>
        <h1>{title}</h1>
        {sub && <p>{sub}</p>}
      </div>
      {children && <div className={s.row}>{children}</div>}
    </header>
  );
}

function Missing({ what, href, go }: { what: string; href: string; go: () => void }) {
  return (
    <div className={x.panel}>
      <h1 className={x.missingTitle}>لم نجد {what}</h1>
      <Empty icon="search" title="ربما حُذف أو تغيّر الرابط" action={<Link to={href} go={go} className={s.btnPrimary}>العودة إلى القائمة</Link>} />
    </div>
  );
}

function Choice<T extends string>({ label, value, options, onChange }: { label: string; value: T; options: { id: T; label: string }[]; onChange: (v: T) => void }) {
  return (
    <div className={x.choice} role="group" aria-label={label}>
      {options.map((o) => (
        <button key={o.id} type="button" aria-pressed={value === o.id} onClick={() => onChange(o.id)}>
          {o.label}
        </button>
      ))}
    </div>
  );
}

/* ───────── قائمة الحملات ───────── */
function Campaigns({ list, segments, go, href, onNew }: { list: Campaign[]; segments: Segment[]; go: Go; href: Href; onNew: (ch: Channel) => void }) {
  const [filter, setFilter] = useState<'all' | Status>('all');
  const [q, setQ] = useState('');
  const shown = list.filter((c) => (filter === 'all' || c.status === filter) && c.name.includes(q.trim()));
  const sent = list.filter((c) => c.status === 'sent');
  const revenue = sent.reduce((a, c) => a + revenueOf(c), 0);
  return (
    <>
      <Head title="الحملات" sub={<>متجر سديم: <span className={s.num}>{fmt(contacts.length)}</span> مشترك، ومبيعات منسوبة للحملات <strong>{sar(revenue)}</strong></>}>
        <button type="button" className={s.btnPrimary} onClick={() => onNew('email')}>
          <Icon name="plus" /> حملة بريد
        </button>
        <button type="button" className={s.btn} onClick={() => onNew('sms')}>
          <Icon name="message" /> رسالة نصية
        </button>
      </Head>
      <div className={x.toolbar}>
        <Choice label="تصفية حسب الحالة" value={filter} onChange={setFilter} options={[{ id: 'all', label: 'الكل' }, { id: 'draft', label: 'المسودات' }, { id: 'scheduled', label: 'المجدولة' }, { id: 'sent', label: 'المرسلة' }]} />
        <input className={`${s.input} ${x.search}`} type="search" aria-label="ابحث باسم الحملة" placeholder="ابحث باسم الحملة" value={q} onChange={(e) => setQ(e.target.value)} />
      </div>
      {shown.length === 0 ? (
        <div className={x.panel}>
          <Empty
            icon="inbox"
            title={q ? 'لا توجد حملة بهذا الاسم' : 'لا توجد حملات هنا بعد'}
            action={<button type="button" className={s.btn} onClick={() => { setQ(''); setFilter('all'); }}>مسح البحث والتصفية</button>}
          />
        </div>
      ) : (
        <ul className={x.list}>
          {shown.map((c) => {
            const seg = segments.find((g) => g.id === c.segmentId);
            const stages = c.status === 'sent' ? funnelOf(c) : null;
            const to: Page = c.status === 'sent' ? 'report' : 'compose';
            return (
              <li key={c.id}>
                <Link to={href(to, c.id)} go={() => go(to, c.id)} className={x.item}>
                  <span className={x.channel} data-ch={c.channel}>
                    <Icon name={c.channel === 'email' ? 'inbox' : 'message'} size={20} />
                  </span>
                  <span className={x.itemMain}>
                    <strong>{c.name}</strong>
                    <small>
                      {channelLabel[c.channel]} إلى {seg ? seg.name : 'شريحة محذوفة'}
                    </small>
                  </span>
                  {stages ? (
                    <span className={x.spark} role="img" aria-label={`مسار التحويل: من ${fmt(stages[0].count)} إلى ${fmt(stages[stages.length - 1].count)} مشترٍ`}>
                      {stages.map((st) => (
                        <i key={st.key} style={{ height: `${Math.max(8, Math.sqrt(st.count / Math.max(1, stages[0].count)) * 100)}%` }} />
                      ))}
                    </span>
                  ) : (
                    <span />
                  )}
                  <span className={x.itemSide}>
                    <Tag t={statusMeta[c.status].tone}>{statusMeta[c.status].label}</Tag>
                    <small>{c.status === 'draft' ? 'لم تُحدد' : gDate(c.date)}</small>
                  </span>
                </Link>
              </li>
            );
          })}
        </ul>
      )}
    </>
  );
}

/* ───────── باني الشرائح ───────── */
function Audience({ segments, setSegments, seg, used, go, href, show }: {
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
  const members = membersOf(seg);
  const locked = seg.id === 'all';
  const patch = (next: Partial<Segment>) => setSegments((list) => list.map((g) => (g.id === seg.id ? { ...g, ...next } : g)));
  const patchRule = (id: string, next: Partial<Rule>) => patch({ rules: seg.rules.map((r) => (r.id === id ? { ...r, ...next } : r)) });
  const byCity = cities.map((city) => ({ city, n: members.filter((m) => m.city === city).length })).sort((a, b) => b.n - a.n);
  const top = Math.max(1, byCity[0].n);
  const avgSpend = members.length ? members.reduce((a, m) => a + m.spend, 0) / members.length : 0;
  const create = () => {
    const id = `g-${uid()}`;
    setSegments((list) => [...list, { id, name: `شريحة جديدة ${list.length}`, match: 'all', rules: [{ id: uid(), field: 'city', op: 'is', value: 'جدة' }] }]);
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
    if (used) return show('هذه الشريحة مستخدمة في حملة، اختر شريحة أخرى للحملة أولاً', 'err');
    setSegments((list) => list.filter((g) => g.id !== seg.id));
    go('audience', 'all');
    show('حُذفت الشريحة');
  };
  return (
    <>
      <Head title="الجمهور" sub="ركّب قواعد وشاهد عدد المشمولين يتغير مع كل تعديل.">
        <button type="button" className={s.btnPrimary} onClick={create}>
          <Icon name="plus" /> شريحة جديدة
        </button>
      </Head>
      <nav className={x.chips} aria-label="الشرائح المحفوظة">
        {segments.map((g) => (
          <Link key={g.id} to={href('audience', g.id)} go={() => go('audience', g.id)} current={g.id === seg.id} className={x.chip}>
            {g.name}
          </Link>
        ))}
      </nav>
      <div className={x.split}>
        <section className={x.panel} aria-label="قواعد الشريحة">
          {locked ? (
            <p className={x.note}>هذه الشريحة تضم جميع المشتركين ولا تقبل قواعد. أنشئ شريحة جديدة لتضييق الجمهور.</p>
          ) : (
            <>
              <label className={s.field}>
                <span>اسم الشريحة</span>
                <input className={s.input} value={seg.name} maxLength={40} aria-invalid={!seg.name.trim()} onChange={(e) => patch({ name: e.target.value })} />
                {!seg.name.trim() && <em className={x.err}>اكتب اسماً للشريحة</em>}
              </label>
              <div className={x.matchRow}>
                <span>يدخل الشريحة من يحقق</span>
                <Choice label="طريقة الجمع بين القواعد" value={seg.match} onChange={(match) => patch({ match })} options={[{ id: 'all', label: 'كل القواعد' }, { id: 'any', label: 'أي قاعدة' }]} />
              </div>
              {seg.rules.length === 0 && <Empty icon="filter" title="لا توجد قواعد" hint="الشريحة تشمل الجميع حتى تضيف قاعدة." />}
              <ol className={x.rules}>
                {seg.rules.map((r, i) => {
                  const f = fields[r.field];
                  return (
                    <li key={r.id}>
                      <b>{i === 0 ? 'إذا' : seg.match === 'all' ? 'و' : 'أو'}</b>
                      <select className={s.input} aria-label={`حقل القاعدة ${i + 1}`} value={r.field} onChange={(e) => { const field = e.target.value as Field; patchRule(r.id, { field, op: opsFor(field)[0], value: fields[field].start }); }}>
                        {(Object.keys(fields) as Field[]).map((k) => (
                          <option key={k} value={k}>{fields[k].label}</option>
                        ))}
                      </select>
                      <select className={s.input} aria-label={`شرط القاعدة ${i + 1}`} value={r.op} onChange={(e) => patchRule(r.id, { op: e.target.value as Op })}>
                        {opsFor(r.field).map((o) => (
                          <option key={o} value={o}>{opLabel[o]}</option>
                        ))}
                      </select>
                      {f.options ? (
                        <select className={s.input} aria-label={`قيمة القاعدة ${i + 1}`} value={r.value} onChange={(e) => patchRule(r.id, { value: e.target.value })}>
                          {f.options.map((o) => (
                            <option key={o}>{o}</option>
                          ))}
                        </select>
                      ) : (
                        <span className={x.unitInput}>
                          <input className={s.input} type="text" inputMode="numeric" aria-label={`قيمة القاعدة ${i + 1} (${f.unit})`} aria-invalid={!ruleValid(r)} value={r.value} onChange={(e) => patchRule(r.id, { value: e.target.value.replace(/[٠-٩]/g, (d) => String(d.charCodeAt(0) - 0x660)) })} />
                          <small>{f.unit}</small>
                        </span>
                      )}
                      <button type="button" className={x.iconBtn} aria-label={`حذف القاعدة ${i + 1}`} onClick={() => removeRule(r)}>
                        <Icon name="trash" />
                      </button>
                      {!ruleValid(r) && <em className={x.err}>أدخل رقماً، القاعدة متجاهلة الآن</em>}
                    </li>
                  );
                })}
              </ol>
              <div className={s.row}>
                <button type="button" className={s.btn} disabled={seg.rules.length >= 6} onClick={() => patch({ rules: [...seg.rules, { id: uid(), field: 'orders', op: 'gte', value: '3' }] })}>
                  <Icon name="plus" /> أضف قاعدة
                </button>
                {removed?.seg === seg.id && (
                  <button type="button" className={s.btn} onClick={undo}>
                    <Icon name="refresh" /> تراجع عن الحذف
                  </button>
                )}
                <button type="button" className={s.btnDanger} onClick={() => (asking === seg.id ? removeSegment() : setAsking(seg.id))}>{asking === seg.id ? 'اضغط مجدداً لتأكيد الحذف' : 'حذف الشريحة'}</button>
              </div>
            </>
          )}
        </section>
        <aside className={x.count} aria-label="نتيجة الشريحة">
          <p aria-live="polite">
            <strong className={s.num}>{fmt(members.length)}</strong>
            <span>مشترك في الشريحة من أصل {fmt(contacts.length)}</span>
          </p>
          <div className={x.meter} role="img" aria-label={`${Math.round(pct(members.length, contacts.length))} بالمئة من المشتركين`}>
            <i style={{ transform: `scaleX(${members.length / contacts.length})` }} />
          </div>
          {members.length === 0 ? (
            <p className={x.countNote}>لا أحد يطابق هذه القواعد. خفّف شرطاً أو بدّل إلى «أي قاعدة».</p>
          ) : (
            <>
              <p className={x.countNote}>متوسط شراء المشترك {sar(avgSpend)}</p>
              <h2>توزيعهم على المدن</h2>
              <ul className={x.cityBars}>
                {byCity.filter((c) => c.n > 0).map((c) => (
                  <li key={c.city}>
                    <span>{c.city}</span>
                    <i><u style={{ transform: `scaleX(${c.n / top})` }} /></i>
                    <b className={s.num}>{fmt(c.n)}</b>
                  </li>
                ))}
              </ul>
            </>
          )}
        </aside>
      </div>
    </>
  );
}

/* ───────── معاينة البريد ───────── */
function Picture({ label }: { label: string }) {
  return (
    <svg viewBox="0 0 320 140" className={x.picture} role="img" aria-label={label || 'صورة توضيحية'}>
      <rect width="320" height="140" fill="#1e293b" />
      <circle cx="250" cy="46" r="24" fill="#f97316" />
      <path d="M0 140L90 56l60 58 40-34 130 60z" fill="#475569" />
      <path d="M0 140l60-40 70 40z" fill="#fdba74" />
    </svg>
  );
}

function Preview({ c, device, selected, onSelect }: { c: Campaign; device: 'desktop' | 'mobile'; selected: string; onSelect: (id: string) => void }) {
  return (
    <div className={`${x.mail} ${device === 'mobile' ? x.mailPhone : ''}`}>
      <div className={x.mailHead}>
        <small>من: متجر سديم</small>
        <strong>{c.subjectA || 'بلا عنوان بعد'}</strong>
      </div>
      {c.blocks.length === 0 && <p className={x.note}>الرسالة فارغة. أضف كتلة من الأزرار أعلاه.</p>}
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
      <p className={x.mailFoot}>وصلتك هذه الرسالة لأنك مشترك في متجر سديم. إلغاء الاشتراك</p>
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
        <label className={s.field}>
          <span>عنوان الرسالة {c.ab && '(النسخة أ)'}</span>
          <input className={s.input} maxLength={80} value={c.subjectA} aria-invalid={!c.subjectA.trim()} onChange={(e) => patch({ subjectA: e.target.value })} />
          {!c.subjectA.trim() && <em className={x.err}>العنوان مطلوب</em>}
        </label>
        <label className={x.check}>
          <input type="checkbox" checked={c.ab} onChange={(e) => patch({ ab: e.target.checked })} />
          اختبر عنوانين وأرسل كلاً منهما لجزء من الجمهور
        </label>
        {c.ab && (
          <div className={x.abBox}>
            <label className={s.field}>
              <span>عنوان النسخة ب</span>
              <input className={s.input} maxLength={80} value={c.subjectB} aria-invalid={!c.subjectB.trim()} onChange={(e) => patch({ subjectB: e.target.value })} />
              {!c.subjectB.trim() && <em className={x.err}>اكتب عنواناً ثانياً للاختبار</em>}
            </label>
            <label className={s.field}>
              <span>النسخة أ {c.split}% والنسخة ب {100 - c.split}%</span>
              <input type="range" className={x.range} min={10} max={90} step={5} value={c.split} onChange={(e) => patch({ split: Number(e.target.value) })} />
            </label>
          </div>
        )}
        <h2>أضف كتلة</h2>
        <div className={x.addRow}>
          {(Object.keys(blockMeta) as BlockType[]).map((t) => (
            <button key={t} type="button" onClick={() => add(t)}>
              <Icon name={blockMeta[t].icon} />
              {blockMeta[t].label}
            </button>
          ))}
        </div>
        {block ? (
          <div className={x.inspector}>
            <strong>تحرير: {blockMeta[block.type].label}</strong>
            {block.type !== 'divider' && (
              <label className={s.field}>
                <span>{block.type === 'image' ? 'النص البديل' : block.type === 'coupon' ? 'رمز القسيمة' : 'النص'}</span>
                <textarea className={`${s.input} ${x.area}`} rows={3} maxLength={220} value={block.text} onChange={(e) => patch({ blocks: c.blocks.map((b) => (b.id === block.id ? { ...b, text: e.target.value } : b)) })} />
              </label>
            )}
            <div className={s.row}>
              <button type="button" className={s.btn} disabled={index <= 0} onClick={() => move(-1)}>لأعلى</button>
              <button type="button" className={s.btn} disabled={index >= c.blocks.length - 1} onClick={() => move(1)}>لأسفل</button>
              <button type="button" className={s.btnDanger} onClick={remove}>حذف الكتلة</button>
            </div>
          </div>
        ) : (
          <p className={x.note}>اضغط أي جزء في المعاينة لتحريره أو تغيير ترتيبه.</p>
        )}
        {removed && (
          <button type="button" className={s.btn} onClick={undo}>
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
        <label className={s.field}>
          <span>نص الرسالة</span>
          <textarea className={`${s.input} ${x.area}`} rows={6} maxLength={335} value={c.sms} aria-invalid={!c.sms.trim()} onChange={(e) => patch({ sms: e.target.value })} />
          {!c.sms.trim() && <em className={x.err}>اكتب نص الرسالة</em>}
        </label>
        <dl className={x.counter} aria-live="polite">
          <div><dt>الحروف</dt><dd className={s.num}>{st.len}</dd></div>
          <div><dt>الأجزاء</dt><dd className={s.num}>{st.parts}</dd></div>
          <div><dt>المتبقي في الجزء</dt><dd className={s.num}>{st.left}</dd></div>
        </dl>
        <div className={x.segBar} aria-hidden="true">
          {Array.from({ length: Math.max(1, st.parts) }, (_, i) => (
            <span key={i}>
              <i style={{ transform: `scaleX(${Math.max(0, Math.min(1, (st.len - i * st.size) / st.size))})` }} />
            </span>
          ))}
        </div>
        <p className={x.note}>
          {st.unicode ? 'النص يحوي حروفاً عربية: سعة الرسالة الواحدة 70 حرفاً، وعند التقسيم 67 حرفاً للجزء.' : 'نص لاتيني: سعة الرسالة الواحدة 160 حرفاً، وعند التقسيم 153 حرفاً للجزء.'}
        </p>
        <p className={x.cost}>التكلفة التقديرية: <strong>{sar(st.parts * reach * PART_PRICE, 2)}</strong></p>
      </section>
      <section className={x.stage} aria-label="معاينة على الجوال">
        <div className={x.phone}>
          <small>SADEEM</small>
          {c.sms.trim() ? <p>{c.sms}</p> : <p className={x.ghost}>ستظهر رسالتك هنا</p>}
        </div>
      </section>
    </div>
  );
}

/* ───────── شاشة الإعداد ───────── */
function Compose({ c, segments, update, onDelete, onCopy, go, href, show }: {
  c: Campaign;
  segments: Segment[];
  update: (id: string, p: Partial<Campaign>) => void;
  onDelete: (c: Campaign) => void;
  onCopy: (c: Campaign) => void;
  go: Go;
  href: Href;
  show: Show;
}) {
  const [step, setStep] = useState<'who' | 'what' | 'when'>('who');
  const [confirm, setConfirm] = useState<'send' | 'delete' | null>(null);
  const [tried, setTried] = useState(false);
  const [pending, run] = usePending();
  const patch = (p: Partial<Campaign>) => update(c.id, p);
  const seg = segments.find((g) => g.id === c.segmentId);
  const reach = seg ? membersOf(seg).length : 0;
  if (c.status !== 'draft') {
    return (
      <>
        <Head title={c.name} sub={`${channelLabel[c.channel]}، ${statusMeta[c.status].label}`} />
        <div className={x.panel}>
          {c.status === 'scheduled' ? (
            <>
              <p className={x.big}>ستُرسل يوم {gDate(c.date, { weekday: 'long', day: 'numeric', month: 'long' })} الساعة {timeLabel(c.minutes)} إلى {fmt(reach)} مشترك.</p>
              <div className={s.row}>
                <button type="button" className={s.btnPrimary} onClick={() => { patch({ status: 'draft' }); show('أُلغيت الجدولة وعادت مسودة'); }}>إلغاء الجدولة والتعديل</button>
                <Link to={href('campaigns')} go={() => go('campaigns')} className={s.btn}>كل الحملات</Link>
              </div>
            </>
          ) : (
            <>
              <p className={x.big}>أُرسلت يوم {gDate(c.date)} ولا يمكن تعديلها.</p>
              <div className={s.row}>
                <Link to={href('report', c.id)} go={() => go('report', c.id)} className={s.btnPrimary}>عرض التقرير</Link>
                <button type="button" className={s.btn} onClick={() => onCopy(c)}>نسخة جديدة منها</button>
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
      patch({ status: 'scheduled', reach });
      show('جُدولت الحملة');
      go('campaigns');
    });
  };
  const send = () => {
    setConfirm(null);
    run(() => {
      patch({ status: 'sent', date: todayIso(), reach });
      show('أُرسلت الحملة (محاكاة)');
      go('report', c.id);
    }, 1100);
  };
  return (
    <>
      <Head title={c.name.trim() || 'حملة بلا اسم'} sub={`مسودة ${channelLabel[c.channel]}، تُحفظ تلقائياً`}>
        <button type="button" className={s.btnDanger} onClick={() => setConfirm('delete')}>
          <Icon name="trash" /> حذف المسودة
        </button>
      </Head>
      <ol className={x.steps}>
        {([['who', 'لمن'], ['what', 'ماذا'], ['when', 'متى']] as const).map(([id, label], i) => (
          <li key={id}>
            <button type="button" aria-pressed={step === id} onClick={() => setStep(id)}>
              <b>{i + 1}</b>
              {label}
            </button>
          </li>
        ))}
      </ol>

      {step === 'who' && (
        <div className={x.panel}>
          <label className={s.field}>
            <span>اسم الحملة (لا يراه العملاء)</span>
            <input className={s.input} maxLength={50} value={c.name} aria-invalid={!c.name.trim()} onChange={(e) => patch({ name: e.target.value })} />
            {!c.name.trim() && <em className={x.err}>الاسم مطلوب</em>}
          </label>
          <label className={s.field}>
            <span>الشريحة المستهدفة</span>
            <select className={s.input} value={c.segmentId} onChange={(e) => patch({ segmentId: e.target.value })}>
              {!seg && <option value={c.segmentId}>شريحة محذوفة</option>}
              {segments.map((g) => (
                <option key={g.id} value={g.id}>{g.name}</option>
              ))}
            </select>
          </label>
          <p className={x.big}><span className={s.num}>{fmt(reach)}</span> مشترك سيستلمون هذه الحملة</p>
          <div className={s.row}>
            <button type="button" className={s.btnPrimary} onClick={() => setStep('what')}>التالي: المحتوى</button>
            <Link to={href('audience', seg?.id)} go={() => go('audience', seg?.id)} className={s.btn}>تعديل قواعد الشريحة</Link>
          </div>
        </div>
      )}

      {step === 'what' && (
        <>
          {c.channel === 'email' ? <EmailContent c={c} patch={patch} /> : <SmsContent c={c} patch={patch} reach={reach} />}
          <div className={x.next}>
            <button type="button" className={s.btnPrimary} onClick={() => setStep('when')}>التالي: الموعد</button>
          </div>
        </>
      )}

      {step === 'when' && (
        <div className={x.panel}>
          <div className={s.formGrid}>
            <label className={s.field}>
              <span>يوم الإرسال</span>
              <input className={s.input} type="date" min={todayIso()} value={c.date} aria-invalid={late} onChange={(e) => e.target.value && patch({ date: e.target.value })} />
              {late && <em className={x.err}>اختر اليوم أو يوماً بعده</em>}
            </label>
            <label className={s.field}>
              <span>الساعة بتوقيت الرياض</span>
              <select className={s.input} value={c.minutes} onChange={(e) => patch({ minutes: Number(e.target.value) })}>
                {times.map((t) => (
                  <option key={t} value={t}>{timeLabel(t)}</option>
                ))}
              </select>
            </label>
          </div>
          <div className={x.review}>
            <h2>قبل الإرسال</h2>
            {problems.length === 0 ? (
              <p className={x.ready}><Icon name="check" /> كل شيء جاهز: {fmt(reach)} مشترك{c.ab && c.channel === 'email' ? '، باختبار عنوانين' : ''}.</p>
            ) : (
              <ul className={tried ? x.problems : x.pendingList}>
                {problems.map((p) => (
                  <li key={p}><Icon name="alert" /> {p}</li>
                ))}
              </ul>
            )}
          </div>
          <div className={s.row}>
            <button type="button" className={s.btnPrimary} disabled={pending} onClick={() => submit('schedule')}>
              <Icon name="calendar" /> {pending ? 'جارٍ التنفيذ' : 'جدولة الحملة'}
            </button>
            <button type="button" className={s.btn} disabled={pending} onClick={() => submit('send')}>
              <Icon name="send" /> إرسال الآن
            </button>
          </div>
        </div>
      )}

      {confirm === 'send' && (
        <Dialog title="إرسال الحملة الآن؟" onClose={() => setConfirm(null)}>
          <p>ستصل إلى {fmt(reach)} مشترك ولا يمكن استرجاعها. هذا نموذج، فلا يُرسل شيء فعلياً.</p>
          <div className={s.row}>
            <button type="button" className={s.btnPrimary} onClick={send}>أرسل الآن</button>
            <button type="button" className={s.btn} onClick={() => setConfirm(null)}>تراجع</button>
          </div>
        </Dialog>
      )}
      {confirm === 'delete' && (
        <Dialog title="حذف المسودة؟" onClose={() => setConfirm(null)}>
          <p>ستُحذف «{c.name}» ومحتواها نهائياً.</p>
          <div className={s.row}>
            <button type="button" className={s.btnDanger} onClick={() => onDelete(c)}>احذف المسودة</button>
            <button type="button" className={s.btn} onClick={() => setConfirm(null)}>إبقاؤها</button>
          </div>
        </Dialog>
      )}
    </>
  );
}

/* ───────── تقرير القمع ───────── */
function Funnel({ stages, active, onPick }: { stages: Stage[]; active: number; onPick: (i: number) => void }) {
  const total = Math.max(1, stages[0].count);
  // square root keeps the narrow end readable while preserving order
  const width = (n: number) => Math.max(6, Math.sqrt(n / total) * 100);
  const shades = ['#475569', '#9a5b3c', '#c2611f', '#f97316', '#fdba74'];
  return (
    <ol className={x.funnel}>
      {stages.map((st, i) => {
        const top = width(st.count);
        const bottom = width(stages[i + 1]?.count ?? st.count);
        const lost = i ? stages[i - 1].count - st.count : 0;
        return (
          <li key={st.key}>
            <button type="button" aria-pressed={active === i} onClick={() => onPick(i)}>
              <span className={x.fLabel}>
                <strong>{st.label}</strong>
                <b><span className={s.num}>{fmt(st.count)}</span></b>
              </span>
              <svg viewBox="0 0 100 40" preserveAspectRatio="none" aria-hidden="true">
                <polygon points={`${50 - top / 2},0 ${50 + top / 2},0 ${50 + bottom / 2},40 ${50 - bottom / 2},40`} fill={shades[stages.length === 4 && i > 1 ? i + 1 : i]} />
              </svg>
              <span className={x.fSide}>
                <b><span className={s.num}>{pct(st.count, total).toFixed(1)}%</span></b>
                <small>{i ? `تسرّب ${fmt(lost)}` : 'نقطة البداية'}</small>
              </span>
            </button>
          </li>
        );
      })}
    </ol>
  );
}

function Report({ c, list, go, href, onCopy }: { c: Campaign; list: Campaign[]; go: Go; href: Href; onCopy: (c: Campaign) => void }) {
  const [active, setActive] = useState(1);
  const stages = funnelOf(c);
  const i = Math.min(active, stages.length - 1);
  const stage = stages[i];
  const prev = stages[i - 1];
  const bought = stages[stages.length - 1].count;
  const openA = 34 + unit(`${c.id}-a`) * 16;
  const openB = 34 + unit(`${c.id}-b`) * 16;
  const winner = openA >= openB ? 'a' : 'b';
  return (
    <>
      <Head title={`تقرير: ${c.name}`} sub={`${channelLabel[c.channel]}، أُرسلت يوم ${gDate(c.date)}. الأرقام محاكاة.`}>
        <button type="button" className={s.btn} onClick={() => onCopy(c)}>
          <Icon name="copy" /> كرر الحملة
        </button>
      </Head>
      <nav className={x.chips} aria-label="الحملات المرسلة">
        {list.map((o) => (
          <Link key={o.id} to={href('report', o.id)} go={() => go('report', o.id)} current={o.id === c.id} className={x.chip}>
            {o.name}
          </Link>
        ))}
      </nav>
      <section className={x.funnelBox} aria-label="مسار التحويل">
        <p className={x.headline}>
          {arCount(bought, 'مشترٍ واحد', 'مشتريان', 'مشترين', 'مشترياً')} من كل {fmt(stages[0].count)} رسالة، بمبيعات <strong>{sar(revenueOf(c))}</strong>
        </p>
        <Funnel stages={stages} active={i} onPick={setActive} />
        <div className={x.detail} aria-live="polite">
          {prev ? (
            <>
              <strong>
                من «{prev.label}» إلى «{stage.label}»: انتقل {pct(stage.count, prev.count).toFixed(1)}%
              </strong>
              <p>{fmt(prev.count - stage.count)} توقفوا هنا. {stage.lostNote}</p>
            </>
          ) : (
            <>
              <strong>{fmt(stage.count)} رسالة خرجت</strong>
              <p>اختر أي مرحلة لترى من توقف قبلها.</p>
            </>
          )}
        </div>
      </section>
      {c.channel === 'email' && c.ab && (
        <section className={x.panel} aria-label="نتيجة اختبار العنوان">
          <h2>اختبار العنوان</h2>
          <ul className={x.variants}>
            {([['a', 'أ', c.subjectA, openA, c.split], ['b', 'ب', c.subjectB, openB, 100 - c.split]] as const).map(([key, letter, subject, rate, share]) => (
              <li key={key} data-win={winner === key}>
                <span>النسخة {letter}، {share}% من الجمهور</span>
                <strong>{subject}</strong>
                <b className={s.num}>{rate.toFixed(1)}%</b>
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
  const [campaigns, setCampaigns] = usePersisted('hamla:campaigns', seedCampaigns);
  const [segments, setSegments] = usePersisted('hamla:segments', seedSegments);
  const [toast, show] = useToast();
  useTitle(`${pageTitle[page]} — حملة`);
  const update = (id: string, p: Partial<Campaign>) => setCampaigns((list) => list.map((c) => (c.id === id ? { ...c, ...p } : c)));
  const add = (c: Campaign) => {
    setCampaigns((list) => [c, ...list]);
    go('compose', c.id);
  };
  const create = (channel: Channel) =>
    add({ id: `c-${uid()}`, name: channel === 'email' ? 'حملة بريد جديدة' : 'رسالة جديدة', channel, segmentId: 'all', status: 'draft', date: addDays(todayIso(), 1), minutes: 1110, ab: false, split: 50, subjectA: '', subjectB: '', blocks: [], sms: '', reach: 0 });
  const copy = (c: Campaign) => {
    add({ ...c, id: `c-${uid()}`, name: `${c.name} (نسخة)`, status: 'draft', date: addDays(todayIso(), 1), reach: 0 });
    show('أُنشئت مسودة جديدة');
  };
  const remove = (c: Campaign) => {
    setCampaigns((list) => list.filter((o) => o.id !== c.id));
    go('campaigns');
    show('حُذفت المسودة');
  };
  const backList = <Missing what="هذه الحملة" href={href('campaigns')} go={() => go('campaigns')} />;
  let view: ReactNode;
  if (page === 'campaigns') view = <Campaigns list={campaigns} segments={segments} go={go} href={href} onNew={create} />;
  else if (page === 'audience') {
    const seg = segments.find((g) => g.id === (param || 'loyal')) ?? (param ? undefined : segments[0]);
    view = seg ? (
      <Audience segments={segments} setSegments={setSegments} seg={seg} used={campaigns.filter((c) => c.segmentId === seg.id).length} go={go} href={href} show={show} />
    ) : (
      <Missing what="هذه الشريحة" href={href('audience', 'all')} go={() => go('audience', 'all')} />
    );
  } else if (page === 'compose') {
    const c = param ? campaigns.find((o) => o.id === param) : campaigns.find((o) => o.status === 'draft');
    view = c ? <Compose key={c.id} c={c} segments={segments} update={update} onDelete={remove} onCopy={copy} go={go} href={href} show={show} /> : backList;
  } else {
    const sent = campaigns.filter((c) => c.status === 'sent');
    const c = param ? sent.find((o) => o.id === param) : sent[0];
    view = c ? <Report key={c.id} c={c} list={sent} go={go} href={href} onCopy={copy} /> : backList;
  }

  const current: Page = page === 'compose' ? 'campaigns' : page;
  return (
    <div className={x.theme}>
      <div className={x.shell}>
        <aside className={x.rail}>
          <div className={x.brand}>
            <svg viewBox="0 0 32 32" width="32" height="32" aria-hidden="true">
              <path d="M3 5h26l-7 9H10z" fill="#f97316" />
              <path d="M11 16h10l-3 6h-4z" fill="#fdba74" />
              <circle cx="16" cy="27" r="3" fill="#fff" />
            </svg>
            <span>حملة</span>
          </div>
          <nav aria-label="أقسام حملة">
            {navItems.map((n) => (
              <Link key={n.id} to={href(n.id)} go={() => go(n.id)} current={current === n.id} className={x.navLink}>
                <Icon name={n.icon} size={20} />
                {n.label}
              </Link>
            ))}
          </nav>
          <p className={x.railNote}>متجر سديم للأزياء، متجر خيالي لعرض النموذج.</p>
        </aside>
        <main className={x.main}>
          <div className={s.enter} key={page}>{view}</div>
        </main>
      </div>
      <Toast toast={toast} />
    </div>
  );
}
