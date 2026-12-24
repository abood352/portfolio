import '@fontsource/cairo/400.css';
import '@fontsource/cairo/500.css';
import '@fontsource/cairo/600.css';
import x from './sahaba.module.css';
import { useEffect, useMemo, useRef, useState, type ChangeEvent, type DragEvent, type FormEvent, type ReactNode } from 'react';
import { addDays, fmt, todayIso, uid, usePersisted, useRoute, useStartBlank, useTitle, useToast } from '../kit';
import { Dialog, Link, s, Toast } from '../ui';
import { arCount, gDate, usePending } from '../gulf';
import { Icon } from '../icons';

/* ───────── types and seed ───────── */
const pages = ['files', 'file', 'shared', 'trash', 'storage'] as const;
type Page = (typeof pages)[number];
type Kind = 'folder' | 'pdf' | 'doc' | 'sheet' | 'slides' | 'image' | 'video' | 'audio' | 'zip';
type Role = 'view' | 'comment' | 'edit';
type LinkAccess = 'off' | 'view' | 'edit';
interface Share {
  email: string;
  role: Role;
}
interface Item {
  id: string;
  name: string;
  kind: Kind;
  parent: string;
  size: number; // MB
  modified: string;
  shares: Share[];
  link: LinkAccess;
  trashed?: string;
}
interface Upload {
  id: string;
  name: string;
  kind: Kind;
  size: number;
  parent: string;
  progress: number;
  done: boolean;
}

const ROOT = 'root';
const QUOTA = 5120;

const kindLabel: Record<Kind, string> = {
  folder: 'مجلد', pdf: 'ملف PDF', doc: 'مستند', sheet: 'جدول بيانات', slides: 'عرض تقديمي', image: 'صورة', video: 'فيديو', audio: 'تسجيل صوتي', zip: 'ملف مضغوط',
};
const roleLabel: Record<Role, string> = { view: 'عرض فقط', comment: 'تعليق', edit: 'تعديل' };
const linkLabel: Record<LinkAccess, string> = { off: 'الرابط متوقف', view: 'من لديه الرابط يعرض', edit: 'من لديه الرابط يعدّل' };

const people: Record<string, string> = { 'noura@bunyan-eng.example': 'نورة العتيبي', 'fahad@bunyan-eng.example': 'فهد الشمري', 'reem@bunyan-eng.example': 'ريم الزهراني', 'majed@bunyan-eng.example': 'ماجد القحطاني' };
const nameOf = (email: string) => people[email] ?? email;

function seed(): Item[] {
  const t = todayIso();
  const item = (id: string, name: string, kind: Kind, parent: string, size: number, age: number, extra: Partial<Item> = {}): Item => ({
    id, name, kind, parent, size, modified: addDays(t, -age), shares: [], link: 'off', ...extra,
  });
  return [
    item('work', 'مشاريع 2026', 'folder', ROOT, 0, 2, { shares: [{ email: 'noura@bunyan-eng.example', role: 'edit' }, { email: 'site.supervisor@bunyan-eng.example', role: 'view' }] }),
    item('family', 'العائلة', 'folder', ROOT, 0, 6),
    item('study', 'الزكاة والضريبة', 'folder', ROOT, 0, 19),
    item('contracts', 'عقود وعروض أسعار', 'folder', 'work', 0, 4),
    item('designs', 'مخططات فيلا حي النرجس', 'folder', 'work', 0, 1),
    item('trip', 'رحلة أبها', 'folder', 'family', 0, 33),
    item('plan', 'جدول دفعات مشروع النرجس.pdf', 'pdf', ROOT, 0.37, 1, { link: 'view' }),
    item('budget', 'جدول كميات ملحق الشهراني.xlsx', 'sheet', ROOT, 0.8, 3),
    item('welcome', 'IMG-20261102-WA0047.jpg', 'image', ROOT, 0.3, 40),
    item('backup', 'أرشيف مشاريع 2024.zip', 'zip', ROOT, 1387.6, 90),
    item('offer', 'QT-0418 عرض سعر تشطيب مجلس وملحق خارجي لمنزل أبو عبدالرحمن الشهراني.pdf', 'pdf', 'contracts', 1.9, 5, { shares: [{ email: 'fahad@bunyan-eng.example', role: 'comment' }, { email: 'm.sh1987@mail.example', role: 'view' }] }),
    item('lease', 'عقد الايجار نهائي 2.docx', 'doc', 'contracts', 0.6, 9),
    item('scan', 'scan0032.pdf', 'pdf', ROOT, 2.7, 13),
    item('deck', 'ملف تعريف المكتب v3.pptx', 'slides', 'work', 24.5, 2, {
      shares: [{ email: 'reem@bunyan-eng.example', role: 'view' }, { email: 'majed@bunyan-eng.example', role: 'edit' }],
    }),
    item('sales', 'مستخلصات المشاريع 2026.xlsx', 'sheet', 'work', 2.2, 7),
    item('meeting', 'تسجيل اجتماع الفريق.mp3', 'audio', 'work', 37.2, 8),
    item('home', 'A-101 الدور الأرضي.png', 'image', 'designs', 4.6, 1),
    item('mobile', 'A-102 الدور الأول.png', 'image', 'designs', 3.1, 1),
    item('walk', 'زيارة الموقع صب السقف.mp4', 'video', 'designs', 412.3, 12),
    item('mountain', 'IMG_4471.jpg', 'image', 'trip', 8.2, 34),
    item('valley', 'الوادي صباحاً.jpg', 'image', 'trip', 7.4, 34),
    item('clip', 'مشي العصر.mp4', 'video', 'trip', 968.4, 33),
    item('research', 'إقرار ضريبة القيمة المضافة الربع الثالث.pdf', 'pdf', 'study', 5.7, 20),
    item('lecture', 'مكالمة المحاسب عن الزكاة.mp3', 'audio', 'study', 84.9, 22),
    item('oldlist', 'قائمة مشتريات قديمة.docx', 'doc', ROOT, 0.2, 60, { trashed: addDays(t, -3) }),
    item('dupe', 'نسخة مكررة من ملف التعريف.pptx', 'slides', 'work', 23.8, 15, { trashed: addDays(t, -11) }),
  ];
}

/* text behind the sample documents, first line is the heading */
const seedText: Record<string, string[]> = {
  plan: ['جدول دفعات مشروع النرجس', 'الدفعة الأولى 30% عند توقيع العقد، سُددت بحوالة.', 'الدفعة الثانية 25% بعد صب سقف الدور الأرضي.', 'الدفعة الثالثة 25% بعد انتهاء اللياسة والعزل.', 'الدفعة الأخيرة 20% عند التسليم النهائي ومحضر الاستلام.'],
  offer: ['عرض سعر QT-0418', 'إلى: أبو عبدالرحمن الشهراني، الرياض.', 'النطاق: تشطيب المجلس والملحق الخارجي شاملاً اللياسة والدهان والأرضيات وجبس السقف.', 'الأسعار حسب جدول الكميات المرفق وتضاف ضريبة القيمة المضافة 15%.', 'مدة التنفيذ 47 يوم عمل من استلام الموقع. العرض صالح 21 يوماً.'],
  lease: ['عقد إيجار مكتب', 'الطرف الأول: المؤجر. الطرف الثاني: المكتب الهندسي.', 'العين المؤجرة: مكتب في الدور الثاني بحي الملقا، مساحته 118 م2.', 'مدة العقد سنة هجرية واحدة، والإيجار يدفع على دفعتين.', 'ملاحظة: تراجع مادة الصيانة قبل التوقيع.'],
  deck: ['ملف تعريف المكتب', 'تصميم معماري وإشراف على التنفيذ للفلل والملاحق في الرياض.', 'أعمال حالية: فيلا حي النرجس، ملحق الشهراني، مستودع السلي.', 'خطوات العمل: زيارة الموقع، رفع المقاسات، المخططات، جدول الكميات، الإشراف.'],
  research: ['إقرار ضريبة القيمة المضافة، الربع الثالث', 'الفترة من يوليو إلى سبتمبر.', 'المبيعات الخاضعة للنسبة الأساسية: 147,385.00 ر.س، ضريبتها 22,107.75 ر.س.', 'المشتريات القابلة للخصم: 38,912.50 ر.س، ضريبتها 5,836.88 ر.س.', 'صافي الضريبة المستحقة: 16,270.87 ر.س.'],
  scan: ['محضر استلام موقع', 'استلم المقاول موقع ملحق الشهراني خالياً من العوائق.', 'عداد الكهرباء يعمل، ولا توجد نقطة ماء قريبة.', 'التوقيعات بخط اليد في أصل الورقة.'],
};

