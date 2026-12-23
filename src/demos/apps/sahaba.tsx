import '@fontsource/readex-pro/300.css';
import '@fontsource/readex-pro/400.css';
import '@fontsource/readex-pro/500.css';
import '@fontsource/readex-pro/700.css';
import x from './sahaba.module.css';
import { useEffect, useMemo, useRef, useState, type ChangeEvent, type FormEvent, type ReactNode } from 'react';
import { addDays, fmt, todayIso, uid, usePersisted, useRoute, useTitle, useToast } from '../kit';
import { Dialog, Link, s, Toast } from '../ui';
import { arCount, Empty, gDate, usePending } from '../gulf';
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

const people: Record<string, string> = { 'noura@example.com': 'نورة العتيبي', 'fahad@example.com': 'فهد الشمري', 'reem@example.com': 'ريم الزهراني', 'majed@example.com': 'ماجد القحطاني', };
const nameOf = (email: string) => people[email] ?? email;

function seed(): Item[] {
  const t = todayIso();
  const item = (id: string, name: string, kind: Kind, parent: string, size: number, age: number, extra: Partial<Item> = {}): Item => ({
    id, name, kind, parent, size, modified: addDays(t, -age), shares: [], link: 'off', ...extra,
  });
  return [
    item('work', 'أعمال المكتب', 'folder', ROOT, 0, 2, { shares: [{ email: 'noura@example.com', role: 'edit' }] }),
    item('family', 'العائلة', 'folder', ROOT, 0, 6),
    item('study', 'الدراسة', 'folder', ROOT, 0, 19),
    item('contracts', 'العقود', 'folder', 'work', 0, 4),
    item('designs', 'تصاميم الواجهة', 'folder', 'work', 0, 1),
    item('trip', 'رحلة أبها', 'folder', 'family', 0, 33),
    item('plan', 'خطة الربع القادم.pdf', 'pdf', ROOT, 3.4, 1, { link: 'view' }),
    item('budget', 'ميزانية المنزل.xlsx', 'sheet', ROOT, 0.8, 3),
    item('welcome', 'دليل الاستخدام.docx', 'doc', ROOT, 0.3, 40),
    item('backup', 'أرشيف الصور القديمة.zip', 'zip', ROOT, 1480, 90),
    item('offer', 'عرض سعر المشروع.pdf', 'pdf', 'contracts', 1.9, 5, { shares: [{ email: 'fahad@example.com', role: 'comment' }] }),
    item('lease', 'مسودة عقد الإيجار.docx', 'doc', 'contracts', 0.6, 9),
    item('deck', 'العرض التعريفي.pptx', 'slides', 'work', 24.5, 2, {
      shares: [{ email: 'reem@example.com', role: 'view' }, { email: 'majed@example.com', role: 'edit' }],
    }),
    item('sales', 'مبيعات الأشهر الماضية.xlsx', 'sheet', 'work', 2.2, 7),
    item('meeting', 'تسجيل اجتماع الفريق.mp3', 'audio', 'work', 58, 8),
    item('home', 'شاشة الرئيسية.png', 'image', 'designs', 4.6, 1),
    item('mobile', 'نسخة الجوال.png', 'image', 'designs', 3.1, 1),
    item('walk', 'جولة في التطبيق.mp4', 'video', 'designs', 640, 12),
    item('mountain', 'ضباب الجبل.jpg', 'image', 'trip', 8.2, 34),
    item('valley', 'الوادي صباحاً.jpg', 'image', 'trip', 7.4, 34),
    item('clip', 'مشي العصر.mp4', 'video', 'trip', 1320, 33),
    item('research', 'ملخص البحث.pdf', 'pdf', 'study', 5.7, 20),
    item('lecture', 'محاضرة مسجلة.mp3', 'audio', 'study', 112, 22),
    item('oldlist', 'قائمة مشتريات قديمة.docx', 'doc', ROOT, 0.2, 60, { trashed: addDays(t, -3) }),
    item('dupe', 'نسخة مكررة من العرض.pptx', 'slides', 'work', 23.8, 15, { trashed: addDays(t, -11) }),
  ];
}

const sampleFiles: { name: string; size: number }[] = [
  { name: 'محضر الاجتماع.docx', size: 0.4 },
  { name: 'صور المعرض.zip', size: 186 },
  { name: 'تقرير الأداء.pdf', size: 7.8 },
];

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

function Size({ mb }: { mb: number }) {
  const [value, unit] = mb >= 1024 ? [fmt(mb / 1024, 2), 'ج.ب'] : mb >= 1 ? [fmt(mb, 1), 'م.ب'] : [fmt(mb * 1024), 'ك.ب'];
  return (
    <span>
      <span className={s.num}>{value}</span> {unit}
    </span>
  );
}

