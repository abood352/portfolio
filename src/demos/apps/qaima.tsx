import '@fontsource/readex-pro/400.css';
import '@fontsource/readex-pro/500.css';
import '@fontsource/readex-pro/700.css';
import '@fontsource/el-messiri/700.css';
import { useEffect, useRef, useState, type FormEvent, type ReactNode } from 'react';
import { arCount, gDate, sar, usePending } from '../gulf';
import { Icon, type IconName } from '../icons';
import { addDays, fmt, todayIso, uid, usePersisted, useRoute, useTitle, useToast } from '../kit';
import { Dialog, Link, s, Tag, Toast } from '../ui';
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
type Views = Record<string, number[]>;

const seedMenu: Menu = {
  cats: [
    { id: 'hot', name: 'مشروبات ساخنة' },
    { id: 'cold', name: 'مشروبات باردة' },
    { id: 'break', name: 'الفطور' },
    { id: 'sweet', name: 'الحلويات' },
  ],
  items: [
    { id: 'qahwa', cat: 'hot', name: 'قهوة سعودية', desc: 'دلة صغيرة مع تمر سكري', price: 24, soldOut: false },
    { id: 'karak', cat: 'hot', name: 'كرك بالزعفران', desc: 'شاي بالحليب والهيل وخيوط الزعفران', price: 12, soldOut: false },
    { id: 'flat', cat: 'hot', name: 'فلات وايت', desc: 'جرعتان من الإسبريسو مع حليب ناعم', price: 18, soldOut: false },
    { id: 'mint', cat: 'cold', name: 'ليمون بالنعناع', desc: 'ليمون طازج ونعناع من الحديقة', price: 19, soldOut: false },
    { id: 'icedk', cat: 'cold', name: 'كرك مثلج', desc: 'على الثلج مع رغوة الحليب', price: 17, soldOut: true },
    { id: 'rumman', cat: 'cold', name: 'عصير رمان', desc: 'معصور عند الطلب', price: 22, soldOut: false },
    { id: 'shak', cat: 'break', name: 'شكشوكة البيت', desc: 'بيض وطماطم وفلفل مع خبز تنور', price: 34, soldOut: false },
    { id: 'ful', cat: 'break', name: 'فول بالطحينة', desc: 'مع زيت الزيتون والكمون', price: 22, soldOut: false },
    { id: 'masoob', cat: 'break', name: 'معصوب بالقشطة', desc: 'موز وخبز وعسل وقشطة', price: 29, soldOut: false },
    { id: 'luq', cat: 'sweet', name: 'لقيمات بالدبس', desc: 'عشر حبات مقرمشة مع السمسم', price: 21, soldOut: false },
    { id: 'kunafa', cat: 'sweet', name: 'كنافة بالقشطة', desc: 'تقدم ساخنة مع القطر', price: 32, soldOut: false },
  ],
};
const seedBrand: Brand = { name: 'بيت النخلة', welcome: 'حياكم الله، اختاروا ما يطيب لكم', theme: 'garden', layout: 'list', showPrices: true };
const zones = ['الحديقة', 'الصالة', 'قسم العائلات'];
const seedTables: Table[] = Array.from({ length: 9 }, (_, i) => ({ n: i + 1, zone: zones[Math.floor(i / 3)] }));
const seedViews = (): Views =>
  Object.fromEntries(
    seedMenu.items.map((it, i) => [it.id, Array.from({ length: 7 }, (_, d) => 6 + ((i * 17 + d * 11 + i * d * 3) % 38) + (i === 1 || i === 9 ? 20 : 0))]),
  );

const themes: { id: ThemeId; name: string; note: string }[] = [
  { id: 'garden', name: 'الحديقة', note: 'أخضر غامق على ورق فاتح' },
  { id: 'saffron', name: 'الزعفران', note: 'رأس أصفر دافئ وحبر أخضر' },
  { id: 'night', name: 'السمر', note: 'خلفية داكنة للإضاءة الخافتة' },
  { id: 'paper', name: 'الورقي', note: 'أبيض هادئ بحد رفيع' },
];

