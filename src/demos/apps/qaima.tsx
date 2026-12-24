import '@fontsource/tajawal/400.css';
import '@fontsource/tajawal/500.css';
import '@fontsource/tajawal/700.css';
import '@fontsource/noto-naskh-arabic/700.css';
import { useEffect, useRef, useState, type FormEvent, type ReactNode } from 'react';
import { arCount, gDate, sar, usePending } from '../gulf';
import { Icon } from '../icons';
import { addDays, daysBetween, fmt, todayIso, uid, usePersisted, useRoute, useStartBlank, useTitle, useToast } from '../kit';
import { Dialog, Link, Toast } from '../ui';
import x from './qaima.module.css';

const pages = ['menu', 'design', 'tables', 'stats'] as const;
type Page = (typeof pages)[number];

interface Category {
  id: string;
  name: string;
}
interface Item {
  id: string;
  cat: string;
  name: string;
  desc: string;
  price: number;
  kcal?: number;
  soldOut: boolean;
}
interface Menu {
  cats: Category[];
  items: Item[];
}
type ThemeId = 'garden' | 'saffron' | 'night' | 'paper';
interface Brand {
  name: string;
  welcome: string;
  theme: ThemeId;
  layout: 'list' | 'cards';
  showPrices: boolean;
}
interface Table {
  n: number;
  zone: string;
}
/** data[id] holds 7 daily counts; the last one belongs to `date` */
interface Views {
  date: string;
  data: Record<string, number[]>;
}

const seedMenu: Menu = {
  cats: [
    { id: 'hot', name: 'مشروبات ساخنة' },
    { id: 'cold', name: 'مشروبات باردة' },
    { id: 'break', name: 'الفطور' },
    { id: 'sweet', name: 'الحلويات' },
  ],
  items: [
    { id: 'qahwa', cat: 'hot', name: 'قهوة سعودية', desc: 'دلة وسط (6 فناجيل) مع تمر خلاص', price: 28.75, soldOut: false },
    { id: 'karak', cat: 'hot', name: 'كرك بالزعفران', desc: 'شاي بالحليب والهيل والزعفران', price: 12.5, kcal: 180, soldOut: false },
    { id: 'flat', cat: 'hot', name: 'فلات وايت', desc: '', price: 17, kcal: 120, soldOut: false },
    { id: 'mint', cat: 'cold', name: 'ليمون بالنعناع', desc: 'كوب 350 مل', price: 19, kcal: 110, soldOut: false },
    { id: 'icedk', cat: 'cold', name: 'كرك مثلج', desc: '', price: 17, kcal: 210, soldOut: true },
    { id: 'rumman', cat: 'cold', name: 'عصير رمان', desc: 'كوب 350 مل', price: 23, kcal: 160, soldOut: false },
    { id: 'shak', cat: 'break', name: 'شكشوكة بالجبن البلدي مع خبز تنور وزيتون', desc: 'بيض وطماطم وفلفل', price: 34, kcal: 520, soldOut: false },
    { id: 'ful', cat: 'break', name: 'فول بالطحينة', desc: 'مع زيت الزيتون والكمون', price: 22, kcal: 380, soldOut: false },
    { id: 'masoob', cat: 'break', name: 'معصوب بالقشطة', desc: 'موز وخبز وعسل وقشطة', price: 29, kcal: 690, soldOut: true },
    { id: 'luq', cat: 'sweet', name: 'لقيمات', desc: '12 حبة، دبس وسمسم', price: 19.5, kcal: 640, soldOut: false },
    { id: 'kunafa', cat: 'sweet', name: 'كنافة بالقشطة', desc: 'صحن لشخصين مع القطر', price: 32, soldOut: false },
    { id: 'datecake', cat: 'sweet', name: 'كيكة التمر', desc: 'قطعة مع صوص التوفي', price: 24, kcal: 430, soldOut: false },
  ],
};
const seedBrand: Brand = { name: 'مقهى درب الوشم', welcome: 'الفطور يومياً من 6:30 إلى 11:30', theme: 'garden', layout: 'list', showPrices: true };
const zones = ['الصالة', 'العائلات', 'الحوش'];
const seedTables: Table[] = [1, 2, 3, 5, 6, 7, 8, 11, 12, 14].map((n) => ({ n, zone: zones[n <= 3 ? 0 : n <= 8 ? 1 : 2] }));
// typical weekday views per item; a new item has none yet
const baseViews: Record<string, number> = { qahwa: 31, karak: 47, flat: 26, mint: 1, icedk: 8, rumman: 12, shak: 38, ful: 17, masoob: 22, luq: 29, kunafa: 13 };
const seedViews = (): Views => {
  const date = todayIso();
  const data = Object.fromEntries(
    Object.entries(baseViews).map(([id, base], i) => [
      id,
      Array.from({ length: 7 }, (_, d) => {
        const day = new Date(addDays(date, d - 6)).getUTCDay();
        const peak = day === 4 ? 1.5 : day === 5 ? 1.8 : 1;
        const jitter = ((i * 7 + d * 5 + i * d) % 9) - 4;
        return base === 1 ? Number(d === 2 || d === 5) : Math.max(1, Math.round(base * peak) + jitter);
      }),
    ]),
  );
  return { date, data };
};
/** Shift stored days so the last column is always today */
function rollViews(v: Views): Views {
  const today = todayIso();
  const gap = Math.min(7, daysBetween(v.date, today));
  if (gap <= 0) return v;
  return { date: today, data: Object.fromEntries(Object.entries(v.data).map(([id, days]) => [id, [...days.slice(gap), ...Array<number>(gap).fill(0)]])) };
}

const price = (n: number) => sar(n, Number.isInteger(n) ? 0 : 2);
const toLatin = (v: string) => v.replace(/[٠-٩۰-۹]/g, (c) => String(c.charCodeAt(0) & 0xf));
const toNum = (v: string) => {
  const clean = toLatin(v.trim()).replace(/[,٫]/g, '.');
  return clean ? Number(clean) : NaN;
};
const fold = (v: string) => v.replace(/[\u064B-\u0652]/g, '').replace(/[أإآ]/g, 'ا').replace(/ة/g, 'ه').replace(/ى/g, 'ي').toLowerCase();

