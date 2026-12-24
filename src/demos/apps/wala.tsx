import '@fontsource/baloo-bhaijaan-2/700.css';
import '@fontsource/baloo-bhaijaan-2/800.css';
import '@fontsource/almarai/400.css';
import '@fontsource/almarai/700.css';
import { useState, type CSSProperties, type FormEvent, type ReactNode } from 'react';
import { arCount, gDate, sar, usePending } from '../gulf';
import { Icon, type IconName } from '../icons';
import { addDays, daysBetween, fmt, uid, usePersisted, useRoute, useStartBlank, useTitle, useToast } from '../kit';
import { Dialog, Link, Toast } from '../ui';
import x from './wala.module.css';

interface Shop {
  name: string;
  branch: string;
}
const sampleShop: Shop = { name: 'محمصة ركوة', branch: 'حي الملقا' };
const pages = ['cashier', 'members', 'member', 'design', 'campaigns', 'stats'] as const;
type Page = (typeof pages)[number];
const pageTitle: Record<Page, string> = { design: 'مصمم البطاقة', cashier: 'الكاشير', members: 'الأعضاء', member: 'ملف العضو', campaigns: 'الحملات', stats: 'الرجوع' };
const navItems: { id: Page; label: string; icon: IconName }[] = [
  { id: 'cashier', label: 'الكاشير', icon: 'barcode' },
  { id: 'members', label: 'الأعضاء', icon: 'users' },
  { id: 'design', label: 'البطاقة', icon: 'card' },
  { id: 'campaigns', label: 'الحملات', icon: 'calendar' },
  { id: 'stats', label: 'الرجوع', icon: 'chart' },
];

type Go = (page: Page, param?: string) => void;
type Href = (page: Page, param?: string) => string;
type Show = (text: string, tone?: 'ok' | 'err') => void;

/* ───────── البيانات ───────── */
const skins = {
  red: { label: 'أحمر', bg: '#c8201f', fg: '#ffffff' },
  charcoal: { label: 'فحمي', bg: '#24272b', fg: '#ffffff' },
  green: { label: 'أخضر', bg: '#1f5a43', fg: '#ffffff' },
  kraft: { label: 'كرافت', bg: '#d9c3a0', fg: '#1c1f23' },
  white: { label: 'أبيض', bg: '#ffffff', fg: '#1c1f23' },
} as const;
type Skin = keyof typeof skins;

const inks = {
  white: { label: 'حبر أبيض', ink: '#ffffff', on: '#1c1f23' },
  charcoal: { label: 'حبر فحمي', ink: '#24272b', on: '#ffffff' },
  red: { label: 'حبر أحمر', ink: '#c8201f', on: '#ffffff' },
  cream: { label: 'حبر كريمي', ink: '#f3e6cf', on: '#24272b' },
} as const;
type Ink = keyof typeof inks;

const marks = { cup: 'كوب', star: 'نجمة', heart: 'قلب', leaf: 'ورقة' } as const;
type Mark = keyof typeof marks;

interface CardDesign {
  title: string;
  reward: string;
  stamps: number;
  skin: Skin;
  ink: Ink;
  mark: Mark;
}
interface Rules {
  mode: 'visit' | 'amount';
  minSpend: number;
  perAmount: number;
  dailyCap: number;
  welcome: number;
}
interface Visit {
  id: string;
  date: string;
  kind: 'stamp' | 'redeem' | 'welcome';
  count: number;
  amount: number;
}
interface Member {
  id: string;
  no: string;
  name: string;
  phone: string;
  joined: string;
  stamps: number;
  visits: Visit[];
}
interface Campaign {
  id: string;
  name: string;
  days: number[];
  factor: 2 | 3;
  start: string;
  end: string;
  on: boolean;
}

const defaultCard: CardDesign = { title: 'بطاقة قهوة ركوة', reward: 'قهوة اليوم أو V60 مجاناً', stamps: 8, skin: 'red', ink: 'white', mark: 'cup' };
const defaultRules: Rules = { mode: 'visit', minSpend: 15, perAmount: 30, dailyCap: 3, welcome: 1 };
const weekdays = ['الأحد', 'الاثنين', 'الثلاثاء', 'الأربعاء', 'الخميس', 'الجمعة', 'السبت'];

// name, phone, visit count, days since joining, days since last visit, member number
const people: [string, string, number, number, number, number][] = [
  ['نورة العتيبي', '0551204873', 34, 205, 1, 402],
  ['أبو سعود', '0503318842', 46, 212, 0, 403],
  ['محمد (سيارة كامري)', '0567710295', 9, 131, 3, 406],
  ['أم عبدالعزيز', '0542096137', 22, 188, 2, 409],
  ['Joel Mathew', '0538852610', 17, 96, 1, 417],
  ['عبدالرحمن بن عبدالمحسن آل الشيخ', '0596640318', 6, 77, 8, 418],
  ['هيفاء', '0556093724', 13, 160, 34, 421],
  ['تركي السبيعي', '0509187452', 1, 58, 58, 423],
  ['جواهر الغامدي', '0562471908', 27, 170, 4, 424],
  ['ماجد العنزي', '0547735061', 8, 143, 47, 427],
  ['شهد', '', 2, 19, 5, 431],
  ['بندر الرشيدي', '0591826403', 19, 121, 6, 432],
  ['أبو ريان', '0554418027', 1, 12, 12, 436],
  ['ليان', '0530927716', 1, 41, 41, 437],
  ['د. سامي', '0505562093', 4, 186, 92, 440],
  ['Maria Santos', '0583301954', 1, 3, 3, 444],
  ['ريم ق.', '0569043381', 5, 109, 66, 445],
  ['فيصل جارنا', '0557120468', 1, 85, 85, 448],
];
// invoice totals built from menu prices: 14, 18, 21.50, 33.75
const bills = [14, 18, 21.5, 33.75, 36, 39.5, 32, 55.25, 18, 21.5];

const seedMembers = (): Member[] => {
  const day = today();
  return people.map(([name, phone, n, joinedAgo, since, no], i) => {
    const visits: Visit[] = [];
    let balance = 0;
    const gap = n > 1 ? (joinedAgo - since) / (n - 1) : 0;
    for (let k = n - 1; k >= 0; k--) {
      const date = addDays(day, -(since + Math.round(k * gap) + (k && k < n - 1 ? (i + k) % 2 : 0)));
      const count = (i + k) % 7 === 0 ? 2 : 1;
      balance += count;
      visits.push({ id: `v${i}-${k}`, date, kind: 'stamp', count, amount: bills[(i * 7 + k * 3) % bills.length] });
      if (balance >= 8 && (k + i) % 2 === 0 && k > 0) {
        balance -= 8;
        visits.push({ id: `r${i}-${k}`, date, kind: 'redeem', count: 8, amount: 0 });
      }
    }
    return { id: `m${i + 1}`, no: `RK-0${no}`, name, phone, joined: visits[0].date, stamps: balance, visits: visits.reverse() };
  });
};

