import '@fontsource/readex-pro/400.css';
import '@fontsource/readex-pro/500.css';
import '@fontsource/readex-pro/600.css';
import '@fontsource/noto-naskh-arabic/500.css';
import '@fontsource/noto-naskh-arabic/700.css';
import x from './mufakkira.module.css';

import { useEffect, useState, type FormEvent, type KeyboardEvent, type ReactNode } from 'react';
import { Empty, arCount, gDate, hijri, usePending } from '../gulf';
import { Icon, type IconName } from '../icons';
import { addDays, todayIso, uid, usePersisted, useRoute, useTitle, useToast } from '../kit';
import { Dialog, Link, Toast, s } from '../ui';

const PAGES = ['desk', 'page', 'search', 'templates', 'trash'] as const;
type PageId = (typeof PAGES)[number];

type BlockType = 'text' | 'heading' | 'todo' | 'quote' | 'callout' | 'divider';

interface Block { id: string; type: BlockType; text: string; done?: boolean }

interface Note {
  id: string;
  parent: string | null;
  title: string;
  blocks: Block[];
  tags: string[];
  fav: boolean;
  updated: string;
  trashedAt: string | null;
}

interface Template {
  id: string;
  name: string;
  hint: string;
  icon: IconName;
  tags: string[];
  blocks: [BlockType, string][];
}

type Nav = { go: (p: PageId, param?: string) => void; href: (p: PageId, param?: string) => string };

/* ───────── seed ───────── */
const makeBlocks = (prefix: string, rows: [BlockType, string, boolean?][]): Block[] =>
  rows.map(([type, text, done], i) => ({ id: `${prefix}-${i}`, type, text, done }));

function seedNotes(): Note[] {
  const t = todayIso();
  const note = (id: string, parent: string | null, title: string, ago: number, tags: string[], rows: [BlockType, string, boolean?][], fav = false): Note => ({
    id,
    parent,
    title,
    tags,
    fav,
    updated: addDays(t, -ago),
    trashedAt: null,
    blocks: makeBlocks(id, rows),
  });
  return [
    note('studio', null, 'دفتر الاستوديو', 0, ['عمل'], [
      ['text', 'كل ما يخص استوديو التصميم في مكان واحد. الصفحات الفرعية مرتبة حسب المشروع.'],
      ['callout', 'اجتماع الفريق كل أحد الساعة 9:30 صباحاً. أضف بنودك قبل يوم.'],
      ['heading', 'أولويات هذا الأسبوع'],
      ['todo', 'مراجعة هوية مقهى الندى مع لمى الحربي', true],
      ['todo', 'إرسال عرض السعر المحدث إلى ماجد'],
      ['todo', 'ترتيب صور المعرض في صفحة الأعمال'],
    ], true),
    note('cafe', 'studio', 'هوية مقهى الندى', 1, ['عمل', 'تصميم'], [
      ['heading', 'الاتجاه المتفق عليه'],
      ['text', 'ألوان دافئة مستوحاة من الصباح: كريمي وكهرماني وبني هادئ. الخط العربي واضح على الأكواب الصغيرة.'],
      ['quote', 'نريد مكاناً يشبه بيت الجدة، لا واجهة زجاجية باردة.'],
      ['todo', 'تجربة الشعار على الكوب الورقي'],
      ['todo', 'اختيار ورق قائمة المشروبات', true],
      ['divider', ''],
      ['text', 'الميزانية التقديرية للطباعة 4,800 ر.س قبل ضريبة القيمة المضافة 15%.'],
    ], true),
    note('meet', 'studio', 'محاضر الاجتماعات', 3, ['اجتماعات'], [
      ['text', 'محضر لكل اجتماع في صفحة فرعية.'],
    ]),
    note('meet-1', 'meet', 'اجتماع إطلاق المشروع', 3, ['اجتماعات', 'عمل'], [
      ['heading', 'الحضور'],
      ['text', 'لمى الحربي، ماجد العتيبي، ريم الشهري'],
      ['heading', 'القرارات'],
      ['todo', 'تثبيت موعد التسليم الأول بعد أسبوعين'],
      ['todo', 'مشاركة لوحة الإلهام مع العميل', true],
    ]),
    note('home', null, 'شؤون البيت', 2, ['شخصي'], [
      ['text', 'قوائم صغيرة حتى لا تبقى في الرأس.'],
      ['todo', 'تجديد اشتراك الإنترنت'],
      ['todo', 'موعد صيانة المكيف يوم الخميس'],
    ]),
    note('trip', 'home', 'رحلة أبها', 6, ['شخصي', 'سفر'], [
      ['heading', 'قبل السفر'],
      ['todo', 'حجز السكن لثلاث ليال'],
      ['todo', 'معطف خفيف للأطفال'],
      ['callout', 'الأجواء باردة مساءً في المرتفعات.'],
    ], true),
    note('read', null, 'دفتر القراءة', 9, ['قراءة'], [
      ['heading', 'أقرأ الآن'],
      ['text', 'كتاب عن تاريخ الخط العربي، وصلت إلى الفصل الرابع.'],
      ['quote', 'الحرف الجيد يختفي حتى يبقى المعنى.'],
    ]),
    { ...note('old', null, 'أفكار مؤجلة', 14, ['عمل'], [['text', 'مسودة قديمة لمتجر مطبوعات.']]), trashedAt: addDays(t, -4) },
  ];
}