/** One line per entry: a line that ends with a price is an item, otherwise it names a category */
function parseList(text: string): { menu: Menu; skipped: string[] } {
  const menu: Menu = { cats: [], items: [] };
  const skipped: string[] = [];
  let current = '';
  const useCat = (name: string) => {
    let found = menu.cats.find((c) => c.name === name);
    if (!found) {
      found = { id: uid(), name };
      menu.cats.push(found);
    }
    current = found.id;
  };
  for (const raw of text.split('\n')) {
    const line = raw.trim();
    if (!line) continue;
    const m = toLatin(line).match(/^(.*?)(?:\s*[-–:]\s*|\s+)(\d+(?:[.,٫]\d+)?)\s*(?:ر\.?\s?س\.?|ريال)?$/);
    if (m) {
      const name = m[1].trim();
      const value = toNum(m[2]);
      if (name.length < 2 || name.length > 60 || !(value > 0 && value <= 999)) skipped.push(line);
      else {
        if (!current) useCat('الأصناف');
        menu.items.push({ id: uid(), cat: current, name, desc: '', price: value, soldOut: false });
      }
    } else if (/^\d+([.,٫]\d+)?$/.test(toLatin(line)) || line.length < 2 || line.length > 30) skipped.push(line);
    else useCat(line);
  }
  return { menu, skipped };
}

/** Put a deleted record back where it was, unless it already exists */
function insertAt<T>(list: T[], item: T, at: number, same: (a: T) => boolean): T[] {
  return list.some(same) ? list : [...list.slice(0, at), item, ...list.slice(at)];
}
const merge = <T,>(now: T[], old: T[], key: (a: T) => string | number) => [...old.filter((o) => !now.some((n) => key(n) === key(o))), ...now];

const themes: { id: ThemeId; name: string }[] = [
  { id: 'garden', name: 'أخضر' },
  { id: 'saffron', name: 'أصفر' },
  { id: 'night', name: 'ليلي' },
  { id: 'paper', name: 'أبيض' },
];

const navItems: { id: Page; label: string }[] = [
  { id: 'menu', label: 'المنيو' },
  { id: 'design', label: 'الشكل' },
  { id: 'tables', label: 'الطاولات' },
  { id: 'stats', label: 'المشاهدات' },
];

const total = (v: number[] | undefined) => (v ? v.reduce((a, b) => a + b, 0) : 0);
const views7 = (n: number) => arCount(n, 'مشاهدة واحدة', 'مشاهدتان', 'مشاهدات', 'مشاهدة');

function move<T>(list: T[], from: number, to: number): T[] {
  if (from === to || from < 0 || to < 0 || to >= list.length) return list;
  const next = list.slice();
  const [it] = next.splice(from, 1);
  next.splice(to, 0, it);
  return next;
}

/** يبدّل ترتيب صنفين داخل نفس القسم دون لمس بقية الأقسام */
function moveItem(menu: Menu, id: string, overId: string): Menu {
  const from = menu.items.findIndex((i) => i.id === id);
  const to = menu.items.findIndex((i) => i.id === overId);
  if (from < 0 || to < 0 || menu.items[from].cat !== menu.items[to].cat) return menu;
  return { ...menu, items: move(menu.items, from, to) };
}

/* ───────── معاينة هاتف الزبون ───────── */
function Phone({ menu, brand, table, onView, onClearTable }: { menu: Menu; brand: Brand; table: number | null; onView: (id: string) => void; onClearTable: () => void }) {
  const [cat, setCat] = useState('');
  const [open, setOpen] = useState('');
  const active = menu.cats.some((c) => c.id === cat) ? cat : (menu.cats[0]?.id ?? '');
  const list = menu.items.filter((i) => i.cat === active);
  const item = menu.items.find((i) => i.id === open);
  return (
    <section className={x.device} aria-label="معاينة منيو الزبون">
      <div className={x.screen} data-look={brand.theme}>
        <header className={x.mHead}>
          <h2>{brand.name || 'اسم المكان'}</h2>
          <p>{brand.welcome}</p>
          {table !== null && (
            <span className={x.mTable}>
              طاولة {table}
              <button type="button" aria-label="أزل رقم الطاولة" onClick={onClearTable}>
                ×
              </button>
            </span>
          )}
        </header>
        <div className={x.mCats} role="group" aria-label="أقسام المنيو">
          {menu.cats.map((c) => (
            <button key={c.id} type="button" aria-pressed={c.id === active} onClick={() => (setCat(c.id), setOpen(''))}>
              {c.name}
            </button>
          ))}
        </div>
        <ul className={brand.layout === 'cards' ? x.mCards : x.mList}>
          {list.map((i) => (
            <li key={i.id} data-out={i.soldOut || undefined}>
              <button
                type="button"
                onClick={() => {
                  setOpen(i.id);
                  onView(i.id);
                }}
              >
                <span className={x.mLine}>
                  <span className={x.mName}>{i.name}</span>
                  {i.soldOut ? (
                    <span className={x.mOut}>نفد</span>
                  ) : (
                    brand.showPrices && (
                      <>
                        <span className={x.leader} aria-hidden="true" />
                        <span className={x.mPrice}>{price(i.price)}</span>
                      </>
                    )
                  )}
                </span>
                {i.desc && <span className={x.mDesc}>{i.desc}</span>}
                {i.kcal !== undefined && <span className={x.mKcal}>{i.kcal} سعرة</span>}
              </button>
            </li>
          ))}
        </ul>
        {list.length === 0 && <p className={x.mEmpty}>لا توجد أصناف في هذا القسم بعد.</p>}
        {brand.showPrices && <p className={x.mVat}>الأسعار تشمل ضريبة القيمة المضافة 15%</p>}
      </div>
      {item && (
        <div className={x.peek} data-look={brand.theme} role="group" aria-label={`تفاصيل ${item.name}`}>
          <h3>{item.name}</h3>
          {item.desc && <p>{item.desc}</p>}
          {item.kcal !== undefined && <p>{item.kcal} سعرة</p>}
          <strong>{item.soldOut ? 'نفدت الكمية اليوم' : brand.showPrices ? price(item.price) : 'السعر عند النادل'}</strong>
          <button type="button" onClick={() => setOpen('')}>
            إغلاق
          </button>
        </div>
      )}
    </section>
  );
}

