import '@fontsource/cairo/400.css';
import '@fontsource/cairo/600.css';
import '@fontsource/cairo/700.css';
import '@fontsource/cairo/800.css';
import '@fontsource/lalezar/400.css';
import { useEffect, useState, type FormEvent } from 'react';
import x from './luhum.module.css';
import { Empty, PhoneStage, TabBar, arCount, gDate, hijri, sar, timeLabel, usePending } from '../gulf';
import { Icon } from '../icons';
import { addDays, todayIso, usePersisted, useRoute, useTitle, useToast } from '../kit';
import { Dialog, Link, Toast, s } from '../ui';

const PAGES = ['cut', 'split', 'book', 'orders', 'track'] as const;
type Page = (typeof PAGES)[number];
type Href = (p: Page, param?: string) => string;
type Go = (p: Page, param?: string) => void;

/* ───────── catalog ───────── */
type AnimalId = 'naeimi' | 'harri' | 'sawakni' | 'tais';
type SizeId = 's' | 'm' | 'l';
type CutId = 'neck' | 'shoulder' | 'rack' | 'loin' | 'breast' | 'leg' | 'shank';
type PresetId = 'fridge' | 'mandi' | 'grill';
type Pack = 'bags' | 'trays';

const ANIMALS: { id: AnimalId; name: string; note: string; price: Record<SizeId, number> }[] = [
  { id: 'naeimi', name: 'نعيمي', note: 'لحم طري ودهن متوازن', price: { s: 1350, m: 1650, l: 1980 } },
  { id: 'harri', name: 'حري', note: 'نكهة أقوى ودهن أقل', price: { s: 1180, m: 1420, l: 1700 } },
  { id: 'sawakni', name: 'سواكني', note: 'اقتصادي للولائم الكبيرة', price: { s: 890, m: 1090, l: 1320 } },
  { id: 'tais', name: 'تيس محلي', note: 'قليل الدهن', price: { s: 820, m: 1040, l: 1260 } },
];

const SIZES: { id: SizeId; label: string; range: string; kg: number; serves: string }[] = [
  { id: 's', label: 'صغير', range: '9 إلى 11', kg: 10, serves: '8 أشخاص' },
  { id: 'm', label: 'وسط', range: '13 إلى 15', kg: 14, serves: '12 شخصاً' },
  { id: 'l', label: 'كبير', range: '17 إلى 19', kg: 18, serves: '16 شخصاً' },
];

const CUTS: { id: CutId; name: string; share: number; styles: string[]; preset: Record<PresetId, number> }[] = [
  { id: 'neck', name: 'الرقبة', share: 0.08, styles: ['مفصلة', 'صحيحة', 'قطع صغيرة'], preset: { fridge: 0, mandi: 1, grill: 0 } },
  { id: 'shoulder', name: 'الكتف', share: 0.2, styles: ['قطع للمرق', 'صحيح', 'أنصاف', 'مفروم'], preset: { fridge: 0, mandi: 2, grill: 3 } },
  { id: 'rack', name: 'الريش', share: 0.11, styles: ['ريش مفردة', 'شريحة كاملة', 'قطع مع العظم'], preset: { fridge: 2, mandi: 1, grill: 0 } },
  { id: 'loin', name: 'الظهر', share: 0.1, styles: ['قطع مع العظم', 'شرائح ستيك', 'صحيح'], preset: { fridge: 0, mandi: 2, grill: 1 } },
  { id: 'breast', name: 'الصدر', share: 0.13, styles: ['قطع صغيرة', 'صحيح للحشي', 'مربعات'], preset: { fridge: 0, mandi: 1, grill: 2 } },
  { id: 'leg', name: 'الفخذ', share: 0.28, styles: ['قطع متوسطة', 'صحيح', 'شرائح', 'مكعبات كباب'], preset: { fridge: 0, mandi: 1, grill: 3 } },
  { id: 'shank', name: 'الموزات', share: 0.1, styles: ['صحيحة', 'مقطعة حلقات', 'مع الفخذ'], preset: { fridge: 1, mandi: 0, grill: 1 } },
];

const PRESETS: { id: PresetId; label: string; hint: string }[] = [
  { id: 'fridge', label: 'للثلاجة', hint: 'قطع يومية للمرق' },
  { id: 'mandi', label: 'للمندي', hint: 'قطع كبيرة' },
  { id: 'grill', label: 'للشوي', hint: 'ريش وكباب' },
];

const stylesOf = (p: PresetId) => Object.fromEntries(CUTS.map((c) => [c.id, c.styles[c.preset[p]]])) as Record<CutId, string>;

const CHARITIES = [
  { id: 'sanabel', name: 'جمعية سنابل الحي' },
  { id: 'ghadeer', name: 'مطبخ الغدير الخيري' },
  { id: 'driver', name: 'يوزعها المندوب على الأسر المسجلة' },
];