const TEMPLATES: Template[] = [
  {
    id: 'meeting', name: 'محضر اجتماع', hint: 'الحضور والبنود والمهام التالية', icon: 'users', tags: ['اجتماعات'],
    blocks: [['heading', 'الحضور'], ['text', ''], ['heading', 'بنود النقاش'], ['text', ''], ['heading', 'المهام التالية'], ['todo', '']],
  },
  {
    id: 'week', name: 'خطة الأسبوع', hint: 'ثلاث أولويات ومراجعة قصيرة', icon: 'calendar', tags: ['تخطيط'],
    blocks: [['callout', 'اختر ثلاثة أشياء فقط. الباقي مكافأة.'], ['heading', 'الأولويات'], ['todo', ''], ['todo', ''], ['todo', ''], ['divider', ''], ['heading', 'مراجعة الخميس'], ['text', '']],
  },
  {
    id: 'journal', name: 'يوميات', hint: 'صفحة هادئة لنهاية اليوم', icon: 'moon', tags: ['شخصي'],
    blocks: [['heading', 'ما حدث اليوم'], ['text', ''], ['heading', 'شيء أشكر عليه'], ['quote', '']],
  },
  {
    id: 'brief', name: 'موجز مشروع', hint: 'الهدف والجمهور والمخرجات', icon: 'briefcase', tags: ['عمل'],
    blocks: [['heading', 'الهدف'], ['text', ''], ['heading', 'الجمهور'], ['text', ''], ['heading', 'المخرجات'], ['todo', ''], ['callout', 'موعد التسليم: ']],
  },
];

const BLOCK_KINDS: { type: BlockType; label: string; hint: string; keys: string }[] = [
  { type: 'text', label: 'نص', hint: 'فقرة عادية', keys: 'نص فقرة text' },
  { type: 'heading', label: 'عنوان', hint: 'عنوان قسم', keys: 'عنوان heading h' },
  { type: 'todo', label: 'مهمة', hint: 'مربع إنجاز', keys: 'مهمة قائمة todo' },
  { type: 'quote', label: 'اقتباس', hint: 'كلام يستحق الحفظ', keys: 'اقتباس quote' },
  { type: 'callout', label: 'تنبيه', hint: 'ملاحظة بارزة', keys: 'تنبيه ملاحظة callout' },
  { type: 'divider', label: 'فاصل', hint: 'خط بين قسمين', keys: 'فاصل خط divider' },
];

/* ───────── helpers ───────── */
const childrenOf = (notes: Note[], id: string | null) => notes.filter((n) => n.parent === id && !n.trashedAt);

function subtreeIds(notes: Note[], id: string): string[] {
  return [id, ...notes.filter((n) => n.parent === id).flatMap((n) => subtreeIds(notes, n.id))];
}

function trail(notes: Note[], note: Note): Note[] {
  const parent = notes.find((n) => n.id === note.parent);
  return parent ? [...trail(notes, parent), parent] : [];
}

const plain = (n: Note) => n.blocks.map((b) => b.text).filter(Boolean).join(' ');
const titleOf = (n: Note) => n.title.trim() || 'صفحة بلا عنوان';
const pagesCount = (n: number) => arCount(n, 'صفحة واحدة', 'صفحتان', 'صفحات', 'صفحة');
const when = (iso: string) => (iso === todayIso() ? 'اليوم' : iso === addDays(todayIso(), -1) ? 'أمس' : gDate(iso));
const byRecent = (a: Note, b: Note) => b.updated.localeCompare(a.updated);
const todoStats = (n: Note) => {
  const todos = n.blocks.filter((b) => b.type === 'todo');
  return { total: todos.length, done: todos.filter((b) => b.done).length };
};

/* ───────── tree ───────── */
function TreeLevel({ notes, parent, current, open, toggle, nav }: {
  notes: Note[];
  parent: string | null;
  current: string;
  open: string[];
  toggle: (id: string) => void;
  nav: Nav;
}) {
  return (
    <ul className={x.tree}>
      {childrenOf(notes, parent).map((n) => {
        const kids = childrenOf(notes, n.id).length;
        const isOpen = open.includes(n.id);
        return (
          <li key={n.id}>
            <div className={`${x.treeRow} ${current === n.id ? x.treeActive : ''}`}>
              {kids ? (
                <button className={x.twist} aria-expanded={isOpen} aria-label={`${isOpen ? 'طي' : 'فتح'} ${titleOf(n)}`} onClick={() => toggle(n.id)}>
                  <Icon name={isOpen ? 'chevD' : 'chevL'} size={16} />
                </button>
              ) : (
                <span className={x.twistGap} aria-hidden="true">
                  <Icon name="doc" size={15} />
                </span>
              )}
              <Link to={nav.href('page', n.id)} go={() => nav.go('page', n.id)} current={current === n.id} className={x.treeLink}>
                {titleOf(n)}
              </Link>
            </div>
            {!!kids && isOpen && <TreeLevel notes={notes} parent={n.id} current={current} open={open} toggle={toggle} nav={nav} />}
          </li>
        );
      })}
    </ul>
  );
}

/* ───────── block editor ───────── */
function SlashMenu({ items, active, onPick }: { items: typeof BLOCK_KINDS; active: number; onPick: (t: BlockType) => void }) {
  return (
    <div className={x.slash} role="listbox" aria-label="أنواع الأسطر">
      {items.length === 0 && <p className={x.slashNone}>لا يوجد نوع بهذا الاسم. اضغط Esc للإغلاق.</p>}
      {items.map((k, i) => (
        <button
          key={k.type}
          type="button"
          role="option"
          aria-selected={i === active}
          className={x.slashItem}
          onMouseDown={(e) => e.preventDefault()}
          onClick={() => onPick(k.type)}
        >
          <strong>{k.label}</strong>
          <small>{k.hint}</small>
        </button>
      ))}
    </div>
  );
}