/** عمود المحتوى بجانب المعاينة، وعلى الشاشات الضيقة يتبدلان */
function Split({ children, phone, preview }: { children: ReactNode; phone: ReactNode; preview?: boolean }) {
  const [view, setView] = useState<'edit' | 'preview'>(preview ? 'preview' : 'edit');
  return (
    <div className={x.split} data-view={view}>
      <div className={x.switch} role="group" aria-label="طريقة العرض">
        <button type="button" aria-pressed={view === 'edit'} onClick={() => setView('edit')}>
          التعديل
        </button>
        <button type="button" aria-pressed={view === 'preview'} onClick={() => setView('preview')}>
          المعاينة
        </button>
      </div>
      <div className={x.editCol}>{children}</div>
      <div className={x.phoneCol}>{phone}</div>
    </div>
  );
}

/* ───────── نماذج ───────── */
function ItemDialog({ item, cats, cat, onSave, onClose }: { item: Item | null; cats: Category[]; cat: string; onSave: (i: Item) => void; onClose: () => void }) {
  const [name, setName] = useState(item?.name ?? '');
  const [desc, setDesc] = useState(item?.desc ?? '');
  const [cost, setCost] = useState(item ? String(item.price) : '');
  const [kcal, setKcal] = useState(item?.kcal !== undefined ? String(item.kcal) : '');
  const [catId, setCatId] = useState(item?.cat ?? cat);
  const [tried, setTried] = useState(false);
  const [pending, run] = usePending();
  const value = toNum(cost);
  const cal = toNum(kcal);
  const kcalErr = kcal.trim() && !(Number.isInteger(cal) && cal >= 0 && cal <= 3000) ? 'أدخل السعرات بالأرقام بين 0 و3000.' : '';
  const nameErr = name.trim().length < 2 ? 'اكتب اسم الصنف بحرفين على الأقل.' : '';
  const priceErr = !Number.isFinite(value) || value <= 0 || value > 999 ? 'أدخل سعراً بالأرقام بين 1 و999.' : '';
  const submit = (e: FormEvent) => {
    e.preventDefault();
    setTried(true);
    if (nameErr || priceErr || kcalErr) return;
    run(() => onSave({ id: item?.id ?? uid(), cat: catId, name: name.trim(), desc: desc.trim(), price: value, kcal: kcal.trim() ? cal : undefined, soldOut: item?.soldOut ?? false }), 450);
  };
  return (
    <Dialog title={item ? 'تعديل الصنف' : 'صنف جديد'} onClose={onClose}>
      <form className={x.stack} onSubmit={submit} noValidate>
        <label className={x.field}>
          <span>اسم الصنف</span>
          <input className={x.input} value={name} maxLength={60} onChange={(e) => setName(e.target.value)} aria-invalid={tried && !!nameErr} />
          {tried && nameErr && <em className={x.err}>{nameErr}</em>}
        </label>
        <label className={x.field}>
          <span>وصف قصير (اختياري)</span>
          <input className={x.input} value={desc} maxLength={80} onChange={(e) => setDesc(e.target.value)} />
        </label>
        <label className={x.field}>
          <span>السعر بالريال</span>
          <input className={x.input} inputMode="decimal" value={cost} onChange={(e) => setCost(e.target.value)} aria-invalid={tried && !!priceErr} />
          {tried && priceErr && <em className={x.err}>{priceErr}</em>}
        </label>
        <label className={x.field}>
          <span>القسم</span>
          <select className={x.input} value={catId} onChange={(e) => setCatId(e.target.value)}>
            {cats.map((c) => (
              <option key={c.id} value={c.id}>
                {c.name}
              </option>
            ))}
          </select>
        </label>
        <label className={x.field}>
          <span>السعرات (اختياري)</span>
          <input className={x.input} inputMode="numeric" value={kcal} onChange={(e) => setKcal(e.target.value)} aria-invalid={tried && !!kcalErr} />
          {tried && kcalErr && <em className={x.err}>{kcalErr}</em>}
        </label>
        <div className={x.row}>
          <button type="submit" className={x.btnPrimary} disabled={pending}>
            {pending ? 'جارٍ الحفظ…' : 'احفظ'}
          </button>
          <button type="button" className={x.btn} onClick={onClose}>
            إلغاء
          </button>
        </div>
      </form>
    </Dialog>
  );
}

function CatDialog({ cat, taken, onSave, onClose }: { cat: Category | null; taken: string[]; onSave: (name: string) => void; onClose: () => void }) {
  const [name, setName] = useState(cat?.name ?? '');
  const [tried, setTried] = useState(false);
  const clean = name.trim();
  const err = clean.length < 2 ? 'اكتب اسم القسم بحرفين على الأقل.' : clean !== cat?.name && taken.includes(clean) ? 'يوجد قسم بهذا الاسم.' : '';
  return (
    <Dialog title={cat ? 'تسمية القسم' : 'قسم جديد'} onClose={onClose}>
      <form
        className={x.stack}
        noValidate
        onSubmit={(e) => {
          e.preventDefault();
          setTried(true);
          if (!err) onSave(clean);
        }}
      >
        <label className={x.field}>
          <span>اسم القسم</span>
          <input className={x.input} value={name} maxLength={30} onChange={(e) => setName(e.target.value)} aria-invalid={tried && !!err} />
          {tried && err && <em className={x.err}>{err}</em>}
        </label>
        <div className={x.row}>
          <button type="submit" className={x.btnPrimary}>
            احفظ
          </button>
          <button type="button" className={x.btn} onClick={onClose}>
            إلغاء
          </button>
        </div>
      </form>
    </Dialog>
  );
}

function Grip() {
  return (
    <svg width="14" height="20" viewBox="0 0 14 20" aria-hidden="true" fill="currentColor">
      {[4, 10, 16].map((y) => (
        <g key={y}>
          <circle cx="4" cy={y} r="1.7" />
          <circle cx="10" cy={y} r="1.7" />
        </g>
      ))}
    </svg>
  );
}

/* ───────── المحرر ───────── */
interface EditorProps {
  menu: Menu;
  setMenu: (fn: (m: Menu) => Menu) => void;
  catId: string;
  href: (p: Page, param?: string) => string;
  go: (p: Page, param?: string) => void;
  notify: (text: string, tone?: 'ok' | 'err') => void;
  onDeleted: (label: string, restore: () => void) => void;
  brand: Brand;
}

