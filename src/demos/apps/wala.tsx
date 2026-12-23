import '@fontsource/readex-pro/400.css';
import '@fontsource/readex-pro/500.css';
import '@fontsource/readex-pro/700.css';
import '@fontsource/el-messiri/700.css';
import { useState, type CSSProperties, type FormEvent } from 'react';
import { arCount, Empty, gDate, sar, usePending } from '../gulf';
import { Icon, type IconName } from '../icons';
import { addDays, daysBetween, fmt, todayIso, uid, usePersisted, useRoute, useTitle, useToast } from '../kit';
import { Avatar, CountUp, Dialog, Link, s, Toast } from '../ui';
import x from './wala.module.css';

const SHOP = 'محمصة ركوة';
const pages = ['design', 'cashier', 'members', 'member', 'campaigns', 'stats'] as const;
type Page = (typeof pages)[number];
const pageTitle: Record<Page, string> = { design: 'مصمم البطاقة', cashier: 'الكاشير', members: 'الأعضاء', member: 'ملف العضو', campaigns: 'الحملات', stats: 'الاحتفاظ' };
const navItems: { id: Page; label: string; icon: IconName }[] = [
  { id: 'design', label: 'البطاقة', icon: 'card' },
  { id: 'cashier', label: 'الكاشير', icon: 'barcode' },
  { id: 'members', label: 'الأعضاء', icon: 'users' },
  { id: 'campaigns', label: 'الحملات', icon: 'calendar' },
  { id: 'stats', label: 'الاحتفاظ', icon: 'chart' },
];

type Go = (page: Page, param?: string) => void;
type Href = (page: Page, param?: string) => string;
type Show = (text: string, tone?: 'ok' | 'err') => void;

/* ───────── البيانات ───────── */
const skins = {
  grape: { label: 'بنفسجي', bg: '#4527a0', fg: '#ffffff' },
  night: { label: 'ليلي', bg: '#1a1446', fg: '#ffffff' },
  sun: { label: 'ذهبي', bg: '#ffd54f', fg: '#23124f' },
  berry: { label: 'توتي', bg: '#8c1d5b', fg: '#ffffff' },
  pine: { label: 'صنوبري', bg: '#135546', fg: '#ffffff' },
  paper: { label: 'ورقي', bg: '#ffffff', fg: '#23124f' },
} as const;
type Skin = keyof typeof skins;