const placeholders: Record<BlockType, string> = {
  text: 'اكتب، أو ابدأ بالشرطة المائلة / لاختيار نوع',
  heading: 'عنوان القسم',
  todo: 'مهمة جديدة',
  quote: 'اقتباس',
  callout: 'ملاحظة تستحق الانتباه',
  divider: '',
};

function Editor({ blocks, onChange }: { blocks: Block[]; onChange: (next: Block[]) => void }) {
  const [menu, setMenu] = useState<{ id: string; active: number; forced: boolean } | null>(null);
  const [tools, setTools] = useState<string | null>(null);
  const [focus, setFocus] = useState<{ id: string } | null>(null);

  useEffect(() => {
    if (!focus) return;
    const el = document.getElementById(`mf-${focus.id}`);
    el?.focus();
    if (el instanceof HTMLTextAreaElement) el.setSelectionRange(el.value.length, el.value.length);
  }, [focus]);

  const patch = (id: string, part: Partial<Block>) => onChange(blocks.map((b) => (b.id === id ? { ...b, ...part } : b)));

  const insertAfter = (index: number, type: BlockType) => {
    const block: Block = { id: uid(), type, text: '' };
    onChange([...blocks.slice(0, index + 1), block, ...blocks.slice(index + 1)]);
    setFocus({ id: block.id });
    return block.id;
  };

  const remove = (index: number) => {
    const prev = blocks[index - 1];
    onChange(blocks.filter((_, i) => i !== index));
    setTools(null);
    if (prev) setFocus({ id: prev.id });
  };

  const move = (index: number, by: -1 | 1) => {
    const next = [...blocks];
    const [item] = next.splice(index, 1);
    next.splice(index + by, 0, item);
    onChange(next);
  };

  const slashQuery = (b: Block) => (b.text.startsWith('/') ? b.text.slice(1).trim() : '');
  const matches = (b: Block) => BLOCK_KINDS.filter((k) => k.keys.includes(slashQuery(b)));

  const pick = (index: number, type: BlockType) => {
    const b = blocks[index];
    const text = b.text.startsWith('/') ? '' : b.text;
    setMenu(null);
    if (type === 'divider') {
      const after: Block = { id: uid(), type: 'text', text: '' };
      const divider: Block = { id: b.id, type: 'divider', text: '' };
      const keep = text ? [b, { ...divider, id: uid() }] : [divider];
      onChange([...blocks.slice(0, index), ...keep, after, ...blocks.slice(index + 1)]);
      setFocus({ id: after.id });
      return;
    }
    patch(b.id, { type, text, done: false });
    setFocus({ id: b.id });
  };

  const onKey = (e: KeyboardEvent<HTMLTextAreaElement>, index: number) => {
    const b = blocks[index];
    if (e.nativeEvent.isComposing) return;
    if (menu?.id === b.id) {
      const list = matches(b);
      if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); return setMenu(null); }
      if ((e.key === 'ArrowDown' || e.key === 'ArrowUp') && list.length) {
        e.preventDefault();
        const step = e.key === 'ArrowDown' ? 1 : -1;
        setMenu({ ...menu, active: (menu.active + step + list.length) % list.length });
        return;
      }
      if (e.key === 'Enter' && list.length) {
        e.preventDefault();
        pick(index, list[Math.min(menu.active, list.length - 1)].type);
        return;
      }
    }
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      if (b.type === 'todo' && !b.text) patch(b.id, { type: 'text' });
      else insertAfter(index, b.type === 'todo' ? 'todo' : 'text');
    } else if (e.key === 'Backspace' && !b.text) {
      e.preventDefault();
      if (b.type !== 'text') patch(b.id, { type: 'text' });
      else if (blocks.length > 1) remove(index);
    }
  };

  const onText = (b: Block, text: string) => {
    patch(b.id, { text });
    if (text.startsWith('/')) setMenu({ id: b.id, active: 0, forced: false });
    else if (menu?.id === b.id) setMenu(null);
  };

  return (
    <div className={x.blocks}>
      {blocks.map((b, i) => (
        <div key={b.id} className={`${x.block} ${x[b.type]} ${b.done ? x.done : ''}`}>
          <button
            type="button"
            className={x.handle}
            aria-label={`خيارات السطر ${i + 1}`}
            aria-expanded={tools === b.id}
            onClick={() => { setTools(tools === b.id ? null : b.id); setMenu(null); }}
          >
            <Icon name="plus" size={16} />
          </button>
          <div className={x.blockBody}>
            {b.type === 'todo' && (
              <label className={x.check}>
                <input type="checkbox" checked={!!b.done} onChange={(e) => patch(b.id, { done: e.target.checked })} />
                <span aria-hidden="true">{b.done && <Icon name="check" size={14} />}</span>
                <span className={x.sr}>{`إنجاز المهمة: ${b.text || 'بلا نص'}`}</span>
              </label>
            )}
            {b.type === 'callout' && (
              <span className={x.calloutIcon} aria-hidden="true">
                <Icon name="bulb" size={18} />
              </span>
            )}
            {b.type === 'divider' ? (
              <hr className={x.rule} id={`mf-${b.id}`} tabIndex={-1} />
            ) : (
              <div className={x.grow} data-value={b.text || placeholders[b.type]}>
                <textarea
                  id={`mf-${b.id}`}
                  rows={1}
                  value={b.text}
                  placeholder={placeholders[b.type]}
                  aria-label={`${BLOCK_KINDS.find((k) => k.type === b.type)?.label ?? 'سطر'} ${i + 1}`}
                  onChange={(e) => onText(b, e.target.value)}
                  onKeyDown={(e) => onKey(e, i)}
                  onBlur={() => setMenu((m) => (m?.id === b.id && !m.forced ? null : m))}
                />
              </div>
            )}
          </div>
          {menu?.id === b.id && <SlashMenu items={matches(b)} active={menu.active} onPick={(t) => pick(i, t)} />}
          {tools === b.id && (
            <div className={x.tools} role="group" aria-label="أدوات السطر">
              <button type="button" className={s.btn} onClick={() => { setTools(null); const id = insertAfter(i, 'text'); setMenu({ id, active: 0, forced: true }); }}>
                سطر تحته
              </button>
              {b.type !== 'divider' && (
                <button type="button" className={s.btn} onClick={() => { setTools(null); setMenu({ id: b.id, active: 0, forced: true }); setFocus({ id: b.id }); }}>
                  تغيير النوع
                </button>
              )}
              <button type="button" className={s.btn} disabled={i === 0} onClick={() => move(i, -1)}>
                للأعلى
              </button>
              <button type="button" className={s.btn} disabled={i === blocks.length - 1} onClick={() => move(i, 1)}>
                للأسفل
              </button>
              <button type="button" className={s.btnDanger} onClick={() => remove(i)}>
                حذف السطر
              </button>
            </div>
          )}
        </div>
      ))}
      <button type="button" className={x.addLine} onClick={() => insertAfter(blocks.length - 1, 'text')}>
        <Icon name="plus" size={16} />
        سطر جديد
      </button>
    </div>
  );
}