const seedCampaigns = (): Campaign[] => {
  const day = today();
  const wd = new Date(`${day}T00:00:00`).getDay();
  // most recent 23 September
  const year = Number(day.slice(0, 4)) - (day.slice(5) > '09-30' ? 0 : 1);
  return [
    { id: 'c1', name: 'دبل ختم منتصف الأسبوع', days: [wd], factor: 2, start: addDays(day, -14), end: addDays(day, 30), on: true },
    { id: 'c2', name: 'ويكند ×2', days: [5, 6], factor: 2, start: addDays(day, 7), end: addDays(day, 37), on: true },
    { id: 'c3', name: 'أسبوع اليوم الوطني', days: [0, 1, 2, 3, 4], factor: 3, start: `${year}-09-23`, end: `${year}-09-30`, on: true },
  ];
};

/* ───────── حسابات مشتقة ───────── */
const tiers = [
  { id: 'gold', name: 'ذهبي', min: 30 },
  { id: 'silver', name: 'فضي', min: 12 },
  { id: 'bronze', name: 'برونزي', min: 0 },
] as const;
type TierId = (typeof tiers)[number]['id'];
const lifetime = (m: Member) => m.visits.reduce((a, v) => (v.kind === 'redeem' ? a : a + v.count), 0);
const tierOf = (m: Member) => tiers.find((t) => lifetime(m) >= t.min) ?? tiers[2];
const lastVisit = (m: Member) => m.visits.find((v) => v.kind === 'stamp')?.date ?? m.joined;
const stampWord = (n: number) => arCount(n, 'ختم واحد', 'ختمين', 'أختام', 'ختم');
// local calendar date: the shared todayIso is UTC and lags after midnight in Riyadh
const today = () => {
  const d = new Date();
  return new Date(d.getTime() - d.getTimezoneOffset() * 60000).toISOString().slice(0, 10);
};
/** Arabic-Indic digits to Latin */
const latin = (v: string) => v.replace(/[٠-٩۰-۹]/g, (d) => String(d.charCodeAt(0) & 15)).replace(/٫/g, '.');
const nextNo = (list: Member[]) => `RK-${String(list.reduce((a, m) => Math.max(a, Number(m.no.slice(3))), 400) + 1).padStart(4, '0')}`;
const newMember = (list: Member[], name: string, phone: string, welcome: number): Member => ({
  id: uid(),
  no: nextNo(list),
  name,
  phone,
  joined: today(),
  stamps: welcome,
  visits: welcome ? [{ id: uid(), date: today(), kind: 'welcome', count: welcome, amount: 0 }] : [],
});
const spendOf = (m: Member) => m.visits.reduce((a, v) => a + v.amount, 0);

function waText(m: Member, card: CardDesign, shop: Shop) {
  const left = card.stamps - m.stamps;
  return left > 0 ? `هلا ${m.name}، باقي لك ${stampWord(left)} على ${card.reward}. ${shop.name}` : `هلا ${m.name}، مكافأتك جاهزة: ${card.reward}. ${shop.name}`;
}

function Nudge({ member, card, shop, show }: { member: Member; card: CardDesign; shop: Shop; show: Show }) {
  const text = waText(member, card, shop);
  if (!member.phone) return <span className={x.soft}>بدون جوال</span>;
  const copy = () => {
    navigator.clipboard?.writeText(text).then(
      () => show('انتسخت الرسالة'),
      () => show('تعذّر النسخ', 'err'),
    );
  };
  return (
    <span className={x.nudge}>
      <button type="button" className={x.btn} onClick={copy}>نسخ رسالة</button>
      <a className={x.btn} href={`https://wa.me/966${member.phone.slice(1)}?text=${encodeURIComponent(text)}`} target="_blank" rel="noreferrer">واتساب</a>
    </span>
  );
}

function exportCsv(list: Member[]) {
  const cell = (v: string | number) => `"${String(v).replace(/^([=+@-])/, "'$1").replace(/"/g, '""')}"`;
  const rows = [['رقم العضوية', 'الاسم', 'الجوال', 'الأختام', 'الفئة', 'آخر زيارة', 'إجمالي المشتريات'], ...list.map((m) => [m.no, m.name, m.phone, m.stamps, tierOf(m).name, lastVisit(m), spendOf(m).toFixed(2)])];
  const url = URL.createObjectURL(new Blob(['\uFEFF' + rows.map((r) => r.map(cell).join(',')).join('\r\n')], { type: 'text/csv;charset=utf-8' }));
  const a = document.createElement('a');
  a.href = url;
  a.download = 'members.csv';
  a.click();
  URL.revokeObjectURL(url);
}
const dayWord = (n: number) => arCount(n, 'يوم واحد', 'يومين', 'أيام', 'يوماً');
const sinceLabel = (iso: string) => {
  const d = daysBetween(iso, today());
  return d <= 0 ? 'اليوم' : d === 1 ? 'أمس' : `قبل ${dayWord(d)}`;
};

type CampaignState = 'live' | 'waiting' | 'soon' | 'ended' | 'off';
const stateLabel: Record<CampaignState, string> = { live: 'تعمل اليوم', waiting: 'جارية، ليس اليوم', soon: 'لم تبدأ بعد', ended: 'انتهت', off: 'متوقفة' };
function campaignState(c: Campaign): CampaignState {
  const t = today();
  if (t > c.end) return 'ended';
  if (!c.on) return 'off';
  if (t < c.start) return 'soon';
  return c.days.includes(new Date(`${t}T00:00:00`).getDay()) ? 'live' : 'waiting';
}
const factorToday = (list: Campaign[]) => list.reduce((a, c) => (campaignState(c) === 'live' ? Math.max(a, c.factor) : a), 1);

function earned(amount: number, rules: Rules, factor: number, m: Member) {
  if (!(amount >= rules.minSpend)) return { n: 0, why: `الحد الأدنى للفاتورة ${sar(rules.minSpend)}` };
  const base = rules.mode === 'visit' ? 1 : Math.floor(amount / rules.perAmount);
  if (base < 1) return { n: 0, why: `ختم لكل ${sar(rules.perAmount)}` };
  const used = m.visits.reduce((a, v) => (v.kind === 'stamp' && v.date === today() ? a + v.count : a), 0);
  const n = Math.max(0, Math.min(base * factor, rules.dailyCap - used));
  if (!n) return { n, why: 'بلغ العضو الحد اليومي للأختام' };
  const why = n < base * factor ? 'قُصّر العدد على الحد اليومي' : factor > 1 ? `مضاعفة اليوم ×${factor}` : '';
  return { n, why };
}

/* ───────── البطاقة ───────── */
function MarkGlyph({ mark }: { mark: Mark }) {
  if (mark !== 'cup') return <Icon name={mark} size={20} />;
  return (
    <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M5 9h11v6a5 5 0 0 1-5 5h-1a5 5 0 0 1-5-5zM16 11h1.5a2.5 2.5 0 0 1 0 5H16M8 3v2.5M12 3v2.5" />
    </svg>
  );
}

/** Visit date behind each filled slot, oldest first, like a cashier dating a paper card */
const stampDates = (m: Member, size: number) =>
  m.visits
    .flatMap((v) => (v.kind === 'redeem' ? [] : Array<string>(v.count).fill(v.date)))
    .slice(0, m.stamps)
    .reverse()
    .slice(0, size);
const dayMonth = (iso: string) => `${Number(iso.slice(8, 10))}/${Number(iso.slice(5, 7))}`;