const OCCASIONS = ['ثلاجة البيت', 'عقيقة', 'وليمة', 'ضيوف', 'مناسبة أخرى'];
const SLOTS = [8 * 60, 11 * 60, 14 * 60, 17 * 60];
const DISTRICTS = ['النرجس', 'الياسمين', 'الملقا', 'الروضة', 'العارض'];
const STAGES = [
  { label: 'استلمنا الطلب', note: 'راجع الجزار تفاصيل التقطيع' },
  { label: 'تجهيز الذبيحة', note: 'تجهيز ووزن في الملحمة' },
  { label: 'التقطيع', note: 'حسب خريطة القطع التي اخترتها' },
  { label: 'التغليف', note: 'كل حصة بملصق منفصل' },
  { label: 'في الطريق', note: 'المندوب يحمل صندوقاً مبرداً' },
  { label: 'وصل', note: 'سلمنا الحصص' },
];
const LAST = STAGES.length - 1;

/* ───────── state ───────── */
interface Draft {
  animal: AnimalId;
  size: SizeId;
  qty: number;
  styles: Record<CutId, string>;
  organs: boolean;
  head: boolean;
  pack: Pack;
  packKg: number;
  gift: number;
  charity: number;
  giftName: string;
  giftPhone: string;
  charityId: string;
  occasion: string;
  day: number;
  slot: number;
}
interface Contact {
  name: string;
  phone: string;
  district: string;
  street: string;
}
interface Order extends Contact {
  no: string;
  draft: Draft;
  date: string;
  stage: number;
  total: number;
}

const SEED_DRAFT: Draft = {
  animal: 'naeimi',
  size: 'm',
  qty: 1,
  styles: stylesOf('fridge'),
  organs: true,
  head: false,
  pack: 'bags',
  packKg: 1,
  gift: 25,
  charity: 25,
  giftName: '',
  giftPhone: '',
  charityId: 'sanabel',
  occasion: 'ثلاجة البيت',
  day: 1,
  slot: SLOTS[1],
};

const SEED_CONTACT: Contact = { name: 'فيصل الدوسري', phone: '0551234870', district: 'النرجس', street: 'شارع 24، فيلا 7' };

const kgOf = (d: Draft) => SIZES.find((z) => z.id === d.size)!.kg * d.qty;
const animalOf = (d: Draft) => ANIMALS.find((a) => a.id === d.animal)!;
const homePct = (d: Draft) => 100 - d.gift - d.charity;

function sharesOf(d: Draft) {
  const kg = kgOf(d);
  return [
    { id: 'home', label: 'البيت', pct: homePct(d) },
    { id: 'gift', label: 'هدية', pct: d.gift },
    { id: 'charity', label: 'صدقة', pct: d.charity },
  ].map((p) => {
    const w = Math.round((kg * p.pct) / 10) / 10;
    return { ...p, kg: w, packs: Math.ceil(w / d.packKg) };
  });
}

function billOf(d: Draft) {
  const meat = animalOf(d).price[d.size] * d.qty;
  const packs = sharesOf(d).reduce((a, p) => a + p.packs, 0);
  const packing = Math.round(packs * (d.pack === 'trays' ? 3 : 1.5));
  const delivery = 35 + (d.gift > 0 ? 25 : 0);
  const vat = Math.round((meat + packing + delivery) * 0.15 * 100) / 100;
  return { meat, packs, packing, delivery, vat, total: meat + packing + delivery + vat };
}

const money = (n: number) => sar(n, Number.isInteger(n) ? 0 : 2);
const giftReady = (d: Draft) => d.gift === 0 || (d.giftName.trim().length >= 2 && /^05\d{8}$/.test(d.giftPhone));
const headsLabel = (n: number) => arCount(n, 'ذبيحة واحدة', 'ذبيحتان', 'ذبائح', 'ذبيحة');

function seedOrders(): Order[] {
  const list: Omit<Order, 'total'>[] = [
    {
      ...SEED_CONTACT,
      no: 'LH-3082',
      date: todayIso(),
      stage: 2,
      draft: { ...SEED_DRAFT, size: 's', styles: stylesOf('mandi'), occasion: 'ضيوف', giftName: 'أم سلطان', giftPhone: '0507781234', day: 0 },
    },
    {
      ...SEED_CONTACT,
      no: 'LH-2960',
      date: addDays(todayIso(), -18),
      stage: LAST,
      draft: { ...SEED_DRAFT, animal: 'harri', qty: 1, size: 'l', gift: 0, charity: 30, occasion: 'وليمة', styles: stylesOf('grill'), pack: 'trays' },
    },
  ];
  return list.map((o) => ({ ...o, total: billOf(o.draft).total }));
}

/* ───────── cut map ───────── */
const OUTLINE =
  'M60 92C66 70 90 62 120 64L225 62C245 58 260 40 278 34C292 30 300 36 306 44L336 66C340 74 334 82 324 80L302 78C290 100 282 124 262 146C256 158 252 166 248 170L244 222H228L225 172C200 178 160 178 125 172L112 178L106 222H90L86 176C66 166 52 140 54 116C55 106 57 98 60 92Z';

const REGIONS: Record<CutId, { points: string; tx: number; ty: number }> = {
  leg: { points: '40,40 122,40 122,140 108,178 40,178', tx: 88, ty: 116 },
  loin: { points: '122,40 170,40 170,118 122,118', tx: 146, ty: 94 },
  rack: { points: '170,40 222,40 222,118 170,118', tx: 196, ty: 94 },
  breast: { points: '122,118 222,118 222,178 108,178 122,140', tx: 168, ty: 150 },
  shoulder: { points: '222,40 244,40 244,54 274,130 258,178 222,178', tx: 243, ty: 134 },
  neck: { points: '244,54 278,20 302,82 274,130', tx: 272, ty: 80 },
  shank: { points: '40,178 320,178 320,232 40,232', tx: 167, ty: 208 },
};