/* rows behind the sample spreadsheets: [item, quantity, unit price] */
const sheetRows: Record<string, [string, number, number][]> = {
  budget: [['أعمال لياسة الملحق (م2)', 140, 32], ['بلاط أرضيات المجلس (م2)', 48, 145], ['دهان داخلي (م2)', 210, 18], ['جبس بورد للسقف (م2)', 52, 95], ['نقاط كهرباء', 36, 120]],
  sales: [['دفعة تصميم فيلا حي النرجس', 1, 18500], ['إشراف شهري على موقع الملقا', 3, 6500], ['رفع مساحي لأرض حي العارض', 1, 2800], ['مخططات سلامة لمستودع السلي', 1, 4200]],
};
const seedIds = new Set(seed().map((i) => i.id));
const downloadable = (i: Item) => i.kind !== 'folder' && (!seedIds.has(i.id) || i.id in sheetRows || i.id in seedText);
const sheetTotals = (rows: [string, number, number][]) => {
  const sub = rows.reduce((a, [, qty, price]) => a + qty * price, 0);
  return { sub, vat: sub * 0.15, total: sub * 1.15 };
};

/* ───────── uploaded file contents (IndexedDB, keyed by item id) ───────── */
function withStore<T>(mode: IDBTransactionMode, work: (store: IDBObjectStore) => IDBRequest<T>): Promise<T> {
  return new Promise((resolve, reject) => {
    const open = indexedDB.open('sahaba-files', 1);
    open.onupgradeneeded = () => open.result.createObjectStore('blobs');
    open.onerror = () => reject(open.error);
    open.onsuccess = () => {
      const db = open.result;
      const tx = db.transaction('blobs', mode);
      const request = work(tx.objectStore('blobs'));
      tx.oncomplete = () => { db.close(); resolve(request.result); };
      tx.onabort = () => { db.close(); reject(tx.error); };
    };
  });
}
const putBlob = (id: string, blob: Blob) => withStore('readwrite', (st) => st.put(blob, id));
const getBlob = (id: string) => withStore<Blob | undefined>('readonly', (st) => st.get(id));
const dropBlobs = (ids: Iterable<string>) => {
  for (const id of ids) withStore('readwrite', (st) => st.delete(id)).catch(() => undefined);
};
function saveAs(blob: Blob, name: string) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
// leading quote stops spreadsheet apps from reading a name as a formula
const csv = (rows: (string | number)[][]) =>
  new Blob(['\uFEFF' + rows.map((r) => r.map((c) => `"${String(c).replace(/^[=+\-@]/, "'$&").replace(/"/g, '""')}"`).join(',')).join('\r\n')], { type: 'text/csv;charset=utf-8' });
const urlOf = (item: Item) => `${location.origin}${location.pathname}#demo/sahaba/${item.kind === 'folder' ? 'files' : 'file'}/${item.id}`;

/* ───────── helpers ───────── */
const extKinds: Record<string, Kind> = {
  pdf: 'pdf', doc: 'doc', docx: 'doc', txt: 'doc', xls: 'sheet', xlsx: 'sheet', csv: 'sheet', ppt: 'slides', pptx: 'slides',
  png: 'image', jpg: 'image', jpeg: 'image', gif: 'image', webp: 'image', svg: 'image', mp4: 'video', mov: 'video',
  mp3: 'audio', wav: 'audio', m4a: 'audio', zip: 'zip', rar: 'zip',
};
const splitName = (name: string) => {
  const i = name.lastIndexOf('.');
  return i > 0 ? { base: name.slice(0, i), ext: name.slice(i) } : { base: name, ext: '' };
};
const kindOf = (name: string): Kind => extKinds[splitName(name).ext.slice(1).toLowerCase()] ?? 'doc';

function isAlive(items: Item[], id: string): boolean {
  if (id === ROOT) return true;
  const it = items.find((i) => i.id === id);
  return !!it && !it.trashed && isAlive(items, it.parent);
}
function subtree(items: Item[], id: string): Item[] {
  const self = items.filter((i) => i.id === id);
  return [...self, ...items.filter((i) => i.parent === id).flatMap((c) => subtree(items, c.id))];
}
const sizeOf = (items: Item[], id: string) => subtree(items, id).reduce((a, i) => a + i.size, 0);
function pathOf(items: Item[], id: string): Item[] {
  const it = items.find((i) => i.id === id);
  return it ? [...pathOf(items, it.parent), it] : [];
}
function freeName(items: Item[], parent: string, name: string, self?: string) {
  const taken = new Set(items.filter((i) => i.parent === parent && !i.trashed && i.id !== self).map((i) => i.name));
  const { base, ext } = splitName(name);
  let next = name;
  for (let n = 2; taken.has(next); n++) next = `${base} (${n})${ext}`;
  return next;
}
const itemsCount = (n: number) => (n === 0 ? 'فارغ' : arCount(n, 'عنصر واحد', 'عنصران', 'عناصر', 'عنصراً'));

const sizeParts = (mb: number) => (mb >= 1024 ? [fmt(mb / 1024, 2), 'ج.ب'] : mb >= 1 ? [fmt(mb, 1), 'م.ب'] : [fmt(mb * 1024), 'ك.ب']);
const sizeText = (mb: number) => sizeParts(mb).join(' ');
function Size({ mb }: { mb: number }) {
  const [value, unit] = sizeParts(mb);
  return (
    <span>
      <span className={s.num}>{value}</span> {unit}
    </span>
  );
}

/* ───────── file glyphs ───────── */
const glyphs: Record<Kind, string> = {
  folder: 'M2 5h6l2 2h8v9H2z',
  pdf: 'M5 2h7l4 4v12H5zM12 2v4h4M8 11h5M8 14h5',
  doc: 'M5 2h10v16H5zM8 6h4M8 10h4M8 14h3',
  sheet: 'M3 4h14v12H3zM3 8h14M3 12h14M9 4v12',
  slides: 'M3 4h14v9H3zM10 13v4M7 17h6',
  image: 'M3 4h14v12H3zM3 14l4-4 3 3 3-3 4 4M7 7h1',
  video: 'M3 4h14v12H3zM8 7l5 3-5 3z',
  audio: 'M4 8v4M8 5v10M12 7v6M16 9v2',
  zip: 'M4 3h12v14H4zM10 3v2M10 7v2M10 11v3',
};

function Tile({ kind }: { kind: Kind }) {
  return (
    <span className={`${x.tile} ${kind === 'folder' ? x.folder : ''}`} aria-hidden="true">
      <svg width="18" height="18" viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="1.4" strokeLinejoin="round">
        <path d={glyphs[kind]} />
      </svg>
    </span>
  );
}

const ListGlyph = () => (
  <svg width="16" height="16" viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="1.6" aria-hidden="true">
    <path d="M3 5h14M3 10h14M3 15h14" />
  </svg>
);

const UploadGlyph = () => (
  <svg width="16" height="16" viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="1.8" aria-hidden="true">
    <path d="M10 13V3M6 7l4-4 4 4M3 14v3h14v-3" />
  </svg>
);

function Blank({ title, hint, action }: { title: string; hint?: string; action?: ReactNode }) {
  return (
    <div className={x.blank}>
      <strong>{title}</strong>
      {hint && <span>{hint}</span>}
      {action}
    </div>
  );
}

/* drawings for the seeded floor plans: [x, y, width, height, room] */
type Room = [number, number, number, number, string];
const floorPlans: Record<string, Room[]> = {
  home: [[10, 10, 190, 120, 'مجلس الرجال'], [200, 10, 110, 120, 'المدخل'], [310, 10, 160, 180, 'صالة العائلة'], [10, 130, 130, 170, 'غرفة الطعام'], [140, 130, 170, 80, 'دورة مياه ومغاسل'], [140, 210, 170, 90, 'الدرج'], [310, 190, 160, 110, 'المطبخ']],
  mobile: [[10, 10, 200, 150, 'غرفة النوم الرئيسية'], [210, 10, 100, 90, 'غرفة ملابس'], [210, 100, 100, 60, 'حمام'], [310, 10, 160, 150, 'غرفة نوم 2'], [10, 160, 150, 140, 'غرفة نوم 3'], [160, 160, 150, 140, 'صالة علوية'], [310, 160, 160, 140, 'سطح']],
};
function FloorPlan({ rooms, label }: { rooms: Room[]; label: string }) {
  return (
    <svg className={x.drawing} viewBox="0 0 480 310" role="img" aria-label={label}>
      {rooms.map(([left, top, width, height, name]) => (
        <g key={name}>
          <rect x={left} y={top} width={width} height={height} />
          <text x={left + width / 2} y={top + height / 2} textAnchor="middle" dominantBaseline="middle">{name}</text>
        </g>
      ))}
    </svg>
  );
}