function StampCard({ card, shop, filled, holder, no, dates, onPick }: { card: CardDesign; shop: string; filled: number; holder: string; no?: string; dates?: string[]; onPick?: (n: number) => void }) {
  const skin = skins[card.skin];
  const ink = inks[card.ink];
  const style = { '--card-bg': skin.bg, '--card-fg': skin.fg, '--ink': ink.ink, '--ink-on': ink.on } as CSSProperties;
  const shown = Math.min(filled, card.stamps);
  const left = card.stamps - shown;
  const cols = card.stamps <= 6 ? 3 : card.stamps <= 8 ? 4 : card.stamps <= 10 ? 5 : 4;
  return (
    <div className={x.card} style={style}>
      <div className={x.cardTop}>
        <div>
          <small>{shop}</small>
          <strong>{card.title || 'عنوان البطاقة'}</strong>
        </div>
        <span className={x.count} dir="ltr">{shown}/{card.stamps}</span>
      </div>
      <div className={x.slots} style={{ gridTemplateColumns: `repeat(${cols}, 1fr)` }}>
        {Array.from({ length: card.stamps }, (_, i) => {
          const on = i < shown;
          const last = i === card.stamps - 1;
          const cls = `${x.slot} ${on ? x.slotOn : ''} ${last ? x.slotGift : ''}`;
          const date = dates?.[i];
          const body = on ? (
            <>
              {!(date && cols === 5) && <MarkGlyph mark={card.mark} />}
              {date && <small dir="ltr">{dayMonth(date)}</small>}
            </>
          ) : last ? <Icon name="gift" size={18} /> : <b>{i + 1}</b>;
          return onPick ? (
            <button type="button" key={i} className={cls} aria-pressed={on} aria-label={`معاينة ${stampWord(i + 1)}`} onClick={() => onPick(shown === i + 1 ? i : i + 1)}>{body}</button>
          ) : (
            <span key={i} className={cls}>{body}</span>
          );
        })}
      </div>
      <div className={x.tear} />
      <p className={x.reward}>
        {left ? `باقي ${stampWord(left)} على: ` : 'مكافأتك جاهزة: '}
        <strong>{card.reward || 'اكتب المكافأة'}</strong>
      </p>
      <div className={x.cardFoot}>
        <span>{holder}</span>
        <b className={x.memberNo} dir="ltr">{no}</b>
      </div>
    </div>
  );
}