function CutMap({ selected, custom, onPick }: { selected: CutId; custom: Set<CutId>; onPick: (c: CutId) => void }) {
  return (
    <svg className={x.map} viewBox="40 20 310 210" role="img" aria-label={`خريطة القطع، المحدد ${CUTS.find((c) => c.id === selected)!.name}`}>
      <defs>
        <clipPath id="luhum-body">
          <path d={OUTLINE} />
        </clipPath>
      </defs>
      <path d="M128 170L124 214H138L146 172ZM206 174L208 214H222L220 174Z" className={x.backLeg} />
      <g clipPath="url(#luhum-body)">
        {CUTS.map((c) => (
          <polygon
            key={c.id}
            points={REGIONS[c.id].points}
            className={c.id === selected ? x.regionOn : x.region}
            onClick={() => onPick(c.id)}
          />
        ))}
        <polygon points="278,20 350,20 350,100 302,82" className={x.headPart} />
      </g>
      <path d={OUTLINE} className={x.outline} />
      <circle cx="308" cy="56" r="3" className={x.eye} />
      <path d="M288 36C274 28 270 40 280 48" className={x.outline} />
      {CUTS.map((c) => (
        <g key={c.id} className={c.id === selected ? x.mapLabelOn : x.mapLabel} onClick={() => onPick(c.id)}>
          <text x={REGIONS[c.id].tx} y={REGIONS[c.id].ty} textAnchor="middle">
            {c.name.slice(2)}
          </text>
          {custom.has(c.id) && <circle cx={REGIONS[c.id].tx} cy={REGIONS[c.id].ty + 8} r="3" />}
        </g>
      ))}
    </svg>
  );
}

/* ───────── shared bits ───────── */
function Head({ title, sub }: { title: string; sub: string }) {
  return (
    <header className={x.head}>
      <h1>{title}</h1>
      <p>{sub}</p>
    </header>
  );
}

function NextBar({ label, total, to, go }: { label: string; total: number; to: string; go: () => void }) {
  return (
    <div className={x.nextBar}>
      <div>
        <small>الإجمالي مع الضريبة</small>
        <strong className={s.num}>{money(total)}</strong>
      </div>
      <Link className={`${s.btn} ${s.btnPrimary}`} to={to} go={go}>
        {label}
        <Icon name="arrowL" size={18} />
      </Link>
    </div>
  );
}

type SetDraft = (patch: Partial<Draft>) => void;

/* ───────── cut page ───────── */
function CutPage({ draft, set, href, go }: { draft: Draft; set: SetDraft; href: Href; go: Go }) {
  const [sel, setSel] = useState<CutId>('leg');
  const cut = CUTS.find((c) => c.id === sel)!;
  const active = PRESETS.find((p) => CUTS.every((c) => draft.styles[c.id] === c.styles[c.preset[p.id]]));
  const base = stylesOf(active?.id ?? 'fridge');
  const custom = new Set(CUTS.filter((c) => !active && draft.styles[c.id] !== base[c.id]).map((c) => c.id));
  const size = SIZES.find((z) => z.id === draft.size)!;
  const idx = CUTS.indexOf(cut);

  return (
    <>
      <Head title="فصّل ذبيحتك" sub="اختر النوع والوزن، ثم المس أي جزء لتحدد طريقة قطعه." />

      <section className={x.block} aria-labelledby="lh-animal">
        <h2 id="lh-animal">النوع</h2>
        <div className={x.animals}>
          {ANIMALS.map((a) => (
            <button key={a.id} type="button" className={x.animal} aria-pressed={draft.animal === a.id} onClick={() => set({ animal: a.id })}>
              <strong>{a.name}</strong>
              <small>{a.note}</small>
              <span className={s.num}>{money(a.price[draft.size])}</span>
            </button>
          ))}
        </div>
      </section>

      <section className={x.block} aria-labelledby="lh-size">
        <h2 id="lh-size">وزن اللحم الصافي</h2>
        <div className={x.sizes}>
          {SIZES.map((z) => (
            <button key={z.id} type="button" aria-pressed={draft.size === z.id} onClick={() => set({ size: z.id })}>
              <strong>{z.label}</strong>
              <span>{z.range} كجم</span>
            </button>
          ))}
        </div>
        <div className={x.qtyRow}>
          <p>
            تكفي تقريباً {size.serves} لكل ذبيحة
          </p>
          <div className={x.stepper}>
            <button type="button" aria-label="إنقاص عدد الذبائح" disabled={draft.qty <= 1} onClick={() => set({ qty: draft.qty - 1 })}>
              <Icon name="minus" size={18} />
            </button>
            <strong className={s.num} aria-live="polite" aria-label={headsLabel(draft.qty)}>
              {draft.qty}
            </strong>
            <button type="button" aria-label="زيادة عدد الذبائح" disabled={draft.qty >= 7} onClick={() => set({ qty: draft.qty + 1 })}>
              <Icon name="plus" size={18} />
            </button>
          </div>
        </div>
      </section>

      <section className={x.paper} aria-labelledby="lh-map">
        <h2 id="lh-map">خريطة القطع</h2>
        <div className={x.presets}>
          {PRESETS.map((p) => (
            <button key={p.id} type="button" aria-pressed={active?.id === p.id} onClick={() => set({ styles: stylesOf(p.id) })}>
              <strong>{p.label}</strong>
              <small>{p.hint}</small>
            </button>
          ))}
        </div>
        <CutMap selected={sel} custom={custom} onPick={setSel} />
        <div className={x.cutChips} role="group" aria-label="أجزاء الذبيحة">
          {CUTS.map((c) => (
            <button key={c.id} type="button" aria-pressed={sel === c.id} onClick={() => setSel(c.id)}>
              {c.name}
            </button>
          ))}
        </div>

        <div className={x.tag} key={sel}>
          <div className={x.tagHead}>
            <h3>{cut.name}</h3>
            <span>
              نحو <b className={s.num}>{Math.round(kgOf(draft) * cut.share * 10) / 10}</b> كجم
            </span>
          </div>
          <div className={x.styles} role="group" aria-label={`طريقة قطع ${cut.name}`}>
            {cut.styles.map((st) => (
              <button key={st} type="button" aria-pressed={draft.styles[sel] === st} onClick={() => set({ styles: { ...draft.styles, [sel]: st } })}>
                {draft.styles[sel] === st && <Icon name="check" size={16} />}
                {st}
              </button>
            ))}
          </div>
          <button type="button" className={x.nextCut} onClick={() => setSel(CUTS[(idx + 1) % CUTS.length].id)}>
            الجزء التالي: {CUTS[(idx + 1) % CUTS.length].name}
            <Icon name="chevL" size={16} />
          </button>
        </div>
      </section>

      <section className={x.block} aria-labelledby="lh-extra">
        <h2 id="lh-extra">الملحقات</h2>
        <label className={x.check}>
          <input type="checkbox" checked={draft.organs} onChange={(e) => set({ organs: e.target.checked })} />
          <span>الكبدة والقلب والكلاوي منظفة</span>
        </label>
        <label className={x.check}>
          <input type="checkbox" checked={draft.head} onChange={(e) => set({ head: e.target.checked })} />
          <span>الرأس والمقادم منظفة</span>
        </label>
      </section>

      <NextBar label="التغليف والحصص" total={billOf(draft).total} to={href('split')} go={() => go('split')} />
    </>
  );
}