const navItems: { id: Page; label: string; icon: IconName }[] = [
  { id: 'menu', label: 'المنيو', icon: 'book' },
  { id: 'design', label: 'المظهر', icon: 'sliders' },
  { id: 'tables', label: 'رموز الطاولات', icon: 'grid' },
  { id: 'stats', label: 'المشاهدات', icon: 'chart' },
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

/* ───────── رمز زخرفي (لا يُمسح) ───────── */
const CODE = 25;
function codeCells(seed: number) {
  const cells: [number, number][] = [];
  const finder = (r: number, c: number) => (r < 8 && c < 8) || (r < 8 && c > CODE - 9) || (r > CODE - 9 && c < 8);
  let h = seed * 9301 + 49297;
  for (let r = 0; r < CODE; r++) {
    for (let c = 0; c < CODE; c++) {
      h = (h * 9301 + 49297) % 233280;
      if (!finder(r, c) && h / 233280 > 0.52) cells.push([r, c]);
    }
  }
  return cells;
}

function TableCode({ n }: { n: number }) {
  return (
    <svg className={x.code} viewBox={`-1 -1 ${CODE + 2} ${CODE + 2}`} role="img" aria-label={`رمز توضيحي للطاولة ${n}، لا يمكن مسحه`}>
      <rect x="-1" y="-1" width={CODE + 2} height={CODE + 2} rx="1.5" fill="#fff" />
      {codeCells(n).map(([r, c]) => (
        <rect key={`${r}-${c}`} x={c} y={r} width="0.92" height="0.92" rx="0.3" fill="#10240f" />
      ))}
      {[
        [0, 0],
        [CODE - 7, 0],
        [0, CODE - 7],
      ].map(([cx, cy]) => (
        <g key={`${cx}-${cy}`} fill="none">
          <rect x={cx + 0.5} y={cy + 0.5} width="6" height="6" rx="1.6" stroke="#1b5e20" />
          <rect x={cx + 2} y={cy + 2} width="3" height="3" rx="0.8" fill="#1b5e20" />
        </g>
      ))}
    </svg>
  );
}

/* ───────── معاينة هاتف الزبون ───────── */
function Phone({ menu, brand, table, onView }: { menu: Menu; brand: Brand; table: number | null; onView: (id: string) => void }) {
  const [cat, setCat] = useState('');
  const [open, setOpen] = useState('');
  const active = menu.cats.some((c) => c.id === cat) ? cat : (menu.cats[0]?.id ?? '');
  const list = menu.items.filter((i) => i.cat === active);
  const item = menu.items.find((i) => i.id === open);
  return (
    <section className={x.device} aria-label="معاينة منيو الزبون">
      <div className={x.screen} data-look={brand.theme}>
        <header className={x.mHead}>
          <h2>{brand.name}</h2>
          <p>{brand.welcome}</p>
          {table !== null && <span>طاولة {table}</span>}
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
                <span className={x.mName}>{i.name}</span>
                <span className={x.mDesc}>{i.desc}</span>
                {i.soldOut ? <span className={x.mOut}>نفدت الكمية</span> : brand.showPrices && <span className={x.mPrice}>{sar(i.price)}</span>}
              </button>
            </li>
          ))}
        </ul>
        {list.length === 0 && <p className={x.mEmpty}>لا توجد أصناف في هذا القسم بعد.</p>}
        <p className={x.mVat}>الأسعار تشمل ضريبة القيمة المضافة 15%</p>
      </div>
      {item && (
        <div className={x.peek} data-look={brand.theme} role="group" aria-label={`تفاصيل ${item.name}`}>
          <h3>{item.name}</h3>
          <p>{item.desc}</p>
          <strong>{item.soldOut ? 'نفدت الكمية اليوم' : brand.showPrices ? sar(item.price) : 'السعر عند النادل'}</strong>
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
      <div className={x.phoneCol}>
        {phone}
        <p className={x.phoneNote}>هكذا يراها الزبون. اضغط على صنف لتسجيل مشاهدة.</p>
      </div>
    </div>
  );
}