/* ───────── glyph tiles (signature) ───────── */
const glyphs: Record<Kind, ReactNode> = {
  folder: <path d="M8 15a3 3 0 0 1 3-3h7l4 4h11a3 3 0 0 1 3 3v12a3 3 0 0 1-3 3H11a3 3 0 0 1-3-3z" />,
  pdf: <path d="M12 12h16v4H12zM12 19h16v4H12zM12 26h10v4H12z" />,
  doc: <path d="M11 11h18v3H11zM11 17h18v3H11zM11 23h18v3H11zM17 29h12v3H17z" />,
  sheet: <path d="M10 11h9v5h-9zM21 11h9v5h-9zM10 18h9v5h-9zM21 18h9v5h-9zM10 25h9v5h-9zM21 25h9v5h-9z" />,
  slides: <path d="M9 11h22v15H9zM18 26h4l4 6h-4l-2-3-2 3h-4z" />,
  image: <path d="M9 31l8-12 5 7 3-4 7 9zM26 9a4 4 0 1 1 0 8 4 4 0 0 1 0-8z" />,
  video: <path d="M14 10l18 10-18 10z" />,
  audio: <path d="M9 17h4v7H9zM15 12h4v17h-4zM21 15h4v11h-4zM27 9h4v23h-4z" />,
  zip: <path d="M17 8h4v4h-4zM21 12h4v4h-4zM17 16h4v4h-4zM21 20h4v4h-4zM16 25h10v8H16z" />,
};

function Tile({ kind, size = 'md' }: { kind: Kind; size?: 'sm' | 'md' | 'lg' }) {
  return (
    <span className={`${x.tile} ${x[kind]} ${x[size]}`} aria-hidden="true">
      <svg viewBox="0 0 40 40" fill="currentColor">
        {glyphs[kind]}
      </svg>
    </span>
  );
}