/* ───────── split page ───────── */
const SPLITS = [
  { label: 'أثلاث', gift: 33, charity: 33 },
  { label: 'للبيت كاملة', gift: 0, charity: 0 },
  { label: 'نصف صدقة', gift: 0, charity: 50 },
];

function SplitPage({ draft, set, href, go }: { draft: Draft; set: SetDraft; href: Href; go: Go }) {
  const [touched, setTouched] = useState(false);
  const shares = sharesOf(draft);
  const nameErr = touched && draft.gift > 0 && draft.giftName.trim().length < 2 ? 'اكتب اسم المهدى إليه' : '';
  const phoneErr = touched && draft.gift > 0 && !/^05\d{8}$/.test(draft.giftPhone) ? 'رقم الجوال من 10 أرقام ويبدأ بـ 05' : '';

  const bump = (who: 'gift' | 'charity', by: number) => {
    const other = who === 'gift' ? draft.charity : draft.gift;
    set({ [who]: Math.max(0, Math.min(100 - other, draft[who] + by)) });
  };

  return (
    <>
      <Head title="التغليف والحصص" sub={`${headsLabel(draft.qty)} بوزن ${kgOf(draft)} كجم تقريباً`} />

      <section className={x.block} aria-labelledby="lh-pack">
        <h2 id="lh-pack">طريقة التغليف</h2>
        <div className={x.packs}>
          <button type="button" aria-pressed={draft.pack === 'bags'} onClick={() => set({ pack: 'bags' })}>
            <svg viewBox="0 0 64 48" aria-hidden="true">
              <path d="M14 8H50L54 42H10ZM14 14H50M24 8L28 14M40 8L36 14" />
            </svg>
            <strong>أكياس مفرغة</strong>
            <small>{money(1.5)} للعبوة، مناسبة للتجميد</small>
          </button>
          <button type="button" aria-pressed={draft.pack === 'trays'} onClick={() => set({ pack: 'trays' })}>
            <svg viewBox="0 0 64 48" aria-hidden="true">
              <path d="M6 16H58L50 38H14ZM12 16L18 10H46L52 16M22 24H42" />
            </svg>
            <strong>أطباق مغلفة</strong>
            <small>{money(3)} للعبوة، جاهزة للتقديم</small>
          </button>
        </div>
        <div className={s.segmented} role="group" aria-label="وزن العبوة الواحدة">
          {[0.5, 1, 2].map((k) => (
            <button key={k} type="button" aria-pressed={draft.packKg === k} onClick={() => set({ packKg: k })}>
              {k === 0.5 ? 'نصف كيلو' : k === 1 ? 'كيلو' : 'كيلوان'}
            </button>
          ))}
        </div>
      </section>

      <section className={x.paper} aria-labelledby="lh-split">
        <h2 id="lh-split">تقسيم الحصص</h2>
        <div className={x.splitPresets}>
          {SPLITS.map((p) => (
            <button key={p.label} type="button" aria-pressed={draft.gift === p.gift && draft.charity === p.charity} onClick={() => set({ gift: p.gift, charity: p.charity })}>
              {p.label}
            </button>
          ))}
        </div>
        <div className={x.scale} role="img" aria-label={shares.map((p) => `${p.label} ${p.kg} كجم`).join('، ')}>
          {shares.map((p) => (p.pct > 0 ? <i key={p.id} data-part={p.id} style={{ flexGrow: p.pct }} /> : null))}
        </div>
        <ul className={x.shares}>
          {shares.map((p) => (
            <li key={p.id}>
              <span className={x.swatch} data-part={p.id} />
              <div>
                <strong>{p.label}</strong>
                <small>
                  <span className={s.num}>{p.kg}</span> كجم في <span className={s.num}>{p.packs}</span> عبوة
                </small>
              </div>
              {p.id === 'home' ? (
                <b className={s.num}>{p.pct}%</b>
              ) : (
                <div className={x.stepper}>
                  <button type="button" aria-label={`إنقاص حصة ${p.label}`} disabled={p.pct <= 0} onClick={() => bump(p.id as 'gift' | 'charity', -5)}>
                    <Icon name="minus" size={18} />
                  </button>
                  <strong className={s.num}>{p.pct}%</strong>
                  <button type="button" aria-label={`زيادة حصة ${p.label}`} disabled={homePct(draft) <= 0} onClick={() => bump(p.id as 'gift' | 'charity', 5)}>
                    <Icon name="plus" size={18} />
                  </button>
                </div>
              )}
            </li>
          ))}
        </ul>
        <p className={x.hint}>حصة البيت هي الباقي بعد الهدية والصدقة.</p>
      </section>

      {draft.gift > 0 && (
        <section className={x.block} aria-labelledby="lh-gift">
          <h2 id="lh-gift">لمن الهدية؟</h2>
          <label className={s.field}>
            الاسم
            <input className={s.input} value={draft.giftName} onChange={(e) => set({ giftName: e.target.value })} aria-invalid={!!nameErr} placeholder="مثال: أبو ريان" />
            {nameErr && <em className={x.err}>{nameErr}</em>}
          </label>
          <label className={s.field}>
            جوال المستلم
            <input className={s.input} value={draft.giftPhone} inputMode="numeric" dir="ltr" maxLength={10} onChange={(e) => set({ giftPhone: e.target.value.replace(/\D/g, '') })} aria-invalid={!!phoneErr} placeholder="05XXXXXXXX" />
            {phoneErr && <em className={x.err}>{phoneErr}</em>}
          </label>
        </section>
      )}

      {draft.charity > 0 && (
        <section className={x.block} aria-labelledby="lh-charity">
          <h2 id="lh-charity">وجهة الصدقة</h2>
          {CHARITIES.map((c) => (
            <label key={c.id} className={x.check}>
              <input type="radio" name="lh-charity" checked={draft.charityId === c.id} onChange={() => set({ charityId: c.id })} />
              <span>{c.name}</span>
            </label>
          ))}
        </section>
      )}

      {!giftReady(draft) && touched && (
        <p className={x.alert} role="alert">
          أكمل بيانات مستلم الهدية قبل المتابعة.
        </p>
      )}
      <div className={x.nextBar}>
        <div>
          <small>الإجمالي مع الضريبة</small>
          <strong className={s.num}>{money(billOf(draft).total)}</strong>
        </div>
        <button type="button" className={`${s.btn} ${s.btnPrimary}`} onClick={() => (giftReady(draft) ? go('book') : setTouched(true))}>
          اختيار الموعد
          <Icon name="arrowL" size={18} />
        </button>
      </div>
      <Link className={x.backLink} to={href('cut')} go={() => go('cut')}>
        <Icon name="arrowR" size={16} />
        تعديل التقطيع
      </Link>
    </>
  );
}