const inks = {
  gold: { label: 'حبر ذهبي', ink: '#ffd54f', on: '#23124f' },
  white: { label: 'حبر أبيض', ink: '#ffffff', on: '#23124f' },
  grape: { label: 'حبر بنفسجي', ink: '#4527a0', on: '#ffffff' },
  coral: { label: 'حبر مرجاني', ink: '#ff8a70', on: '#3a0d04' },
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
  name: string;
  phone: string;
  joined: string;
  stamps: number;
  visits: Visit[];
  reminded?: string;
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

const defaultCard: CardDesign = { title: 'بطاقة قهوة ركوة', reward: 'مشروب مختار مجاناً', stamps: 8, skin: 'grape', ink: 'gold', mark: 'cup' };
const defaultRules: Rules = { mode: 'visit', minSpend: 15, perAmount: 30, dailyCap: 3, welcome: 1 };
const weekdays = ['الأحد', 'الاثنين', 'الثلاثاء', 'الأربعاء', 'الخميس', 'الجمعة', 'السبت'];

const people: [string, string, number, number, number][] = [
  // name, phone, visit count, gap days, days since last visit
  ['نورة العتيبي', '0551204873', 27, 3, 1],
  ['فهد الدوسري', '0503318842', 14, 4, 3],
  ['ريم القحطاني', '0567710295', 7, 6, 2],
  ['سلمان الشهري', '0542096137', 44, 2, 1],
  ['لمى الحربي', '0538852610', 11, 5, 29],
  ['عبدالله الزهراني', '0596640318', 5, 9, 6],
  ['هيفاء المطيري', '0556093724', 19, 3, 34],
  ['تركي السبيعي', '0509187452', 3, 7, 12],
  ['جواهر الغامدي', '0562471908', 23, 4, 4],
  ['ماجد العنزي', '0547735061', 9, 8, 47],
  ['شهد البقمي', '0533608219', 2, 5, 5],
  ['بندر الرشيدي', '0591826403', 16, 5, 9],
];

const seedMembers = (): Member[] => {
  const today = todayIso();
  return people.map(([name, phone, n, gap, since], i) => {
    const visits: Visit[] = [];
    let balance = 0;
    for (let k = n - 1; k >= 0; k--) {
      const date = addDays(today, -(since + k * gap + (k ? (i + k) % 3 : 0)));
      const count = (i + k) % 7 === 0 ? 2 : 1;
      balance += count;
      visits.push({ id: `v${i}-${k}`, date, kind: 'stamp', count, amount: 16 + ((i * 7 + k * 11) % 48) });
      if (balance >= 8 && (k + i) % 2 === 0 && k > 0) {
        balance -= 8;
        visits.push({ id: `r${i}-${k}`, date, kind: 'redeem', count: 8, amount: 0 });
      }
    }
    return { id: `m${i + 1}`, name, phone, joined: visits[0].date, stamps: balance, visits: visits.reverse() };
  });
};

const seedCampaigns = (): Campaign[] => {
  const today = todayIso();
  const wd = new Date(`${today}T00:00:00`).getDay();
  return [
    { id: 'c1', name: 'يوم الختمين', days: [wd], factor: 2, start: addDays(today, -14), end: addDays(today, 30), on: true },
    { id: 'c2', name: 'صباحات نهاية الأسبوع', days: [5, 6], factor: 2, start: addDays(today, 7), end: addDays(today, 37), on: true },
    { id: 'c3', name: 'أسبوع الافتتاح', days: [0, 1, 2, 3, 4], factor: 3, start: addDays(today, -70), end: addDays(today, -63), on: true },
  ];
};

/* ───────── حسابات مشتقة ───────── */
const tiers = [
  { id: 'gold', name: 'ذهبي', min: 30, pips: 3 },
  { id: 'silver', name: 'فضي', min: 12, pips: 2 },
  { id: 'bronze', name: 'برونزي', min: 0, pips: 1 },
] as const;
type TierId = (typeof tiers)[number]['id'];
const lifetime = (m: Member) => m.visits.reduce((a, v) => (v.kind === 'redeem' ? a : a + v.count), 0);
const tierOf = (m: Member) => tiers.find((t) => lifetime(m) >= t.min) ?? tiers[2];
const lastVisit = (m: Member) => m.visits.find((v) => v.kind === 'stamp')?.date ?? m.joined;
const stampWord = (n: number) => arCount(n, 'ختم واحد', 'ختمان', 'أختام', 'ختماً');
const dayWord = (n: number) => arCount(n, 'يوم واحد', 'يومان', 'أيام', 'يوماً');
const sinceLabel = (iso: string) => {
  const d = daysBetween(iso, todayIso());
  return d <= 0 ? 'اليوم' : d === 1 ? 'أمس' : `قبل ${dayWord(d)}`;
};

type CampaignState = 'live' | 'waiting' | 'soon' | 'ended' | 'off';
const stateLabel: Record<CampaignState, string> = { live: 'تعمل اليوم', waiting: 'جارية، ليس اليوم', soon: 'لم تبدأ بعد', ended: 'انتهت', off: 'متوقفة' };
function campaignState(c: Campaign): CampaignState {
  const t = todayIso();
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
  const used = m.visits.reduce((a, v) => (v.kind === 'stamp' && v.date === todayIso() ? a + v.count : a), 0);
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

/** رمز زخرفي ثابت لكل عضو؛ ليس رمز QR حقيقياً */
function FakeCode({ seed }: { seed: string }) {
  let h = [...seed].reduce((a, c) => (a * 31 + c.charCodeAt(0)) % 100003, 7);
  const cells: string[] = [];
  for (let r = 0; r < 11; r++)
    for (let c = 0; c < 11; c++) {
      h = (h * 75 + 74) % 65537;
      const corner = (r < 4 && (c < 4 || c > 6)) || (r > 6 && c < 4);
      if (!corner && h % 2) cells.push(`M${c} ${r}h1v1h-1z`);
    }
  return (
    <svg viewBox="-1 -1 13 13" className={x.code} aria-hidden="true">
      <rect x="-1" y="-1" width="13" height="13" fill="#fff" />
      <path d={cells.join('')} fill="#1a1446" />
      {[[0, 0], [8, 0], [0, 8]].map(([cx, cy]) => (
        <path key={`${cx}-${cy}`} d={`M${cx} ${cy}h3v3h-3zM${cx + 0.7} ${cy + 0.7}v1.6h1.6v-1.6z`} fill="#1a1446" fillRule="evenodd" />
      ))}
    </svg>
  );
}

function StampCard({ card, filled, holder, onPick }: { card: CardDesign; filled: number; holder: string; onPick?: (n: number) => void }) {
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
          <small>{SHOP}</small>
          <strong>{card.title || 'عنوان البطاقة'}</strong>
        </div>
        <span className={x.count} dir="ltr">{shown}/{card.stamps}</span>
      </div>
      <div className={x.slots} style={{ gridTemplateColumns: `repeat(${cols}, 1fr)` }}>
        {Array.from({ length: card.stamps }, (_, i) => {
          const on = i < shown;
          const last = i === card.stamps - 1;
          const cls = `${x.slot} ${on ? x.slotOn : ''} ${last ? x.slotGift : ''}`;
          const body = on ? <MarkGlyph mark={card.mark} /> : last ? <Icon name="gift" size={18} /> : <b>{i + 1}</b>;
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
        <FakeCode seed={holder} />
      </div>
    </div>
  );
}

function TierBadge({ member }: { member: Member }) {
  const t = tierOf(member);
  return (
    <span className={`${x.tier} ${x[t.id]}`}>
      <i aria-hidden="true">{'★'.repeat(t.pips)}</i>
      {t.name}
    </span>
  );
}

function NotFound({ go, href }: { go: Go; href: Href }) {
  return (
    <div className={x.panel}>
      <h1>لم نعثر على هذا العضو</h1>
      <Empty icon="search" title="ربما حُذف أو أن الرابط غير صحيح" action={<Link className={`${s.btn} ${s.btnPrimary}`} to={href('members')} go={() => go('members')}>العودة إلى الأعضاء</Link>} />
    </div>
  );
}

/* ───────── مصمم البطاقة ───────── */
function Designer({ card, rules, saveCard, saveRules, show }: { card: CardDesign; rules: Rules; saveCard: (c: CardDesign) => void; saveRules: (r: Rules) => void; show: Show }) {
  const [draft, setDraft] = useState(card);
  const [preview, setPreview] = useState(3);
  const [r, setR] = useState({ mode: rules.mode, minSpend: String(rules.minSpend), perAmount: String(rules.perAmount), dailyCap: String(rules.dailyCap), welcome: String(rules.welcome) });
  const [pending, run] = usePending();
  const patch = (p: Partial<CardDesign>) => setDraft((d) => ({ ...d, ...p }));
  const titleErr = draft.title.trim().length < 3 ? 'اكتب عنواناً من ثلاثة أحرف على الأقل' : '';
  const rewardErr = draft.reward.trim().length < 3 ? 'صف المكافأة حتى يعرفها العميل' : '';
  const dirty = JSON.stringify(draft) !== JSON.stringify(card);

  const nums = { minSpend: Number(r.minSpend), perAmount: Number(r.perAmount), dailyCap: Number(r.dailyCap), welcome: Number(r.welcome) };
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
    <label className={s.field}>
      <span>{label}</span>
      <input className={s.input} inputMode="numeric" value={r[key]} aria-invalid={!!errs[key]} onChange={(e) => setR({ ...r, [key]: e.target.value })} />
      {errs[key] && <em className={x.err}>{errs[key]}</em>}
    </label>
  );

  return (
    <div className={x.studio}>
      <div className={x.controls}>
        <form className={x.panel} onSubmit={publish} noValidate>
          <h1>صمّم بطاقة الأختام</h1>
          <label className={s.field}>
            <span>عنوان البطاقة</span>
            <input className={s.input} value={draft.title} maxLength={32} aria-invalid={!!titleErr} onChange={(e) => patch({ title: e.target.value })} />
            {titleErr && <em className={x.err}>{titleErr}</em>}
          </label>
          <label className={s.field}>
            <span>المكافأة عند اكتمال البطاقة</span>
            <input className={s.input} value={draft.reward} maxLength={40} aria-invalid={!!rewardErr} onChange={(e) => patch({ reward: e.target.value })} />
            {rewardErr && <em className={x.err}>{rewardErr}</em>}
          </label>
          <div className={x.stepper}>
            <span>عدد الأختام</span>
            <button type="button" aria-label="إنقاص عدد الأختام" disabled={draft.stamps <= 4} onClick={() => patch({ stamps: draft.stamps - 1 })}><Icon name="minus" /></button>
            <output className={s.num}>{draft.stamps}</output>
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
            <button className={`${s.btn} ${s.btnPrimary}`} disabled={!dirty || pending || !!titleErr || !!rewardErr}>
              {pending ? 'جارٍ النشر…' : dirty ? 'نشر البطاقة' : 'البطاقة منشورة'}
            </button>
            {dirty && (
              <button type="button" className={s.btn} disabled={pending} onClick={() => setDraft(card)}>التراجع عن التعديلات</button>
            )}
          </div>
        </form>

        <form className={x.panel} onSubmit={storeRules} noValidate>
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
          <button className={`${s.btn} ${s.btnPrimary}`} disabled={rulesBad}>حفظ القواعد</button>
        </form>
      </div>

      <div className={x.preview}>
        <div className={x.phone}>
          <div className={x.notch} aria-hidden="true" />
          <p className={x.phoneHi}>محفظة نورة</p>
          <StampCard card={draft} filled={preview} holder="نورة العتيبي" onPick={setPreview} />
        </div>
        <label className={x.try}>
          <span>جرّب تعبئة البطاقة</span>
          <input type="range" min={0} max={draft.stamps} value={Math.min(preview, draft.stamps)} onChange={(e) => setPreview(Number(e.target.value))} />
        </label>
        <p className={x.hint}>{dirty ? 'هذه معاينة لتعديلات لم تُنشر بعد' : 'هكذا يرى العميل البطاقة المنشورة'}</p>
      </div>
    </div>
  );
}

/* ───────── الكاشير ───────── */
function Till({ member, card, rules, factor, update, show }: { member: Member; card: CardDesign; rules: Rules; factor: number; update: (m: Member) => void; show: Show }) {
  const [amount, setAmount] = useState('24');
  const [undo, setUndo] = useState<Member | null>(null);
  const [confirm, setConfirm] = useState(false);
  const value = Number(amount);
  const invalid = amount.trim() === '' || !(value > 0) || value > 5000;
  const gain = invalid ? { n: 0, why: '' } : earned(value, rules, factor, member);
  const ready = Math.floor(member.stamps / card.stamps);

  const add = (e: FormEvent) => {
    e.preventDefault();
    if (invalid || !gain.n) return;
    setUndo(member);
    update({ ...member, stamps: member.stamps + gain.n, visits: [{ id: uid(), date: todayIso(), kind: 'stamp', count: gain.n, amount: value }, ...member.visits] });
    show(`أضيف ${stampWord(gain.n)} إلى ${member.name}`);
  };
  const redeem = () => {
    setConfirm(false);
    setUndo(member);
    update({ ...member, stamps: member.stamps - card.stamps, visits: [{ id: uid(), date: todayIso(), kind: 'redeem', count: card.stamps, amount: 0 }, ...member.visits] });
    show('صُرفت المكافأة وبدأت بطاقة جديدة');
  };

  return (
    <div className={x.till}>
      <div className={x.tillCard} key={member.stamps}>
        <StampCard card={card} filled={member.stamps} holder={member.name} />
        {member.stamps > card.stamps && <p className={x.hint}>يُرحّل {stampWord(member.stamps - card.stamps)} إلى البطاقة التالية</p>}
      </div>
      <div className={x.panel}>
        <div className={x.who}>
          <Avatar name={member.name} />
          <div>
            <h2>{member.name}</h2>
            <span dir="ltr">{member.phone}</span>
          </div>
          <TierBadge member={member} />
        </div>
        {ready > 0 && (
          <div className={x.ready}>
            <Icon name="gift" size={26} />
            <div>
              <strong>{card.reward}</strong>
              <span>{arCount(ready, 'مكافأة واحدة', 'مكافأتان', 'مكافآت', 'مكافأة')} بانتظار الصرف</span>
            </div>
            <button type="button" className={s.btn} onClick={() => setConfirm(true)}>صرف المكافأة</button>
          </div>
        )}
        <form onSubmit={add} noValidate>
          <label className={s.field}>
            <span>قيمة الفاتورة شاملة الضريبة (ر.س)</span>
            <input className={`${s.input} ${x.amount}`} inputMode="decimal" value={amount} aria-invalid={invalid} onChange={(e) => setAmount(e.target.value)} />
            {invalid ? <em className={x.err}>أدخل مبلغاً بين 1 و5000</em> : <em className={x.soft}>منها ضريبة القيمة المضافة {sar((value * 15) / 115, 2)}</em>}
          </label>
          <div className={x.quick}>
            {[18, 32, 57, 96].map((n) => (
              <button type="button" key={n} onClick={() => setAmount(String(n))}>{sar(n)}</button>
            ))}
          </div>
          {gain.why && <p className={x.why}>{gain.why}</p>}
          <button className={`${s.btn} ${s.btnPrimary} ${x.big}`} disabled={invalid || !gain.n}><Icon name="check" /> {gain.n ? `ختم البطاقة: ${stampWord(gain.n)}` : 'لا أختام لهذه الفاتورة'}</button>
        </form>
        {undo && (
          <button type="button" className={s.btn} onClick={() => { update(undo); setUndo(null); show('أُلغيت آخر عملية'); }}><Icon name="refresh" /> إلغاء آخر عملية</button>
        )}
      </div>
      {confirm && (
        <Dialog title="صرف المكافأة" onClose={() => setConfirm(false)}>
          <p>
            سيُخصم {stampWord(card.stamps)} من بطاقة {member.name} مقابل: {card.reward}.
          </p>
          <div className={x.actions}>
            <button type="button" className={`${s.btn} ${s.btnPrimary}`} onClick={redeem}>تأكيد الصرف</button>
            <button type="button" className={s.btn} onClick={() => setConfirm(false)}>رجوع</button>
          </div>
        </Dialog>
      )}
    </div>
  );
}

function Cashier({ members, current, factor, go, ...rest }: { members: Member[]; current?: Member; factor: number; go: Go; card: CardDesign; rules: Rules; update: (m: Member) => void; show: Show }) {
  const [turn, setTurn] = useState(0);
  const [scanning, run] = usePending();
  const scan = () =>
    run(() => {
      const next = members[turn % members.length];
      setTurn(turn + 1);
      go('cashier', next.id);
    }, 900);
  return (
    <>
      <div className={x.head}>
        <h1>عند الكاشير</h1>
        {factor > 1 && (
          <p className={x.flag}>
            <Icon name="zap" /> الأختام مضاعفة ×{factor} اليوم
          </p>
        )}
      </div>
      <div className={x.scanRow}>
        <button type="button" className={`${x.scanner} ${scanning ? x.scanning : ''}`} onClick={scan} disabled={scanning || !members.length}>
          <Icon name="barcode" size={34} />
          <span>{scanning ? 'جارٍ قراءة الرمز…' : 'محاكاة مسح بطاقة عميل'}</span>
        </button>
        <label className={s.field}>
          <span>أو اختر العضو يدوياً</span>
          <select className={s.input} value={current?.id ?? ''} onChange={(e) => go('cashier', e.target.value || undefined)}>
            <option value="">بدون عضو</option>
            {members.map((m) => (
              <option key={m.id} value={m.id}>{m.name} ({m.phone})</option>
            ))}
          </select>
        </label>
      </div>
      {current ? (
        <Till key={current.id} member={current} factor={factor} {...rest} />
      ) : (
        <Empty icon="card" title="لا توجد بطاقة على الطاولة" hint="امسح رمز العميل أو اختره من القائمة لإضافة ختم أو صرف مكافأة." />
      )}
    </>
  );
}

/* ───────── الأعضاء ───────── */
function Members({ members, card, rules, add, go, href, show }: { members: Member[]; card: CardDesign; rules: Rules; add: (m: Member) => void; go: Go; href: Href; show: Show }) {
  const [q, setQ] = useState('');
  const [tier, setTier] = useState<TierId | 'all'>('all');
  const [open, setOpen] = useState(false);
  const [name, setName] = useState('');
  const [phone, setPhone] = useState('');
  const [tried, setTried] = useState(false);
  const [pending, run] = usePending();
  const list = members.filter((m) => (tier === 'all' || tierOf(m).id === tier) && `${m.name} ${m.phone}`.includes(q.trim())).sort((a, b) => lifetime(b) - lifetime(a));
  const nameErr = name.trim().length < 3 ? 'اكتب اسم العميل' : '';
  const phoneErr = !/^05\d{8}$/.test(phone) ? 'رقم من 10 خانات يبدأ بـ 05' : members.some((m) => m.phone === phone) ? 'الرقم مسجل لعضو آخر' : '';
  const submit = (e: FormEvent) => {
    e.preventDefault();
    setTried(true);
    if (nameErr || phoneErr) return;
    run(() => {
      const date = todayIso();
      add({ id: uid(), name: name.trim(), phone, joined: date, stamps: rules.welcome, visits: rules.welcome ? [{ id: uid(), date, kind: 'welcome', count: rules.welcome, amount: 0 }] : [] });
      setOpen(false);
      setName('');
      setPhone('');
      setTried(false);
      show('انضم العضو الجديد');
    });
  };
  return (
    <>
      <div className={x.head}>
        <h1>الأعضاء</h1>
        <button type="button" className={`${s.btn} ${s.btnPrimary}`} onClick={() => setOpen(true)}><Icon name="plus" /> عضو جديد</button>
      </div>
      <div className={x.filters}>
        <label className={s.field}>
          <span>ابحث بالاسم أو الجوال</span>
          <input className={s.input} type="search" value={q} onChange={(e) => setQ(e.target.value)} />
        </label>
        <div className={x.modes} role="group" aria-label="تصفية حسب الفئة">
          {(['all', 'gold', 'silver', 'bronze'] as const).map((id) => (
            <button type="button" key={id} aria-pressed={tier === id} onClick={() => setTier(id)}>
              {id === 'all' ? 'الكل' : tiers.find((t) => t.id === id)?.name}
              <span className={s.num}> {id === 'all' ? members.length : members.filter((m) => tierOf(m).id === id).length}</span>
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
                <Avatar name={m.name} />
                <span className={x.rosterName}>
                  <strong>{m.name}</strong>
                  <small>آخر زيارة {sinceLabel(lastVisit(m))}</small>
                </span>
                <TierBadge member={m} />
                <span className={x.dots} role="img" aria-label={`${Math.min(m.stamps, card.stamps)} من ${card.stamps} أختام`}>
                  {Array.from({ length: card.stamps }, (_, i) => (
                    <i key={i} className={i < m.stamps ? x.dotOn : ''} />
                  ))}
                </span>
                <span className={x.state}>{m.stamps >= card.stamps ? 'مكافأة جاهزة' : `باقي ${card.stamps - m.stamps}`}</span>
                <Icon name="chevL" />
              </Link>
            </li>
          ))}
        </ul>
      ) : (
        <Empty
          icon="search"
          title="لا يوجد عضو يطابق البحث"
          action={
            <button type="button" className={s.btn} onClick={() => { setQ(''); setTier('all'); }}>
              مسح البحث والتصفية
            </button>
          }
        />
      )}
      {open && (
        <Dialog title="عضو جديد" onClose={() => setOpen(false)}>
          <form onSubmit={submit} noValidate className={x.form}>
            <label className={s.field}>
              <span>الاسم</span>
              <input className={s.input} value={name} aria-invalid={tried && !!nameErr} onChange={(e) => setName(e.target.value)} />
              {tried && nameErr && <em className={x.err}>{nameErr}</em>}
            </label>
            <label className={s.field}>
              <span>رقم الجوال</span>
              <input className={s.input} inputMode="tel" dir="ltr" placeholder="05XXXXXXXX" value={phone} aria-invalid={tried && !!phoneErr} onChange={(e) => setPhone(e.target.value)} />
              {tried && phoneErr && <em className={x.err}>{phoneErr}</em>}
            </label>
            <button className={`${s.btn} ${s.btnPrimary}`} disabled={pending}>{pending ? 'جارٍ التسجيل…' : 'تسجيل العضو'}</button>
          </form>
        </Dialog>
      )}
    </>
  );
}

function Profile({ member, card, go, href, remove }: { member: Member; card: CardDesign; go: Go; href: Href; remove: () => void }) {
  const [confirm, setConfirm] = useState(false);
  const spent = member.visits.reduce((a, v) => a + v.amount, 0);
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
        <div className={x.tillCard}>
          <StampCard card={card} filled={member.stamps} holder={member.name} />
          <Link className={`${s.btn} ${s.btnPrimary}`} to={href('cashier', member.id)} go={() => go('cashier', member.id)}>فتح عند الكاشير</Link>
        </div>
        <div className={x.panel}>
          <dl className={x.facts}>
            <div>
              <dt>إجمالي المشتريات</dt>
              <dd>{sar(spent)}</dd>
            </div>
            <div>
              <dt>مكافآت صُرفت</dt>
              <dd><span className={s.num}>{redeemed}</span></dd>
            </div>
            <div>
              <dt>عضو منذ</dt>
              <dd>{gDate(member.joined, { day: 'numeric', month: 'short', year: 'numeric' })}</dd>
            </div>
          </dl>
          <p className={x.why}>{next ? `يصل إلى الفئة ${next.id === 'gold' ? 'الذهبية' : 'الفضية'} بعد ${stampWord(next.min - lifetime(member))}` : 'في أعلى فئة'}</p>
          <h2>سجل العمليات</h2>
          {member.visits.length ? (
            <ol className={x.log}>
              {member.visits.slice(0, 10).map((v) => (
                <li key={v.id} className={v.kind === 'redeem' ? x.logRedeem : ''}>
                  <span>{v.kind === 'redeem' ? 'صرف مكافأة' : v.kind === 'welcome' ? `ترحيب: ${stampWord(v.count)}` : `${stampWord(v.count)} على فاتورة ${sar(v.amount)}`}</span>
                  <time dateTime={v.date}>{gDate(v.date)}</time>
                </li>
              ))}
            </ol>
          ) : (
            <Empty icon="clock" title="لا عمليات بعد" />
          )}
          <button type="button" className={`${s.btn} ${s.btnDanger}`} onClick={() => setConfirm(true)}><Icon name="trash" /> حذف العضو</button>
        </div>
      </div>
      {confirm && (
        <Dialog title="حذف العضو" onClose={() => setConfirm(false)}>
          <p>سيُحذف {member.name} مع أختامه وسجله. لا يمكن التراجع.</p>
          <div className={x.actions}>
            <button type="button" className={`${s.btn} ${s.btnDanger}`} onClick={remove}>حذف نهائي</button>
            <button type="button" className={s.btn} onClick={() => setConfirm(false)}>رجوع</button>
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
  const [start, setStart] = useState(todayIso);
  const [end, setEnd] = useState(() => addDays(todayIso(), 14));
  const [tried, setTried] = useState(false);
  const [removed, setRemoved] = useState<Campaign | null>(null);
  const [pending, run] = usePending();
  const errs = {
    name: name.trim().length < 3 ? 'سمِّ الحملة' : '',
    days: days.length ? '' : 'اختر يوماً واحداً على الأقل',
    end: !start || !end || end < start ? 'تاريخ النهاية قبل البداية' : end < todayIso() ? 'انتهت هذه الفترة' : '',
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
      show('أُطلقت الحملة');
    });
  };
  return (
    <>
      <div className={x.head}>
        <h1>أيام الأختام المضاعفة</h1>
      </div>
      <div className={x.split}>
        <div>
          {removed && (
            <div className={x.undo} role="status">
              <span>حُذفت حملة {removed.name}</span>
              <button type="button" className={s.btn} onClick={() => { setList([removed, ...list]); setRemoved(null); }}>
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
                      <button type="button" className={s.btn} disabled={st === 'ended'} aria-pressed={c.on} onClick={() => setList(list.map((o) => (o.id === c.id ? { ...o, on: !o.on } : o)))}>
                        <Icon name={c.on ? 'pause' : 'play'} />
                        {c.on ? 'إيقاف' : 'تشغيل'}
                      </button>
                      <button type="button" className={s.btn} aria-label={`حذف ${c.name}`} onClick={() => { setRemoved(c); setList(list.filter((o) => o.id !== c.id)); }}>
                        <Icon name="trash" />
                      </button>
                    </div>
                  </li>
                );
              })}
            </ul>
          ) : (
            <Empty icon="calendar" title="لا حملات بعد" hint="أطلق يوم أختام مضاعفة لتحريك الأيام الهادئة." />
          )}
        </div>
        <form className={x.panel} onSubmit={submit} noValidate>
          <h2>حملة جديدة</h2>
          <label className={s.field}>
            <span>اسم الحملة</span>
            <input className={s.input} value={name} maxLength={30} onChange={(e) => setName(e.target.value)} />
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
            <label className={s.field}>
              <span>تبدأ</span>
              <input className={s.input} type="date" lang="en-GB" value={start} onChange={(e) => setStart(e.target.value)} />
            </label>
            <label className={s.field}>
              <span>تنتهي</span>
              <input className={s.input} type="date" lang="en-GB" value={end} onChange={(e) => setEnd(e.target.value)} />
            </label>
          </div>
          {errs.end && <em className={x.err}>{errs.end}</em>}
          <button className={`${s.btn} ${s.btnPrimary}`} disabled={pending}>{pending ? 'جارٍ الإطلاق…' : 'إطلاق الحملة'}</button>
        </form>
      </div>
    </>
  );
}