/* ───────── page view ───────── */
function NoteView({ note, notes, nav, onPatch, onTrash, onSaveTemplate, onAddChild }: {
  note: Note;
  notes: Note[];
  nav: Nav;
  onPatch: (part: Partial<Note>) => void;
  onTrash: () => void;
  onSaveTemplate: () => void;
  onAddChild: () => void;
}) {
  const [tag, setTag] = useState('');
  const [tagError, setTagError] = useState('');
  const kids = childrenOf(notes, note.id);
  const blocked = subtreeIds(notes, note.id);
  const stats = todoStats(note);

  const addTag = (e: FormEvent) => {
    e.preventDefault();
    const value = tag.trim();
    if (!value) return setTagError('اكتب اسم الوسم أولاً.');
    if (value.length > 16) return setTagError('اسم الوسم لا يتجاوز 16 حرفاً.');
    if (note.tags.includes(value)) return setTagError('هذا الوسم مضاف من قبل.');
    onPatch({ tags: [...note.tags, value] });
    setTag('');
    setTagError('');
  };

  return (
    <article className={`${x.sheet} ${s.enter}`}>
      <button type="button" className={`${x.ribbon} ${note.fav ? x.ribbonOn : ''}`} aria-pressed={note.fav} onClick={() => onPatch({ fav: !note.fav })}>
        <Icon name="star" size={18} />
        <span className={x.sr}>{note.fav ? 'في المفضلة، اضغط للإزالة' : 'إضافة إلى المفضلة'}</span>
      </button>

      <nav className={x.crumbs} aria-label="مسار الصفحة">
        <Link to={nav.href('desk')} go={() => nav.go('desk')}>المكتب</Link>
        {trail(notes, note).map((p) => (
          <span key={p.id}>
            <Icon name="chevL" size={14} />
            <Link to={nav.href('page', p.id)} go={() => nav.go('page', p.id)}>{titleOf(p)}</Link>
          </span>
        ))}
      </nav>

      <h1 className={x.titleWrap}>
        <span className={x.sr}>{titleOf(note)}</span>
        <input className={x.title} value={note.title} maxLength={80} placeholder="عنوان الصفحة" aria-label="عنوان الصفحة" onChange={(e) => onPatch({ title: e.target.value })} />
      </h1>
      <p className={x.meta}>
        <span>آخر تعديل: {when(note.updated)}</span>
        {!!stats.total && (
          <span>
            المهام المنجزة <b className={s.num}>{stats.done}/{stats.total}</b>
          </span>
        )}
      </p>

      <div className={x.tagRow}>
        {note.tags.map((t) => (
          <span key={t} className={x.tag}>
            <Link to={nav.href('search', t)} go={() => nav.go('search', t)}>{t}</Link>
            <button type="button" aria-label={`إزالة الوسم ${t}`} onClick={() => onPatch({ tags: note.tags.filter((v) => v !== t) })}>
              <Icon name="x" size={14} />
            </button>
          </span>
        ))}
        <form className={x.tagForm} onSubmit={addTag} noValidate>
          <input
            className={s.input}
            value={tag}
            placeholder="وسم جديد"
            aria-label="وسم جديد"
            aria-invalid={!!tagError}
            onChange={(e) => { setTag(e.target.value); setTagError(''); }}
          />
          <button className={s.btn}>أضف</button>
        </form>
      </div>
      {tagError && <p className={x.error} role="alert">{tagError}</p>}

      <Editor blocks={note.blocks} onChange={(blocks) => onPatch({ blocks })} />

      <section className={x.kids} aria-labelledby="mf-kids">
        <h2 id="mf-kids">صفحات داخلها</h2>
        {kids.length === 0 && <p className={x.muted}>لا توجد صفحات فرعية بعد.</p>}
        <ul>
          {kids.map((k) => (
            <li key={k.id}>
              <Link to={nav.href('page', k.id)} go={() => nav.go('page', k.id)} className={x.kid}>
                <Icon name="doc" size={16} />
                {titleOf(k)}
              </Link>
            </li>
          ))}
        </ul>
        <button type="button" className={s.btn} onClick={onAddChild}>
          <Icon name="plus" size={16} />
          صفحة فرعية
        </button>
      </section>

      <footer className={x.sheetFoot}>
        <label className={x.move}>
          <span>مكان الصفحة</span>
          <select className={s.input} value={note.parent ?? ''} onChange={(e) => onPatch({ parent: e.target.value || null })}>
            <option value="">في أعلى الدفتر</option>
            {notes.filter((n) => !n.trashedAt && !blocked.includes(n.id)).map((n) => (
              <option key={n.id} value={n.id}>{titleOf(n)}</option>
            ))}
          </select>
        </label>
        <div className={s.row}>
          <button type="button" className={s.btn} onClick={onSaveTemplate}>
            <Icon name="copy" size={16} />
            حفظ كقالب
          </button>
          <button type="button" className={s.btnDanger} onClick={onTrash}>
            <Icon name="trash" size={16} />
            إلى المهملات
          </button>
        </div>
      </footer>
    </article>
  );
}