/* ───────── folder tree ───────── */
function Tree({ items, parent, current, href, go, depth }: {
  items: Item[];
  parent: string;
  current: string;
  href: (id: string) => string;
  go: (id: string) => void;
  depth: number;
}) {
  const folders = items.filter((i) => i.kind === 'folder' && i.parent === parent && !i.trashed);
  if (!folders.length) return null;
  return (
    <ul className={x.tree}>
      {folders.map((f) => (
        <TreeNode key={f.id} folder={f} items={items} current={current} href={href} go={go} depth={depth} />
      ))}
    </ul>
  );
}
function TreeNode({ folder, items, current, href, go, depth }: {
  folder: Item;
  items: Item[];
  current: string;
  href: (id: string) => string;
  go: (id: string) => void;
  depth: number;
}) {
  const onPath = pathOf(items, current).some((p) => p.id === folder.id);
  const [open, setOpen] = useState(onPath);
  useEffect(() => {
    if (onPath) setOpen(true);
  }, [onPath]);
  const hasKids = items.some((i) => i.kind === 'folder' && i.parent === folder.id && !i.trashed);
  return (
    <li>
      <div className={`${x.node} ${current === folder.id ? x.nodeOn : ''}`}>
        {hasKids ? (
          <button type="button" className={x.twist} aria-expanded={open} aria-label={`${open ? 'طي' : 'فتح'} ${folder.name}`} onClick={() => setOpen(!open)}><Icon name={open ? 'chevD' : 'chevL'} size={14} /></button>
        ) : (
          <span className={x.twist} />
        )}
        <Link to={href(folder.id)} go={() => go(folder.id)} current={current === folder.id} className={x.nodeLink}>
          <Tile kind="folder" />
          <span>{folder.name}</span>
        </Link>
      </div>
      {open && depth < 6 && <Tree items={items} parent={folder.id} current={current} href={href} go={go} depth={depth + 1} />}
    </li>
  );
}