function TierBadge({ member }: { member: Member }) {
  return <span className={x.tier}>{tierOf(member).name}</span>;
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

function NotFound({ go, href }: { go: Go; href: Href }) {
  return (
    <div className={x.panel}>
      <h1>لم نعثر على هذا العضو</h1>
      <Blank title="ربما حُذف أو أن الرابط غير صحيح" action={<Link className={x.primary} to={href('members')} go={() => go('members')}>العودة إلى الأعضاء</Link>} />
    </div>
  );
}

/* ───────── مصمم البطاقة ───────── */
function Designer({ card, shop, holder, rules, saveCard, saveRules, show }: { card: CardDesign; shop: string; holder: string; rules: Rules; saveCard: (c: CardDesign) => void; saveRules: (r: Rules) => void; show: Show }) {
  const [draft, setDraft] = useState(card);
  const [preview, setPreview] = useState(3);
  const [r, setR] = useState({ mode: rules.mode, minSpend: String(rules.minSpend), perAmount: String(rules.perAmount), dailyCap: String(rules.dailyCap), welcome: String(rules.welcome) });
  const [pending, run] = usePending();
  const patch = (p: Partial<CardDesign>) => setDraft((d) => ({ ...d, ...p }));
  const titleErr = draft.title.trim().length < 3 ? 'اكتب عنواناً من ثلاثة أحرف على الأقل' : '';
  const rewardErr = draft.reward.trim().length < 3 ? 'صف المكافأة حتى يعرفها العميل' : '';
  const dirty = JSON.stringify(draft) !== JSON.stringify(card);

  const nums = { minSpend: Number(latin(r.minSpend)), perAmount: Number(latin(r.perAmount)), dailyCap: Number(latin(r.dailyCap)), welcome: Number(latin(r.welcome)) };
  const errs = {
    minSpend: r.minSpend !== '' && nums.minSpend >= 0 ? '' : 'أدخل مبلغاً صفرياً أو أكبر',
    perAmount: r.mode === 'visit' || nums.perAmount >= 1 ? '' : 'المبلغ لكل ختم ريال على الأقل',
    dailyCap: Number.isInteger(nums.dailyCap) && nums.dailyCap >= 1 && nums.dailyCap <= 10 ? '' : 'بين 1 و10',
    welcome: r.welcome !== '' && Number.isInteger(nums.welcome) && nums.welcome >= 0 && nums.welcome <= 3 ? '' : 'بين 0 و3',
  };
  const rulesBad = Object.values(errs).some(Boolean);

  const publish = (e: FormEvent) => {
    e.preventDefault();
    if (titleErr || rewardErr) return;
    run(() => {
      saveCard(draft);
      show('نُشرت البطاقة وتظهر الآن عند الكاشير');
    });
  };
  const storeRules = (e: FormEvent) => {
    e.preventDefault();
    if (rulesBad) return;
    saveRules({ mode: r.mode, ...nums, perAmount: nums.perAmount >= 1 ? nums.perAmount : rules.perAmount });
    show('حُفظت قواعد الكسب');
  };
  const field = (key: keyof typeof errs, label: string) => (
    <label className={x.field}>
      <span>{label}</span>
      <input className={x.input} inputMode="numeric" value={r[key]} aria-invalid={!!errs[key]} onChange={(e) => setR({ ...r, [key]: e.target.value })} />
      {errs[key] && <em className={x.err}>{errs[key]}</em>}
    </label>
  );

  return (
    <div className={x.studio}>
      <div className={x.controls}>
        <form className={x.section} onSubmit={publish} noValidate>
          <h1>البطاقة</h1>
          <label className={x.field}>
            <span>عنوان البطاقة</span>
            <input className={x.input} value={draft.title} maxLength={32} aria-invalid={!!titleErr} onChange={(e) => patch({ title: e.target.value })} />
            {titleErr && <em className={x.err}>{titleErr}</em>}
          </label>
          <label className={x.field}>
            <span>المكافأة عند اكتمال البطاقة</span>
            <input className={x.input} value={draft.reward} maxLength={40} aria-invalid={!!rewardErr} onChange={(e) => patch({ reward: e.target.value })} />
            {rewardErr && <em className={x.err}>{rewardErr}</em>}
          </label>
          <div className={x.stepper}>
            <span>عدد الأختام</span>
            <button type="button" aria-label="إنقاص عدد الأختام" disabled={draft.stamps <= 4} onClick={() => patch({ stamps: draft.stamps - 1 })}><Icon name="minus" /></button>
            <output className={x.num}>{draft.stamps}</output>
            <button type="button" aria-label="زيادة عدد الأختام" disabled={draft.stamps >= 12} onClick={() => patch({ stamps: draft.stamps + 1 })}><Icon name="plus" /></button>
          </div>
          <fieldset className={x.choices}>
            <legend>لون البطاقة</legend>
            {(Object.keys(skins) as Skin[]).map((k) => (
              <button type="button" key={k} aria-pressed={draft.skin === k} onClick={() => patch({ skin: k })}>
                <i style={{ background: skins[k].bg }} />
                {skins[k].label}
              </button>
            ))}
          </fieldset>
          <fieldset className={x.choices}>
            <legend>لون الختم</legend>
            {(Object.keys(inks) as Ink[]).map((k) => (
              <button type="button" key={k} aria-pressed={draft.ink === k} onClick={() => patch({ ink: k })}>
                <i style={{ background: inks[k].ink }} />
                {inks[k].label}
              </button>
            ))}
          </fieldset>
          <fieldset className={x.choices}>
            <legend>شكل الختم</legend>
            {(Object.keys(marks) as Mark[]).map((k) => (
              <button type="button" key={k} aria-pressed={draft.mark === k} onClick={() => patch({ mark: k })}>
                <MarkGlyph mark={k} />
                {marks[k]}
              </button>
            ))}
          </fieldset>
          <div className={x.actions}>
            <button className={x.primary} disabled={!dirty || pending || !!titleErr || !!rewardErr}>
              {pending ? 'جارٍ النشر…' : dirty ? 'انشر' : 'البطاقة منشورة'}
            </button>
            {dirty && (
              <button type="button" className={x.btn} disabled={pending} onClick={() => setDraft(card)}>التراجع عن التعديلات</button>
            )}
          </div>
        </form>

        <form className={x.section} onSubmit={storeRules} noValidate>
          <h2>قواعد الكسب</h2>
          <div className={x.modes} role="group" aria-label="طريقة كسب الأختام">
            <button type="button" aria-pressed={r.mode === 'visit'} onClick={() => setR({ ...r, mode: 'visit' })}>ختم لكل زيارة</button>
            <button type="button" aria-pressed={r.mode === 'amount'} onClick={() => setR({ ...r, mode: 'amount' })}>ختم حسب قيمة الفاتورة</button>
          </div>
          <div className={x.pair}>
            {field('minSpend', 'الحد الأدنى للفاتورة (ر.س)')}
            {r.mode === 'amount' && field('perAmount', 'ختم لكل مبلغ (ر.س)')}
            {field('dailyCap', 'أقصى أختام في اليوم')}
            {field('welcome', 'أختام ترحيبية للعضو الجديد')}
          </div>
          <button className={x.primary} disabled={rulesBad}>احفظ</button>
        </form>
      </div>

      <div className={x.preview}>
        <div className={x.counter}>
          <StampCard card={draft} shop={shop} filled={preview} holder={holder} onPick={setPreview} />
        </div>
        <label className={x.try}>
          <span>جرّب تعبئة البطاقة</span>
          <input type="range" min={0} max={draft.stamps} value={Math.min(preview, draft.stamps)} onChange={(e) => setPreview(Number(e.target.value))} />
        </label>
        <p className={x.hint}>{dirty ? 'معاينة، التعديلات غير منشورة' : 'البطاقة كما يراها العميل'}</p>
      </div>
    </div>
  );
}

/* ───────── الكاشير ───────── */
function Till({ member, card, shop, rules, factor, update, show, undo, setUndo }: { shop: Shop; undo?: Member; setUndo: (id: string, prev?: Member) => void; member: Member; card: CardDesign; rules: Rules; factor: number; update: (m: Member) => void; show: Show }) {
  const [amount, setAmount] = useState('24');
  const [stamped, setStamped] = useState(false);
  const [confirm, setConfirm] = useState(false);
  const value = Number(latin(amount));
  const invalid = amount.trim() === '' || !(value > 0) || value > 5000;
  const gain = invalid ? { n: 0, why: '' } : earned(value, rules, factor, member);
  const ready = Math.floor(member.stamps / card.stamps);

  const add = (e: FormEvent) => {
    e.preventDefault();
    if (invalid || !gain.n) return;
    setUndo(member.id, member);
    update({ ...member, stamps: member.stamps + gain.n, visits: [{ id: uid(), date: today(), kind: 'stamp', count: gain.n, amount: value }, ...member.visits] });
    setStamped(true);
    show(`انختم ${stampWord(gain.n)} لـ ${member.name}`);
  };
  const redeem = () => {
    setConfirm(false);
    setUndo(member.id, member);
    update({ ...member, stamps: member.stamps - card.stamps, visits: [{ id: uid(), date: today(), kind: 'redeem', count: card.stamps, amount: 0 }, ...member.visits] });
    show('انصرفت المكافأة');
  };

  return (
    <div className={x.till}>
      <div className={x.desk}>
        <div className={x.who}>
          <div>
            <h2>{member.name}</h2>
            <span><bdi>{member.phone || 'بدون جوال'}</bdi> · <bdi>{member.no}</bdi></span>
          </div>
          <TierBadge member={member} />
        </div>
        {ready > 0 && (
          <div className={x.ready}>
            <div>
              <strong>{card.reward}</strong>
              <span>{arCount(ready, 'مكافأة واحدة', 'مكافأتان', 'مكافآت', 'مكافأة')} بانتظار الصرف</span>
            </div>
            <button type="button" className={x.btn} onClick={() => setConfirm(true)}>اصرف</button>
          </div>
        )}
        <form onSubmit={add} noValidate>
          <label className={x.field}>
            <span>قيمة الفاتورة شاملة الضريبة (ر.س)</span>
            <input className={`${x.input} ${x.amount}`} inputMode="decimal" value={amount} aria-invalid={invalid} onChange={(e) => setAmount(e.target.value)} />
            {invalid ? <em className={x.err}>أدخل مبلغاً بين 1 و5000</em> : <em className={x.soft}>منها ضريبة القيمة المضافة {sar((value * 15) / 115, 2)}</em>}
          </label>
          <div className={x.quick}>
            {[18, 32, 57, 96].map((n) => (
              <button type="button" key={n} onClick={() => setAmount(String(n))}>{sar(n)}</button>
            ))}
          </div>
          {gain.why && <p className={x.why}>{gain.why}</p>}
          <button className={x.primary} disabled={invalid || !gain.n}><Icon name="check" /> {gain.n ? `اختم ${stampWord(gain.n)}` : 'لا أختام لهذه الفاتورة'}</button>
        </form>
        {undo && (
          <button type="button" className={x.btn} onClick={() => { update({ ...member, stamps: undo.stamps, visits: undo.visits }); setUndo(member.id); setStamped(false); show('انلغت آخر عملية'); }}><Icon name="refresh" /> إلغاء آخر عملية</button>
        )}
        {stamped && <Nudge member={member} card={card} shop={shop} show={show} />}
      </div>
      <div className={x.tillCard}>
        <StampCard card={card} shop={shop.name} filled={member.stamps} holder={member.name} no={member.no} dates={stampDates(member, card.stamps)} />
        {member.stamps > card.stamps && <p className={x.hint}>يُرحّل {stampWord(member.stamps - card.stamps)} إلى البطاقة التالية</p>}
      </div>
      {confirm && (
        <Dialog title="صرف المكافأة" onClose={() => setConfirm(false)}>
          <p>
            سيُخصم {stampWord(card.stamps)} من بطاقة {member.name} مقابل: {card.reward}.
          </p>
          <div className={x.actions}>
            <button type="button" className={x.primary} onClick={redeem}>اصرف</button>
            <button type="button" className={x.btn} onClick={() => setConfirm(false)}>رجوع</button>
          </div>
        </Dialog>
      )}
    </div>
  );
}

function Cashier({ members, current, factor, go, undoMap, ...rest }: { members: Member[]; current?: Member; factor: number; go: Go; card: CardDesign; shop: Shop; rules: Rules; update: (m: Member) => void; show: Show; undoMap: Record<string, Member | undefined>; setUndo: (id: string, prev?: Member) => void }) {
  const [q, setQ] = useState('');
  const find = (e: FormEvent) => {
    e.preventDefault();
    const v = latin(q).replace(/\s/g, '').toUpperCase();
    if (!v) return;
    const hit = members.find((m) => m.phone === v || m.no === v || m.no === `RK-${v.padStart(4, '0')}`);
    if (!hit) return rest.show('ما لقينا عضو بهذا الرقم', 'err');
    setQ('');
    go('cashier', hit.id);
  };
  return (
    <>
      <div className={x.head}>
        <h1>عند الكاشير</h1>
        {factor > 1 && (
          <p className={x.flag}>
            <Icon name="zap" /> الأختام مضاعفة <bdi dir="ltr">×{factor}</bdi> اليوم
          </p>
        )}
      </div>
      <div className={x.scanRow}>
        <form className={x.scanner} onSubmit={find}>
          <label className={x.field}>
            <span>جوال العميل أو رقم العضوية</span>
            <input className={x.input} dir="ltr" value={q} onChange={(e) => setQ(e.target.value)} />
          </label>
          <button className={x.primary}>ابحث</button>
        </form>
        <label className={x.field}>
          <span>أو اختر من القائمة</span>
          <select className={x.input} value={current?.id ?? ''} onChange={(e) => go('cashier', e.target.value || undefined)}>
            <option value="">بدون عضو</option>
            {members.map((m) => (
              <option key={m.id} value={m.id}>{m.name} ({m.phone || 'بدون جوال'})</option>
            ))}
          </select>
        </label>
      </div>
      {current ? (
        <Till key={current.id} member={current} factor={factor} undo={undoMap[current.id]} {...rest} />
      ) : (
        <>
          {members.length ? (
            <section>
              <h2>آخر الزبائن</h2>
              <ul className={x.recent}>
                {[...members]
                  .sort((a, b) => lastVisit(b).localeCompare(lastVisit(a)))
                  .slice(0, 8)
                  .map((m) => (
                    <li key={m.id}>
                      <button type="button" onClick={() => go('cashier', m.id)}>
                        <strong>{m.name}</strong>
                        <span>{sinceLabel(lastVisit(m))}</span>
                        <b className={x.num}>{m.stamps}/{rest.card.stamps}</b>
                      </button>
                    </li>
                  ))}
              </ul>
            </section>
          ) : (
            <Blank title="ما فيه أعضاء. سجّل أول عميل" action={<button type="button" className={x.btn} onClick={() => go('members')}>سجّل</button>} />
          )}
        </>
      )}
    </>
  );
}

/* ───────── الأعضاء ───────── */
function Members({ members, card, rules, add, go, href, show, removed, restore }: { removed?: Member; restore: () => void; members: Member[]; card: CardDesign; rules: Rules; add: (m: Member[]) => void; go: Go; href: Href; show: Show }) {
  const [q, setQ] = useState('');
  const [tier, setTier] = useState<TierId | 'all'>('all');
  const [open, setOpen] = useState(false);
  const [name, setName] = useState('');
  const [phone, setPhone] = useState('');
  const [tried, setTried] = useState(false);
  const [importing, setImporting] = useState(false);
  const [lines, setLines] = useState('');
  const [report, setReport] = useState<string[]>([]);
  const [pending, run] = usePending();
  const list = members.filter((m) => (tier === 'all' || tierOf(m).id === tier) && `${m.name} ${m.phone} ${m.no}`.toLowerCase().includes(latin(q).trim().toLowerCase())).sort((a, b) => lifetime(b) - lifetime(a));
  const nameErr = name.trim().length < 3 ? 'اكتب اسم العميل' : '';
  const phoneErr = !phone ? '' : !/^05\d{8}$/.test(latin(phone)) ? 'رقم من 10 خانات يبدأ بـ 05' : members.some((m) => m.phone === latin(phone)) ? 'الرقم مسجل لعضو آخر' : '';
  const submit = (e: FormEvent) => {
    e.preventDefault();
    setTried(true);
    if (nameErr || phoneErr) return;
    run(() => {
      const next = newMember(members, name.trim(), latin(phone), rules.welcome);
      add([next]);
      setOpen(false);
      setName('');
      setPhone('');
      setTried(false);
      show(`تم التسجيل · ${next.no}`);
    });
  };
  const importLines = (e: FormEvent) => {
    e.preventDefault();
    const added: Member[] = [];
    const problems: string[] = [];
    const rejected: string[] = [];
    const reject = (line: string, why: string) => {
      rejected.push(line.trim());
      problems.push(`${line.trim()}: ${why}`);
    };
    lines.split('\n').forEach((line) => {
      if (!line.trim()) return;
      const [rawName = '', rawPhone = ''] = line.split(/[,،\t]/);
      const n = rawName.trim();
      const p = latin(rawPhone).replace(/\s/g, '');
      const all = [...added, ...members];
      if (!n || !/^05\d{8}$/.test(p)) reject(line, 'اسم أو جوال غير صحيح');
      else if (all.some((m) => m.phone === p)) reject(line, 'الجوال مكرر');
      else added.unshift(newMember(all, n, p, rules.welcome));
    });
    add(added);
    setReport(problems);
    if (!problems.length) setImporting(false);
    setLines(rejected.join('\n'));
    if (added.length) show(`انضاف ${arCount(added.length, 'عضو واحد', 'عضوين', 'أعضاء', 'عضو')}`);
    else show('ما انضاف أحد', 'err');
  };
  return (
    <>
      <div className={x.head}>
        <h1>الأعضاء</h1>
        <div className={x.actions}>
          <button type="button" className={x.btn} onClick={() => { setReport([]); setImporting(true); }}>استيراد</button>
          <button type="button" className={x.btn} disabled={!members.length} onClick={() => exportCsv(members)}>تصدير CSV</button>
          <button type="button" className={x.primary} onClick={() => setOpen(true)}><Icon name="plus" /> عضو جديد</button>
        </div>
      </div>
      {removed && (
        <div className={x.undo} role="status">
          <span>انحذف {removed.name}</span>
          <button type="button" className={x.btn} onClick={restore}>تراجع</button>
        </div>
      )}
      <div className={x.filters}>
        <label className={x.field}>
          <span>ابحث بالاسم أو الجوال</span>
          <input className={x.input} type="search" value={q} onChange={(e) => setQ(e.target.value)} />
        </label>
        <div className={x.modes} role="group" aria-label="تصفية حسب الفئة">
          {(['all', 'gold', 'silver', 'bronze'] as const).map((id) => (
            <button type="button" key={id} aria-pressed={tier === id} onClick={() => setTier(id)}>
              {id === 'all' ? 'الكل' : tiers.find((t) => t.id === id)?.name}
              <span className={x.num}> {id === 'all' ? members.length : members.filter((m) => tierOf(m).id === id).length}</span>
            </button>
          ))}
        </div>
      </div>
      <p className={x.hint}>الفئة الفضية من 12 ختماً إجمالياً، والذهبية من 30.</p>
      {list.length ? (
        <ul className={x.roster}>
          {list.map((m) => (
            <li key={m.id}>
              <Link to={href('member', m.id)} go={() => go('member', m.id)}>
                <span className={x.rosterName}>
                  <strong>{m.name}</strong>
                  <small><bdi>{m.no}</bdi> · آخر زيارة {sinceLabel(lastVisit(m))}{!m.phone && ' · بدون جوال'}</small>
                </span>
                <TierBadge member={m} />
                <b className={x.num} aria-label={`${m.stamps} من ${card.stamps} أختام`}>{m.stamps}/{card.stamps}</b>
                <span className={x.state}>{m.stamps >= card.stamps ? 'مكافأة جاهزة' : `باقي ${stampWord(card.stamps - m.stamps)}`}</span>
              </Link>
            </li>
          ))}
        </ul>
      ) : (
        !members.length ? <Blank title="ما فيه أعضاء. سجّل أول عميل" action={<button type="button" className={x.btn} onClick={() => setOpen(true)}>سجّل</button>} /> :
        <Blank
          title="لا يوجد عضو يطابق البحث"
          action={
            <button type="button" className={x.btn} onClick={() => { setQ(''); setTier('all'); }}>
              مسح البحث والتصفية
            </button>
          }
        />
      )}
      {importing && (
        <Dialog title="استيراد أعضاء" onClose={() => setImporting(false)}>
          <form onSubmit={importLines} noValidate className={x.form}>
            <label className={x.field}>
              <span>كل سطر: الاسم، الجوال</span>
              <textarea className={x.input} rows={6} value={lines} onChange={(e) => setLines(e.target.value)} />
            </label>
            {report.length > 0 && <ul className={x.report} role="alert">{report.map((p, i) => <li key={i}>{p}</li>)}</ul>}
            <button className={x.primary} disabled={!lines.trim()}>استورد</button>
          </form>
        </Dialog>
      )}
      {open && (
        <Dialog title="عضو جديد" onClose={() => setOpen(false)}>
          <form onSubmit={submit} noValidate className={x.form}>
            <label className={x.field}>
              <span>الاسم</span>
              <input className={x.input} value={name} aria-invalid={tried && !!nameErr} onChange={(e) => setName(e.target.value)} />
              {tried && nameErr && <em className={x.err}>{nameErr}</em>}
            </label>
            <label className={x.field}>
              <span>رقم الجوال</span>
              <input className={x.input} inputMode="tel" dir="ltr" placeholder="05XXXXXXXX" value={phone} aria-invalid={tried && !!phoneErr} onChange={(e) => setPhone(e.target.value)} />
              {tried && phoneErr && <em className={x.err}>{phoneErr}</em>}
            </label>
            <button className={x.primary} disabled={pending}>{pending ? 'جارٍ التسجيل…' : 'سجّل'}</button>
          </form>
        </Dialog>
      )}
    </>
  );
}

function Profile({ member, members, card, shop, go, href, remove, update, show }: { members: Member[]; shop: Shop; update: (m: Member) => void; show: Show; member: Member; card: CardDesign; go: Go; href: Href; remove: () => void }) {
  const [confirm, setConfirm] = useState(false);
  const [edit, setEdit] = useState<{ name: string; phone: string } | null>(null);
  const editPhone = latin(edit?.phone ?? '');
  const editErr = !edit ? '' : edit.name.trim().length < 3 ? 'اكتب اسم العميل' : editPhone && !/^05\d{8}$/.test(editPhone) ? 'رقم من 10 خانات يبدأ بـ 05' : editPhone && members.some((m) => m.id !== member.id && m.phone === editPhone) ? 'الرقم مسجل لعضو آخر' : '';
  const save = (e: FormEvent) => {
    e.preventDefault();
    if (!edit || editErr) return;
    update({ ...member, name: edit.name.trim(), phone: editPhone });
    setEdit(null);
    show('انحفظ التعديل');
  };
  const spent = spendOf(member);
  const redeemed = member.visits.filter((v) => v.kind === 'redeem').length;
  const next = tiers.filter((t) => t.min > lifetime(member)).at(-1);
  return (
    <>
      <Link className={x.back} to={href('members')} go={() => go('members')}>
        <Icon name="arrowR" /> كل الأعضاء
      </Link>
      <div className={x.head}>
        <h1>{member.name}</h1>
        <TierBadge member={member} />
      </div>
      <div className={x.till}>
        <div className={x.desk}>
          <div className={x.actions}>
            <bdi>{member.phone || 'بدون جوال'}</bdi>
            <button type="button" className={x.btn} onClick={() => setEdit({ name: member.name, phone: member.phone })}>تعديل</button>
            <Nudge member={member} card={card} shop={shop} show={show} />
          </div>
          <h2>سجل العمليات</h2>
          {member.visits.length ? (
            <ol className={x.log}>
              {member.visits.slice(0, 10).map((v) => (
                <li key={v.id} className={v.kind === 'redeem' ? x.logRedeem : ''}>
                  <span>{v.kind === 'redeem' ? 'صرف مكافأة' : v.kind === 'welcome' ? `ترحيب: ${stampWord(v.count)}` : `${stampWord(v.count)} على فاتورة ${sar(v.amount, 2)}`}</span>
                  <time dateTime={v.date}>{gDate(v.date)}</time>
                </li>
              ))}
            </ol>
          ) : (
            <Blank title="لا عمليات بعد" />
          )}
          <p className={x.facts}>
            عضو منذ {gDate(member.joined, { day: 'numeric', month: 'short', year: 'numeric' })}. مشترياته {sar(spent, 2)}، والمكافآت المصروفة <span className={x.num}>{redeemed}</span>.{' '}
            {next ? `يصل إلى الفئة ${next.id === 'gold' ? 'الذهبية' : 'الفضية'} بعد ${stampWord(next.min - lifetime(member))}.` : 'هو في أعلى فئة.'}
          </p>
          <button type="button" className={x.danger} onClick={() => setConfirm(true)}><Icon name="trash" /> حذف العضو</button>
        </div>
        <div className={x.tillCard}>
          <StampCard card={card} shop={shop.name} filled={member.stamps} holder={member.name} no={member.no} dates={stampDates(member, card.stamps)} />
          <Link className={x.primary} to={href('cashier', member.id)} go={() => go('cashier', member.id)}>فتح عند الكاشير</Link>
        </div>
      </div>
      {edit && (
        <Dialog title="تعديل العضو" onClose={() => setEdit(null)}>
          <form onSubmit={save} noValidate className={x.form}>
            <label className={x.field}>
              <span>الاسم</span>
              <input className={x.input} value={edit.name} onChange={(e) => setEdit({ ...edit, name: e.target.value })} />
            </label>
            <label className={x.field}>
              <span>رقم الجوال</span>
              <input className={x.input} inputMode="tel" dir="ltr" value={edit.phone} onChange={(e) => setEdit({ ...edit, phone: e.target.value })} />
            </label>
            {editErr && <em className={x.err}>{editErr}</em>}
            <button className={x.primary} disabled={!!editErr}>احفظ</button>
          </form>
        </Dialog>
      )}
      {confirm && (
        <Dialog title="حذف العضو" onClose={() => setConfirm(false)}>
          <p>ينحذف {member.name} مع أختامه وسجله.</p>
          <div className={x.actions}>
            <button type="button" className={x.danger} onClick={remove}>احذف</button>
            <button type="button" className={x.btn} onClick={() => setConfirm(false)}>رجوع</button>
          </div>
        </Dialog>
      )}
    </>
  );
}

/* ───────── الحملات ───────── */
function Campaigns({ list, setList, show }: { list: Campaign[]; setList: (l: Campaign[]) => void; show: Show }) {
  const [name, setName] = useState('');
  const [days, setDays] = useState<number[]>([]);
  const [factor, setFactor] = useState<2 | 3>(2);
  const [start, setStart] = useState(today);
  const [end, setEnd] = useState(() => addDays(today(), 14));
  const [tried, setTried] = useState(false);
  const [removed, setRemoved] = useState<Campaign | null>(null);
  const [pending, run] = usePending();
  const errs = {
    name: name.trim().length < 3 ? 'سمِّ الحملة' : '',
    days: days.length ? '' : 'اختر يوماً واحداً على الأقل',
    end: !start || !end || end < start ? 'تاريخ النهاية قبل البداية' : end < today() ? 'انتهت هذه الفترة' : '',
  };
  const submit = (e: FormEvent) => {
    e.preventDefault();
    setTried(true);
    if (errs.name || errs.days || errs.end) return;
    run(() => {
      setList([{ id: uid(), name: name.trim(), days, factor, start, end, on: true }, ...list]);
      setName('');
      setDays([]);
      setTried(false);
      show('بدأت الحملة');
    });
  };
  return (
    <>
      <div className={x.head}>
        <h1>الحملات</h1>
      </div>
      <div className={x.split}>
        <div>
          {removed && (
            <div className={x.undo} role="status">
              <span>حُذفت حملة {removed.name}</span>
              <button type="button" className={x.btn} onClick={() => { setList([removed, ...list]); setRemoved(null); }}>
                تراجع
              </button>
            </div>
          )}
          {list.length ? (
            <ul className={x.campaigns}>
              {list.map((c) => {
                const st = campaignState(c);
                return (
                  <li key={c.id} className={st === 'live' ? x.live : ''}>
                    <b className={x.factor} dir="ltr">×{c.factor}</b>
                    <div>
                      <h2>{c.name}</h2>
                      <p>
                        من {gDate(c.start)} إلى {gDate(c.end)}
                      </p>
                      <div className={x.week}>
                        {weekdays.map((d, i) => (
                          <span key={d} className={c.days.includes(i) ? x.dayOn : ''} aria-hidden={!c.days.includes(i)}>{d}</span>
                        ))}
                      </div>
                      <span className={x.state}>{stateLabel[st]}</span>
                    </div>
                    <div className={x.actions}>
                      {st !== 'ended' && <button type="button" className={x.btn} aria-pressed={c.on} onClick={() => setList(list.map((o) => (o.id === c.id ? { ...o, on: !o.on } : o)))}>
                        <Icon name={c.on ? 'pause' : 'play'} />
                        {c.on ? 'إيقاف' : 'تشغيل'}
                      </button>}
                      <button type="button" className={x.btn} aria-label={`حذف ${c.name}`} onClick={() => { setRemoved(c); setList(list.filter((o) => o.id !== c.id)); }}>
                        <Icon name="trash" />
                      </button>
                    </div>
                  </li>
                );
              })}
            </ul>
          ) : (
            <Blank title="لا حملات بعد" />
          )}
        </div>
        <form className={x.section} onSubmit={submit} noValidate>
          <h2>حملة جديدة</h2>
          <label className={x.field}>
            <span>اسم الحملة</span>
            <input className={x.input} value={name} maxLength={30} onChange={(e) => setName(e.target.value)} />
            {tried && errs.name && <em className={x.err}>{errs.name}</em>}
          </label>
          <fieldset className={x.choices}>
            <legend>أيام التفعيل</legend>
            {weekdays.map((d, i) => (
              <button type="button" key={d} aria-pressed={days.includes(i)} onClick={() => setDays(days.includes(i) ? days.filter((v) => v !== i) : [...days, i])}>
                {days.includes(i) && <Icon name="check" size={14} />}
                {d}
              </button>
            ))}
          </fieldset>
          {tried && errs.days && <em className={x.err}>{errs.days}</em>}
          <div className={x.modes} role="group" aria-label="مقدار المضاعفة">
            {([2, 3] as const).map((f) => (
              <button type="button" key={f} aria-pressed={factor === f} onClick={() => setFactor(f)}>{f === 2 ? 'ضعف الأختام' : 'ثلاثة أضعاف'}</button>
            ))}
          </div>
          <div className={x.pair}>
            <label className={x.field}>
              <span>تبدأ</span>
              <input className={x.input} type="date" lang="en-GB" value={start} onChange={(e) => setStart(e.target.value)} />
            </label>
            <label className={x.field}>
              <span>تنتهي</span>
              <input className={x.input} type="date" lang="en-GB" value={end} onChange={(e) => setEnd(e.target.value)} />
            </label>
          </div>
          {errs.end && <em className={x.err}>{errs.end}</em>}
          <button className={x.primary} disabled={pending}>{pending ? 'جارٍ الحفظ…' : 'أضف الحملة'}</button>
        </form>
      </div>
    </>
  );
}

/* ───────── الاحتفاظ ───────── */
function Stats({ members, card, shop, go, href, show }: { members: Member[]; card: CardDesign; shop: Shop; go: Go; href: Href; show: Show }) {
  const day = today();
  const recent = members.map((m) => m.visits.filter((v) => v.kind === 'stamp' && daysBetween(v.date, day) < 60).length);
  const visited = recent.filter((n) => n > 0).length;
  const returning = recent.filter((n) => n > 1).length;
  const rate = visited ? Math.round((returning / visited) * 100) : 0;
  const active = members.filter((m) => daysBetween(lastVisit(m), day) <= 30).length;
  const redeemed = members.reduce((a, m) => a + m.visits.filter((v) => v.kind === 'redeem' && daysBetween(v.date, day) < 60).length, 0);
  const weeks = Array.from({ length: 8 }, (_, i) => {
    const back = 7 - i;
    const n = members.reduce((a, m) => a + m.visits.reduce((b, v) => (v.kind !== 'redeem' && Math.floor(daysBetween(v.date, day) / 7) === back ? b + v.count : b), 0), 0);
    return { n, label: dayMonth(addDays(day, -(back * 7 + 6))) };
  });
  const top = Math.max(1, ...weeks.map((w) => w.n));
  const bands = [
    { label: 'بداية البطاقة', test: (p: number) => p < 0.4 },
    { label: 'في منتصف الطريق', test: (p: number) => p >= 0.4 && p < 0.75 },
    { label: 'على وشك المكافأة', test: (p: number) => p >= 0.75 && p < 1 },
    { label: 'مكافأة جاهزة', test: (p: number) => p >= 1 },
  ].map((b) => ({ label: b.label, n: members.filter((m) => b.test(m.stamps / card.stamps)).length }));
  const quiet = members.filter((m) => daysBetween(lastVisit(m), day) > 21);

  return (
    <>
      <div className={x.head}>
        <h1>الرجوع خلال 60 يوماً</h1>
      </div>
      <p className={x.sentence}>
        زارك خلال 60 يوماً <b className={x.num}>{visited}</b> من أعضائك، ورجع منهم مرة ثانية على الأقل <b className={x.num}>{returning}</b> ({rate}%). النشطون خلال 30 يوماً <b className={x.num}>{active}</b> من <span className={x.num}>{members.length}</span>، وصُرفت <b className={x.num}>{redeemed}</b> من المكافآت.
      </p>
      <section className={x.section}>
        <h2>غابوا أكثر من 21 يوماً</h2>
        {!members.length ? (
          <Blank title="ما فيه أعضاء. سجّل أول عميل" />
        ) : quiet.length ? (
          <ul className={x.quiet}>
            {quiet.map((m) => (
              <li key={m.id}>
                <Link to={href('member', m.id)} go={() => go('member', m.id)}>{m.name}</Link>
                <span>آخر زيارة {sinceLabel(lastVisit(m))}</span>
                <Nudge member={m} card={card} shop={shop} show={show} />
              </li>
            ))}
          </ul>
        ) : (
          <Blank title="لا أحد غائب" hint="كل الأعضاء زاروك خلال ثلاثة أسابيع." />
        )}
      </section>
      <section className={x.section}>
        <h2>الأختام في آخر 8 أسابيع</h2>
        <svg viewBox="0 0 400 180" className={x.chart} role="img" aria-label={`أختام الأسابيع من الأقدم: ${weeks.map((w) => fmt(w.n)).join('، ')}`}>
            {weeks.map((w, i) => {
              const h = (w.n / top) * 130;
              return (
                <g key={w.label} transform={`translate(${i * 50 + 10} 0)`}>
                  <rect x="0" y={150 - h} width="30" height={h} className={i === 7 ? x.barNow : x.barPast} />
                  <text x="15" y={142 - h}>{w.n}</text>
                  <text x="15" y="170">{w.label}</text>
                </g>
              );
            })}
        </svg>
      </section>
      <section className={x.section}>
        <h2>تقدّم البطاقات</h2>
        <table className={x.bands}>
          <thead>
            <tr>
              <th scope="col">المرحلة</th>
              <th scope="col">الأعضاء</th>
            </tr>
          </thead>
          <tbody>
            {bands.map((b) => (
              <tr key={b.label}>
                <td>{b.label}</td>
                <td className={x.num}>{b.n}</td>
              </tr>
            ))}
          </tbody>
          <tfoot>
            <tr>
              <td>المجموع</td>
              <td className={x.num}>{members.length}</td>
            </tr>
          </tfoot>
        </table>
      </section>
    </>
  );
}

/* ───────── الهيكل ───────── */
export default function Wala() {
  const { page, param, go, href } = useRoute('wala', pages, pages[0]);
  const [card, setCard] = usePersisted<CardDesign>('wala:card:2', defaultCard);
  const [rules, setRules] = usePersisted<Rules>('wala:rules', defaultRules);
  const [members, setMembers] = usePersisted<Member[]>('wala:members:2', seedMembers);
  const [campaigns, setCampaigns] = usePersisted<Campaign[]>('wala:campaigns2', seedCampaigns);
  const [shop, setShop] = usePersisted<Shop>('wala:shop', sampleShop);
  const [setup, setSetup] = useState<Shop | null>(null);
  const [undoMap, setUndoMap] = useState<Record<string, Member | undefined>>({});
  const [removed, setRemoved] = useState<Member>();
  const [toast, show] = useToast();
  const setUndo = (id: string, prev?: Member) => setUndoMap((u) => ({ ...u, [id]: prev }));
  const start = (e: FormEvent) => {
    e.preventDefault();
    const name = setup?.name.trim();
    const branch = setup?.branch.trim();
    if (!name || !branch) return;
    setShop({ name, branch });
    setCard((c) => ({ ...c, title: `بطاقة ${name}`.slice(0, 32) }));
    setSetup(null);
  };
  // seeded records carry fixed ids; members and campaigns added here have a uid and stay
  useStartBlank(() => {
    setMembers((l) => l.filter((m) => !/^m\d+$/.test(m.id)));
    setCampaigns((l) => l.filter((c) => !/^c[123]$/.test(c.id)));
    setUndoMap({});
    setRemoved(undefined);
    go('members');
    // an untouched sample shop goes back to the shop details form
    if (shop.name !== sampleShop.name || shop.branch !== sampleShop.branch) return;
    setShop({ name: 'محلي', branch: 'الرئيسي' });
    setCard((c) => ({ ...c, title: 'بطاقة محلي' }));
    setSetup({ name: '', branch: '' });
  });
  useTitle(`${pageTitle[page]} | ولاء`);

  const current = members.find((m) => m.id === param);
  const update = (next: Member) => setMembers((list) => list.map((m) => (m.id === next.id ? next : m)));
  const section: Page = page === 'member' ? 'members' : page;

  return (
    <div className={x.theme}>
      <header className={x.bar}>
        <div className={x.brand}>
          <div>
            <strong>ولاء</strong>
            <small>{shop.name}، فرع {shop.branch}</small>
          </div>
        </div>
        <nav aria-label="أقسام اللوحة" className={x.nav}>
          {navItems.map((n) => (
            <Link key={n.id} to={href(n.id)} go={() => go(n.id)} current={section === n.id}>
              <Icon name={n.icon} />
              <span>{n.label}</span>
            </Link>
          ))}
        </nav>
      </header>
      <main className={x.main} key={page}>
        {page === 'design' && <Designer shop={shop.name} holder={members[0]?.name ?? 'اسم العميل'} card={card} rules={rules} saveCard={setCard} saveRules={setRules} show={show} />}
        {page === 'cashier' &&
          (param && !current ? (
            <NotFound go={go} href={href} />
          ) : (
            <Cashier shop={shop} undoMap={undoMap} setUndo={setUndo} members={members} current={current} factor={factorToday(campaigns)} go={go} card={card} rules={rules} update={update} show={show} />
          ))}
        {page === 'members' && <Members members={members} card={card} rules={rules} add={(m) => setMembers((l) => [...m, ...l])} removed={removed} restore={() => { if (removed) setMembers((l) => [l.some((m) => m.no === removed.no) ? { ...removed, no: nextNo(l) } : removed, ...l]); setRemoved(undefined); }} go={go} href={href} show={show} />}
        {page === 'member' &&
          (current ? (
            <Profile
              key={current.id}
              member={current}
              card={card}
              shop={shop}
              members={members}
              update={update}
              show={show}
              go={go}
              href={href}
              remove={() => {
                setMembers((l) => l.filter((m) => m.id !== current.id));
                setRemoved(current);
                go('members');
              }}
            />
          ) : (
            <NotFound go={go} href={href} />
          ))}
        {page === 'campaigns' && <Campaigns list={campaigns} setList={setCampaigns} show={show} />}
        {page === 'stats' && <Stats members={members} card={card} shop={shop} go={go} href={href} show={show} />}
      </main>
      {setup && (
        <Dialog title="بيانات المحل" onClose={() => setSetup(null)}>
          <form onSubmit={start} noValidate className={x.form}>
            <label className={x.field}>
              <span>اسم المحل</span>
              <input className={x.input} maxLength={24} value={setup.name} onChange={(e) => setSetup({ ...setup, name: e.target.value })} />
            </label>
            <label className={x.field}>
              <span>الفرع</span>
              <input className={x.input} maxLength={24} value={setup.branch} onChange={(e) => setSetup({ ...setup, branch: e.target.value })} />
            </label>
            <button className={x.primary} disabled={!setup.name.trim() || !setup.branch.trim()}>احفظ</button>
          </form>
        </Dialog>
      )}
      <Toast toast={toast} />
    </div>
  );
}