/* ───────── book page ───────── */
const slotFull = (day: number, slot: number) => (day === 0 && slot < SLOTS[2]) || (day * 7 + Math.floor(slot / 180)) % 5 === 1;

function BookPage({
  draft,
  set,
  contact,
  setContact,
  onPlace,
  href,
  go,
}: {
  draft: Draft;
  set: SetDraft;
  contact: Contact;
  setContact: (c: Contact) => void;
  onPlace: () => void;
  href: Href;
  go: Go;
}) {
  const [touched, setTouched] = useState(false);
  const [pending, run] = usePending();
  const date = addDays(todayIso(), draft.day);
  const bill = billOf(draft);
  const errors = {
    name: contact.name.trim().length < 2 ? 'اكتب اسمك' : '',
    phone: /^05\d{8}$/.test(contact.phone) ? '' : 'رقم الجوال من 10 أرقام ويبدأ بـ 05',
    street: contact.street.trim().length < 5 ? 'اكتب الشارع ورقم المبنى' : '',
    slot: slotFull(draft.day, draft.slot) ? 'هذا الوقت محجوز، اختر وقتاً آخر' : '',
  };
  const valid = !Object.values(errors).some(Boolean);

  const submit = (e: FormEvent) => {
    e.preventDefault();
    setTouched(true);
    if (valid && giftReady(draft)) run(onPlace, 900);
  };

  return (
    <form onSubmit={submit} noValidate>
      <Head title="الموعد والتوصيل" sub={`${gDate(date, { weekday: 'long', day: 'numeric', month: 'long' })}، الموافق ${hijri(date)}`} />

      <section className={x.block} aria-labelledby="lh-occ">
        <h2 id="lh-occ">المناسبة</h2>
        <div className={x.chips}>
          {OCCASIONS.map((o) => (
            <button key={o} type="button" aria-pressed={draft.occasion === o} onClick={() => set({ occasion: o })}>
              {o}
            </button>
          ))}
        </div>
      </section>

      <section className={x.block} aria-labelledby="lh-day">
        <h2 id="lh-day">يوم التسليم</h2>
        <div className={x.days}>
          {Array.from({ length: 10 }, (_, i) => {
            const iso = addDays(todayIso(), i);
            return (
              <button key={iso} type="button" aria-pressed={draft.day === i} onClick={() => set({ day: i })}>
                <small>{i === 0 ? 'اليوم' : gDate(iso, { weekday: 'long' })}</small>
                <strong className={s.num}>{gDate(iso, { day: 'numeric' })}</strong>
                <small>{gDate(iso, { month: 'short' })}</small>
              </button>
            );
          })}
        </div>
        <div className={x.slots} role="group" aria-label="وقت التسليم">
          {SLOTS.map((t) => {
            const full = slotFull(draft.day, t);
            return (
              <button key={t} type="button" disabled={full} aria-pressed={draft.slot === t && !full} onClick={() => set({ slot: t })}>
                {timeLabel(t)}
                {full && <small>محجوز</small>}
              </button>
            );
          })}
        </div>
        {errors.slot && <em className={x.err}>{errors.slot}</em>}
      </section>

      <section className={x.block} aria-labelledby="lh-addr">
        <h2 id="lh-addr">العنوان في الرياض</h2>
        <label className={s.field}>
          الاسم
          <input className={s.input} value={contact.name} onChange={(e) => setContact({ ...contact, name: e.target.value })} aria-invalid={touched && !!errors.name} />
          {touched && errors.name && <em className={x.err}>{errors.name}</em>}
        </label>
        <label className={s.field}>
          الجوال
          <input className={s.input} value={contact.phone} dir="ltr" inputMode="numeric" maxLength={10} onChange={(e) => setContact({ ...contact, phone: e.target.value.replace(/\D/g, '') })} aria-invalid={touched && !!errors.phone} />
          {touched && errors.phone && <em className={x.err}>{errors.phone}</em>}
        </label>
        <label className={s.field}>
          الحي
          <select className={s.input} value={contact.district} onChange={(e) => setContact({ ...contact, district: e.target.value })}>
            {DISTRICTS.map((d) => (
              <option key={d}>{d}</option>
            ))}
          </select>
        </label>
        <label className={s.field}>
          الشارع والمبنى
          <input className={s.input} value={contact.street} onChange={(e) => setContact({ ...contact, street: e.target.value })} aria-invalid={touched && !!errors.street} />
          {touched && errors.street && <em className={x.err}>{errors.street}</em>}
        </label>
      </section>

      <section className={x.receipt} aria-labelledby="lh-bill">
        <h2 id="lh-bill">الفاتورة</h2>
        <dl>
          <div>
            <dt>
              {animalOf(draft).name} × <span className={s.num}>{draft.qty}</span>
            </dt>
            <dd className={s.num}>{money(bill.meat)}</dd>
          </div>
          <div>
            <dt>
              التغليف، <span className={s.num}>{bill.packs}</span> عبوة
            </dt>
            <dd className={s.num}>{money(bill.packing)}</dd>
          </div>
          <div>
            <dt>التوصيل المبرد</dt>
            <dd className={s.num}>{money(bill.delivery)}</dd>
          </div>
          <div>
            <dt>ضريبة القيمة المضافة 15%</dt>
            <dd className={s.num}>{money(bill.vat)}</dd>
          </div>
          <div className={x.total}>
            <dt>الإجمالي</dt>
            <dd className={s.num}>{money(bill.total)}</dd>
          </div>
        </dl>
        <p className={x.hint}>الدفع عند الاستلام. نموذج تجريبي بلا دفع حقيقي.</p>
      </section>

      {!giftReady(draft) && (
        <p className={x.alert} role="alert">
          بيانات مستلم الهدية ناقصة.{' '}
          <Link to={href('split')} go={() => go('split')}>
            أكملها
          </Link>
        </p>
      )}
      {touched && !valid && (
        <p className={x.alert} role="alert">
          راجع الحقول المشار إليها أعلاه.
        </p>
      )}
      <button type="submit" className={`${s.btn} ${s.btnPrimary} ${x.wide}`} disabled={pending || !giftReady(draft)}>
        {pending ? 'نرسل الطلب إلى الملحمة…' : 'تأكيد الطلب'}
      </button>
    </form>
  );
}