/* ───────── dialogs ───────── */
function NameDialog({ items, parent, target, onClose, onSave }: {
  items: Item[];
  parent: string;
  target?: Item;
  onClose: () => void;
  onSave: (name: string) => void;
}) {
  const parts = target && target.kind !== 'folder' ? splitName(target.name) : { base: target?.name ?? '', ext: '' };
  const [value, setValue] = useState(parts.base);
  const [error, setError] = useState('');
  const [pending, run] = usePending();
  const submit = (e: FormEvent) => {
    e.preventDefault();
    const base = value.trim();
    const full = base + parts.ext;
    if (!base) return setError('اكتب اسماً');
    if (/[\\/:*?"<>|]/.test(base)) return setError('احذف الرموز \\ / : * ? " < > |');
    if (base.length > 120) return setError(`الاسم ${base.length} حرفاً والحد 120. اختصره`);
    if (items.some((i) => i.parent === parent && !i.trashed && i.id !== target?.id && i.name === full))
      return setError('الاسم مستخدم في هذا المجلد. غيّره');
    run(() => onSave(full), 450);
  };
  return (
    <Dialog title={target ? 'إعادة التسمية' : 'مجلد جديد'} onClose={onClose}>
      <form onSubmit={submit} noValidate>
        <label className={x.field}><span>الاسم {parts.ext && <bdi className={x.muted}>({parts.ext})</bdi>}</span>
          <input className={x.input} value={value} aria-invalid={!!error} onChange={(e) => { setValue(e.target.value); setError(''); }} />
        </label>
        {error && <p className={x.error} role="alert">{error}</p>}
        <div className={x.dialogActions}>
          <button type="button" className={x.btn} onClick={onClose}>إلغاء</button>
          <button type="submit" className={`${x.btn} ${x.primary}`} disabled={pending}>
            {pending ? 'جارٍ الحفظ' : target ? 'حفظ الاسم' : 'إنشاء المجلد'}
          </button>
        </div>
      </form>
    </Dialog>
  );
}

function MoveDialog({ items, ids, onClose, onMove }: { items: Item[]; ids: string[]; onClose: () => void; onMove: (to: string) => void }) {
  const blocked = new Set(ids.flatMap((id) => subtree(items, id).map((i) => i.id)));
  const targets = [
    { id: ROOT, label: 'ملفاتي', depth: 0 }, ...items
      .filter((i) => i.kind === 'folder' && !blocked.has(i.id) && isAlive(items, i.id))
      .map((f) => ({ id: f.id, label: f.name, depth: pathOf(items, f.id).length, order: pathOf(items, f.id).map((p) => p.name).join('/') }))
      .sort((a, b) => a.order.localeCompare(b.order, 'ar')),
  ];
  const stays = (to: string) => ids.every((id) => items.find((i) => i.id === id)?.parent === to);
  const [to, setTo] = useState('');
  return (
    <Dialog title={`نقل ${itemsCount(ids.length)}`} onClose={onClose}>
      <fieldset className={x.targets}>
        <legend>اختر المجلد الوجهة</legend>
        {targets.map((t) => (
          <label key={t.id} style={{ paddingInlineStart: 10 + t.depth * 18 }} className={to === t.id ? x.targetOn : ''}>
            <input type="radio" name="target" value={t.id} disabled={stays(t.id)} checked={to === t.id} onChange={() => setTo(t.id)} />
            <Tile kind="folder" />
            <span>{t.label}</span>
            {stays(t.id) && <small>الموقع الحالي</small>}
          </label>
        ))}
      </fieldset>
      <div className={x.dialogActions}><button type="button" className={x.btn} onClick={onClose}>إلغاء</button> <button type="button" className={`${x.btn} ${x.primary}`} disabled={!to} onClick={() => onMove(to)}>نقل إلى هنا</button></div>
    </Dialog>
  );
}

function ShareDialog({ item, onClose, onChange, notify }: {
  item: Item;
  onClose: () => void;
  onChange: (patch: Partial<Item>) => void;
  notify: (text: string, tone?: 'ok' | 'err') => void;
}) {
  const [email, setEmail] = useState('');
  const [role, setRole] = useState<Role>('view');
  const [error, setError] = useState('');
  const [saved, setSaved] = useState('');
  const [pending, run] = usePending();
  const [removed, setRemoved] = useState<{ share: Item['shares'][number]; index: number } | null>(null);
  useEffect(() => {
    if (!removed) return;
    const t = setTimeout(() => setRemoved(null), 6000);
    return () => clearTimeout(t);
  }, [removed]);
  const unshare = (email: string) => {
    const index = item.shares.findIndex((p) => p.email === email);
    setRemoved({ share: item.shares[index], index });
    onChange({ shares: item.shares.filter((p) => p.email !== email) });
  };
  const reshare = ({ share, index }: { share: Item['shares'][number]; index: number }) => {
    if (!item.shares.some((p) => p.email === share.email)) onChange({ shares: [...item.shares.slice(0, index), share, ...item.shares.slice(index)] });
    setRemoved(null);
  };
  const address = urlOf(item);
  const invite = (e: FormEvent) => {
    e.preventDefault();
    const value = email.trim().toLowerCase();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value)) return setError('اكتب بريداً مثل name@bunyan-eng.example');
    if (item.shares.some((p) => p.email === value)) return setError('لهذا البريد صلاحية. عدّلها من القائمة');
    run(() => {
      onChange({ shares: [...item.shares, { email: value, role }] });
      setEmail('');
      setSaved(value);
      notify('حُفظت الصلاحية');
    }, 600);
  };
  const copy = (text: string, ok: string) => {
    const fail = () => notify('تعذر النسخ. حدد النص وانسخه يدوياً', 'err');
    const done = navigator.clipboard?.writeText(text);
    if (!done) return fail();
    done.then(() => notify(ok)).catch(fail);
  };
  const savedShare = item.shares.find((p) => p.email === saved);
  return (
    <Dialog title={`مشاركة: ${item.name}`} onClose={onClose}>
      <form onSubmit={invite} noValidate className={x.invite}>
        <label className={x.field}><span>بريد الشخص</span>
          <input className={x.input} type="email" dir="ltr" list="sahaba-people" value={email} aria-invalid={!!error} placeholder="name@bunyan-eng.example" onChange={(e) => { setEmail(e.target.value); setError(''); }} />
          <datalist id="sahaba-people">{Object.keys(people).map((p) => <option key={p} value={p} />)}</datalist>
        </label>
        <label className={x.field}><span>الصلاحية</span>
          <select className={x.input} value={role} onChange={(e) => setRole(e.target.value as Role)}>{Object.entries(roleLabel).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</select>
        </label>
        <button type="submit" className={`${x.btn} ${x.primary}`} disabled={pending}>{pending ? 'جارٍ الإضافة' : 'إضافة'}</button>
      </form>
      {error && <p className={x.error} role="alert">{error}</p>}
      {savedShare && (
        <p className={x.savedRow}>
          <span>حُفظت صلاحية <bdi>{nameOf(savedShare.email)}</bdi></span>
          <button type="button" className={`${x.btn} ${x.small}`} onClick={() => copy(`مرحباً، هذا رابط «${item.name}» بصلاحية ${roleLabel[savedShare.role]}:\n${address}`, 'نُسخت الرسالة')}>نسخ رسالة واتساب</button>
        </p>
      )}
      {item.shares.length === 0 ? (
        <p className={x.muted}>لا أحد غيرك</p>
      ) : (
        <ul className={x.people}>
          {item.shares.map((p) => (
            <li key={p.email}>
              <span>
                <strong>{nameOf(p.email)}</strong>
                {people[p.email] && <small dir="ltr">{p.email}</small>}
              </span>
              <select
                className={x.input}
                value={p.role}
                aria-label={`صلاحية ${nameOf(p.email)}`}
                onChange={(e) => onChange({ shares: item.shares.map((q) => (q.email === p.email ? { ...q, role: e.target.value as Role } : q)) })}
              >
                {Object.entries(roleLabel).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
              </select>
              <button type="button" className={x.iconBtn} aria-label={`إزالة ${nameOf(p.email)}`} onClick={() => unshare(p.email)}><Icon name="x" size={16} /></button>
            </li>
          ))}
        </ul>
      )}
      {removed && (
        <p className={x.savedRow} role="status">
          <span>أُزيلت صلاحية <bdi>{nameOf(removed.share.email)}</bdi></span>
          <button type="button" className={`${x.btn} ${x.small}`} onClick={() => reshare(removed)}>تراجع</button>
        </p>
      )}
      <div className={x.linkBox}>
        <label className={x.field}><span>الوصول عبر الرابط</span>
          <select className={x.input} value={item.link} onChange={(e) => onChange({ link: e.target.value as LinkAccess })}>{Object.entries(linkLabel).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</select>
        </label>
        {item.link !== 'off' && (
          <div className={x.linkRow}>
            <bdi dir="ltr">{address}</bdi>
            <small className={x.muted}>يعمل على هذا الجهاز</small>
            <button type="button" className={`${x.btn} ${x.small}`} onClick={() => copy(address, 'نُسخ الرابط')}>نسخ الرابط</button>
          </div>
        )}
      </div>
      <div className={x.dialogActions}><button type="button" className={`${x.btn} ${x.primary}`} onClick={onClose}>تم</button></div>
    </Dialog>
  );
}

/* ───────── file preview ───────── */
type Loaded = { state: 'loading' | 'none' } | { state: 'ready'; blob: Blob; url: string; text: string };

function Preview({ item }: { item: Item }) {
  const [data, setData] = useState<Loaded>({ state: 'loading' });
  const ext = splitName(item.name).ext.slice(1).toLowerCase();
  const isText = ext === 'txt' || ext === 'csv';
  useEffect(() => {
    let alive = true;
    let url = '';
    getBlob(item.id)
      .then(async (blob) => {
        if (!blob) return alive && setData({ state: 'none' });
        const text = isText ? await blob.slice(0, 100_000).text() : '';
        if (!alive) return;
        // force the PDF type so the frame can never render the file as a web page
        url = URL.createObjectURL(item.kind === 'pdf' ? new Blob([blob], { type: 'application/pdf' }) : blob);
        setData({ state: 'ready', blob, url, text });
      })
      .catch(() => alive && setData({ state: 'none' }));
    return () => {
      alive = false;
      if (url) URL.revokeObjectURL(url);
    };
  }, [item.id, item.kind, isText]);

  if (data.state === 'loading') return <p className={x.noPreview} role="status">جارٍ فتح الملف</p>;
  if (data.state === 'ready') {
    if (item.kind === 'image') return <img className={x.media} src={data.url} alt={item.name} />;
    if (item.kind === 'video') return <video className={x.media} src={data.url} controls />;
    if (item.kind === 'audio') return <audio className={x.audioPlayer} src={data.url} controls />;
    if (item.kind === 'pdf') return <iframe className={x.pdfFrame} src={data.url} title={item.name} />;
    if (isText) return <pre className={x.textFile} dir="auto">{data.text}</pre>;
  }
  const rows = sheetRows[item.id];
  if (data.state === 'none' && rows) {
    const sum = sheetTotals(rows);
    return (
      <div className={x.sheetWrap}>
        <table className={x.cells}>
          <thead><tr><th>البند</th><th>الكمية</th><th>السعر (ر.س)</th><th>الإجمالي (ر.س)</th></tr></thead>
          <tbody>
            {rows.map(([name, qty, price]) => (
              <tr key={name}>
                <th scope="row">{name}</th>
                <td className={s.num}>{fmt(qty)}</td>
                <td className={s.num}>{fmt(price, 2)}</td>
                <td className={s.num}>{fmt(qty * price, 2)}</td>
              </tr>
            ))}
          </tbody>
          <tfoot>
            {([['المجموع', sum.sub], ['ضريبة القيمة المضافة 15%', sum.vat], ['الإجمالي مع الضريبة', sum.total]] as const).map(([label, value]) => (
              <tr key={label}><th scope="row" colSpan={3}>{label}</th><td className={s.num}>{fmt(value, 2)}</td></tr>
            ))}
          </tfoot>
        </table>
      </div>
    );
  }
  const lines = data.state === 'none' ? seedText[item.id] : undefined;
  if (lines) {
    return (
      <article className={x.paper}>
        {lines.map((line, i) => (i === 0 ? <h2 key={line}>{line}</h2> : <p key={line}>{line}</p>))}
      </article>
    );
  }
  const floor = data.state === 'none' ? floorPlans[item.id] : undefined;
  if (floor) return <FloorPlan rooms={floor} label={item.name} />;
  return <p className={x.noPreview}>لا تتوفر معاينة لهذا الملف</p>;
}

/* ───────── app ───────── */
type Modal = { type: 'name'; id?: string } | { type: 'move' | 'delete'; ids: string[] } | { type: 'share'; id: string } | { type: 'upload' } | { type: 'purge'; ids: string[] };
type SortKey = 'name' | 'modified' | 'size';

export default function Sahaba() {
  const { page, param, go, href } = useRoute<Page>('sahaba', pages, 'files');
  const [items, setItems] = usePersisted<Item[]>('sahaba:files:v2', seed);
  const [view, setView] = usePersisted<'grid' | 'list'>('sahaba:view:v2', 'list');
  const [modal, setModal] = useState<Modal | null>(null);
  const [selected, setSelected] = useState<string[]>([]);
  const [query, setQuery] = useState('');
  const [sort, setSort] = useState<{ key: SortKey; desc: boolean }>({ key: 'name', desc: false });
  const searchInput = useRef<HTMLInputElement>(null);
  const [treeOpen, setTreeOpen] = useState(false);
  const [filter, setFilter] = useState<'all' | 'link' | 'people'>('all');
  const [queue, setQueue] = useState<Upload[]>([]);
  const [paused, setPaused] = useState(false);
  const [undo, setUndo] = useState<string[]>([]);
  const [toast, show] = useToast();
  const fileInput = useRef<HTMLInputElement>(null);
  const [dragging, setDragging] = useState(false);

  useEffect(() => {
    if (!undo.length) return;
    const t = setTimeout(() => setUndo([]), 8000);
    return () => clearTimeout(t);
  }, [undo]);

  useEffect(() => {
    setSelected([]);
    setQuery('');
    setTreeOpen(false);
    setModal(null);
  }, [page, param]);

  // keep the visitor's own uploads and folders, moved out of removed seeded folders
  useStartBlank(() => {
    setItems((list) => list.filter((i) => !seedIds.has(i.id)).map((i) => (seedIds.has(i.parent) ? { ...i, parent: ROOT } : i)));
    setUndo([]);
    setSelected([]);
    setModal(null);
    go('files');
  });

  const active = queue.some((q) => q.progress < 100);
  useEffect(() => {
    if (!active || paused) return;
    const t = setInterval(() => {
      setQueue((list) => list.map((q) => (q.progress < 100 ? { ...q, progress: Math.min(100, q.progress + Math.max(3, 22 - Math.sqrt(q.size))) } : q)));
    }, 280);
    return () => clearInterval(t);
  }, [active, paused]);

  useEffect(() => {
    const done = queue.filter((q) => q.progress >= 100 && !q.done);
    if (!done.length) return;
    setItems((list) => {
      let next = list;
      for (const q of done) {
        if (next.some((i) => i.id === q.id)) continue;
        const parent = isAlive(next, q.parent) ? q.parent : ROOT;
        next = [...next, { id: q.id, name: freeName(next, parent, q.name), kind: q.kind, parent, size: q.size, modified: todayIso(), shares: [], link: 'off' }];
      }
      return next;
    });
    setQueue((list) => list.map((q) => (done.some((d) => d.id === q.id) ? { ...q, done: true } : q)));
    show(done.length === 1 ? `اكتمل رفع ${done[0].name}` : 'اكتمل رفع الملفات');
  }, [queue, setItems, show]);

  const used = useMemo(() => items.reduce((a, i) => a + i.size, 0), [items]);
  const pendingSize = queue.filter((q) => !q.done).reduce((a, q) => a + q.size, 0);
  const trash = items.filter((i) => i.trashed);
  const current = items.find((i) => i.id === param);
  const folderId = page === 'files' && param ? param : ROOT;
  const folderOk = folderId === ROOT || (current?.kind === 'folder' && isAlive(items, folderId));
  const folderName = folderId === ROOT ? 'ملفاتي' : (current?.name ?? 'مجلد');

  const titles: Record<Page, string> = { files: folderOk ? folderName : 'غير موجود', file: current?.name ?? 'غير موجود', shared: 'المشاركات', trash: 'سلة المحذوفات', storage: 'المساحة' };
  useTitle(`${titles[page]} | سحابة`);

  const patch = (id: string, change: Partial<Item>) => setItems((list) => list.map((i) => (i.id === id ? { ...i, ...change } : i)));
  const toFolder = (id: string) => (id === ROOT ? href('files') : href('files', id));
  const openFolder = (id: string) => (id === ROOT ? go('files') : go('files', id));

  const addUploads = (files: File[]) => {
    if (!files.length) return;
    const sized = files.map((file) => ({ id: uid(), file, size: Math.max(0.01, file.size / 1_048_576) }));
    const total = sized.reduce((a, f) => a + f.size, 0);
    const left = Math.max(0, QUOTA - used - pendingSize);
    setModal(null);
    if (total > left) return show(`الملفات ${sizeText(total)} والمتبقي ${sizeText(left)}. أفرغ السلة`, 'err');
    setPaused(false);
    setQueue((list) => [...list, ...sized.map(({ id, file, size }) => ({ id, name: file.name, kind: kindOf(file.name), size, parent: folderOk ? folderId : ROOT, progress: 0, done: false }))]);
    for (const { id, file, size } of sized) {
      putBlob(id, file).catch(() => show(`تعذر حفظ محتوى ملف حجمه ${sizeText(size)}. أفرغ مساحة في المتصفح ثم ارفعه من جديد`, 'err'));
    }
  };
  const pickFiles = (e: ChangeEvent<HTMLInputElement>) => {
    const files = [...(e.target.files ?? [])];
    e.target.value = '';
    addUploads(files);
  };
  const dropFiles = (e: DragEvent) => {
    if (!e.dataTransfer.types.includes('Files')) return;
    e.preventDefault();
    setDragging(false);
    addUploads([...e.dataTransfer.files]);
  };
  const cancelQueue = () => {
    dropBlobs(queue.filter((u) => !u.done).map((u) => u.id));
    setQueue([]);
  };
  const download = async (ids: string[]) => {
    let missing = 0;
    for (const item of items.filter((i) => ids.includes(i.id) && i.kind !== 'folder')) {
      const blob = await getBlob(item.id).catch(() => undefined);
      const rows = sheetRows[item.id];
      const lines = seedText[item.id];
      if (blob) saveAs(blob, item.name);
      else if (lines) saveAs(new Blob(['\uFEFF' + lines.join('\r\n')], { type: 'text/plain;charset=utf-8' }), `${splitName(item.name).base}.txt`);
      else if (rows) {
        const sum = sheetTotals(rows);
        saveAs(csv([['البند', 'الكمية', 'السعر', 'الإجمالي'], ...rows.map(([n, qty, price]) => [n, qty, price, qty * price]), ['المجموع', '', '', sum.sub], ['ضريبة القيمة المضافة 15%', '', '', sum.vat.toFixed(2)], ['الإجمالي', '', '', sum.total.toFixed(2)]]), `${splitName(item.name).base}.csv`);
      } else missing++;
    }
    if (missing) show(`${arCount(missing, 'ملف واحد', 'ملفان', 'ملفات', 'ملفاً')} بلا نسخة على هذا الجهاز. ارفع الملف ثم نزّله`, 'err');
  };
  const exportList = () => {
    saveAs(
      csv([
        ['المسار', 'الاسم', 'النوع', 'الحجم (م.ب)', 'آخر تعديل', 'مشارك مع', 'وصول الرابط', 'في السلة'],
        ...items.map((i) => [
          ['ملفاتي', ...pathOf(items, i.parent).map((p) => p.name)].join('/'), i.name, kindLabel[i.kind], Number(i.size.toFixed(2)), i.modified,
          i.shares.map((p) => `${p.email} (${roleLabel[p.role]})`).join(' | '), linkLabel[i.link], isAlive(items, i.id) ? 'لا' : 'نعم',
        ]),
      ]),
      'sahaba-files.csv',
    );
  };

  const toTrash = (ids: string[]) => {
    setItems((list) => list.map((i) => (ids.includes(i.id) ? { ...i, trashed: todayIso() } : i)));
    setUndo(ids);
    setSelected([]);
    setModal(null);
    if (page === 'file') openFolder(current?.parent ?? ROOT);
  };
  const restore = (ids: string[]) => {
    setItems((list) => {
      let next = list;
      for (const id of ids) {
        const it = next.find((i) => i.id === id);
        if (!it) continue;
        const parent = isAlive(next, it.parent) ? it.parent : ROOT;
        const name = freeName(next, parent, it.name, id);
        next = next.map((i) => (i.id === id ? { ...i, trashed: undefined, parent, name } : i));
      }
      return next;
    });
    setUndo([]);
    setSelected([]);
    show(`استُعيد ${itemsCount(ids.length)}`);
  };
  const purge = (ids: string[]) => {
    setItems((list) => {
      const gone = new Set(ids.flatMap((id) => subtree(list, id).map((i) => i.id)));
      return list.filter((i) => !gone.has(i.id));
    });
    dropBlobs(ids.flatMap((id) => subtree(items, id).map((i) => i.id)));
    setUndo([]);
    setSelected([]);
    setModal(null);
    show('حُذف نهائياً');
  };
  const move = (ids: string[], to: string) => {
    setItems((list) => {
      let next = list;
      for (const id of ids) {
        const it = next.find((i) => i.id === id);
        if (it) next = next.map((i) => (i.id === id ? { ...i, parent: to, name: freeName(next, to, it.name, id), modified: todayIso() } : i));
      }
      return next;
    });
    setSelected([]);
    setModal(null);
    show(`نُقل إلى ${to === ROOT ? 'ملفاتي' : (items.find((i) => i.id === to)?.name ?? '')}`);
  };
  const saveName = (name: string) => {
    if (modal?.type !== 'name') return;
    if (modal.id) patch(modal.id, { name, modified: todayIso() });
    else setItems((list) => [...list, { id: uid(), name, kind: 'folder', parent: folderId, size: 0, modified: todayIso(), shares: [], link: 'off' }]);
    show(modal.id ? 'حُفظ الاسم' : 'أُنشئ المجلد');
    setSelected([]);
    setModal(null);
  };

  const q = query.trim().toLowerCase();
  const compare = (a: Item, b: Item) =>
    sort.key === 'name' ? a.name.localeCompare(b.name, 'ar') : sort.key === 'modified' ? a.modified.localeCompare(b.modified) : sizeOf(items, a.id) - sizeOf(items, b.id);
  const visible = items
    .filter((i) => (q ? isAlive(items, i.id) && i.name.toLowerCase().includes(q) : i.parent === folderId && !i.trashed))
    .sort((a, b) => Number(b.kind === 'folder') - Number(a.kind === 'folder') || (sort.desc ? -compare(a, b) : compare(a, b)));
  const picked = selected.filter((id) => visible.some((i) => i.id === id));
  const toggle = (id: string) => setSelected((list) => (list.includes(id) ? list.filter((v) => v !== id) : [...list, id]));
  const toggleAll = () => setSelected(picked.length === visible.length ? [] : visible.map((i) => i.id));
  const sortBy = (key: SortKey) => setSort((prev) => (prev.key === key ? { key, desc: !prev.desc } : { key, desc: key !== 'name' }));
  const nothingYet = items.length === 0 && queue.length === 0;

  /* keyboard shortcuts, matched by physical key so they work on Arabic layouts */
  const shortcut = useRef<(e: KeyboardEvent) => void>(() => undefined);
  useEffect(() => {
    shortcut.current = (e) => {
      const el = e.target as HTMLElement;
      if (page !== 'files' || !folderOk || modal || e.repeat || e.ctrlKey || e.metaKey || e.altKey) return;
      if (el.closest('select, textarea, [contenteditable], input:not([type="checkbox"])')) return;
      let action: (() => void) | undefined;
      if (e.code === 'Slash') action = () => searchInput.current?.focus();
      else if (e.code === 'KeyN') action = () => setModal({ type: 'name' });
      else if (e.code === 'KeyU') action = () => setModal({ type: 'upload' });
      else if (e.code === 'F2' && picked.length === 1) action = () => setModal({ type: 'name', id: picked[0] });
      else if (e.code === 'KeyM' && picked.length) action = () => setModal({ type: 'move', ids: picked });
      else if (e.code === 'Delete' && picked.length) action = () => setModal({ type: 'delete', ids: picked });
      if (!action) return;
      e.preventDefault();
      action();
    };
  });
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => shortcut.current(e);
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  const linkFor = (i: Item) => (i.kind === 'folder' ? { to: href('files', i.id), go: () => go('files', i.id) } : { to: href('file', i.id), go: () => go('file', i.id) });
  const meta = (i: Item) =>
    i.kind === 'folder' ? itemsCount(items.filter((c) => c.parent === i.id && !c.trashed).length) : <Size mb={i.size} />;
  const peopleCount = (n: number) => arCount(n, 'شخص واحد', 'شخصان', 'أشخاص', 'شخصاً');
  const access = (i: Item) => {
    const parts = [i.shares.length ? peopleCount(i.shares.length) : '', i.link !== 'off' ? 'رابط مفتوح' : ''].filter(Boolean);
    return parts.length ? parts.join('، ') : 'أنت فقط';
  };
  const pathText = (id: string) => ['ملفاتي', ...pathOf(items, id).map((p) => p.name)].join(' / ');
  const nameCell = (i: Item, sub?: ReactNode) => (
    <Link {...linkFor(i)} className={x.entry}>
      <Tile kind={i.kind} />
      <span className={x.entryText}>
        <bdi>{i.name}</bdi>
        {sub && <small>{sub}</small>}
      </span>
    </Link>
  );

  const notFound = (
    <Blank title="الملف غير موجود" hint="ربما حُذف أو نُقل إلى السلة" action={<Link to={href('files')} go={() => go('files')} className={`${x.btn} ${x.primary}`}>العودة إلى ملفاتي</Link>} />
  );

  const sortHead = (key: SortKey, label: string, className = '') => (
    <th scope="col" className={className} aria-sort={sort.key === key ? (sort.desc ? 'descending' : 'ascending') : 'none'}>
      <button type="button" className={x.sortBtn} onClick={() => sortBy(key)}>
        {label}
        {sort.key === key && <span className={sort.desc ? x.down : x.up}><Icon name="chevD" size={12} /></span>}
      </button>
    </th>
  );
  const checkbox = (i: Item) => (
    <label className={x.check}>
      <input type="checkbox" checked={picked.includes(i.id)} onChange={() => toggle(i.id)} aria-label={`تحديد ${i.name}`} />
    </label>
  );
  const visibleSize = visible.reduce((a, i) => a + sizeOf(items, i.id), 0);
  const summary = <>{itemsCount(visible.length)}{visible.length > 0 && <>، <Size mb={visibleSize} /></>}</>;

  const emptyListing = q ? (
    <Blank title={`لا شيء يطابق «${query.trim()}»`} action={<button type="button" className={x.btn} onClick={() => setQuery('')}>مسح البحث</button>} />
  ) : (
    <Blank title="لا ملفات هنا" hint="اسحب ملفات إلى هنا أو ارفعها من جهازك" action={<button type="button" className={`${x.btn} ${x.primary}`} onClick={() => setModal({ type: 'upload' })}>رفع ملفات</button>} />
  );

  const filesPage = !folderOk ? notFound : (
    <section
      className={`${x.content} ${dragging ? x.dragging : ''}`}
      onDragOver={(e) => { if (e.dataTransfer.types.includes('Files')) { e.preventDefault(); setDragging(true); } }}
      onDragLeave={(e) => { if (!e.currentTarget.contains(e.relatedTarget as Node | null)) setDragging(false); }}
      onDrop={dropFiles}
    >
      <div className={x.titleRow}>
        <h1>{q ? 'نتائج البحث' : folderName}</h1>
        <div className={x.actions} hidden={nothingYet}>
          <button type="button" className={x.btn} onClick={() => setModal({ type: 'name' })}><Icon name="plus" size={16} /> مجلد جديد</button>
          <button type="button" className={`${x.btn} ${x.primary}`} onClick={() => setModal({ type: 'upload' })}><UploadGlyph /> رفع ملفات</button>
        </div>
      </div>

      {picked.length > 0 ? (
        <div className={x.selBar} role="toolbar" aria-label="إجراءات العناصر المحددة">
          <strong>المحدد: <span className={s.num}>{picked.length}</span></strong>
          {visible.some((i) => picked.includes(i.id) && downloadable(i)) && (
            <button type="button" className={x.selPrimary} onClick={() => download(picked)}>تنزيل</button>
          )}
          {picked.length === 1 && (
            <>
              <button type="button" onClick={() => setModal({ type: 'share', id: picked[0] })}>مشاركة</button>
              <button type="button" onClick={() => setModal({ type: 'name', id: picked[0] })}>تسمية <kbd>F2</kbd></button>
            </>
          )}
          <button type="button" onClick={() => setModal({ type: 'move', ids: picked })}>نقل <kbd>M</kbd></button>
          <button type="button" onClick={() => setModal({ type: 'delete', ids: picked })}>حذف <kbd>Del</kbd></button>
          <button type="button" className={x.selClose} onClick={() => setSelected([])} aria-label="إلغاء التحديد"><Icon name="x" size={16} /></button>
        </div>
      ) : (
        <div className={x.toolbar} hidden={nothingYet}>
          <label className={x.search}>
            <Icon name="search" size={16} />
            <input ref={searchInput} type="search" value={query} onChange={(e) => setQuery(e.target.value)} placeholder="ابحث في كل ملفاتك" aria-label="ابحث في كل ملفاتك" />
          </label>
          <div className={x.viewSwitch} role="group" aria-label="طريقة العرض">
            <button type="button" aria-pressed={view === 'list'} aria-label="عرض قائمة" onClick={() => setView('list')}><ListGlyph /></button>
            <button type="button" aria-pressed={view === 'grid'} aria-label="عرض شبكي" onClick={() => setView('grid')}><Icon name="grid" size={16} /></button>
          </div>
        </div>
      )}

      <nav aria-label="مسار المجلد" className={x.tabsNav}>
        <ol className={x.tabs}>
          {[{ id: ROOT, name: 'ملفاتي' }, ...(q ? [{ id: 'search', name: 'نتائج البحث' }] : pathOf(items, folderId))].map((p, index, all) => (
            <li key={p.id}>
              {index === all.length - 1 ? (
                <span className={x.tabOn} aria-current="page">
                  <bdi>{p.name}</bdi>
                  <span className={`${x.tabCount} ${s.num}`}>{visible.length}</span>
                </span>
              ) : (
                <Link to={toFolder(p.id)} go={() => { setQuery(''); openFolder(p.id); }} className={x.tab}><bdi>{p.name}</bdi></Link>
              )}
            </li>
          ))}
        </ol>
      </nav>

      {visible.length === 0 ? (
        <div className={x.sheetWrap}>{emptyListing}</div>
      ) : view === 'list' ? (
        <div className={x.sheetWrap}>
          <table className={`${x.table} ${x.fileTable}`}>
            <thead>
              <tr>
                <th className={x.checkCol}>
                  <label className={x.check}><input type="checkbox" checked={picked.length === visible.length} onChange={toggleAll} aria-label="تحديد الكل" /></label>
                </th>
                {sortHead('name', 'الاسم')}
                {sortHead('modified', 'آخر تعديل', x.wideCol)}
                {sortHead('size', 'الحجم', x.sizeCol)}
                <th scope="col" className={x.wideCol}>الوصول</th>
              </tr>
            </thead>
            <tbody>
              {visible.map((i) => (
                <tr key={i.id} className={picked.includes(i.id) ? x.picked : ''}>
                  <td className={x.checkCol}>{checkbox(i)}</td>
                  <td>{nameCell(i)}</td>
                  <td className={x.wideCol}>{gDate(i.modified)}</td>
                  <td className={x.sizeCol}>{meta(i)}</td>
                  <td className={x.wideCol}>{access(i)}</td>
                </tr>
              ))}
            </tbody>
            <tfoot>
              <tr><td colSpan={3}>{summary}</td><td className={x.wideCol} colSpan={2} /></tr>
            </tfoot>
          </table>
        </div>
      ) : (
        <div className={x.sheetWrap}>
          <label className={x.all}><input type="checkbox" checked={picked.length === visible.length} onChange={toggleAll} /> تحديد الكل</label>
          <ul className={x.grid}>
            {visible.map((i) => (
              <li key={i.id} className={picked.includes(i.id) ? x.picked : ''}>
                {checkbox(i)}
                {nameCell(i, meta(i))}
              </li>
            ))}
          </ul>
          <p className={x.foot}>{summary}</p>
        </div>
      )}
      <p className={x.hints}>
        <span><kbd>/</kbd> بحث</span> <span><kbd>N</kbd> مجلد</span> <span><kbd>U</kbd> رفع</span> <span><kbd>F2</kbd> تسمية</span> <span><kbd>M</kbd> نقل</span> <span><kbd>Del</kbd> حذف</span>
      </p>
    </section>
  );

  const fileItem = current && current.kind !== 'folder' && isAlive(items, current.id) ? current : undefined;
  const siblings = fileItem ? items.filter((i) => i.parent === fileItem.parent && i.kind !== 'folder' && !i.trashed) : [];
  const at = fileItem ? siblings.findIndex((i) => i.id === fileItem.id) : 0;
  const filePage = !fileItem ? notFound : (
    <div className={x.viewer}>
      <section className={x.stage}>
        <Link to={toFolder(fileItem.parent)} go={() => openFolder(fileItem.parent)} className={x.back}><Icon name="arrowR" size={16} /> {fileItem.parent === ROOT ? 'ملفاتي' : items.find((i) => i.id === fileItem.parent)?.name}</Link>
        <div className={x.titleRow}><h1><bdi>{fileItem.name}</bdi></h1></div>
        <div className={x.previewBed}><Preview key={fileItem.id} item={fileItem} /></div>
        <div className={x.controls}>
          <button type="button" className={x.btn} disabled={at <= 0} onClick={() => go('file', siblings[at - 1].id)}><Icon name="arrowR" size={16} /> الملف السابق</button>
          <button type="button" className={x.btn} disabled={at >= siblings.length - 1} onClick={() => go('file', siblings[at + 1].id)}>الملف التالي <Icon name="arrowL" size={16} /></button>
        </div>
      </section>
      <aside className={x.details}>
        <div className={x.actions}>
          {downloadable(fileItem) && <button type="button" className={`${x.btn} ${x.primary}`} onClick={() => download([fileItem.id])}>تنزيل</button>}
          <button type="button" className={`${x.btn} ${downloadable(fileItem) ? '' : x.primary}`} onClick={() => setModal({ type: 'share', id: fileItem.id })}>مشاركة</button>
        </div>
        <dl>
          <div><dt>النوع</dt><dd>{kindLabel[fileItem.kind]}</dd></div>
          <div><dt>الحجم</dt><dd><Size mb={fileItem.size} /></dd></div>
          <div><dt>آخر تعديل</dt><dd>{gDate(fileItem.modified, { day: 'numeric', month: 'long', year: 'numeric' })}</dd></div>
          <div><dt>الرابط</dt><dd>{linkLabel[fileItem.link]}</dd></div>
          <div><dt>يصل إليه</dt><dd>{fileItem.shares.length ? fileItem.shares.map((p) => `${nameOf(p.email)} (${roleLabel[p.role]})`).join('، ') : 'أنت فقط'}</dd></div>
        </dl>
        <div className={x.actions}>
          <button type="button" className={x.btn} onClick={() => setModal({ type: 'name', id: fileItem.id })}>إعادة تسمية</button>
          <button type="button" className={x.btn} onClick={() => setModal({ type: 'move', ids: [fileItem.id] })}>نقل</button>
          <button type="button" className={`${x.btn} ${x.danger}`} onClick={() => setModal({ type: 'delete', ids: [fileItem.id] })}>حذف</button>
        </div>
      </aside>
    </div>
  );

  const shared = items.filter((i) => isAlive(items, i.id) && (i.shares.length > 0 || i.link !== 'off'));
  const sharedShown = shared.filter((i) => (filter === 'all' ? true : filter === 'link' ? i.link !== 'off' : i.shares.length > 0));
  const sharedPage = (
    <section>
      <div className={x.titleRow}><h1>المشاركات</h1></div>
      <div className={x.filters} role="group" aria-label="تصفية المشاركة">
        {([['all', 'الكل'], ['people', 'مع أشخاص'], ['link', 'برابط مفتوح']] as const).map(([id, label]) => (
          <button key={id} type="button" aria-pressed={filter === id} onClick={() => setFilter(id)}>{label}</button>
        ))}
      </div>
      {sharedShown.length === 0 ? (
        <Blank title="لا مشاركات هنا" hint="حدد ملفاً ثم اختر مشاركة" action={<Link to={href('files')} go={() => go('files')} className={x.btn}>فتح ملفاتي</Link>} />
      ) : (
        <div className={x.sheetWrap}>
          <table className={`${x.table} ${x.stack}`}>
            <thead><tr><th scope="col">الملف</th><th scope="col">الأشخاص</th><th scope="col">الرابط</th><th scope="col">الإجراء</th></tr></thead>
            <tbody>
              {sharedShown.map((i) => (
                <tr key={i.id}>
                  <td>{nameCell(i)}</td>
                  <td>{i.shares.length ? i.shares.map((p) => nameOf(p.email)).join('، ') : 'بلا أشخاص مضافين'}</td>
                  <td>{linkLabel[i.link]}</td>
                  <td><button type="button" className={x.btn} onClick={() => setModal({ type: 'share', id: i.id })}>إدارة الصلاحيات</button></td>
                </tr>
              ))}
            </tbody>
            <tfoot><tr><td colSpan={4}>{itemsCount(sharedShown.length)}</td></tr></tfoot>
          </table>
        </div>
      )}
    </section>
  );

  const trashSize = [...new Set(trash.flatMap((i) => subtree(items, i.id)))].reduce((a, i) => a + i.size, 0);
  const trashPage = (
    <section>
      <div className={x.titleRow}>
        <h1>سلة المحذوفات</h1>
        {trash.length > 0 && (
          <button type="button" className={`${x.btn} ${x.danger}`} onClick={() => setModal({ type: 'purge', ids: trash.map((i) => i.id) })}>إفراغ السلة</button>
        )}
      </div>
      {trash.length === 0 ? (
        <Blank title="السلة فارغة" hint="الملفات المحذوفة تظهر هنا" />
      ) : (
        <div className={x.sheetWrap}>
          <table className={`${x.table} ${x.stack}`}>
            <thead><tr><th scope="col">الاسم</th><th scope="col">المجلد الأصلي</th><th scope="col">تاريخ الحذف</th><th scope="col">الحجم</th><th scope="col">إجراءات</th></tr></thead>
            <tbody>
              {trash.map((i) => (
                <tr key={i.id}>
                  <td><span className={x.entry}><Tile kind={i.kind} /><span className={x.entryText}><bdi>{i.name}</bdi></span></span></td>
                  <td>{pathText(i.parent)}</td>
                  <td>{gDate(i.trashed ?? i.modified)}</td>
                  <td><Size mb={sizeOf(items, i.id)} /></td>
                  <td>
                    <span className={x.actions}>
                      <button type="button" className={x.btn} onClick={() => restore([i.id])}>استعادة</button>
                      <button type="button" className={`${x.btn} ${x.danger}`} onClick={() => setModal({ type: 'purge', ids: [i.id] })}>حذف نهائي</button>
                    </span>
                  </td>
                </tr>
              ))}
            </tbody>
            <tfoot><tr><td colSpan={5}>{itemsCount(trash.length)}. المساحة المشغولة <Size mb={trashSize} /></td></tr></tfoot>
          </table>
        </div>
      )}
    </section>
  );

  const byKind = (Object.keys(kindLabel) as Kind[])
    .map((kind) => ({ kind, size: items.filter((i) => i.kind === kind).reduce((a, i) => a + i.size, 0) }))
    .filter((k) => k.size > 0)
    .sort((a, b) => b.size - a.size);
  const biggest = items.filter((i) => i.kind !== 'folder' && isAlive(items, i.id)).sort((a, b) => b.size - a.size).slice(0, 4);
  const storagePage = (
    <section className={x.narrow}>
      <div className={x.titleRow}>
        <h1>المساحة</h1>
        <button type="button" className={x.textLink} onClick={exportList} disabled={!items.length}>تصدير الكشف</button>
      </div>
      <p className={x.lead}>
        المستخدم <Size mb={used} /> من <Size mb={QUOTA} />، والمتبقي <Size mb={Math.max(0, QUOTA - used)} />
      </p>
      {trash.length > 0 && <p className={x.inTrash}>منها في السلة <Size mb={trashSize} /></p>}
      {byKind.length > 0 && (
        <div className={x.sheetWrap}>
          <table className={x.table}>
            <thead><tr><th scope="col">النوع</th><th scope="col">الحجم</th><th scope="col">من المستخدم</th></tr></thead>
            <tbody>
              {byKind.map((k) => (
                <tr key={k.kind}>
                  <td><span className={x.entry}><Tile kind={k.kind} /> {kindLabel[k.kind]}</span></td>
                  <td><Size mb={k.size} /></td>
                  <td className={s.num}>{fmt((k.size / used) * 100, 1)}%</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      <h2>أكبر الملفات</h2>
      {biggest.length === 0 ? <p className={x.muted}>لا ملفات هنا</p> : (
        <div className={x.sheetWrap}>
          <table className={`${x.table} ${x.stack}`}>
            <thead><tr><th scope="col">الاسم</th><th scope="col">الحجم</th><th scope="col">إجراء</th></tr></thead>
            <tbody>
              {biggest.map((i) => (
                <tr key={i.id}>
                  <td>{nameCell(i)}</td>
                  <td><Size mb={i.size} /></td>
                  <td><button type="button" className={x.btn} onClick={() => { toTrash([i.id]); show('نُقل إلى السلة'); }}>نقل إلى السلة</button></td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </section>
  );

  const nameTarget = modal?.type === 'name' && modal.id ? items.find((i) => i.id === modal.id) : undefined;
  const shareTarget = modal?.type === 'share' ? items.find((i) => i.id === modal.id) : undefined;
  const nav: { id: Page; label: string; count?: number }[] = [
    { id: 'files', label: 'ملفاتي' }, { id: 'shared', label: 'المشاركات' }, { id: 'trash', label: 'المحذوفات', count: trash.length }, { id: 'storage', label: 'المساحة' },
  ];
  const treeCurrent = page === 'files' ? folderId : '';

  return (
    <div className={x.theme}>
      <aside className={x.side}>
        <Link to={href('files')} go={() => go('files')} className={x.brand}>
          <svg width="22" height="18" viewBox="0 0 22 18" fill="currentColor" aria-hidden="true">
            <path d="M0 2a2 2 0 0 1 2-2h6l3 3h9a2 2 0 0 1 2 2v11a2 2 0 0 1-2 2H2a2 2 0 0 1-2-2z" />
          </svg>
          سحابة
        </Link>
        <nav className={x.nav} aria-label="أقسام سحابة">
          {nav.map((n) => (
            <Link key={n.id} to={href(n.id)} go={() => go(n.id)} current={page === n.id || (n.id === 'files' && page === 'file')}>
              {n.label}
              {!!n.count && <span className={`${x.count} ${s.num}`}>{n.count}</span>}
            </Link>
          ))}
        </nav>
        <div className={x.treeCol}>
          <button type="button" className={`${x.btn} ${x.treeToggle}`} aria-expanded={treeOpen} onClick={() => setTreeOpen(!treeOpen)}><Icon name={treeOpen ? 'chevD' : 'chevL'} size={16} /> المجلدات</button>
          <nav className={`${x.treePanel} ${treeOpen ? x.treeShown : ''}`} aria-label="شجرة المجلدات">
            <Link to={href('files')} go={() => go('files')} current={treeCurrent === ROOT} className={`${x.rootLink} ${treeCurrent === ROOT ? x.nodeOn : ''}`}><Tile kind="folder" /> ملفاتي</Link>
            <Tree items={items} parent={ROOT} current={treeCurrent} href={toFolder} go={openFolder} depth={1} />
          </nav>
        </div>
        <div className={x.sideEnd}>
          <Link to={href('storage')} go={() => go('storage')} className={x.meter}>
            <span><Size mb={used} /> من <Size mb={QUOTA} /></span>
            <span className={x.meterBar}><i style={{ transform: `scaleX(${Math.min(1, used / QUOTA)})` }} /></span>
          </Link>
        </div>
      </aside>

      <main className={x.main}>
        {page === 'files' ? filesPage : page === 'file' ? filePage : page === 'shared' ? sharedPage : page === 'trash' ? trashPage : storagePage}
      </main>

      {(queue.length > 0 || undo.length > 0) && (
        <div className={x.dock}>
          {undo.length > 0 && (
            <div className={x.undo} role="status">
              <span>نُقل {itemsCount(undo.length)} إلى السلة</span>
              <button type="button" onClick={() => restore(undo)}>تراجع</button>
              <button type="button" aria-label="إخفاء" onClick={() => setUndo([])}><Icon name="x" size={16} /></button>
            </div>
          )}
          {queue.length > 0 && (
            <section className={x.uploads} aria-label="الملفات المرفوعة">
              <div className={x.uploadsHead}>
                <strong>{active ? (paused ? 'الرفع متوقف مؤقتاً' : 'جارٍ الرفع') : 'اكتمل الرفع'}</strong>
                {active && (
                  <button type="button" className={x.iconBtn} aria-label={paused ? 'استئناف الرفع' : 'إيقاف الرفع مؤقتاً'} onClick={() => setPaused(!paused)}><Icon name={paused ? 'refresh' : 'pause'} size={16} /></button>
                )}
                <button type="button" className={x.iconBtn} aria-label={active ? 'إلغاء ما لم يكتمل' : 'إغلاق'} onClick={cancelQueue}><Icon name="x" size={16} /></button>
              </div>
              <ul>
                {queue.map((u) => (
                  <li key={u.id}>
                    <Tile kind={u.kind} />
                    <span className={x.uploadName}>
                      <bdi>{u.name}</bdi>
                      <span className={x.meterBar} role="progressbar" aria-label={u.name} aria-valuenow={Math.round(u.progress)} aria-valuemin={0} aria-valuemax={100}>
                        <i style={{ transform: `scaleX(${u.progress / 100})` }} />
                      </span>
                    </span>
                    {u.done ? <Icon name="check" size={18} /> : <span className={s.num}>{Math.round(u.progress)}%</span>}
                  </li>
                ))}
              </ul>
            </section>
          )}
        </div>
      )}

      {modal?.type === 'name' && <NameDialog items={items} parent={nameTarget?.parent ?? folderId} target={nameTarget} onClose={() => setModal(null)} onSave={saveName} />}
      {modal?.type === 'move' && <MoveDialog items={items} ids={modal.ids} onClose={() => setModal(null)} onMove={(to) => move(modal.ids, to)} />}
      {shareTarget && <ShareDialog item={shareTarget} onClose={() => setModal(null)} onChange={(c) => patch(shareTarget.id, c)} notify={show} />}
      {modal?.type === 'delete' && (
        <Dialog title="النقل إلى سلة المحذوفات" onClose={() => setModal(null)}>
          <p>سيُنقل {itemsCount(modal.ids.length)} إلى سلة المحذوفات. يمكنك استعادة ما فيها</p>
          <div className={x.dialogActions}><button type="button" className={x.btn} onClick={() => setModal(null)}>إلغاء</button> <button type="button" className={`${x.btn} ${x.danger}`} onClick={() => toTrash(modal.ids)}>نقل إلى السلة</button></div>
        </Dialog>
      )}
      {modal?.type === 'purge' && (
        <Dialog title="حذف نهائي" onClose={() => setModal(null)}>
          <p>سيُحذف {itemsCount(modal.ids.length)} نهائياً. لا يمكن التراجع</p>
          <div className={x.dialogActions}><button type="button" className={x.btn} onClick={() => setModal(null)}>إلغاء</button> <button type="button" className={`${x.btn} ${x.danger}`} onClick={() => purge(modal.ids)}>حذف نهائي</button></div>
        </Dialog>
      )}
      {modal?.type === 'upload' && (
        <Dialog title={`رفع إلى ${folderName}`} onClose={() => setModal(null)}>
          <p className={x.muted}>تُحفظ الملفات في هذا المتصفح</p>
          <div
            className={x.drop}
            onDragOver={(e) => e.preventDefault()}
            onDrop={dropFiles}
          >
            <span>اسحب الملفات إلى هنا</span>
            <button type="button" className={`${x.btn} ${x.primary}`} onClick={() => fileInput.current?.click()}>اختيار من جهازك</button>
            <input ref={fileInput} type="file" multiple hidden onChange={pickFiles} />
          </div>
          <div className={x.dialogActions}><button type="button" className={x.btn} onClick={() => setModal(null)}>إلغاء</button></div>
        </Dialog>
      )}
      <Toast toast={toast} />
    </div>
  );
}