function Editor({ menu, setMenu, catId, href, go, notify, onDeleted, brand }: EditorProps) {
  const [editing, setEditing] = useState<Item | 'new' | null>(null);
  const [catForm, setCatForm] = useState<'new' | 'rename' | null>(null);
  const [confirm, setConfirm] = useState(false);
  const [q, setQ] = useState('');
  const [drag, setDrag] = useState('');
  const [paste, setPaste] = useState('');
  const [pasteTried, setPasteTried] = useState(false);
  const [skipped, setSkipped] = useState<string[]>([]);
  const setter = useRef(setMenu);
  setter.current = setMenu;

  useEffect(() => {
    if (!drag) return;
    const onMove = (e: PointerEvent) => {
      const over = document.elementFromPoint(e.clientX, e.clientY)?.closest<HTMLElement>('[data-row]')?.dataset.row;
      if (over && over !== drag) setter.current((m) => moveItem(m, drag, over));
    };
    const stop = () => setDrag('');
    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', stop);
    window.addEventListener('pointercancel', stop);
    return () => {
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', stop);
      window.removeEventListener('pointercancel', stop);
    };
  }, [drag]);

  const cat = menu.cats.find((c) => c.id === catId);
  const catIndex = menu.cats.findIndex((c) => c.id === catId);
  const all = menu.items.filter((i) => i.cat === catId);
  const term = q.trim();
  const found = term ? menu.items.filter((i) => fold(`${i.name} ${i.desc}`).includes(fold(term))) : all;
  const soldOut = menu.items.filter((i) => i.soldOut).length;

  const save = (item: Item) => {
    setMenu((m) => {
      const old = m.items.find((i) => i.id === item.id);
      if (old && old.cat === item.cat) return { ...m, items: m.items.map((i) => (i.id === item.id ? item : i)) };
      return { ...m, items: [...m.items.filter((i) => i.id !== item.id), item] };
    });
    setEditing(null);
    notify(`حُفظ «${item.name}»`);
    if (item.cat !== catId) go('menu', item.cat);
  };

  const copyForChat = async () => {
    const blocks = menu.cats.flatMap((c) => {
      const lines = menu.items.filter((i) => i.cat === c.id && !i.soldOut).map((i) => (brand.showPrices ? `${i.name}: ${price(i.price)}` : i.name));
      return lines.length ? [[`*${c.name}*`, ...lines].join('\n')] : [];
    });
    try {
      await navigator.clipboard.writeText([brand.name, ...blocks].filter(Boolean).join('\n\n'));
      notify('نُسخ المنيو');
    } catch {
      notify('تعذر النسخ. اسمح للمتصفح بالوصول إلى الحافظة.', 'err');
    }
  };

  const importList = () => {
    setPasteTried(true);
    const result = parseList(paste);
    setSkipped(result.skipped);
    if (!result.menu.cats.length) return;
    setMenu(() => result.menu);
    setPaste('');
    setPasteTried(false);
    go('menu', result.menu.cats[0].id);
    const added = result.menu.items.length;
    notify(added ? `أضيف ${arCount(added, 'صنف واحد', 'صنفان', 'أصناف', 'صنفاً')}` : 'أضيفت الأقسام');
  };

  return (
    <>
      <div className={x.head}>
        <div className={x.titleLine}>
          <h1>الأصناف</h1>
          {menu.items.length > 0 && <p>
            {arCount(menu.items.length, 'صنف واحد', 'صنفان', 'أصناف', 'صنفاً')} في {arCount(menu.cats.length, 'قسم واحد', 'قسمين', 'أقسام', 'قسماً')}
            {soldOut > 0 && `، نفد منها ${fmt(soldOut)}`}
          </p>}
        </div>
        <div className={x.headActions}>
          <button type="button" className={x.btn} disabled={menu.items.length === 0} onClick={() => window.print()}>
            طباعة المنيو
          </button>
          <button type="button" className={x.btn} disabled={menu.items.length === 0} onClick={copyForChat}>
            نسخ للواتساب
          </button>
          <button type="button" className={x.btn} onClick={() => setCatForm('new')}>
            <Icon name="plus" size={16} /> قسم جديد
          </button>
        </div>
      </div>

      {skipped.length > 0 && (
        <div className={x.undo} role="status">
          <span>أسطر لم تُضف: {skipped.join('، ')}</span>
          <button type="button" className={x.btn} onClick={() => setSkipped([])}>
            إغلاق
          </button>
        </div>
      )}

      {menu.cats.length === 0 ? (
        <div className={x.blank}>
          <strong>المنيو فارغ</strong>
          <p>اكتب كل قسم في سطر، وتحته أصنافه بأسعارها.</p>
          <label className={`${x.field} ${x.paste}`}>
            <span>الصق الأصناف</span>
            <textarea className={x.input} rows={7} value={paste} placeholder={'القهوة\nلاتيه 18\nكابتشينو - 17.5'} onChange={(e) => setPaste(e.target.value)} />
            {pasteTried && <em className={x.err}>لم نجد سطراً صالحاً. مثال: لاتيه 18</em>}
          </label>
          <button type="button" className={x.btnPrimary} disabled={!paste.trim()} onClick={importList}>
            أضف الأصناف
          </button>
          <button type="button" className={x.btn} onClick={() => setCatForm('new')}>
            أضف أول قسم
          </button>
        </div>
      ) : (
        <div>
          <nav className={x.cats} aria-label="أقسام المحرر">
            {menu.cats.map((c) => (
              <Link key={c.id} to={href('menu', c.id)} go={() => (setQ(''), go('menu', c.id))} current={c.id === catId}>
                {c.name}
                <span>({menu.items.filter((i) => i.cat === c.id).length})</span>
              </Link>
            ))}
          </nav>

          {!cat ? (
            <div className={x.blank}>
              <strong>هذا القسم غير موجود</strong>
              <p>ربما حُذف. اختر قسماً من الشريط أعلاه.</p>
              <button type="button" className={x.btn} onClick={() => go('menu', menu.cats[0].id)}>
                ارجع إلى أول قسم
              </button>
            </div>
          ) : (
            <section className={x.panel} aria-label={`أصناف ${cat.name}`}>
              <div className={x.panelHead}>
                <h2>{term ? 'نتائج البحث' : cat.name}</h2>
                <div className={x.catActions}>
                  <button type="button" className={x.icon} aria-label="قدّم القسم" disabled={catIndex === 0} onClick={() => setMenu((m) => ({ ...m, cats: move(m.cats, catIndex, catIndex - 1) }))}>
                    <Icon name="arrowR" size={18} />
                  </button>
                  <button type="button" className={x.icon} aria-label="أخّر القسم" disabled={catIndex === menu.cats.length - 1} onClick={() => setMenu((m) => ({ ...m, cats: move(m.cats, catIndex, catIndex + 1) }))}>
                    <Icon name="arrowL" size={18} />
                  </button>
                  <button type="button" className={x.icon} aria-label="تسمية القسم" onClick={() => setCatForm('rename')}>
                    <Icon name="edit" size={18} />
                  </button>
                  <button type="button" className={x.icon} aria-label="حذف القسم" onClick={() => setConfirm(true)}>
                    <Icon name="trash" size={18} />
                  </button>
                </div>
              </div>
              <div className={x.addBar}>
                <label className={x.search}>
                  <Icon name="search" size={16} />
                  <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="ابحث في كل الأصناف" aria-label="ابحث في كل الأصناف" />
                </label>
                <button type="button" className={x.btnPrimary} onClick={() => setEditing('new')}>
                  <Icon name="plus" size={16} /> أضف صنفاً
                </button>
              </div>

              {found.length === 0 &&
                (term ? (
                  <div className={x.blank}>
                    <p>لا يوجد صنف يطابق «{term}».</p>
                    <button type="button" className={x.btn} onClick={() => setQ('')}>
                      امسح البحث
                    </button>
                  </div>
                ) : (
                  <div className={x.blank}>
                    <p>هذا القسم بلا أصناف. أضف أول صنف ليظهر للزبون.</p>
                  </div>
                ))}

              {found.length > 0 && (
                <div className={x.rowHead} aria-hidden="true">
                  <span />
                  <span>الصنف</span>
                  <span>السعر</span>
                  <span>الحالة</span>
                  <span />
                </div>
              )}
              <ul className={x.rows}>
                {found.map((i) => {
                  const idx = all.findIndex((a) => a.id === i.id);
                  return (
                    <li key={i.id} data-row={i.id} data-drag={drag === i.id || undefined} data-out={i.soldOut || undefined}>
                      {term ? (
                        <span />
                      ) : (
                        <span
                          className={x.grip}
                          aria-hidden="true"
                          onPointerDown={(e) => {
                            e.preventDefault();
                            e.currentTarget.releasePointerCapture(e.pointerId);
                            setDrag(i.id);
                          }}
                        >
                          <Grip />
                        </span>
                      )}
                      <div className={x.info}>
                        <strong>{i.name}</strong>
                        <span>{i.desc || 'بلا وصف'}</span>
                        {i.kcal !== undefined && <span>{i.kcal} سعرة</span>}
                        {term && <span className={x.inCat}>قسم {menu.cats.find((c) => c.id === i.cat)?.name}</span>}
                      </div>
                      <b className={x.cPrice}>{price(i.price)}</b>
                      <div className={x.actions}>
                        <button
                          type="button"
                          className={x.stock}
                          aria-pressed={i.soldOut}
                          aria-label={`${i.name}: نفدت الكمية`}
                          onClick={() => setMenu((m) => ({ ...m, items: m.items.map((a) => (a.id === i.id ? { ...a, soldOut: !a.soldOut } : a)) }))}
                        >
                          {i.soldOut ? 'نفد' : 'متوفر'}
                        </button>
                        {!term && (
                          <>
                            <button type="button" className={x.icon} aria-label={`ارفع ${i.name}`} disabled={idx === 0} onClick={() => setMenu((m) => moveItem(m, i.id, all[idx - 1].id))}>
                              <span className={x.flip}>
                                <Icon name="chevD" size={18} />
                              </span>
                            </button>
                            <button type="button" className={x.icon} aria-label={`أنزل ${i.name}`} disabled={idx === all.length - 1} onClick={() => setMenu((m) => moveItem(m, i.id, all[idx + 1].id))}>
                              <Icon name="chevD" size={18} />
                            </button>
                          </>
                        )}
                        <button type="button" className={x.icon} aria-label={`تعديل ${i.name}`} onClick={() => setEditing(i)}>
                          <Icon name="edit" size={18} />
                        </button>
                        <button
                          type="button"
                          className={x.icon}
                          aria-label={`حذف ${i.name}`}
                          onClick={() => {
                            const at = menu.items.indexOf(i);
                            onDeleted(`حُذف «${i.name}»`, () => setter.current((m) => ({ ...m, items: insertAt(m.items, i, at, (a) => a.id === i.id) })));
                            setMenu((m) => ({ ...m, items: m.items.filter((a) => a.id !== i.id) }));
                          }}
                        >
                          <Icon name="trash" size={18} />
                        </button>
                      </div>
                    </li>
                  );
                })}
              </ul>
            </section>
          )}
        </div>
      )}

      {editing && <ItemDialog item={editing === 'new' ? null : editing} cats={menu.cats} cat={catId} onSave={save} onClose={() => setEditing(null)} />}
      {catForm && (
        <CatDialog
          cat={catForm === 'rename' && cat ? cat : null}
          taken={menu.cats.map((c) => c.name)}
          onClose={() => setCatForm(null)}
          onSave={(name) => {
            if (catForm === 'rename' && cat) setMenu((m) => ({ ...m, cats: m.cats.map((c) => (c.id === cat.id ? { ...c, name } : c)) }));
            else {
              const id = uid();
              setMenu((m) => ({ ...m, cats: [...m.cats, { id, name }] }));
              go('menu', id);
            }
            setCatForm(null);
            notify(`حُفظ القسم «${name}»`);
          }}
        />
      )}
      {confirm && cat && (
        <Dialog title={`حذف قسم «${cat.name}»`} onClose={() => setConfirm(false)}>
          <p>
            {all.length ? `سيُحذف القسم ومعه ${arCount(all.length, 'صنف واحد', 'صنفان', 'أصناف', 'صنفاً')}.` : 'سيُحذف القسم، وليس فيه أصناف.'}
          </p>
          <div className={x.row}>
            <button
              type="button"
              className={x.btnDanger}
              onClick={() => {
                const gone = all;
                onDeleted(`حُذف قسم «${cat.name}»`, () =>
                  setter.current((m) => ({ cats: insertAt(m.cats, cat, catIndex, (c) => c.id === cat.id), items: merge(m.items, gone, (i) => i.id) })),
                );
                const next = menu.cats.find((c) => c.id !== cat.id);
                setMenu((m) => ({ cats: m.cats.filter((c) => c.id !== cat.id), items: m.items.filter((i) => i.cat !== cat.id) }));
                setConfirm(false);
                go('menu', next?.id);
              }}
            >
              احذف القسم
            </button>
            <button type="button" className={x.btn} onClick={() => setConfirm(false)}>
              إلغاء
            </button>
          </div>
        </Dialog>
      )}
    </>
  );
}