const ListGlyph = () => (
  <svg width="18" height="18" viewBox="0 0 20 20" fill="currentColor" aria-hidden="true">
    <path d="M2 4h3v3H2zM7 4h11v3H7zM2 9h3v3H2zM7 9h11v3H7zM2 14h3v3H2zM7 14h11v3H7z" />
  </svg>
);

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
          <Tile kind="folder" size="sm" />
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
    if (!base) return setError('اكتب اسماً أولاً.');
    if (/[\\/:*?"<>|]/.test(base)) return setError('لا يقبل الاسم الرموز \\ / : * ? " < > |');
    if (base.length > 60) return setError('الاسم أطول من 60 حرفاً.');
    if (items.some((i) => i.parent === parent && !i.trashed && i.id !== target?.id && i.name === full))
      return setError('يوجد عنصر بهذا الاسم في المجلد نفسه.');
    run(() => onSave(full), 450);
  };
  return (
    <Dialog title={target ? 'إعادة التسمية' : 'مجلد جديد'} onClose={onClose}>
      <form onSubmit={submit} noValidate>
        <label className={s.field}><span>الاسم {parts.ext && <bdi className={x.muted}>({parts.ext})</bdi>}</span>
          <input className={s.input} value={value} aria-invalid={!!error} onChange={(e) => { setValue(e.target.value); setError(''); }} />
        </label>
        {error && <p className={x.error} role="alert">{error}</p>}
        <div className={x.dialogActions}>
          <button type="button" className={s.btn} onClick={onClose}>إلغاء</button>
          <button type="submit" className={`${s.btn} ${s.btnPrimary}`} disabled={pending}>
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
            <Tile kind="folder" size="sm" />
            <span>{t.label}</span>
            {stays(t.id) && <small>الموقع الحالي</small>}
          </label>
        ))}
      </fieldset>
      <div className={x.dialogActions}><button type="button" className={s.btn} onClick={onClose}>إلغاء</button> <button type="button" className={`${s.btn} ${s.btnPrimary}`} disabled={!to} onClick={() => onMove(to)}>نقل إلى هنا</button></div>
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
  const [pending, run] = usePending();
  const address = `sahaba.example/s/${item.id}`;
  const invite = (e: FormEvent) => {
    e.preventDefault();
    const value = email.trim().toLowerCase();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value)) return setError('اكتب بريداً صحيحاً مثل name@example.com');
    if (item.shares.some((p) => p.email === value)) return setError('هذا الشخص لديه صلاحية بالفعل.');
    run(() => {
      onChange({ shares: [...item.shares, { email: value, role }] });
      setEmail('');
      notify(`أضيف ${nameOf(value)}`);
    }, 600);
  };
  const copy = () => {
    const done = navigator.clipboard?.writeText(address);
    if (!done) return notify('تعذر النسخ. انسخ الرابط يدوياً.', 'err');
    done.then(() => notify('نُسخ الرابط')).catch(() => notify('تعذر النسخ. انسخ الرابط يدوياً.', 'err'));
  };
  return (
    <Dialog title={`مشاركة: ${item.name}`} onClose={onClose}>
      <form onSubmit={invite} noValidate className={x.invite}>
        <label className={s.field}><span>بريد الشخص</span>
          <input className={s.input} type="email" dir="ltr" list="sahaba-people" value={email} aria-invalid={!!error} placeholder="name@example.com" onChange={(e) => { setEmail(e.target.value); setError(''); }} />
          <datalist id="sahaba-people">{Object.keys(people).map((p) => <option key={p} value={p} />)}</datalist>
        </label>
        <label className={s.field}><span>الصلاحية</span>
          <select className={s.input} value={role} onChange={(e) => setRole(e.target.value as Role)}>{Object.entries(roleLabel).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</select>
        </label>
        <button type="submit" className={`${s.btn} ${s.btnPrimary}`} disabled={pending}>{pending ? 'جارٍ الإضافة' : 'إضافة'}</button>
      </form>
      {error && <p className={x.error} role="alert">{error}</p>}
      {item.shares.length === 0 ? (
        <p className={x.muted}>لا يراه أحد غيرك حتى الآن.</p>
      ) : (
        <ul className={x.people}>
          {item.shares.map((p) => (
            <li key={p.email}>
              <span>
                <strong>{nameOf(p.email)}</strong>
                <small dir="ltr">{p.email}</small>
              </span>
              <select
                className={s.input}
                value={p.role}
                aria-label={`صلاحية ${nameOf(p.email)}`}
                onChange={(e) => onChange({ shares: item.shares.map((q) => (q.email === p.email ? { ...q, role: e.target.value as Role } : q)) })}
              >
                {Object.entries(roleLabel).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
              </select>
              <button type="button" className={x.iconBtn} aria-label={`إزالة ${nameOf(p.email)}`} onClick={() => onChange({ shares: item.shares.filter((q) => q.email !== p.email) })}><Icon name="x" size={16} /></button>
            </li>
          ))}
        </ul>
      )}
      <div className={x.linkBox}>
        <label className={s.field}><span>الوصول عبر الرابط</span>
          <select className={s.input} value={item.link} onChange={(e) => onChange({ link: e.target.value as LinkAccess })}>{Object.entries(linkLabel).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</select>
        </label>
        {item.link !== 'off' && (
          <div className={x.linkRow}>
            <bdi dir="ltr">{address}</bdi>
            <button type="button" className={`${s.btn} ${s.sm}`} onClick={copy}>نسخ الرابط</button>
          </div>
        )}
      </div>
      <div className={x.dialogActions}><button type="button" className={`${s.btn} ${s.btnPrimary}`} onClick={onClose}>تم</button></div>
    </Dialog>
  );
}

/* ───────── file preview ───────── */
function Player({ kind, name }: { kind: 'video' | 'audio'; name: string }) {
  const [playing, setPlaying] = useState(false);
  const [at, setAt] = useState(0);
  const total = 90;
  useEffect(() => {
    if (!playing) return;
    const t = setInterval(() => setAt((v) => Math.min(total, v + 1)), 500);
    return () => clearInterval(t);
  }, [playing]);
  useEffect(() => {
    if (at >= total) setPlaying(false);
  }, [at]);
  const clock = (n: number) => `${Math.floor(n / 60)}:${String(n % 60).padStart(2, '0')}`;
  return (
    <div className={x.player}>
      {kind === 'video' ? (
        <Scene seed={name.length} label={`إطار توضيحي من ${name}`} shift={at} />
      ) : (
        <div className={x.wave} aria-hidden="true">
          {Array.from({ length: 48 }, (_, i) => (
            <i key={i} className={i / 48 < at / total ? x.waveOn : ''} style={{ height: `${20 + ((i * 37 + name.length * 11) % 70)}%` }} />
          ))}
        </div>
      )}
      <div className={x.controls}>
        <button type="button" className={`${s.btn} ${s.btnPrimary}`} onClick={() => { if (at >= total) setAt(0); setPlaying(!playing); }}><Icon name={playing ? 'pause' : 'chevL'} size={16} /> {playing ? 'إيقاف مؤقت' : 'تشغيل'}</button>
        <input type="range" min={0} max={total} value={at} aria-label="موضع التشغيل" onChange={(e) => setAt(Number(e.target.value))} />
        <span className={s.num}>{clock(at)} / {clock(total)}</span>
      </div>
    </div>
  );
}
function Scene({ seed: n, label, shift = 0 }: { seed: number; label: string; shift?: number }) {
  const h = 210 + (n % 5) * 9;
  return (
    <svg className={x.scene} viewBox="0 0 400 240" role="img" aria-label={label}>
      <rect width="400" height="240" fill={`hsl(${h} 90% 90%)`} />
      <circle cx={80 + ((n * 23 + shift * 2) % 250)} cy="60" r="24" fill="#fbbf24" />
      <path d={`M0 190L${90 + (n % 6) * 12} 80L210 190Z`} fill={`hsl(${h} 55% 55%)`} />
      <path d={`M100 200L${260 + (n % 4) * 15} ${95 + (n % 3) * 14}L400 200Z`} fill={`hsl(${h} 60% 40%)`} />
      <path d="M0 180Q100 155 200 185T400 175V240H0Z" fill="#166534" />
    </svg>
  );
}

function Preview({ item }: { item: Item }) {
  const [slide, setSlide] = useState(1);
  const n = [...item.id].reduce((a, c) => a + c.charCodeAt(0), 0);
  const title = splitName(item.name).base;
  if (item.kind === 'image') return <Scene seed={n} label={`معاينة توضيحية للصورة ${title}`} />;
  if (item.kind === 'video' || item.kind === 'audio') return <Player kind={item.kind} name={item.name} />;
  if (item.kind === 'zip')
    return (
      <ul className={x.zipList}>
        {['المجلد الأول', 'المجلد الثاني', 'فهرس.txt', 'ملاحظات.txt'].map((f, i) => (
          <li key={f}><Tile kind={i < 2 ? 'folder' : 'doc'} size="sm" />{f}</li>
        ))}
      </ul>
    );
  if (item.kind === 'sheet')
    return (
      <div className={x.sheetWrap}>
        <table className={x.cells}>
          <thead><tr><th>البند</th><th>الأول</th><th>الثاني</th><th>الثالث</th></tr></thead>
          <tbody>
            {['الإيجار', 'المشتريات', 'المواصلات', 'الخدمات', 'أخرى'].map((row, r) => (
              <tr key={row}>
                <th scope="row">{row}</th>
                {[0, 1, 2].map((c) => <td key={c} className={s.num}>{fmt(400 + ((n * (r + 3) * (c + 7)) % 3600))}</td>)}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    );
  if (item.kind === 'slides')
    return (
      <div>
        <div className={x.slide}>
          <h2>{slide === 1 ? title : ['أين نقف', 'ما سنبنيه', 'الخطوات القادمة'][slide - 2]}</h2>
          <i /><i /><i />
        </div>
        <div className={x.controls}>
          <button type="button" className={s.btn} disabled={slide === 1} onClick={() => setSlide(slide - 1)}><Icon name="chevR" size={16} /> السابقة</button>
          <span>الشريحة <span className={s.num}>{slide} / 4</span></span>
          <button type="button" className={s.btn} disabled={slide === 4} onClick={() => setSlide(slide + 1)}>التالية <Icon name="chevL" size={16} /></button>
        </div>
      </div>
    );
  return (
    <div className={x.paper}>
      <h2>{title}</h2>
      {Array.from({ length: 14 }, (_, i) => (
        <i key={i} style={{ width: i % 5 === 4 ? '45%' : `${84 + ((n + i * 13) % 16)}%` }} />
      ))}
    </div>
  );
}

/* ───────── app ───────── */
type Modal = { type: 'name'; id?: string } | { type: 'move' | 'delete'; ids: string[] } | { type: 'share'; id: string } | { type: 'upload' } | { type: 'purge'; ids: string[] };
type Sort = 'name' | 'modified' | 'size';

export default function Sahaba() {
  const { page, param, go, href } = useRoute<Page>('sahaba', pages, 'files');
  const [items, setItems] = usePersisted<Item[]>('sahaba:items', seed);
  const [view, setView] = usePersisted<'grid' | 'list'>('sahaba:view', 'grid');
  const [modal, setModal] = useState<Modal | null>(null);
  const [selected, setSelected] = useState<string[]>([]);
  const [query, setQuery] = useState('');
  const [sort, setSort] = useState<Sort>('name');
  const [treeOpen, setTreeOpen] = useState(false);
  const [filter, setFilter] = useState<'all' | 'link' | 'people'>('all');
  const [queue, setQueue] = useState<Upload[]>([]);
  const [paused, setPaused] = useState(false);
  const [undo, setUndo] = useState<string[]>([]);
  const [toast, show] = useToast();
  const fileInput = useRef<HTMLInputElement>(null);

  useEffect(() => {
    setSelected([]);
    setQuery('');
    setTreeOpen(false);
    setModal(null);
  }, [page, param]);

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

  const titles: Record<Page, string> = { files: folderOk ? folderName : 'غير موجود', file: current?.name ?? 'غير موجود', shared: 'المشاركة', trash: 'سلة المحذوفات', storage: 'المساحة' };
  useTitle(`${titles[page]} — سحابة`);

  const patch = (id: string, change: Partial<Item>) => setItems((list) => list.map((i) => (i.id === id ? { ...i, ...change } : i)));
  const toFolder = (id: string) => (id === ROOT ? href('files') : href('files', id));
  const openFolder = (id: string) => (id === ROOT ? go('files') : go('files', id));

  const addUploads = (files: { name: string; size: number }[]) => {
    const total = files.reduce((a, f) => a + f.size, 0);
    setModal(null);
    if (used + pendingSize + total > QUOTA) return show('لا تكفي المساحة المتبقية. أفرغ سلة المحذوفات ثم أعد المحاولة.', 'err');
    setPaused(false);
    setQueue((list) => [...list, ...files.map((f) => ({ id: uid(), name: f.name, kind: kindOf(f.name), size: f.size, parent: folderOk ? folderId : ROOT, progress: 0, done: false }))]);
  };
  const pickFiles = (e: ChangeEvent<HTMLInputElement>) => {
    const files = [...(e.target.files ?? [])].map((f) => ({ name: f.name, size: Math.max(0.01, f.size / 1_048_576) }));
    e.target.value = '';
    if (files.length) addUploads(files);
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
    show(modal.id ? 'حُفظ الاسم' : 'أنشئ المجلد');
    setSelected([]);
    setModal(null);
  };

  const q = query.trim().toLowerCase();
  const visible = items
    .filter((i) => (q ? isAlive(items, i.id) && i.name.toLowerCase().includes(q) : i.parent === folderId && !i.trashed))
    .sort(
      (a, b) =>
        Number(b.kind === 'folder') - Number(a.kind === 'folder') ||
        (sort === 'name' ? a.name.localeCompare(b.name, 'ar') : sort === 'modified' ? b.modified.localeCompare(a.modified) : sizeOf(items, b.id) - sizeOf(items, a.id)),
    );
  const picked = selected.filter((id) => visible.some((i) => i.id === id));
  const toggle = (id: string) => setSelected((list) => (list.includes(id) ? list.filter((v) => v !== id) : [...list, id]));

  const linkFor = (i: Item) => (i.kind === 'folder' ? { to: href('files', i.id), go: () => go('files', i.id) } : { to: href('file', i.id), go: () => go('file', i.id) });
  const meta = (i: Item) =>
    i.kind === 'folder' ? itemsCount(items.filter((c) => c.parent === i.id && !c.trashed).length) : <Size mb={i.size} />;
  const sharedMark = (i: Item) =>
    (i.shares.length > 0 || i.link !== 'off') && (
      <span className={x.sharedMark}>
        <Icon name={i.link !== 'off' ? 'link' : 'users'} size={13} /> مشترك
      </span>
    );

  const notFound = (
    <Empty icon="search" title="هذا العنصر غير موجود" hint="ربما نُقل إلى سلة المحذوفات أو حُذف نهائياً." action={<Link to={href('files')} go={() => go('files')} className={`${s.btn} ${s.btnPrimary}`}>العودة إلى ملفاتي</Link>} />
  );

  const filesPage = !folderOk ? notFound : (
    <div className={x.drive}>
      <div className={x.treeCol}>
        <button type="button" className={`${s.btn} ${x.treeToggle}`} aria-expanded={treeOpen} onClick={() => setTreeOpen(!treeOpen)}><Icon name={treeOpen ? 'chevD' : 'chevL'} size={16} /> المجلدات</button>
        <nav className={`${x.treePanel} ${treeOpen ? x.treeShown : ''}`} aria-label="شجرة المجلدات">
          <Link to={href('files')} go={() => go('files')} current={folderId === ROOT} className={`${x.rootLink} ${folderId === ROOT ? x.nodeOn : ''}`}><Icon name="home" size={18} /> ملفاتي</Link>
          <Tree items={items} parent={ROOT} current={folderId} href={toFolder} go={openFolder} depth={1} />
        </nav>
      </div>

      <section className={x.content}>
        <nav aria-label="مسار المجلد">
          <ol className={x.crumbs}>
            <li><Link to={href('files')} go={() => go('files')} current={folderId === ROOT}>ملفاتي</Link></li>
            {pathOf(items, folderId).map((p) => (
              <li key={p.id}>
                <Icon name="chevL" size={14} />
                <Link to={href('files', p.id)} go={() => go('files', p.id)} current={p.id === folderId}>{p.name}</Link>
              </li>
            ))}
          </ol>
        </nav>
        <div className={x.titleRow}>
          <h1>{q ? 'نتائج البحث' : folderName}</h1>
          <div className={x.actions}>
            <button type="button" className={s.btn} onClick={() => setModal({ type: 'name' })}><Icon name="plus" size={16} /> مجلد جديد</button>
            <button type="button" className={`${s.btn} ${s.btnPrimary}`} onClick={() => setModal({ type: 'upload' })}><Icon name="send" size={16} /> رفع ملفات</button>
          </div>
        </div>

        <div className={x.toolbar}>
          <label className={x.search}>
            <Icon name="search" size={16} />
            <input type="search" value={query} onChange={(e) => setQuery(e.target.value)} placeholder="ابحث في كل ملفاتك" aria-label="ابحث في كل ملفاتك" />
          </label>
          <select className={s.input} value={sort} onChange={(e) => setSort(e.target.value as Sort)} aria-label="ترتيب حسب">
            <option value="name">حسب الاسم</option>
            <option value="modified">الأحدث تعديلاً</option>
            <option value="size">الأكبر حجماً</option>
          </select>
          <div className={x.viewSwitch} role="group" aria-label="طريقة العرض">
            <button type="button" aria-pressed={view === 'grid'} aria-label="عرض شبكي" onClick={() => setView('grid')}><Icon name="grid" size={18} /></button>
            <button type="button" aria-pressed={view === 'list'} aria-label="عرض قائمة" onClick={() => setView('list')}><ListGlyph /></button>
          </div>
        </div>

        {visible.length === 0 ? (
          q ? (
            <Empty icon="search" title={`لا شيء يطابق «${query.trim()}»`} action={<button type="button" className={s.btn} onClick={() => setQuery('')}>مسح البحث</button>} />
          ) : (
            <Empty icon="inbox" title="هذا المجلد فارغ" hint="ارفع ملفاً أو أنشئ مجلداً لتبدأ." action={<button type="button" className={`${s.btn} ${s.btnPrimary}`} onClick={() => setModal({ type: 'upload' })}>رفع ملفات</button>} />
          )
        ) : (
          <>
            <label className={x.all}>
              <input type="checkbox" checked={picked.length === visible.length} onChange={() => setSelected(picked.length === visible.length ? [] : visible.map((i) => i.id))} />
              تحديد الكل
            </label>
            <ul className={view === 'grid' ? x.grid : x.list}>
              {visible.map((i) => (
                <li key={i.id} className={picked.includes(i.id) ? x.picked : ''}>
                  <label className={x.check}>
                    <input type="checkbox" checked={picked.includes(i.id)} onChange={() => toggle(i.id)} aria-label={`تحديد ${i.name}`} />
                  </label>
                  <Link {...linkFor(i)} className={x.entry}>
                    <Tile kind={i.kind} size={view === 'grid' ? 'lg' : 'md'} />
                    <span className={x.entryText}><strong><bdi>{i.name}</bdi></strong><small>{meta(i)}</small></span>
                    <span className={x.when}>{gDate(i.modified)}</span>
                    {sharedMark(i)}
                  </Link>
                </li>
              ))}
            </ul>
          </>
        )}

        {picked.length > 0 && (
          <div className={x.selBar} role="toolbar" aria-label="إجراءات العناصر المحددة">
            <strong>المحدد: <span className={s.num}>{picked.length}</span></strong>
            {picked.length === 1 && (
              <>
                <button type="button" onClick={() => setModal({ type: 'share', id: picked[0] })}><Icon name="share" size={16} /> مشاركة</button>
                <button type="button" onClick={() => setModal({ type: 'name', id: picked[0] })}><Icon name="edit" size={16} /> إعادة تسمية</button>
              </>
            )}
            <button type="button" onClick={() => setModal({ type: 'move', ids: picked })}><Icon name="arrowL" size={16} /> نقل</button>
            <button type="button" onClick={() => setModal({ type: 'delete', ids: picked })}><Icon name="trash" size={16} /> حذف</button>
            <button type="button" onClick={() => setSelected([])} aria-label="إلغاء التحديد"><Icon name="x" size={16} /></button>
          </div>
        )}
      </section>
    </div>
  );

  const fileItem = current && current.kind !== 'folder' && isAlive(items, current.id) ? current : undefined;
  const siblings = fileItem ? items.filter((i) => i.parent === fileItem.parent && i.kind !== 'folder' && !i.trashed) : [];
  const at = fileItem ? siblings.findIndex((i) => i.id === fileItem.id) : 0;
  const filePage = !fileItem ? notFound : (
    <div className={x.viewer}>
      <section className={x.stage}>
        <Link to={toFolder(fileItem.parent)} go={() => openFolder(fileItem.parent)} className={x.back}><Icon name="arrowR" size={16} /> {fileItem.parent === ROOT ? 'ملفاتي' : items.find((i) => i.id === fileItem.parent)?.name}</Link>
        <div className={x.titleRow}><h1><bdi>{fileItem.name}</bdi></h1></div>
        <Preview key={fileItem.id} item={fileItem} />
        <div className={x.controls}>
          <button type="button" className={s.btn} disabled={at <= 0} onClick={() => go('file', siblings[at - 1].id)}><Icon name="arrowR" size={16} /> الملف السابق</button>
          <button type="button" className={s.btn} disabled={at >= siblings.length - 1} onClick={() => go('file', siblings[at + 1].id)}>الملف التالي <Icon name="arrowL" size={16} /></button>
        </div>
      </section>
      <aside className={x.details}>
        <Tile kind={fileItem.kind} size="lg" />
        <dl>
          <div><dt>النوع</dt><dd>{kindLabel[fileItem.kind]}</dd></div>
          <div><dt>الحجم</dt><dd><Size mb={fileItem.size} /></dd></div>
          <div><dt>آخر تعديل</dt><dd>{gDate(fileItem.modified, { day: 'numeric', month: 'long', year: 'numeric' })}</dd></div>
          <div><dt>الرابط</dt><dd>{linkLabel[fileItem.link]}</dd></div>
          <div><dt>يصل إليه</dt><dd>{fileItem.shares.length ? fileItem.shares.map((p) => `${nameOf(p.email)} (${roleLabel[p.role]})`).join('، ') : 'أنت فقط'}</dd></div>
        </dl>
        <button type="button" className={`${s.btn} ${s.btnPrimary}`} onClick={() => setModal({ type: 'share', id: fileItem.id })}><Icon name="share" size={16} /> مشاركة</button>
        <button type="button" className={s.btn} onClick={() => setModal({ type: 'name', id: fileItem.id })}><Icon name="edit" size={16} /> إعادة تسمية</button>
        <button type="button" className={s.btn} onClick={() => setModal({ type: 'move', ids: [fileItem.id] })}><Icon name="arrowL" size={16} /> نقل</button>
        <button type="button" className={`${s.btn} ${s.btnDanger}`} onClick={() => setModal({ type: 'delete', ids: [fileItem.id] })}><Icon name="trash" size={16} /> حذف</button>
      </aside>
    </div>
  );

  const shared = items.filter((i) => isAlive(items, i.id) && (i.shares.length > 0 || i.link !== 'off'));
  const sharedShown = shared.filter((i) => (filter === 'all' ? true : filter === 'link' ? i.link !== 'off' : i.shares.length > 0));
  const sharedPage = (
    <section className={x.single}>
      <div className={x.titleRow}><h1>ما تشاركه مع غيرك</h1></div>
      <div className={x.chips} role="group" aria-label="تصفية المشاركة">
        {([['all', 'الكل'], ['people', 'مع أشخاص'], ['link', 'برابط مفتوح']] as const).map(([id, label]) => (
          <button key={id} type="button" aria-pressed={filter === id} onClick={() => setFilter(id)}>{label}</button>
        ))}
      </div>
      {sharedShown.length === 0 ? (
        <Empty
          icon="users"
          title="لا توجد مشاركات هنا"
          hint="حدد ملفاً من ملفاتك ثم اختر مشاركة."
          action={<Link to={href('files')} go={() => go('files')} className={s.btn}>فتح ملفاتي</Link>}
        />
      ) : (
        <ul className={x.rows}>
          {sharedShown.map((i) => (
            <li key={i.id}>
              <Link {...linkFor(i)} className={x.entry}>
                <Tile kind={i.kind} />
                <span className={x.entryText}>
                  <strong><bdi>{i.name}</bdi></strong>
                  <small>
                    {i.shares.length ? arCount(i.shares.length, 'شخص واحد', 'شخصان', 'أشخاص', 'شخصاً') : 'بلا أشخاص مضافين'}، {linkLabel[i.link]}
                  </small>
                </span>
              </Link>
              <button type="button" className={`${s.btn} ${s.sm}`} onClick={() => setModal({ type: 'share', id: i.id })}>إدارة الصلاحيات</button>
            </li>
          ))}
        </ul>
      )}
    </section>
  );

  const trashSize = trash.reduce((a, i) => a + sizeOf(items, i.id), 0);
  const trashPage = (
    <section className={x.single}>
      <div className={x.titleRow}>
        <h1>سلة المحذوفات</h1>
        {trash.length > 0 && (
          <button type="button" className={`${s.btn} ${s.btnDanger}`} onClick={() => setModal({ type: 'purge', ids: trash.map((i) => i.id) })}>إفراغ السلة</button>
        )}
      </div>
      {trash.length === 0 ? (
        <Empty icon="trash" title="السلة فارغة" hint="ما تحذفه من ملفاتك يظهر هنا ويمكنك استعادته." />
      ) : (
        <>
          <p className={x.muted}>ما في السلة يشغل <Size mb={trashSize} /> من مساحتك حتى تحذفه نهائياً.</p>
          <ul className={x.rows}>
            {trash.map((i) => (
              <li key={i.id}>
                <span className={x.entry}>
                  <Tile kind={i.kind} />
                  <span className={x.entryText}><strong><bdi>{i.name}</bdi></strong><small>حُذف في {gDate(i.trashed ?? i.modified)}، <Size mb={sizeOf(items, i.id)} /></small></span>
                </span>
                <span className={x.actions}>
                  <button type="button" className={`${s.btn} ${s.sm}`} onClick={() => restore([i.id])}><Icon name="refresh" size={15} /> استعادة</button>
                  <button type="button" className={`${s.btn} ${s.sm} ${s.btnDanger}`} onClick={() => setModal({ type: 'purge', ids: [i.id] })}>حذف نهائي</button>
                </span>
              </li>
            ))}
          </ul>
        </>
      )}
    </section>
  );

  const byKind = (Object.keys(kindLabel) as Kind[])
    .map((kind) => ({ kind, size: items.filter((i) => i.kind === kind).reduce((a, i) => a + i.size, 0) }))
    .filter((k) => k.size > 0)
    .sort((a, b) => b.size - a.size);
  const blocks: (Kind | null)[] = [];
  let running = 0;
  for (const k of byKind) {
    running += k.size;
    while (blocks.length < Math.min(100, Math.round((running / QUOTA) * 100))) blocks.push(k.kind);
  }
  while (blocks.length < 100) blocks.push(null);
  const biggest = items.filter((i) => i.kind !== 'folder' && isAlive(items, i.id)).sort((a, b) => b.size - a.size).slice(0, 4);
  const storagePage = (
    <section className={x.single}>
      <div className={x.titleRow}><h1>مساحتك</h1></div>
      <p className={x.lead}>
        استخدمت <Size mb={used} /> من <Size mb={QUOTA} />، وبقي <Size mb={Math.max(0, QUOTA - used)} />.
      </p>
      <div className={x.wall} role="img" aria-label={`المساحة المستخدمة ${Math.round((used / QUOTA) * 100)} بالمئة`}>
        {blocks.map((k, i) => <i key={i} className={k ? `${x.block} ${x[k]}` : x.block} />)}
      </div>
      <p className={x.muted}>كل مربع يمثل واحداً بالمئة من مساحتك.</p>
      <ul className={x.legend}>
        {byKind.map((k) => (
          <li key={k.kind}>
            <Tile kind={k.kind} size="sm" />
            <span>{kindLabel[k.kind]}</span>
            <Size mb={k.size} />
          </li>
        ))}
      </ul>
      <h2>أكبر الملفات</h2>
      {biggest.length === 0 ? <p className={x.muted}>لا توجد ملفات بعد.</p> : (
        <ul className={x.rows}>
          {biggest.map((i) => (
            <li key={i.id}>
              <Link {...linkFor(i)} className={x.entry}>
                <Tile kind={i.kind} />
                <span className={x.entryText}><strong><bdi>{i.name}</bdi></strong><small><Size mb={i.size} /></small></span>
              </Link>
              <button type="button" className={`${s.btn} ${s.sm}`} onClick={() => { toTrash([i.id]); show('نُقل إلى السلة'); }}>نقل إلى السلة</button>
            </li>
          ))}
        </ul>
      )}
    </section>
  );

  const nameTarget = modal?.type === 'name' && modal.id ? items.find((i) => i.id === modal.id) : undefined;
  const shareTarget = modal?.type === 'share' ? items.find((i) => i.id === modal.id) : undefined;
  const nav: { id: Page; label: string; count?: number }[] = [
    { id: 'files', label: 'ملفاتي' }, { id: 'shared', label: 'المشاركة' }, { id: 'trash', label: 'المحذوفات', count: trash.length }, { id: 'storage', label: 'المساحة' },
  ];

  return (
    <div className={x.theme}>
      <header className={x.header}>
        <Link to={href('files')} go={() => go('files')} className={x.brand}>
          <svg width="34" height="24" viewBox="0 0 34 24" fill="currentColor" aria-hidden="true">
            <path d="M9 23a8 8 0 0 1-1-16 10 10 0 0 1 19 2 7 7 0 0 1-1 14z" />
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
        <Link to={href('storage')} go={() => go('storage')} className={x.meter}>
          <span><Size mb={used} /> من <Size mb={QUOTA} /></span>
          <span className={x.meterBar}><i style={{ transform: `scaleX(${Math.min(1, used / QUOTA)})` }} /></span>
        </Link>
      </header>

      <main className={x.main} key={page}>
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
                <button type="button" className={x.iconBtn} aria-label={active ? 'إلغاء ما لم يكتمل' : 'إغلاق'} onClick={() => setQueue([])}><Icon name="x" size={16} /></button>
              </div>
              <ul>
                {queue.map((u) => (
                  <li key={u.id}>
                    <Tile kind={u.kind} size="sm" />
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
          <p>سيُنقل {itemsCount(modal.ids.length)} إلى السلة، ويمكنك استعادة ما فيها لاحقاً.</p>
          <div className={x.dialogActions}><button type="button" className={s.btn} onClick={() => setModal(null)}>إلغاء</button> <button type="button" className={`${s.btn} ${s.btnDanger}`} onClick={() => toTrash(modal.ids)}>نقل إلى السلة</button></div>
        </Dialog>
      )}
      {modal?.type === 'purge' && (
        <Dialog title="حذف نهائي" onClose={() => setModal(null)}>
          <p>سيُحذف {itemsCount(modal.ids.length)} نهائياً مع محتوياته، ولا يمكن استعادته.</p>
          <div className={x.dialogActions}><button type="button" className={s.btn} onClick={() => setModal(null)}>إلغاء</button> <button type="button" className={`${s.btn} ${s.btnDanger}`} onClick={() => purge(modal.ids)}>حذف نهائي</button></div>
        </Dialog>
      )}
      {modal?.type === 'upload' && (
        <Dialog title={`رفع إلى ${folderName}`} onClose={() => setModal(null)}>
          <p className={x.muted}>محاكاة للرفع: يُقرأ اسم الملف وحجمه فقط ولا يغادر جهازك.</p>
          <input ref={fileInput} type="file" multiple hidden onChange={pickFiles} />
          <div className={x.drop}>
            <Tile kind="folder" size="lg" />
            <button type="button" className={`${s.btn} ${s.btnPrimary}`} onClick={() => fileInput.current?.click()}>اختيار من جهازك</button>
            <button type="button" className={s.btn} onClick={() => addUploads(sampleFiles)}>رفع ثلاثة ملفات تجريبية</button>
          </div>
          <div className={x.dialogActions}><button type="button" className={s.btn} onClick={() => setModal(null)}>إلغاء</button></div>
        </Dialog>
      )}
      <Toast toast={toast} />
    </div>
  );
}