/* ───────── orders page ───────── */
function OrdersPage({ orders, href, go }: { orders: Order[]; href: Href; go: Go }) {
  const [filter, setFilter] = useState<'open' | 'done'>('open');
  const list = orders.filter((o) => (filter === 'done' ? o.stage === LAST : o.stage < LAST));
  return (
    <>
      <Head title="طلباتي" sub="تابع التجهيز أو أعد طلباً سابقاً." />
      <div className={`${s.segmented} ${x.filter}`} role="group" aria-label="تصفية الطلبات">
        <button type="button" aria-pressed={filter === 'open'} onClick={() => setFilter('open')}>
          قيد التنفيذ
        </button>
        <button type="button" aria-pressed={filter === 'done'} onClick={() => setFilter('done')}>
          المسلّمة
        </button>
      </div>
      {list.length === 0 ? (
        <Empty
          icon="receipt"
          title={filter === 'open' ? 'لا توجد طلبات قيد التنفيذ' : 'لم يصل أي طلب بعد'}
          hint="ابدأ من خريطة القطع."
          action={
            <Link className={`${s.btn} ${s.btnPrimary}`} to={href('cut')} go={() => go('cut')}>
              فصّل ذبيحة
            </Link>
          }
        />
      ) : (
        <ul className={x.orders}>
          {list.map((o) => (
            <li key={o.no}>
              <Link to={href('track', o.no)} go={() => go('track', o.no)} className={x.order}>
                <div className={x.orderTop}>
                  <strong>
                    {animalOf(o.draft).name}، {o.draft.occasion}
                  </strong>
                  <span className={x.stamp} data-done={o.stage === LAST}>
                    {STAGES[o.stage].label}
                  </span>
                </div>
                <p>
                  {gDate(o.date)} الساعة {timeLabel(o.draft.slot)}
                </p>
                <div className={x.orderTop}>
                  <small dir="ltr">{o.no}</small>
                  <b className={s.num}>{money(o.total)}</b>
                </div>
              </Link>
            </li>
          ))}
        </ul>
      )}
    </>
  );
}