/* ───────── المظهر ───────── */
function Design({ brand, setBrand, notify }: { brand: Brand; setBrand: (fn: (b: Brand) => Brand) => void; notify: (t: string) => void }) {
  const [name, setName] = useState(brand.name);
  const [welcome, setWelcome] = useState(brand.welcome);
  const [pending, run] = usePending();
  const nameErr = name.trim().length < 2 ? 'اسم المكان مطلوب، حرفان على الأقل.' : '';
  const dirty = name.trim() !== brand.name || welcome.trim() !== brand.welcome;
  return (
    <>
      <div className={x.head}>
        <h1>الشكل</h1>
      </div>
      <section className={x.panel}>
        <div className={x.panelHead}>
          <h2>اللون</h2>
        </div>
        <div className={x.themes} role="radiogroup" aria-label="لون المنيو">
          {themes.map((t) => (
            <label key={t.id}>
              <input type="radio" name="qaima-theme" checked={brand.theme === t.id} onChange={() => setBrand((b) => ({ ...b, theme: t.id }))} />
              <span className={x.swatch} data-look={t.id} aria-hidden="true">
                <i />
              </span>
              {t.name}
            </label>
          ))}
        </div>
        <div className={x.panelHead}>
          <h2>التخطيط</h2>
        </div>
        <div className={x.panelBody}>
          <div className={x.seg} role="group" aria-label="تخطيط الأصناف">
            <button type="button" aria-pressed={brand.layout === 'list'} onClick={() => setBrand((b) => ({ ...b, layout: 'list' }))}>
              قائمة
            </button>
            <button type="button" aria-pressed={brand.layout === 'cards'} onClick={() => setBrand((b) => ({ ...b, layout: 'cards' }))}>
              بطاقات
            </button>
          </div>
          <label className={x.check}>
            <input type="checkbox" checked={brand.showPrices} onChange={(e) => setBrand((b) => ({ ...b, showPrices: e.target.checked }))} />
            إظهار الأسعار للزبون
          </label>
        </div>
      </section>
      <form
        className={x.panel}
        noValidate
        onSubmit={(e) => {
          e.preventDefault();
          if (nameErr) return;
          run(() => {
            setBrand((b) => ({ ...b, name: name.trim(), welcome: welcome.trim() }));
            notify('حُدّث رأس المنيو');
          });
        }}
      >
        <div className={x.panelHead}>
          <h2>رأس المنيو</h2>
        </div>
        <div className={x.panelBody}>
          <label className={x.field}>
            <span>اسم المكان</span>
            <input className={x.input} value={name} maxLength={30} onChange={(e) => setName(e.target.value)} aria-invalid={!!nameErr} />
            {nameErr && <em className={x.err}>{nameErr}</em>}
          </label>
          <label className={x.field}>
            <span>جملة الترحيب</span>
            <input className={x.input} value={welcome} maxLength={60} onChange={(e) => setWelcome(e.target.value)} />
          </label>
          <div>
            <button type="submit" className={x.btnPrimary} disabled={pending || !dirty || !!nameErr}>
              {pending ? 'جارٍ الحفظ…' : 'احفظ'}
            </button>
          </div>
        </div>
      </form>
    </>
  );
}