/* ───────── الاحتفاظ ───────── */
function Stats({ members, card, update, go, href, show }: { members: Member[]; card: CardDesign; update: (m: Member) => void; go: Go; href: Href; show: Show }) {
  const today = todayIso();
  const recent = members.map((m) => m.visits.filter((v) => v.kind === 'stamp' && daysBetween(v.date, today) < 60).length);
  const visited = recent.filter((n) => n > 0).length;
  const returning = recent.filter((n) => n > 1).length;
  const rate = visited ? Math.round((returning / visited) * 100) : 0;
  const active = members.filter((m) => daysBetween(lastVisit(m), today) <= 30).length;
  const redeemed = members.reduce((a, m) => a + m.visits.filter((v) => v.kind === 'redeem' && daysBetween(v.date, today) < 60).length, 0);
  const weeks = Array.from({ length: 8 }, (_, i) => {
    const back = 7 - i;
    const n = members.reduce((a, m) => a + m.visits.reduce((b, v) => (v.kind !== 'redeem' && Math.floor(daysBetween(v.date, today) / 7) === back ? b + v.count : b), 0), 0);
    return { n, label: back ? `-${back}` : 'الآن' };
  });
  const top = Math.max(1, ...weeks.map((w) => w.n));
  const bands = [
    { label: 'بداية البطاقة', test: (p: number) => p < 0.4 },
    { label: 'في منتصف الطريق', test: (p: number) => p >= 0.4 && p < 0.75 },
    { label: 'على وشك المكافأة', test: (p: number) => p >= 0.75 && p < 1 },
    { label: 'مكافأة جاهزة', test: (p: number) => p >= 1 },
  ].map((b) => ({ label: b.label, n: members.filter((m) => b.test(m.stamps / card.stamps)).length }));
  const quiet = members.filter((m) => daysBetween(lastVisit(m), today) > 21);

  return (
    <>
      <div className={x.head}>
        <h1>هل يعود العملاء؟</h1>
      </div>
      <div className={x.hero}>
        <div className={x.ring} style={{ '--p': rate } as CSSProperties} role="img" aria-label={`نسبة العائدين ${rate} بالمئة`}>
          <strong dir="ltr">
            <CountUp value={rate} />%
          </strong>
        </div>
        <p>
          من كل <span className={s.num}>{visited}</span> عضواً زاروك خلال 60 يوماً، عاد <span className={s.num}>{returning}</span> مرة ثانية على الأقل.
          <br />
          نشطون خلال 30 يوماً: <b className={s.num}>{active}</b> من <span className={s.num}>{members.length}</span>. مكافآت صُرفت خلال 60 يوماً: <b className={s.num}>{redeemed}</b>.
        </p>
      </div>
      <div className={x.split}>
        <section className={x.panel}>
          <h2>الأختام في آخر 8 أسابيع</h2>
          <svg viewBox="0 0 400 180" className={x.chart} role="img" aria-label={`أختام الأسابيع من الأقدم: ${weeks.map((w) => fmt(w.n)).join('، ')}`}>
            {weeks.map((w, i) => {
              const h = (w.n / top) * 130;
              return (
                <g key={w.label} transform={`translate(${i * 50 + 10} 0)`}>
                  <rect x="0" y={150 - h} width="30" height={h} rx="8" className={i === 7 ? x.barNow : x.barPast} />
                  <text x="15" y={142 - h}>{w.n}</text>
                  <text x="15" y="170">{w.label}</text>
                </g>
              );
            })}
          </svg>
        </section>
        <section className={x.panel}>
          <h2>أين يقف الأعضاء على البطاقة</h2>
          <ul className={x.bands}>
            {bands.map((b) => (
              <li key={b.label}>
                <span>{b.label}</span>
                <i>
                  <u style={{ width: `${members.length ? (b.n / members.length) * 100 : 0}%` }} />
                </i>
                <b className={s.num}>{b.n}</b>
              </li>
            ))}
          </ul>
        </section>
      </div>
      <section className={x.panel}>
        <h2>غابوا أكثر من 21 يوماً</h2>
        {quiet.length ? (
          <ul className={x.quiet}>
            {quiet.map((m) => (
              <li key={m.id}>
                <Link to={href('member', m.id)} go={() => go('member', m.id)}>{m.name}</Link>
                <span>آخر زيارة {sinceLabel(lastVisit(m))}</span>
                <button
                  type="button"
                  className={s.btn}
                  disabled={m.reminded === today}
                  onClick={() => {
                    update({ ...m, reminded: today });
                    show(`جُهّز تذكير تجريبي إلى ${m.name}`);
                  }}
                >
                  <Icon name={m.reminded === today ? 'check' : 'bell'} />
                  {m.reminded === today ? 'ذُكّر اليوم' : 'إرسال تذكير'}
                </button>
              </li>
            ))}
          </ul>
        ) : (
          <Empty icon="heart" title="لا أحد غائب" hint="كل الأعضاء زاروك خلال ثلاثة أسابيع." />
        )}
      </section>
    </>
  );
}