/* ───────── نماذج ───────── */
function ItemDialog({ item, cats, cat, onSave, onClose }: { item: Item | null; cats: Category[]; cat: string; onSave: (i: Item) => void; onClose: () => void }) {
  const [name, setName] = useState(item?.name ?? '');
  const [desc, setDesc] = useState(item?.desc ?? '');
  const [price, setPrice] = useState(item ? String(item.price) : '');
  const [catId, setCatId] = useState(item?.cat ?? cat);
  const [tried, setTried] = useState(false);
  const [pending, run] = usePending();
  const value = Number(price);
  const nameErr = name.trim().length < 2 ? 'اكتب اسم الصنف بحرفين على الأقل.' : '';
  const priceErr = !price.trim() || !Number.isFinite(value) || value <= 0 || value > 999 ? 'أدخل سعراً بالأرقام بين 1 و999.' : '';
  const submit = (e: FormEvent) => {
    e.preventDefault();
    setTried(true);
    if (nameErr || priceErr) return;
    run(() => onSave({ id: item?.id ?? uid(), cat: catId, name: name.trim(), desc: desc.trim(), price: value, soldOut: item?.soldOut ?? false }), 450);
  };
  return (
    <Dialog title={item ? 'تعديل الصنف' : 'صنف جديد'} onClose={onClose}>
      <form className={s.stack} onSubmit={submit} noValidate>
        <label className={s.field}>
          <span>اسم الصنف</span>
          <input className={s.input} value={name} maxLength={40} onChange={(e) => setName(e.target.value)} aria-invalid={tried && !!nameErr} />
          {tried && nameErr && <em className={x.err}>{nameErr}</em>}
        </label>
        <label className={s.field}>
          <span>وصف قصير (اختياري)</span>
          <input className={s.input} value={desc} maxLength={80} onChange={(e) => setDesc(e.target.value)} />
        </label>
        <div className={x.two}>
          <label className={s.field}>
            <span>السعر بالريال</span>
            <input className={s.input} inputMode="decimal" value={price} onChange={(e) => setPrice(e.target.value)} aria-invalid={tried && !!priceErr} />
            {tried && priceErr && <em className={x.err}>{priceErr}</em>}
          </label>
          <label className={s.field}>
            <span>القسم</span>
            <select className={s.input} value={catId} onChange={(e) => setCatId(e.target.value)}>
              {cats.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name}
                </option>
              ))}
            </select>
          </label>
        </div>
        <div className={s.row}>
          <button type="submit" className={s.btnPrimary} disabled={pending}>
            {pending ? 'جارٍ الحفظ…' : 'حفظ الصنف'}
          </button>
          <button type="button" className={s.btn} onClick={onClose}>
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
        className={s.stack}
        noValidate
        onSubmit={(e) => {
          e.preventDefault();
          setTried(true);
          if (!err) onSave(clean);
        }}
      >
        <label className={s.field}>
          <span>اسم القسم</span>
          <input className={s.input} value={name} maxLength={30} onChange={(e) => setName(e.target.value)} aria-invalid={tried && !!err} />
          {tried && err && <em className={x.err}>{err}</em>}
        </label>
        <div className={s.row}>
          <button type="submit" className={s.btnPrimary}>
            حفظ القسم
          </button>
          <button type="button" className={s.btn} onClick={onClose}>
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
  notify: (text: string) => void;
  onDeleted: (snapshot: Menu, label: string) => void;
}