/* ───────── رموز الطاولات ───────── */
function Tables({ brand, tables, setTables, onPreview, notify, onDeleted }: { brand: Brand; tables: Table[]; setTables: (fn: (t: Table[]) => Table[]) => void; onPreview: (n: number) => void; notify: (t: string) => void; onDeleted: EditorProps['onDeleted'] }) {
  const [zone, setZone] = useState('all');
  const [newZone, setNewZone] = useState(zones[0]);
  const shown = tables.filter((t) => zone === 'all' || t.zone === zone);
  const next = tables.reduce((m, t) => Math.max(m, t.n), 0) + 1;
  const [picked, setPicked] = useState(0);
  const sel = shown.find((t) => t.n === picked) ?? shown[0];
  const code = (n: number) => `T-${String(n).padStart(2, '0')}`;
  const tent = (t: Table) => (
    <div className={x.tent}>
      <strong>{brand.name || 'اسم المكان'}</strong>
      <span>امسح الرمز لفتح المنيو</span>
      <div className={x.sticker}>ملصق الرمز</div>
      <b>طاولة {t.n}</b>
      <span>{t.zone}</span>
    </div>
  );
  const remove = (t: Table) => {
    setTables((list) => list.filter((a) => a.n !== t.n));
    onDeleted(`حُذفت الطاولة ${t.n}`, () => setTables((list) => merge(list, [t], (a) => a.n).sort((a, b) => a.n - b.n)));
  };
  return (
    <div className={x.wide}>
      <div className={x.head}>
        <h1>الطاولات</h1>
        <form
          className={x.addTable}
          onSubmit={(e) => {
            e.preventDefault();
            if (tables.length >= 30) return;
            setTables((t) => [...t, { n: next, zone: newZone }]);
            setZone('all');
            notify(`أضيفت الطاولة ${next}`);
          }}
        >
          <select className={x.input} value={newZone} onChange={(e) => setNewZone(e.target.value)} aria-label="مكان الطاولة الجديدة">
            {zones.map((z) => (
              <option key={z}>{z}</option>
            ))}
          </select>
          <button type="submit" className={x.btnPrimary} disabled={tables.length >= 30}>
            <Icon name="plus" size={16} /> أضف طاولة
          </button>
          <button type="button" className={x.btn} disabled={shown.length === 0} onClick={() => window.print()}>
            طباعة البطاقات
          </button>
        </form>
      </div>
      <div className={x.seg} role="group" aria-label="تصفية حسب المكان">
        {['all', ...zones].map((z) => (
          <button key={z} type="button" aria-pressed={zone === z} onClick={() => setZone(z)}>
            {z === 'all' ? 'كل الطاولات' : z}
          </button>
        ))}
      </div>
      {shown.length === 0 ? (
        <div className={x.blank}>
          <p>لا توجد طاولات هنا. أضف طاولة من الأعلى.</p>
        </div>
      ) : (
        <div className={x.tableSplit}>
          <div className={x.scroll}>
            <table className={x.grid}>
              <thead>
                <tr>
                  <th scope="col">رقم</th>
                  <th scope="col">المكان</th>
                  <th scope="col">الرمز</th>
                  <th scope="col">إجراءات</th>
                </tr>
              </thead>
              <tbody>
                {shown.map((t) => (
                  <tr key={t.n} data-on={t.n === sel.n || undefined}>
                    <td>
                      <button type="button" className={x.pick} aria-pressed={t.n === sel.n} aria-label={`بطاقة الطاولة ${t.n}`} onClick={() => setPicked(t.n)}>
                        {t.n}
                      </button>
                    </td>
                    <td>{t.zone}</td>
                    <td dir="ltr">{code(t.n)}</td>
                    <td>
                      <div className={x.rowActions}>
                        <button type="button" className={x.icon} aria-label={`معاينة المنيو من الطاولة ${t.n}`} onClick={() => onPreview(t.n)}>
                          <Icon name="eye" size={18} />
                        </button>
                        <button type="button" className={x.icon} aria-label={`حذف الطاولة ${t.n}`} onClick={() => remove(t)}>
                          <Icon name="trash" size={18} />
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <section className={x.panel}>
            <div className={x.panelHead}>
              <h2>بطاقة الطباعة</h2>
            </div>
            <div className={x.panelBody}>
              {tent(sel)}
              <p className={x.note}>رسم توضيحي، مكان الملصق لا يحمل رمزاً قابلاً للمسح.</p>
              <button type="button" className={x.btn} onClick={() => onPreview(sel.n)}>
                <Icon name="eye" size={16} /> معاينة من هذه الطاولة
              </button>
            </div>
          </section>
          <ul className={`${x.printCards} ${x.printArea}`}>
            {shown.map((t) => (
              <li key={t.n}>{tent(t)}</li>
            ))}
          </ul>
        </div>
      )}
    </div>
  );
}

/* ───────── المشاهدات ───────── */
function DayChart({ data, label }: { data: number[]; label: string }) {
  const max = Math.max(1, ...data);
  const today = todayIso();
  return (
    <div className={x.days} role="img" aria-label={`${label}: ${data.map((v, i) => `${gDate(addDays(today, i - 6))} ${v}`).join('، ')}`}>
      {data.map((v, i) => (
        <div key={i} data-today={i === 6 || undefined}>
          <b>{v}</b>
          <span className={x.col}>
            <i style={{ height: `${(v / max) * 100}%` }} />
          </span>
          <small>{i === 6 ? 'اليوم' : gDate(addDays(today, i - 6), { weekday: 'short' })}</small>
        </div>
      ))}
    </div>
  );
}

function Stats({ menu, views, param, href, go }: { menu: Menu; views: Views['data']; param: string; href: EditorProps['href']; go: EditorProps['go'] }) {
  const ranked = menu.items.map((i) => ({ i, n: total(views[i.id]) })).sort((a, b) => b.n - a.n);
  const today = todayIso();
  const days = Array.from({ length: 7 }, (_, d) => menu.items.reduce((a, i) => a + (views[i.id]?.[d] ?? 0), 0));
  const sum = total(days);
  const item = menu.items.find((i) => i.id === param);

  if (param && !item) {
    return (
      <div className={x.wide}>
        <h1>المشاهدات</h1>
        <div className={x.blank}>
          <strong>هذا الصنف غير موجود</strong>
          <Link className={x.btn} to={href('stats')} go={() => go('stats')}>
            كل الأصناف
          </Link>
        </div>
      </div>
    );
  }
  if (item) {
    const data = views[item.id] ?? [0, 0, 0, 0, 0, 0, 0];
    const rank = ranked.findIndex((r) => r.i.id === item.id) + 1;
    return (
      <div className={x.wide}>
        <Link className={x.back} to={href('stats')} go={() => go('stats')}>
          <Icon name="arrowR" size={16} /> كل الأصناف
        </Link>
        <div className={x.head}>
          <div>
            <h1>{item.name}</h1>
            <p>
              المرتبة {rank} من {ranked.length}، {views7(total(data))} خلال 7 أيام
              {item.soldOut && '، وقد نفد'}
            </p>
          </div>
          <Link className={x.btn} to={href('menu', item.cat)} go={() => go('menu', item.cat)}>
            عدّل الصنف
          </Link>
        </div>
        <section className={x.panel}>
          <div className={x.panelHead}>
            <h2>المشاهدات يوماً بيوم</h2>
          </div>
          <DayChart data={data} label={`مشاهدات ${item.name}`} />
        </section>
      </div>
    );
  }
  return (
    <div className={x.wide}>
      <div className={x.head}>
        <div className={x.titleLine}>
          <h1>المشاهدات</h1>
          <p>{views7(sum)} خلال 7 أيام</p>
        </div>
      </div>
      {ranked.length === 0 ? (
        <div className={x.blank}>
          <p>أضف أصنافاً لتظهر مشاهداتها هنا.</p>
        </div>
      ) : (
        <div className={x.scroll}>
          <table className={`${x.grid} ${x.stats}`}>
            <thead>
              <tr>
                <th scope="col">الصنف</th>
                {days.map((_, d) => (
                  <th key={d} scope="col" className={d < 6 ? x.past : undefined}>
                    {d === 6 ? 'اليوم' : gDate(addDays(today, d - 6), { weekday: 'short' })}
                  </th>
                ))}
                <th scope="col">المجموع</th>
              </tr>
            </thead>
            <tbody>
              {ranked.map(({ i, n }) => (
                <tr key={i.id}>
                  <th scope="row">
                    <Link to={href('stats', i.id)} go={() => go('stats', i.id)}>
                      {i.name}
                    </Link>
                  </th>
                  {days.map((_, d) => (
                    <td key={d} className={d < 6 ? x.past : undefined}>
                      {fmt(views[i.id]?.[d] ?? 0)}
                    </td>
                  ))}
                  <td>
                    <b>{fmt(n)}</b>
                  </td>
                </tr>
              ))}
            </tbody>
            <tfoot>
              <tr>
                <th scope="row">المجموع</th>
                {days.map((v, d) => (
                  <td key={d} className={d < 6 ? x.past : undefined}>
                    {fmt(v)}
                  </td>
                ))}
                <td>{fmt(sum)}</td>
              </tr>
            </tfoot>
          </table>
        </div>
      )}
    </div>
  );
}

/* ───────── التطبيق ───────── */
export default function Qaima() {
  const { page, param, go, href } = useRoute('qaima', pages, pages[0]);
  const [menu, setMenu] = usePersisted<Menu>('qaima:menu:3', seedMenu);
  const [brand, setBrand] = usePersisted<Brand>('qaima:brand:3', seedBrand);
  const [tables, setTables] = usePersisted<Table[]>('qaima:tables:3', seedTables);
  const [stored, setViews] = usePersisted<Views>('qaima:views:3', seedViews);
  const views = rollViews(stored);
  const [toast, notify] = useToast();
  const [table, setTable] = useState<number | null>(null);
  const [jump, setJump] = useState(false);
  const [undos, setUndos] = useState<{ label: string; restore: () => void }[]>([]);
  const undo = undos[undos.length - 1];
  const addUndo = (label: string, restore: () => void) => setUndos((list) => [...list, { label, restore }]);
  useTitle(`${navItems.find((n) => n.id === page)?.label} | قائمة`);

  // one-shot: a table preview opens the phone tab on narrow screens
  useEffect(() => {
    if (page !== 'menu') setJump(false);
  }, [page]);

  const addView = (id: string) =>
    setViews((v) => {
      const now = rollViews(v);
      const data = (now.data[id] ?? [0, 0, 0, 0, 0, 0, 0]).slice();
      data[6] += 1;
      return { ...now, data: { ...now.data, [id]: data } };
    });

  const shownTable = tables.some((t) => t.n === table) ? table : null;
  const phone = <Phone menu={menu} brand={brand} table={shownTable} onView={addView} onClearTable={() => setTable(null)} />;

  // removes the seeded records only, whatever was added on top of them stays
  const startFresh = () => {
    const old = { menu, brand, tables, views };
    const seededItems = new Set(seedMenu.items.map((i) => i.id));
    const seededCats = new Set(seedMenu.cats.map((c) => c.id));
    const items = menu.items.filter((i) => !seededItems.has(i.id));
    const own = new Set(items.map((i) => i.id));
    setMenu({ cats: menu.cats.filter((c) => !seededCats.has(c.id) || items.some((i) => i.cat === c.id)), items });
    setViews({ date: views.date, data: Object.fromEntries(Object.entries(views.data).filter(([id]) => own.has(id))) });
    setTables(tables.filter((t) => !seedTables.some((a) => a.n === t.n && a.zone === t.zone)));
    setBrand((b) => ({ ...b, name: b.name === seedBrand.name ? '' : b.name, welcome: b.welcome === seedBrand.welcome ? '' : b.welcome }));
    setTable(null);
    go('menu');
    addUndo('مُسح المنيو', () => {
      setMenu((m) => ({ cats: merge(m.cats, old.menu.cats, (c) => c.id), items: merge(m.items, old.menu.items, (i) => i.id) }));
      setViews((v) => ({ date: v.date, data: { ...old.views.data, ...v.data } }));
      setTables((t) => merge(t, old.tables, (a) => a.n).sort((a, b) => a.n - b.n));
      setBrand((b) => ({ ...b, name: b.name || old.brand.name, welcome: b.welcome || old.brand.welcome }));
    });
  };
  useStartBlank(startFresh);
  const catId = param || (menu.cats[0]?.id ?? '');

  return (
    <div className={x.theme}>
      <header className={x.top}>
        <div className={x.logo}>قائمة</div>
        <nav className={x.nav} aria-label="أقسام التطبيق">
          {navItems.map((n) => (
            <Link key={n.id} to={href(n.id)} go={() => go(n.id)} current={page === n.id}>
              {n.label}
            </Link>
          ))}
        </nav>
        <span className={x.place}>{brand.name || 'اسم المكان'}</span>
      </header>

      <main className={x.main}>
        {page === 'menu' && (
          <Split phone={phone} preview={jump}>
            <Editor
              menu={menu}
              setMenu={setMenu}
              catId={catId}
              href={href}
              go={go}
              notify={notify}
              onDeleted={addUndo}
              brand={brand}
            />
          </Split>
        )}
        {page === 'design' && (
          <Split phone={phone}>
            <Design key={`${brand.name}|${brand.welcome}`} brand={brand} setBrand={setBrand} notify={notify} />
          </Split>
        )}
        {page === 'tables' && (
          <Tables
            brand={brand}
            tables={tables}
            setTables={setTables}
            notify={notify}
            onDeleted={addUndo}
            onPreview={(n) => {
              setTable(n);
              setJump(true);
              go('menu');
              notify(`المعاينة الآن كأنها من الطاولة ${n}`);
            }}
          />
        )}
        {page === 'stats' && <Stats menu={menu} views={views.data} param={param} href={href} go={go} />}
      </main>

      {undo && (
        <div className={x.undoFloat} role="status">
          <span>{undo.label}</span>
          <button
            type="button"
            onClick={() => {
              undo.restore();
              setUndos((list) => list.slice(0, -1));
            }}
          >
            تراجع
          </button>
          <button type="button" className={x.undoClose} aria-label="إخفاء" onClick={() => setUndos([])}>
            ×
          </button>
        </div>
      )}
      {page === 'menu' && (
        <section className={`${x.printMenu} ${x.printArea}`}>
          <h1>{brand.name}</h1>
          <p>{brand.welcome}</p>
          {menu.cats.map((c) => {
            const list = menu.items.filter((i) => i.cat === c.id && !i.soldOut);
            return (
              list.length > 0 && (
                <div key={c.id}>
                  <h2>{c.name}</h2>
                  <ul>
                    {list.map((i) => (
                      <li key={i.id}>
                        <div>
                          <strong>{i.name}</strong>
                          {i.desc && <span>{i.desc}</span>}
                          {i.kcal !== undefined && <span>{i.kcal} سعرة</span>}
                        </div>
                        {brand.showPrices && <b>{price(i.price)}</b>}
                      </li>
                    ))}
                  </ul>
                </div>
              )
            );
          })}
          {brand.showPrices && <p>الأسعار تشمل ضريبة القيمة المضافة 15%</p>}
        </section>
      )}
      <div className={x.toastHost}>
        <Toast toast={toast} />
      </div>
    </div>
  );
}