/* ───────── الهيكل ───────── */
export default function Wala() {
  const { page, param, go, href } = useRoute('wala', pages, pages[0]);
  const [card, setCard] = usePersisted<CardDesign>('wala:card', defaultCard);
  const [rules, setRules] = usePersisted<Rules>('wala:rules', defaultRules);
  const [members, setMembers] = usePersisted<Member[]>('wala:members', seedMembers);
  const [campaigns, setCampaigns] = usePersisted<Campaign[]>('wala:campaigns', seedCampaigns);
  const [toast, show] = useToast();
  useTitle(`${pageTitle[page]} — ولاء`);

  const current = members.find((m) => m.id === param);
  const update = (next: Member) => setMembers((list) => list.map((m) => (m.id === next.id ? next : m)));
  const section: Page = page === 'member' ? 'members' : page;

  return (
    <div className={x.theme}>
      <header className={x.bar}>
        <div className={x.brand}>
          <span aria-hidden="true"><Icon name="check" size={22} /></span>
          <div>
            <strong>ولاء</strong>
            <small>{SHOP}، فرع حي الملقا</small>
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
        {page === 'design' && <Designer card={card} rules={rules} saveCard={setCard} saveRules={setRules} show={show} />}
        {page === 'cashier' &&
          (param && !current ? (
            <NotFound go={go} href={href} />
          ) : (
            <Cashier members={members} current={current} factor={factorToday(campaigns)} go={go} card={card} rules={rules} update={update} show={show} />
          ))}
        {page === 'members' && <Members members={members} card={card} rules={rules} add={(m) => setMembers((l) => [m, ...l])} go={go} href={href} show={show} />}
        {page === 'member' &&
          (current ? (
            <Profile
              key={current.id}
              member={current}
              card={card}
              go={go}
              href={href}
              remove={() => {
                setMembers((l) => l.filter((m) => m.id !== current.id));
                go('members');
                show('حُذف العضو');
              }}
            />
          ) : (
            <NotFound go={go} href={href} />
          ))}
        {page === 'campaigns' && <Campaigns list={campaigns} setList={setCampaigns} show={show} />}
        {page === 'stats' && <Stats members={members} card={card} update={update} go={go} href={href} show={show} />}
      </main>
      <Toast toast={toast} />
    </div>
  );
}