/* ───────── track page ───────── */
function TrackPage({
  order,
  advance,
  onCancel,
  onReorder,
  href,
  go,
}: {
  order: Order | undefined;
  advance: (no: string) => void;
  onCancel: (no: string) => void;
  onReorder: (o: Order) => void;
  href: Href;
  go: Go;
}) {
  const [running, setRunning] = useState(false);
  const no = order?.no;
  const done = order?.stage === LAST;

  useEffect(() => {
    if (!running || !no || done) return;
    const t = setInterval(() => advance(no), 3000);
    return () => clearInterval(t);
  }, [running, no, done, advance]);

  if (!order) {
    return (
      <>
        <Head title="الطلب غير موجود" sub="ربما أُلغي الطلب أو تغير رقمه." />
        <Empty
          icon="search"
          title="لا يوجد طلب بهذا الرقم"
          action={
            <Link className={`${s.btn} ${s.btnPrimary}`} to={href('orders')} go={() => go('orders')}>
              العودة إلى طلباتي
            </Link>
          }
        />
      </>
    );
  }

  const d = order.draft;
  return (
    <>
      <Link className={x.backLink} to={href('orders')} go={() => go('orders')}>
        <Icon name="arrowR" size={16} />
        طلباتي
      </Link>
      <Head title={STAGES[order.stage].label} sub={`${gDate(order.date)} الساعة ${timeLabel(d.slot)}، حي ${order.district}`} />

      {!done && (
        <button type="button" className={`${s.btn} ${x.wide}`} onClick={() => setRunning(!running)}>
          <Icon name={running ? 'pause' : 'play'} size={18} />
          {running ? 'إيقاف المحاكاة' : 'محاكاة مراحل التجهيز'}
        </button>
      )}

      <ol className={x.line} aria-label="مراحل الطلب">
        {STAGES.map((st, i) => (
          <li key={st.label} data-state={i < order.stage || done ? 'done' : i === order.stage ? 'now' : 'next'} aria-current={i === order.stage ? 'step' : undefined}>
            <span>{i < order.stage || done ? <Icon name="check" size={14} /> : i + 1}</span>
            <div>
              <strong>{st.label}</strong>
              <small>{i === order.stage && !done ? `الآن: ${st.note}` : st.note}</small>
            </div>
          </li>
        ))}
      </ol>

      <section className={x.receipt} aria-labelledby="lh-slip">
        <h2 id="lh-slip">ورقة الجزار</h2>
        <p>
          {headsLabel(d.qty)} {animalOf(d).name}، <span className={s.num}>{kgOf(d)}</span> كجم، {d.pack === 'bags' ? 'أكياس مفرغة' : 'أطباق مغلفة'}
        </p>
        <dl>
          {CUTS.map((c) => (
            <div key={c.id}>
              <dt>{c.name}</dt>
              <dd>{d.styles[c.id]}</dd>
            </div>
          ))}
          <div>
            <dt>الملحقات</dt>
            <dd>{[d.organs && 'الكبدة والقلب', d.head && 'الرأس والمقادم'].filter(Boolean).join('، ') || 'بدون'}</dd>
          </div>
        </dl>
        <h3>الحصص</h3>
        <dl>
          {sharesOf(d)
            .filter((p) => p.pct > 0)
            .map((p) => (
              <div key={p.id}>
                <dt>
                  {p.label}
                  {p.id === 'gift' ? `: ${d.giftName}` : ''}
                  {p.id === 'charity' ? `: ${CHARITIES.find((c) => c.id === d.charityId)?.name}` : ''}
                </dt>
                <dd>
                  <span className={s.num}>{p.kg}</span> كجم
                </dd>
              </div>
            ))}
          <div className={x.total}>
            <dt>الإجمالي</dt>
            <dd className={s.num}>{money(order.total)}</dd>
          </div>
        </dl>
      </section>

      <button type="button" className={`${s.btn} ${x.wide}`} onClick={() => onReorder(order)}>
        <Icon name="refresh" size={18} />
        اطلب بنفس التقطيع
      </button>
      {order.stage === 0 && (
        <button type="button" className={`${s.btn} ${s.btnDanger} ${x.wide}`} onClick={() => onCancel(order.no)}>
          إلغاء الطلب
        </button>
      )}
    </>
  );
}