/* ───────── desk ───────── */
function Desk({ notes, nav, onCreate }: { notes: Note[]; nav: Nav; onCreate: (title: string) => void }) {
  const [title, setTitle] = useState('');
  const [error, setError] = useState('');
  const [pending, run] = usePending();
  const live = notes.filter((n) => !n.trashedAt);
  const favs = live.filter((n) => n.fav);
  const recent = [...live].sort(byRecent).slice(0, 6);
  const open = live.flatMap((n) => n.blocks.filter((b) => b.type === 'todo' && !b.done && b.text).map((b) => ({ n, b }))).slice(0, 5);
  const today = todayIso();

  const submit = (e: FormEvent) => {
    e.preventDefault();
    const value = title.trim();
    if (value.length < 2) return setError('اكتب عنواناً من حرفين على الأقل.');
    run(() => onCreate(value), 450);
  };

  return (
    <div className={`${x.desk} ${s.enter}`}>
      <header className={x.hero}>
        <p>{gDate(today, { weekday: 'long', day: 'numeric', month: 'long' })}، الموافق {hijri(today)}</p>
        <h1>ما الذي تود تدوينه؟</h1>
        <form onSubmit={submit} noValidate className={x.capture}>
          <input
            value={title}
            maxLength={80}
            placeholder="عنوان الصفحة الجديدة"
            aria-label="عنوان الصفحة الجديدة"
            aria-invalid={!!error}
            onChange={(e) => { setTitle(e.target.value); setError(''); }}
          />
          <button className={s.btnPrimary} disabled={pending}>{pending ? 'جار الفتح' : 'افتح صفحة'}</button>
        </form>
        {error && <p className={x.error} role="alert">{error}</p>}
      </header>

      <section aria-labelledby="mf-fav">
        <h2 id="mf-fav">المفضلة</h2>
        {favs.length === 0 ? (
          <Empty icon="star" title="لا توجد صفحات مفضلة" hint="افتح صفحة واضغط الشريط أعلاها لتظهر هنا." />
        ) : (
          <ul className={x.cards}>
            {favs.map((n) => (
              <li key={n.id}>
                <Link to={nav.href('page', n.id)} go={() => nav.go('page', n.id)} className={x.card}>
                  <strong>{titleOf(n)}</strong>
                  <span>{plain(n) || 'صفحة فارغة'}</span>
                  <small>{when(n.updated)}</small>
                </Link>
              </li>
            ))}
          </ul>
        )}
      </section>

      <div className={x.columns}>
        <section aria-labelledby="mf-recent">
          <h2 id="mf-recent">آخر ما كتبت</h2>
          {recent.length === 0 ? (
            <Empty icon="doc" title="الدفتر فارغ" hint="اكتب عنواناً في الأعلى لتبدأ." />
          ) : (
            <ul className={x.lines}>
              {recent.map((n) => (
                <li key={n.id}>
                  <Link to={nav.href('page', n.id)} go={() => nav.go('page', n.id)} className={x.line}>
                    <span>{titleOf(n)}</span>
                    <small>{when(n.updated)}</small>
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </section>
        <section aria-labelledby="mf-open">
          <h2 id="mf-open">مهام تنتظر</h2>
          {open.length === 0 ? (
            <Empty icon="check" title="لا مهام معلقة" hint="المهام غير المنجزة من كل الصفحات تظهر هنا." />
          ) : (
            <ul className={x.lines}>
              {open.map(({ n, b }) => (
                <li key={`${n.id}-${b.id}`}>
                  <Link to={nav.href('page', n.id)} go={() => nav.go('page', n.id)} className={x.line}>
                    <span>{b.text}</span>
                    <small>{titleOf(n)}</small>
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </section>
      </div>
    </div>
  );
}

/* ───────── search ───────── */
function Search({ notes, nav, tag }: { notes: Note[]; nav: Nav; tag: string }) {
  const [q, setQ] = useState('');
  const [favOnly, setFavOnly] = useState(false);
  const live = notes.filter((n) => !n.trashedAt);
  const tags = [...new Set(live.flatMap((n) => n.tags))];
  const needle = q.trim().toLowerCase();
  const results = live
    .filter((n) => !tag || n.tags.includes(tag))
    .filter((n) => !favOnly || n.fav)
    .filter((n) => !needle || `${n.title} ${plain(n)}`.toLowerCase().includes(needle))
    .sort(byRecent);

  // Cut at a word boundary so a snippet never ends mid-word.
  const clip = (text: string, max: number) => {
    if (text.length <= max) return text;
    const space = text.lastIndexOf(' ', max);
    return `${text.slice(0, space < 0 ? max : space)}…`;
  };

  const snippet = (n: Note) => {
    const text = plain(n);
    const at = needle ? text.toLowerCase().indexOf(needle) : -1;
    if (at < 0) return <>{clip(text, 110) || 'صفحة فارغة'}</>;
    const near = Math.max(0, at - 40);
    const space = near > 0 ? text.indexOf(' ', near - 1) : -1;
    const from = space >= 0 && space < at ? space + 1 : near;
    const end = at + needle.length;
    return (
      <>
        {from > 0 && '…'}
        {text.slice(from, at)}
        <mark>{text.slice(at, end)}</mark>
        {clip(text.slice(end), 70)}
      </>
    );
  };

  const clear = () => { setQ(''); setFavOnly(false); if (tag) nav.go('search'); };

  return (
    <div className={`${x.panel} ${s.enter}`}>
      <h1>البحث في الدفتر</h1>
      <div className={x.searchBox}>
        <Icon name="search" size={20} />
        <input type="search" value={q} placeholder="ابحث في العناوين والمحتوى" aria-label="ابحث في العناوين والمحتوى" onChange={(e) => setQ(e.target.value)} />
      </div>
      <div className={x.chips} role="group" aria-label="التصفية">
        <button type="button" className={x.chip} aria-pressed={favOnly} onClick={() => setFavOnly(!favOnly)}>
          <Icon name="star" size={14} />
          المفضلة فقط
        </button>
        {tags.map((t) => (
          <button type="button" key={t} className={x.chip} aria-pressed={tag === t} onClick={() => nav.go('search', tag === t ? undefined : t)}>
            <Icon name="tag" size={14} />
            {t}
          </button>
        ))}
      </div>
      {tag && !tags.includes(tag) ? (
        <Empty icon="tag" title={`لا يوجد وسم باسم ${tag}`} hint="ربما أزيل من كل الصفحات." action={<button className={s.btn} onClick={clear}>عرض كل الصفحات</button>} />
      ) : results.length === 0 ? (
        <Empty icon="search" title="لا نتائج" hint="جرب كلمة أقصر أو أزل التصفية." action={<button className={s.btn} onClick={clear}>مسح البحث</button>} />
      ) : (
        <>
          <p className={x.muted} role="status">{pagesCount(results.length)}</p>
          <ul className={x.results}>
            {results.map((n) => (
              <li key={n.id}>
                <Link to={nav.href('page', n.id)} go={() => nav.go('page', n.id)} className={x.result}>
                  <strong>{titleOf(n)}</strong>
                  <span>{snippet(n)}</span>
                  <small>{[when(n.updated), ...n.tags].join('، ')}</small>
                </Link>
              </li>
            ))}
          </ul>
        </>
      )}
    </div>
  );
}

/* ───────── templates ───────── */
function UseTemplate({ template, notes, onClose, onCreate }: {
  template: Template;
  notes: Note[];
  onClose: () => void;
  onCreate: (title: string, parent: string | null) => void;
}) {
  const [title, setTitle] = useState(`${template.name}: ${gDate(todayIso())}`);
  const [parent, setParent] = useState('');
  const [error, setError] = useState('');
  const [pending, run] = usePending();
  const submit = (e: FormEvent) => {
    e.preventDefault();
    if (title.trim().length < 2) return setError('اكتب عنواناً من حرفين على الأقل.');
    run(() => onCreate(title.trim(), parent || null), 500);
  };
  return (
    <Dialog title={`صفحة من قالب ${template.name}`} onClose={onClose}>
      <form className={s.stack} onSubmit={submit} noValidate>
        <label className={s.field}>
          <span>العنوان</span>
          <input className={s.input} value={title} maxLength={80} aria-invalid={!!error} onChange={(e) => { setTitle(e.target.value); setError(''); }} />
        </label>
        {error && <p className={x.error} role="alert">{error}</p>}
        <label className={s.field}>
          <span>ضعها داخل</span>
          <select className={s.input} value={parent} onChange={(e) => setParent(e.target.value)}>
            <option value="">أعلى الدفتر</option>
            {notes.filter((n) => !n.trashedAt).map((n) => (
              <option key={n.id} value={n.id}>{titleOf(n)}</option>
            ))}
          </select>
        </label>
        <div className={s.row}>
          <button className={s.btnPrimary} disabled={pending}>{pending ? 'جار الإنشاء' : 'أنشئ الصفحة'}</button>
          <button type="button" className={s.btn} onClick={onClose}>إلغاء</button>
        </div>
      </form>
    </Dialog>
  );
}

function Templates({ custom, onPick, onDelete }: { custom: Template[]; onPick: (t: Template) => void; onDelete: (id: string) => void }) {
  const card = (t: Template, mine: boolean): ReactNode => (
    <li key={t.id} className={x.template}>
      <div className={x.preview} aria-hidden="true">
        {t.blocks.slice(0, 7).map(([type, text], i) => (
          <i key={i} className={x[`p_${type}`]}>{type === 'heading' ? text : ''}</i>
        ))}
      </div>
      <h3>
        <Icon name={t.icon} size={18} />
        {t.name}
      </h3>
      <p>{t.hint}</p>
      <div className={s.row}>
        <button type="button" className={s.btnPrimary} onClick={() => onPick(t)}>استخدم القالب</button>
        {mine && (
          <button type="button" className={s.btnDanger} aria-label={`حذف القالب ${t.name}`} onClick={() => onDelete(t.id)}>
            <Icon name="trash" size={16} />
          </button>
        )}
      </div>
    </li>
  );
  return (
    <div className={`${x.panel} ${s.enter}`}>
      <h1>القوالب</h1>
      <p className={x.muted}>ابدأ من هيكل جاهز، ثم غيّر فيه كما تشاء.</p>
      <ul className={x.templates}>{TEMPLATES.map((t) => card(t, false))}</ul>
      <h2>قوالبك</h2>
      {custom.length === 0 ? (
        <Empty icon="copy" title="لم تحفظ قالباً بعد" hint="افتح أي صفحة واختر حفظ كقالب." />
      ) : (
        <ul className={x.templates}>{custom.map((t) => card(t, true))}</ul>
      )}
    </div>
  );
}

/* ───────── trash ───────── */
function Trash({ notes, onRestore, onDelete }: { notes: Note[]; onRestore: (n: Note) => void; onDelete: (ids: string[]) => void }) {
  const [confirm, setConfirm] = useState<{ title: string; ids: string[] } | null>(null);
  const trashed = notes.filter((n) => n.trashedAt);
  const roots = trashed.filter((n) => !notes.find((p) => p.id === n.parent)?.trashedAt);
  return (
    <>
      <div className={`${x.panel} ${s.enter}`}>
        <div className={s.spread}>
          <h1>المهملات</h1>
          {!!roots.length && (
            <button type="button" className={s.btnDanger} onClick={() => setConfirm({ title: 'إفراغ المهملات', ids: trashed.map((n) => n.id) })}>
              إفراغ المهملات
            </button>
          )}
        </div>
        {roots.length === 0 ? (
          <Empty icon="trash" title="المهملات فارغة" hint="الصفحات المحذوفة تبقى هنا حتى تحذفها نهائياً." />
        ) : (
          <ul className={x.results}>
            {roots.map((n) => {
              const inside = subtreeIds(notes, n.id);
              return (
                <li key={n.id} className={x.trashRow}>
                  <div>
                    <strong>{titleOf(n)}</strong>
                    <small>
                      حذفت {when(n.trashedAt ?? todayIso())}
                      {inside.length > 1 && `، ومعها ${pagesCount(inside.length - 1)}`}
                    </small>
                  </div>
                  <div className={s.row}>
                    <button type="button" className={s.btn} onClick={() => onRestore(n)}>
                      <Icon name="refresh" size={16} />
                      استعادة
                    </button>
                    <button type="button" className={s.btnDanger} onClick={() => setConfirm({ title: `حذف ${titleOf(n)} نهائياً`, ids: inside })}>
                      حذف نهائي
                    </button>
                  </div>
                </li>
              );
            })}
          </ul>
        )}
      </div>
      {confirm && (
        <Dialog title={confirm.title} onClose={() => setConfirm(null)}>
          <p>سيحذف {pagesCount(confirm.ids.length)} نهائياً، ولا يمكن التراجع.</p>
          <div className={s.row}>
            <button type="button" className={s.btnDanger} onClick={() => { onDelete(confirm.ids); setConfirm(null); }}>احذف نهائياً</button>
            <button type="button" className={s.btn} onClick={() => setConfirm(null)}>إلغاء</button>
          </div>
        </Dialog>
      )}
    </>
  );
}

/* ───────── app ───────── */
const TOP: { page: PageId; label: string; icon: IconName }[] = [
  { page: 'desk', label: 'المكتب', icon: 'home' },
  { page: 'search', label: 'البحث', icon: 'search' },
  { page: 'templates', label: 'القوالب', icon: 'copy' },
  { page: 'trash', label: 'المهملات', icon: 'trash' },
];

const HEADINGS: Record<PageId, string> = { desk: 'المكتب', page: 'صفحة', search: 'البحث', templates: 'القوالب', trash: 'المهملات' };

export default function Mufakkira() {
  const { page, param, go, href } = useRoute('mufakkira', PAGES, PAGES[0]);
  const nav: Nav = { go, href };
  const [notes, setNotes] = usePersisted<Note[]>('mufakkira:notes', seedNotes);
  const [custom, setCustom] = usePersisted<Template[]>('mufakkira:templates', []);
  const [open, setOpen] = usePersisted<string[]>('mufakkira:open', ['studio', 'home']);
  const [drawer, setDrawer] = useState(false);
  const [picked, setPicked] = useState<Template | null>(null);
  const [trashing, setTrashing] = useState<Note | null>(null);
  const [toast, showToast] = useToast();

  const note = page === 'page' ? notes.find((n) => n.id === param) : undefined;
  useTitle(`${note ? titleOf(note) : HEADINGS[page]} — مفكّرة`);

  useEffect(() => setDrawer(false), [page, param]);

  const patch = (id: string, part: Partial<Note>) =>
    setNotes((all) => all.map((n) => (n.id === id ? { ...n, ...part, updated: todayIso() } : n)));

  const create = (title: string, parent: string | null, template?: Template) => {
    const id = uid();
    const rows: [BlockType, string][] = template ? template.blocks : [['text', '']];
    setNotes((all) => [
      ...all,
      { id, parent, title, tags: template ? [...template.tags] : [], fav: false, updated: todayIso(), trashedAt: null, blocks: makeBlocks(id, rows) },
    ]);
    if (parent) setOpen((o) => (o.includes(parent) ? o : [...o, parent]));
    go('page', id);
  };

  const moveToTrash = (target: Note) => {
    const ids = subtreeIds(notes, target.id);
    setNotes((all) => all.map((n) => (ids.includes(n.id) && !n.trashedAt ? { ...n, trashedAt: todayIso() } : n)));
    setTrashing(null);
    showToast('نقلت إلى المهملات، ويمكنك استعادتها من هناك');
    go('trash');
  };

  const restore = (target: Note) => {
    const ids = subtreeIds(notes, target.id);
    const parentGone = !notes.some((n) => n.id === target.parent && !n.trashedAt);
    setNotes((all) =>
      all.map((n) => (ids.includes(n.id) ? { ...n, trashedAt: null, parent: n.id === target.id && parentGone ? null : n.parent } : n)),
    );
    showToast(`استعيدت صفحة ${titleOf(target)}`);
  };

  const saveTemplate = (from: Note) => {
    const name = titleOf(from);
    if (custom.some((t) => t.name === name)) return showToast('يوجد قالب محفوظ بهذا الاسم', 'err');
    setCustom((list) => [
      ...list,
      { id: uid(), name, hint: 'محفوظ من إحدى صفحاتك', icon: 'doc', tags: [...from.tags], blocks: from.blocks.map((b) => [b.type, b.text]) },
    ]);
    showToast('حفظت الصفحة في قوالبك');
  };

  let body: ReactNode;
  if (page === 'desk') body = <Desk notes={notes} nav={nav} onCreate={(title) => create(title, null)} />;
  else if (page === 'search') body = <Search notes={notes} nav={nav} tag={param} />;
  else if (page === 'templates')
    body = <Templates custom={custom} onPick={setPicked} onDelete={(id) => { setCustom((l) => l.filter((t) => t.id !== id)); showToast('حذف القالب'); }} />;
  else if (page === 'trash')
    body = <Trash notes={notes} onRestore={restore} onDelete={(ids) => { setNotes((all) => all.filter((n) => !ids.includes(n.id))); showToast('حذفت نهائياً'); }} />;
  else if (note && !note.trashedAt)
    body = (
      <NoteView
        key={note.id}
        note={note}
        notes={notes}
        nav={nav}
        onPatch={(part) => patch(note.id, part)}
        onTrash={() => setTrashing(note)}
        onSaveTemplate={() => saveTemplate(note)}
        onAddChild={() => create('', note.id)}
      />
    );
  else
    body = (
      <div className={x.panel}>
        <h1>{note ? 'هذه الصفحة في المهملات' : 'لم نجد هذه الصفحة'}</h1>
        <Empty
          icon={note ? 'trash' : 'doc'}
          title={note ? titleOf(note) : 'ربما حذفت نهائياً أو تغير رابطها.'}
          action={
            <Link to={href(note ? 'trash' : 'desk')} go={() => go(note ? 'trash' : 'desk')} className={s.btnPrimary}>
              {note ? 'افتح المهملات' : 'العودة إلى المكتب'}
            </Link>
          }
        />
      </div>
    );

  return (
    <div className={x.theme}>
      <header className={x.top}>
        <button type="button" className={x.menuBtn} aria-expanded={drawer} aria-controls="mf-side" onClick={() => setDrawer(!drawer)}>
          <Icon name={drawer ? 'x' : 'layers'} size={20} />
          <span className={x.sr}>شجرة الصفحات</span>
        </button>
        <Link to={href('desk')} go={() => go('desk')} className={x.brand}>
          <Icon name="book" size={22} />
          مفكّرة
        </Link>
        <nav aria-label="أقسام مفكّرة" className={x.topNav}>
          {TOP.map((t) => (
            <Link key={t.page} to={href(t.page)} go={() => go(t.page)} current={page === t.page} className={x.topLink}>
              <Icon name={t.icon} size={18} />
              <span>{t.label}</span>
            </Link>
          ))}
        </nav>
      </header>

      <div className={x.shell}>
        <aside id="mf-side" className={`${x.side} ${drawer ? x.sideOpen : ''}`} onKeyDown={(e) => e.key === 'Escape' && setDrawer(false)} onClick={(e) => (e.target as Element).closest('a') && setDrawer(false)}>
          <button type="button" className={s.btnPrimary} onClick={() => create('', null)}>
            <Icon name="plus" size={16} />
            صفحة جديدة
          </button>
          <nav aria-label="شجرة الصفحات">
            {childrenOf(notes, null).length === 0 ? (
              <p className={x.muted}>لا صفحات بعد.</p>
            ) : (
              <TreeLevel
                notes={notes}
                parent={null}
                current={page === 'page' ? param : ''}
                open={open}
                toggle={(id) => setOpen((o) => (o.includes(id) ? o.filter((v) => v !== id) : [...o, id]))}
                nav={nav}
              />
            )}
          </nav>
          <p className={x.sideNote}>تحفظ صفحاتك في هذا المتصفح فقط.</p>
        </aside>
        <main className={x.main}>{body}</main>
      </div>

      {picked && (
        <UseTemplate
          template={picked}
          notes={notes}
          onClose={() => setPicked(null)}
          onCreate={(title, parent) => { create(title, parent, picked); setPicked(null); }}
        />
      )}
      {trashing && (
        <Dialog title="نقل إلى المهملات" onClose={() => setTrashing(null)}>
          <p>
            ستنقل صفحة {titleOf(trashing)}
            {subtreeIds(notes, trashing.id).length > 1 && ' مع كل الصفحات التي داخلها'}. يمكنك استعادتها لاحقاً.
          </p>
          <div className={s.row}>
            <button type="button" className={s.btnDanger} onClick={() => moveToTrash(trashing)}>انقلها</button>
            <button type="button" className={s.btn} onClick={() => setTrashing(null)}>إلغاء</button>
          </div>
        </Dialog>
      )}
      <Toast toast={toast} />
    </div>
  );
}