function Editor({ menu, setMenu, catId, href, go, notify, onDeleted }: EditorProps) {
  const [editing, setEditing] = useState<Item | 'new' | null>(null);
  const [catForm, setCatForm] = useState<'new' | 'rename' | null>(null);
  const [confirm, setConfirm] = useState(false);
  const [q, setQ] = useState('');
  const [drag, setDrag] = useState('');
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
  const found = term ? menu.items.filter((i) => `${i.name} ${i.desc}`.includes(term)) : all;
  const soldOut = menu.items.filter((i) => i.soldOut).length;

  const save = (item: Item) => {
    setMenu((m) => {
      const old = m.items.find((i) => i.id === item.id);
      if (old && old.cat === item.cat) return { ...m, items: m.items.map((i) => (i.id === item.id ? item : i)) };
      return { ...m, items: [...m.items.filter((i) => i.id !== item.id), item] };
    });
    setEditing(null);
    notify(`حُفظ الصنف «${item.name}» وظهر في المعاينة`);
    if (item.cat !== catId) go('menu', item.cat);
  };

  return (
    <>
      <div className={x.head}>
        <div>
          <h1>محرر المنيو</h1>
          <p>
            {arCount(menu.items.length, 'صنف واحد', 'صنفان', 'أصناف', 'صنفاً')} في {arCount(menu.cats.length, 'قسم واحد', 'قسمين', 'أقسام', 'قسماً')}
            {soldOut > 0 && `، منها ${fmt(soldOut)} غير متوفر الآن`}
          </p>
        </div>
        <button type="button" className={s.btn} onClick={() => setCatForm('new')}>
          <Icon name="plus" size={16} /> قسم جديد
        </button>
      </div>

      {menu.cats.length === 0 ? (
        <div className={x.blank}>
          <strong>المنيو فارغ</strong>
          <p>ابدأ بقسم مثل «المشروبات» ثم أضف الأصناف إليه.</p>
          <button type="button" className={s.btnPrimary} onClick={() => setCatForm('new')}>
            أضف أول قسم
          </button>
        </div>
      ) : (
        <>
          <nav className={x.cats} aria-label="أقسام المحرر">
            {menu.cats.map((c) => (
              <Link key={c.id} to={href('menu', c.id)} go={() => (setQ(''), go('menu', c.id))} current={c.id === catId}>
                {c.name}
                <b>{menu.items.filter((i) => i.cat === c.id).length}</b>
              </Link>
            ))}
          </nav>

          {!cat ? (
            <div className={x.blank}>
              <strong>هذا القسم غير موجود</strong>
              <p>ربما حُذف. اختر قسماً من الشريط أعلاه.</p>
              <button type="button" className={s.btn} onClick={() => go('menu', menu.cats[0].id)}>
                العودة إلى أول قسم
              </button>
            </div>
          ) : (
            <section className={x.panel} aria-label={`أصناف ${cat.name}`}>
              <div className={x.tools}>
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
                <button type="button" className={s.btnPrimary} onClick={() => setEditing('new')}>
                  <Icon name="plus" size={16} /> أضف صنفاً
                </button>
              </div>

              {found.length === 0 &&
                (term ? (
                  <div className={x.blank}>
                    <p>لا يوجد صنف يطابق «{term}».</p>
                    <button type="button" className={s.btn} onClick={() => setQ('')}>
                      امسح البحث
                    </button>
                  </div>
                ) : (
                  <div className={x.blank}>
                    <p>هذا القسم بلا أصناف. أضف أول صنف ليظهر للزبون.</p>
                  </div>
                ))}

              <ul className={x.rows}>
                {found.map((i) => {
                  const idx = all.findIndex((a) => a.id === i.id);
                  return (
                    <li key={i.id} data-row={i.id} data-drag={drag === i.id || undefined} data-out={i.soldOut || undefined}>
                      {!term && (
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
                        <em>{sar(i.price)}</em>
                      </div>
                      <div className={x.actions}>
                        <button
                          type="button"
                          className={x.stock}
                          aria-pressed={i.soldOut}
                          aria-label={`${i.name}: نفدت الكمية`}
                          onClick={() => setMenu((m) => ({ ...m, items: m.items.map((a) => (a.id === i.id ? { ...a, soldOut: !a.soldOut } : a)) }))}
                        >
                          <Icon name={i.soldOut ? 'x' : 'check'} size={14} />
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
                            onDeleted(menu, `حُذف «${i.name}»`);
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
        </>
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
            سيُحذف القسم ومعه {arCount(all.length, 'صنف واحد', 'صنفان', 'أصناف', 'صنفاً')}. يمكنك التراجع مباشرة بعد الحذف.
          </p>
          <div className={s.row}>
            <button
              type="button"
              className={s.btnDanger}
              onClick={() => {
                onDeleted(menu, `حُذف قسم «${cat.name}»`);
                const next = menu.cats.find((c) => c.id !== cat.id);
                setMenu((m) => ({ cats: m.cats.filter((c) => c.id !== cat.id), items: m.items.filter((i) => i.cat !== cat.id) }));
                setConfirm(false);
                go('menu', next?.id);
              }}
            >
              احذف القسم
            </button>
            <button type="button" className={s.btn} onClick={() => setConfirm(false)}>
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
        <div>
          <h1>مظهر المنيو</h1>
          <p>اختيار السمة والتخطيط يظهر في المعاينة فوراً.</p>
        </div>
      </div>
      <section className={x.panel}>
        <h2>السمة</h2>
        <div className={x.themes}>
          {themes.map((t) => (
            <button key={t.id} type="button" aria-pressed={brand.theme === t.id} onClick={() => setBrand((b) => ({ ...b, theme: t.id }))}>
              <span className={x.swatch} data-look={t.id} aria-hidden="true">
                <i />
                <i />
                <i />
              </span>
              <strong>{t.name}</strong>
              <small>{t.note}</small>
              {brand.theme === t.id && <Tag t="ok">مختارة</Tag>}
            </button>
          ))}
        </div>
        <h2>التخطيط</h2>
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
        <h2>رأس المنيو</h2>
        <label className={s.field}>
          <span>اسم المكان</span>
          <input className={s.input} value={name} maxLength={30} onChange={(e) => setName(e.target.value)} aria-invalid={!!nameErr} />
          {nameErr && <em className={x.err}>{nameErr}</em>}
        </label>
        <label className={s.field}>
          <span>جملة الترحيب</span>
          <input className={s.input} value={welcome} maxLength={60} onChange={(e) => setWelcome(e.target.value)} />
        </label>
        <div>
          <button type="submit" className={s.btnPrimary} disabled={pending || !dirty || !!nameErr}>
            {pending ? 'جارٍ الحفظ…' : 'حفظ الرأس'}
          </button>
        </div>
      </form>
    </>
  );
}

/* ───────── رموز الطاولات ───────── */
function Tables({ brand, tables, setTables, onPreview, notify }: { brand: Brand; tables: Table[]; setTables: (fn: (t: Table[]) => Table[]) => void; onPreview: (n: number) => void; notify: (t: string) => void }) {
  const [zone, setZone] = useState('all');
  const [newZone, setNewZone] = useState(zones[0]);
  const [removed, setRemoved] = useState<Table | null>(null);
  const shown = tables.filter((t) => zone === 'all' || t.zone === zone);
  const next = tables.reduce((m, t) => Math.max(m, t.n), 0) + 1;
  return (
    <div className={x.wide}>
      <div className={x.head}>
        <div>
          <h1>رموز الطاولات</h1>
          <p>بطاقة لكل طاولة. الرموز هنا رسوم توضيحية ولا تعمل عند المسح.</p>
        </div>
        <form
          className={x.addTable}
          onSubmit={(e) => {
            e.preventDefault();
            if (tables.length >= 30) return;
            setTables((t) => [...t, { n: next, zone: newZone }]);
            setRemoved(null);
            setZone('all');
            notify(`أضيفت الطاولة ${next}`);
          }}
        >
          <select className={s.input} value={newZone} onChange={(e) => setNewZone(e.target.value)} aria-label="مكان الطاولة الجديدة">
            {zones.map((z) => (
              <option key={z}>{z}</option>
            ))}
          </select>
          <button type="submit" className={s.btnPrimary} disabled={tables.length >= 30}>
            <Icon name="plus" size={16} /> أضف طاولة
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
      {removed && (
        <div className={x.undo} role="status">
          <span>حُذفت الطاولة {removed.n}</span>
          <button
            type="button"
            className={s.btn}
            onClick={() => {
              setTables((t) => [...t, removed].sort((a, b) => a.n - b.n));
              setRemoved(null);
            }}
          >
            تراجع
          </button>
        </div>
      )}
      {shown.length === 0 ? (
        <div className={x.blank}>
          <p>لا توجد طاولات هنا. أضف طاولة من الأعلى.</p>
        </div>
      ) : (
        <ul className={x.tents}>
          {shown.map((t) => (
            <li key={t.n}>
              <div className={x.tentTop}>
                <strong>{brand.name}</strong>
                <span>امسح واطلع على المنيو</span>
              </div>
              <TableCode n={t.n} />
              <div className={x.tentNum}>
                <b className={s.num}>{t.n}</b>
                <span>{t.zone}</span>
              </div>
              <div className={x.tentActions}>
                <button type="button" className={s.btn} onClick={() => onPreview(t.n)}>
                  <Icon name="eye" size={16} /> معاينة
                </button>
                <button
                  type="button"
                  className={x.icon}
                  aria-label={`حذف الطاولة ${t.n}`}
                  onClick={() => {
                    setTables((list) => list.filter((a) => a.n !== t.n));
                    setRemoved(t);
                  }}
                >
                  <Icon name="trash" size={18} />
                </button>
              </div>
            </li>
          ))}
        </ul>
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

function Stats({ menu, views, param, href, go }: { menu: Menu; views: Views; param: string; href: EditorProps['href']; go: EditorProps['go'] }) {
  const ranked = menu.items.map((i) => ({ i, n: total(views[i.id]) })).sort((a, b) => b.n - a.n);
  const days = Array.from({ length: 7 }, (_, d) => menu.items.reduce((a, i) => a + (views[i.id]?.[d] ?? 0), 0));
  const sum = total(days);
  const max = Math.max(1, ranked[0]?.n ?? 0);
  const item = menu.items.find((i) => i.id === param);

  if (param && !item) {
    return (
      <div className={x.wide}>
        <h1>المشاهدات</h1>
        <div className={x.blank}>
          <strong>هذا الصنف غير موجود</strong>
          <Link className={s.btn} to={href('stats')} go={() => go('stats')}>
            العودة إلى كل الأصناف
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
              {item.soldOut && '، وهو غير متوفر الآن'}
            </p>
          </div>
          <Link className={s.btn} to={href('menu', item.cat)} go={() => go('menu', item.cat)}>
            عدّل الصنف في المحرر
          </Link>
        </div>
        <section className={x.panel}>
          <h2>المشاهدات يوماً بيوم</h2>
          <DayChart data={data} label={`مشاهدات ${item.name}`} />
        </section>
      </div>
    );
  }
  return (
    <div className={x.wide}>
      <div className={x.head}>
        <div>
          <h1>المشاهدات</h1>
          <p>
            {views7(sum)} للأصناف خلال آخر 7 أيام. كل ضغطة في المعاينة تُضاف إلى اليوم.
          </p>
        </div>
      </div>
      <div className={x.statGrid}>
        <section className={x.panel}>
          <h2>ترتيب الأصناف</h2>
          {ranked.length === 0 ? (
            <div className={x.blank}>
              <p>أضف أصنافاً لتظهر مشاهداتها هنا.</p>
            </div>
          ) : (
            <ol className={x.rank}>
              {ranked.map(({ i, n }) => (
                <li key={i.id}>
                  <Link to={href('stats', i.id)} go={() => go('stats', i.id)}>
                    <span>{i.name}</span>
                    <b className={s.num}>{fmt(n)}</b>
                    <span className={x.track} aria-hidden="true">
                      <i style={{ width: `${(n / max) * 100}%` }} />
                    </span>
                  </Link>
                </li>
              ))}
            </ol>
          )}
        </section>
        <section className={x.panel}>
          <h2>حركة الأسبوع</h2>
          <DayChart data={days} label="مجموع المشاهدات" />
        </section>
      </div>
    </div>
  );
}

/* ───────── التطبيق ───────── */
export default function Qaima() {
  const { page, param, go, href } = useRoute('qaima', pages, pages[0]);
  const [menu, setMenu] = usePersisted<Menu>('qaima:menu', seedMenu);
  const [brand, setBrand] = usePersisted<Brand>('qaima:brand', seedBrand);
  const [tables, setTables] = usePersisted<Table[]>('qaima:tables', seedTables);
  const [views, setViews] = usePersisted<Views>('qaima:views', seedViews);
  const [toast, notify] = useToast();
  const [table, setTable] = useState<number | null>(null);
  const [jump, setJump] = useState(false);
  const [undo, setUndo] = useState<{ menu: Menu; label: string } | null>(null);
  useTitle(`${navItems.find((n) => n.id === page)?.label} — قائمة`);

  useEffect(() => {
    if (!undo) return;
    const t = setTimeout(() => setUndo(null), 7000);
    return () => clearTimeout(t);
  }, [undo]);

  // one-shot: a table preview opens the phone tab on narrow screens
  useEffect(() => {
    if (page !== 'menu') setJump(false);
  }, [page]);

  const addView = (id: string) =>
    setViews((v) => {
      const data = (v[id] ?? [0, 0, 0, 0, 0, 0, 0]).slice();
      data[6] += 1;
      return { ...v, [id]: data };
    });

  const phone = <Phone menu={menu} brand={brand} table={table} onView={addView} />;
  const catId = param || (menu.cats[0]?.id ?? '');

  return (
    <div className={x.theme}>
      <header className={x.top}>
        <div className={x.logo}>
          <svg width="34" height="34" viewBox="0 0 34 34" aria-hidden="true">
            <rect width="34" height="34" rx="9" fill="#fbc02d" />
            <path d="M8 8h7v7H8zM19 8h7v7h-7zM8 19h7v7H8zM19 19h3v3h-3zM23 23h3v3h-3z" fill="#1b5e20" />
          </svg>
          <span>قائمة</span>
        </div>
        <nav className={x.nav} aria-label="أقسام التطبيق">
          {navItems.map((n) => (
            <Link key={n.id} to={href(n.id)} go={() => go(n.id)} current={page === n.id}>
              <Icon name={n.icon} size={18} />
              <span>{n.label}</span>
            </Link>
          ))}
        </nav>
        <span className={x.place}>{brand.name}</span>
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
              onDeleted={(snapshot, label) => setUndo({ menu: snapshot, label })}
            />
          </Split>
        )}
        {page === 'design' && (
          <Split phone={phone}>
            <Design brand={brand} setBrand={setBrand} notify={notify} />
          </Split>
        )}
        {page === 'tables' && (
          <Tables
            brand={brand}
            tables={tables}
            setTables={setTables}
            notify={notify}
            onPreview={(n) => {
              setTable(n);
              setJump(true);
              go('menu');
              notify(`المعاينة الآن كأنها من الطاولة ${n}`);
            }}
          />
        )}
        {page === 'stats' && <Stats menu={menu} views={views} param={param} href={href} go={go} />}
      </main>

      {undo && page === 'menu' && (
        <div className={x.undoFloat} role="status">
          <span>{undo.label}</span>
          <button
            type="button"
            onClick={() => {
              setMenu(undo.menu);
              setUndo(null);
            }}
          >
            تراجع
          </button>
        </div>
      )}
      <Toast toast={toast} />
    </div>
  );
}