/* ───────── app ───────── */
const TITLES: Record<Page, string> = { cut: 'التقطيع', split: 'الحصص', book: 'الموعد', orders: 'طلباتي', track: 'تتبع الطلب' };

export default function Luhum() {
  const { page, param, go, href } = useRoute('luhum', PAGES, PAGES[0]);
  const [draft, setDraft] = usePersisted<Draft>('luhum:draft', SEED_DRAFT);
  const [contact, setContact] = usePersisted<Contact>('luhum:contact', SEED_CONTACT);
  const [orders, setOrders] = usePersisted<Order[]>('luhum:orders', seedOrders);
  const [cancelNo, setCancelNo] = useState<string | null>(null);
  const [toast, show] = useToast();
  useTitle(`${TITLES[page]} — لحوم`);

  const set: SetDraft = (patch) => setDraft((d) => ({ ...d, ...patch }));

  // stable setter keeps the simulation interval from restarting on each render
  const [advance] = useState(() => (no: string) => setOrders((list) => list.map((o) => (o.no === no ? { ...o, stage: Math.min(LAST, o.stage + 1) } : o))));

  const place = () => {
    const next = orders.reduce((a, o) => Math.max(a, Number(o.no.slice(3))), 3000) + 1;
    const no = `LH-${next}`;
    setOrders((list) => [{ ...contact, no, draft, date: addDays(todayIso(), draft.day), stage: 0, total: billOf(draft).total }, ...list]);
    show('أُرسل طلبك إلى الملحمة');
    go('track', no);
  };

  const reorder = (o: Order) => {
    setDraft({ ...o.draft, day: 1, slot: SLOTS[1] });
    show('نقلنا تقطيعك السابق، عدّل ما تشاء');
    go('cut');
  };

  const cancel = () => {
    setOrders((list) => list.filter((o) => o.no !== cancelNo));
    setCancelNo(null);
    show('أُلغي الطلب');
    go('orders');
  };

  const openCount = orders.filter((o) => o.stage < LAST).length;
  const tab = page === 'track' ? 'orders' : page;

  return (
    <PhoneStage
      className={x.theme}
      scrollKey={`${page}/${param}`}
      aside={
        <div className={x.aside}>
          <p className={x.brand}>لحوم</p>
          <p>ملحمة تفصّل ذبيحتك كما تريد: كل جزء بطريقته، وكل حصة في عبوتها.</p>
        </div>
      }
      tabs={
        <TabBar<Page>
          current={tab}
          href={(p) => href(p)}
          go={(p) => go(p)}
          items={[
            { id: 'cut', label: 'التقطيع', icon: 'sliders' },
            { id: 'split', label: 'الحصص', icon: 'pie' },
            { id: 'book', label: 'الموعد', icon: 'calendar' },
            { id: 'orders', label: 'طلباتي', icon: 'receipt', count: openCount },
          ]}
        />
      }
      overlay={
        <>
          {cancelNo && (
            <Dialog title="إلغاء الطلب؟" onClose={() => setCancelNo(null)}>
              <p>
                سيُحذف الطلب <span dir="ltr">{cancelNo}</span> ولن تجهزه الملحمة.
              </p>
              <div className={x.dialogRow}>
                <button type="button" className={s.btn} onClick={() => setCancelNo(null)}>
                  تراجع
                </button>
                <button type="button" className={`${s.btn} ${s.btnDanger}`} onClick={cancel}>
                  نعم، ألغه
                </button>
              </div>
            </Dialog>
          )}
          <Toast toast={toast} />
        </>
      }
    >
      <main className={x.page}>
        <div className={x.awning}>
          <span>ملحمة لحوم</span>
          <small>الرياض</small>
        </div>
        {page === 'cut' && <CutPage draft={draft} set={set} href={href} go={go} />}
        {page === 'split' && <SplitPage draft={draft} set={set} href={href} go={go} />}
        {page === 'book' && <BookPage draft={draft} set={set} contact={contact} setContact={setContact} onPlace={place} href={href} go={go} />}
        {page === 'orders' && <OrdersPage orders={orders} href={href} go={go} />}
        {page === 'track' && (
          <TrackPage key={param} order={orders.find((o) => o.no === param)} advance={advance} onCancel={setCancelNo} onReorder={reorder} href={href} go={go} />
        )}
      </main>
    </PhoneStage>
  );
}
