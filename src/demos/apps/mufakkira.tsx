import '@fontsource/readex-pro/400.css';
import '@fontsource/readex-pro/500.css';
import '@fontsource/readex-pro/600.css';
import '@fontsource/noto-kufi-arabic/600.css';
import x from './mufakkira.module.css';

import { useEffect, useState, type ChangeEvent, type FormEvent, type KeyboardEvent, type ReactNode } from 'react';
import { arCount, gDate, hijri, usePending } from '../gulf';
import { Icon, type IconName } from '../icons';
import { addDays, todayIso, uid, usePersisted, useRoute, useStartBlank, useTitle, useToast } from '../kit';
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

function Blank({ title, hint, action }: { title: string; hint?: string; action?: ReactNode }) {
  return (
    <div className={x.empty}>
      <p>{title}</p>
      {hint && <p>{hint}</p>}
      {action}
    </div>
  );
}

type Nav = { go: (p: PageId, param?: string) => void; href: (p: PageId, param?: string) => string };

/* ───────── seed ───────── */
const makeBlocks = (prefix: string, rows: [BlockType, string, boolean?][]): Block[] =>
  rows.map(([type, text, done], i) => ({ id: `${prefix}-${i}`, type, text, done }));

// dd/mm relative to today, used as a trailing due date on tasks
const ddmm = (n: number) => {
  const iso = addDays(todayIso(), n);
  return `${iso.slice(8, 10)}/${iso.slice(5, 7)}`;
};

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
      ['text', 'مكتب رواق للتصميم، الرياض. جوال مطبعة السهم: 055 318 7642. حساب المورد الجديد بلا رقم، اطلبه من ريم.'],
      ['callout', 'اجتماع الفريق كل أحد 9:30 ص. أضف بنودك قبل يوم.'],
      ['heading', 'أولويات هذا الأسبوع'],
      ['todo', `تحصيل الدفعة الثانية من مقهى الندى 2,760.00 ر.س، ${ddmm(-6)}`],
      ['todo', `إرسال عرض السعر QT-0347 لعيادة د. عبدالرحمن بن فهد السبيعي لطب أسنان الأطفال ${ddmm(0)}`],
      ['todo', `استلام بروفة المنيو من المطبعة ${ddmm(2)}`],
    ], true),
    note('cafe', 'studio', 'هوية مقهى الندى', 1, ['عمل', 'تصميم'], [
      ['heading', 'الاتجاه المعتمد'],
      ['text', 'كريمي وكهرماني وبني. الخط العربي يبقى واضحاً على الأكواب الصغيرة.'],
      ['quote', 'ملاحظة العميل: الشعار على الكوب صغير، كبّره 15%'],
      ['todo', `تكبير الشعار على الكوب وإرسال البروفة ${ddmm(3)}`],
      ['todo', 'اختيار ورق المنيو', true],
      ['divider', ''],
      ['text', 'طباعة: 1,500 كوب 8oz + 200 منيو = 3,187.00 ر.س، الضريبة 15% = 478.05، الإجمالي 3,665.05'],
    ], true),
    note('meet', 'studio', 'محاضر الاجتماعات', 3, ['اجتماعات'], [
      ['text', 'محضر لكل اجتماع في صفحة فرعية.'],
    ]),
    note('meet-1', 'meet', 'محضر: الندى، مراجعة البروفة 2', 3, ['اجتماعات', 'عمل'], [
      ['heading', 'الحضور'],
      ['text', 'لمى الحربي، ماجد العتيبي، ريم الشهري، تركي الدوسري، نورة القحطاني'],
      ['heading', 'القرارات والمهام'],
      ['todo', `ماجد: تعديل مقاس الشعار على الكوب ${ddmm(1)}`],
      ['todo', `نورة: تأكيد سعر ورق المنيو مع المورد ${ddmm(-1)}`],
      ['todo', 'لمى: إرسال لوحة الألوان للعميل', true],
    ]),
    note('meet-0', 'meet', 'محضر: الندى، اجتماع البداية', 17, ['اجتماعات'], [
      ['heading', 'الحضور'],
      ['text', 'لمى الحربي، ريم الشهري، عبدالله الغامدي من مقهى الندى'],
      ['heading', 'القرارات والمهام'],
      ['todo', 'ريم: إرسال عرض السعر والدفعة الأولى', true],
      ['todo', 'تركي: تصوير واجهة المقهى وقياسها', true],
    ]),
    note('home', null, 'شؤون البيت', 2, ['شخصي'], [
      ['todo', 'تجديد اشتراك الإنترنت'],
      ['todo', 'صيانة المكيف يوم الخميس'],
    ]),
    note('trip', 'home', 'رحلة أبها', 6, ['شخصي', 'سفر'], [
      ['heading', 'قبل السفر'],
      ['todo', 'حجز السكن لثلاث ليال'],
      ['todo', 'معطف خفيف للأطفال'],
      ['callout', 'الجو بارد مساءً في المرتفعات.'],
    ]),
    note('read', 'studio', 'مقاسات وأسعار الموردين', 9, ['موردين'], [
      ['heading', 'مطبعة السهم'],
      ['text', 'كوب ورقي 8oz، طباعة لونين: 1.45 ر.س للحبة'],
      ['text', 'منيو A4 مطوي، ورق 300 جم: 1,011.50 ر.س لكل 200 نسخة'],
      ['text', 'كرت شخصي 9×5 سم، 500 حبة: 185.00 ر.س'],
      ['text', 'ستيكر دائري 6 سم: السعر: ؟'],
      ['callout', 'الأسعار قبل ضريبة القيمة المضافة 15%.'],
    ]),
    note('clinic', 'studio', 'عيادة د. عبدالرحمن بن فهد السبيعي لطب أسنان الأطفال: لوحة الواجهة وكروت المواعيد', 5, ['عمل'], [
      ['text', 'عرض السعر QT-0347 بقيمة 4,735 ر.س قبل الضريبة.'],
      ['todo', 'قياس الواجهة', true],
      ['todo', 'نموذج كرت المواعيد بحجمين'],
      ['todo', 'اعتماد لون اللوحة من العيادة'],
    ]),
    note('untitled', 'studio', '', 0, [], [['text', 'رقم الخطاط: اسأل ماجد']]),
    note('font', 'studio', 'تراخيص الخطوط', 47, [], [
      ['text', 'رخصة سطح المكتب لثلاثة أجهزة. رخصة الويب تُشترى لكل عميل.'],
    ]),
    note('ramadan', 'studio', 'أفكار تغليف رمضان', 131, ['تصميم'], []),
    note('car', 'home', 'السيارة', 23, [], [
      ['todo', 'الفحص الدوري', true],
      ['todo', 'تغيير الزيت عند 84,300 كم'],
    ]),
    note('books', null, 'كتب للقراءة', 68, ['شخصي'], [['text', 'كتاب عن تاريخ الخط الكوفي، استعارة من تركي.']]),
    { ...note('old', null, 'أفكار مؤجلة', 14, ['عمل'], [['text', 'مسودة قديمة لمتجر مطبوعات.']]), trashedAt: addDays(t, -4) },
  ];
}

const TEMPLATES: Template[] = [
  {
    id: 'meeting', name: 'محضر اجتماع', hint: 'الحضور والبنود والمهام', icon: 'users', tags: ['اجتماعات'],
    blocks: [['heading', 'الحضور'], ['text', ''], ['heading', 'بنود النقاش'], ['text', ''], ['heading', 'المهام: المسؤول والتاريخ'], ['todo', '']],
  },
  {
    id: 'week', name: 'خطة الأسبوع', hint: 'ثلاث مهام بتاريخ', icon: 'calendar', tags: ['تخطيط'],
    blocks: [['callout', 'ثلاث مهام بتاريخ'], ['heading', 'الأولويات'], ['todo', ''], ['todo', ''], ['todo', ''], ['divider', ''], ['heading', 'مراجعة الخميس'], ['text', '']],
  },
  {
    id: 'quotation', name: 'عرض سعر', hint: 'بند، كمية، سعر، ضريبة 15%', icon: 'doc', tags: ['عمل'],
    blocks: [['text', 'العميل: '], ['heading', 'البنود'], ['text', 'البند، الكمية، سعر الوحدة (ر.س):'], ['divider', ''], ['text', 'المجموع قبل الضريبة (ر.س):'], ['text', 'ضريبة القيمة المضافة 15% (ر.س):'], ['text', 'الإجمالي (ر.س):']],
  },
  {
    id: 'brief', name: 'موجز مشروع', hint: 'الهدف والجمهور والتسليم', icon: 'briefcase', tags: ['عمل'],
    blocks: [['heading', 'الهدف'], ['text', ''], ['heading', 'الجمهور'], ['text', ''], ['heading', 'التسليم'], ['todo', ''], ['callout', 'موعد التسليم: ']],
  },
];

const BLOCK_KINDS: { type: BlockType; label: string; hint: string; keys: string }[] = [
  { type: 'text', label: 'نص', hint: 'فقرة عادية', keys: 'نص فقرة text' },
  { type: 'heading', label: 'عنوان', hint: 'عنوان قسم', keys: 'عنوان heading h' },
  { type: 'todo', label: 'مهمة', hint: 'مربع إنجاز', keys: 'مهمة قائمة todo' },
  { type: 'quote', label: 'اقتباس', hint: 'نص منقول', keys: 'اقتباس quote' },
  { type: 'callout', label: 'ملاحظة', hint: 'سطر بارز', keys: 'تنبيه ملاحظة callout' },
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
const when = (iso: string) => {
  const day = iso.slice(0, 10);
  return day === todayIso() ? 'اليوم' : day === addDays(todayIso(), -1) ? 'أمس' : gDate(day);
};
// one-to-one character folding, so match offsets stay valid in the original text
const fold = (v: string) => v.toLowerCase().replace(/[أإآ]/g, 'ا').replace(/ة/g, 'ه').replace(/ى/g, 'ي');

const DUE_SUFFIX = /(?:^|\s)\d{1,2}\/\d{1,2}\s*$/;

// trailing dd/mm on a task, taken as the closest such date to today
function dueOf(text: string): string | null {
  const m = /(?:^|\s)(\d{1,2})\/(\d{1,2})\s*$/.exec(text);
  if (!m) return null;
  const year = Number(todayIso().slice(0, 4));
  const valid = [year - 1, year, year + 1]
    .map((y) => `${y}-${m[2].padStart(2, '0')}-${m[1].padStart(2, '0')}`)
    .filter((iso) => { const d = new Date(`${iso}T00:00:00Z`); return !Number.isNaN(d.getTime()) && d.toISOString().startsWith(iso); });
  const gap = (iso: string) => Math.abs(Date.parse(iso) - Date.parse(todayIso()));
  return valid.sort((a, b) => gap(a) - gap(b))[0] ?? null;
}

function toWhatsApp(n: Note) {
  const lines = n.blocks.map((b) => {
    if (b.type === 'divider') return '---';
    if (b.type === 'heading') return `*${b.text}*`;
    if (b.type === 'todo') return `${b.done ? '☑' : '☐'} ${b.text}`;
    if (b.type === 'quote') return `> ${b.text}`;
    return b.text;
  });
  return [`*${titleOf(n)}*`, ...lines].join('\n');
}

const isStr = (v: unknown): v is string => typeof v === 'string';
const isObj = (v: unknown): v is Record<string, unknown> => !!v && typeof v === 'object';
const isType = (v: unknown) => BLOCK_KINDS.some((k) => k.type === v);

// returns null when the file is not a notebook backup
function readBackup(raw: string): { notes: Note[]; templates: Template[] } | null {
  try {
    const data: unknown = JSON.parse(raw);
    if (!isObj(data) || !Array.isArray(data.notes) || !Array.isArray(data.templates)) return null;
    const notesOk = data.notes.every((n) => isObj(n) && isStr(n.id) && isStr(n.title) && (n.parent === null || isStr(n.parent))
      && Array.isArray(n.tags) && n.tags.every(isStr) && typeof n.fav === 'boolean' && isStr(n.updated) && !Number.isNaN(Date.parse(n.updated))
      && (n.trashedAt === null || (isStr(n.trashedAt) && !Number.isNaN(Date.parse(n.trashedAt))))
      && Array.isArray(n.blocks) && n.blocks.every((b) => isObj(b) && isStr(b.id) && isStr(b.text) && isType(b.type)));
    const templatesOk = data.templates.every((t) => isObj(t) && isStr(t.id) && isStr(t.name) && isStr(t.hint) && Array.isArray(t.tags) && t.tags.every(isStr)
      && Array.isArray(t.blocks) && t.blocks.every((b) => Array.isArray(b) && isType(b[0]) && isStr(b[1])));
    if (!notesOk || !templatesOk) return null;
    const notes = data.notes as Note[];
    const byId = new Map(notes.map((n) => [n.id, n]));
    if (byId.size !== notes.length) return null;
    // a parent loop would recurse forever in the tree
    for (const n of notes) {
      const seen = new Set<string>();
      for (let p: Note | undefined = n; p; p = p.parent ? byId.get(p.parent) : undefined) {
        if (seen.has(p.id)) return null;
        seen.add(p.id);
      }
    }
    return {
      notes: notes.map((n) => (n.parent && !byId.has(n.parent) ? { ...n, parent: null } : n)),
      templates: (data.templates as Template[]).map((t) => ({ ...t, icon: 'doc' })),
    };
  } catch {
    return null;
  }
}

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
  text: 'اكتب، أو اضغط / لاختيار النوع',
  heading: 'عنوان القسم',
  todo: 'مهمة، وموعدها في آخرها مثل 15/01',
  quote: 'اقتباس',
  callout: 'ملاحظة',
  divider: '',
};

function Editor({ blocks, onChange, onRemoved }: { blocks: Block[]; onChange: (next: Block[]) => void; onRemoved: (block: Block, index: number) => void }) {
  const [menu, setMenu] = useState<{ id: string; active: number; forced: boolean } | null>(null);
  const [tools, setTools] = useState<string | null>(null);
  const [focus, setFocus] = useState<{ id: string; atStart?: boolean } | null>(null);

  useEffect(() => {
    if (!focus) return;
    const el = document.getElementById(`mf-${focus.id}`);
    el?.focus();
    if (el instanceof HTMLTextAreaElement) {
      const at = focus.atStart ? 0 : el.value.length;
      el.setSelectionRange(at, at);
    }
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
    const gone = blocks[index];
    if (gone.text || gone.type === 'divider') onRemoved(gone, index);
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
      else {
        // split at the cursor; a selection is replaced by the break
        const { selectionStart, selectionEnd } = e.currentTarget;
        const next: Block = { id: uid(), type: b.type === 'todo' ? 'todo' : 'text', text: b.text.slice(selectionEnd) };
        onChange([...blocks.slice(0, index), { ...b, text: b.text.slice(0, selectionStart) }, next, ...blocks.slice(index + 1)]);
        setFocus({ id: next.id, atStart: true });
      }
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
            <span aria-hidden="true">{i + 1}</span>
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
            {b.type === 'divider' ? (
              <hr className={x.rule} id={`mf-${b.id}`} tabIndex={-1} />
            ) : (
              <div className={x.grow} data-value={b.text || placeholders[b.type]} data-empty={!b.text || undefined}>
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
              <button type="button" className={x.btn} onClick={() => { setTools(null); const id = insertAfter(i, 'text'); setMenu({ id, active: 0, forced: true }); }}>
                سطر تحته
              </button>
              {b.type !== 'divider' && (
                <button type="button" className={x.btn} onClick={() => { setTools(null); setMenu({ id: b.id, active: 0, forced: true }); setFocus({ id: b.id }); }}>
                  تغيير النوع
                </button>
              )}
              <button type="button" className={x.btn} disabled={i === 0} onClick={() => move(i, -1)}>
                للأعلى
              </button>
              <button type="button" className={x.btn} disabled={i === blocks.length - 1} onClick={() => move(i, 1)}>
                للأسفل
              </button>
              <button type="button" className={x.btnDanger} onClick={() => remove(i)}>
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
function NoteView({ note, notes, nav, onPatch, onTrash, onSaveTemplate, onAddChild, onCopy, onRemovedLine, onRemovedTag }: {
  note: Note;
  notes: Note[];
  nav: Nav;
  onPatch: (part: Partial<Note>) => void;
  onTrash: () => void;
  onSaveTemplate: () => void;
  onAddChild: () => void;
  onCopy: () => void;
  onRemovedLine: (block: Block, index: number) => void;
  onRemovedTag: (tag: string) => void;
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
    <article className={x.sheet}>
      <div className={x.titleRow}>
        <h1 className={x.titleWrap}>
          <span className={x.sr}>{titleOf(note)}</span>
          {/* a textarea so long titles wrap instead of being cut */}
          <span className={x.grow} data-value={note.title || 'عنوان الصفحة'} data-empty={!note.title || undefined}>
            <textarea
              className={x.title}
              rows={1}
              value={note.title}
              maxLength={80}
              placeholder="عنوان الصفحة"
              aria-label="عنوان الصفحة"
              onKeyDown={(e) => e.key === 'Enter' && e.preventDefault()}
              onChange={(e) => onPatch({ title: e.target.value.replace(/[\r\n]+/g, ' ') })}
            />
          </span>
        </h1>
        <button type="button" className={`${x.star} ${note.fav ? x.starOn : ''}`} aria-pressed={note.fav} aria-label="في المفضلة" onClick={() => onPatch({ fav: !note.fav })}>
          <Icon name="star" size={18} />
        </button>
      </div>
      <div className={x.toolbar}>
        <label className={x.move}>
          <span>مكان الصفحة</span>
          <select className={x.input} value={note.parent ?? ''} onChange={(e) => onPatch({ parent: e.target.value || null })}>
            <option value="">في أعلى الدفتر</option>
            {notes.filter((n) => !n.trashedAt && !blocked.includes(n.id)).map((n) => (
              <option key={n.id} value={n.id}>{titleOf(n)}</option>
            ))}
          </select>
        </label>
        <button type="button" className={x.btn} onClick={onCopy}>نسخ للواتساب</button>
        <button type="button" className={x.btn} onClick={() => window.print()}>طباعة</button>
        <button type="button" className={x.btn} onClick={onSaveTemplate}>حفظ كقالب</button>
        <button type="button" className={x.btnDanger} onClick={onTrash}>إلى المهملات</button>
      </div>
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
            <button type="button" aria-label={`إزالة الوسم ${t}`} onClick={() => { onPatch({ tags: note.tags.filter((v) => v !== t) }); onRemovedTag(t); }}>
              <Icon name="x" size={14} />
            </button>
          </span>
        ))}
        <form className={x.tagForm} onSubmit={addTag} noValidate>
          <input
            className={x.input}
            value={tag}
            placeholder="وسم جديد"
            aria-label="وسم جديد"
            aria-invalid={!!tagError}
            onChange={(e) => { setTag(e.target.value); setTagError(''); }}
          />
          <button className={x.btn}>أضف</button>
        </form>
      </div>
      {tagError && <p className={x.error} role="alert">{tagError}</p>}

      <Editor blocks={note.blocks} onChange={(blocks) => onPatch({ blocks })} onRemoved={onRemovedLine} />

      <section className={x.kids} aria-labelledby="mf-kids">
        <h2 id="mf-kids">صفحات داخلها</h2>
        {kids.length === 0 && <p className={x.muted}>لا صفحات فرعية، أضف واحدة.</p>}
        <ul>
          {kids.map((k) => (
            <li key={k.id}>
              <Link to={nav.href('page', k.id)} go={() => nav.go('page', k.id)} className={x.kid}>
                <span>{titleOf(k)}</span>
                <small>{when(k.updated)}</small>
              </Link>
            </li>
          ))}
        </ul>
        <button type="button" className={x.btn} onClick={onAddChild}>
          صفحة فرعية
        </button>
      </section>
    </article>
  );
}

/* ───────── desk ───────── */
function Desk({ notes, nav, onCreate, onToggle, onFav }: { notes: Note[]; nav: Nav; onCreate: (title: string) => void; onToggle: (noteId: string, blockId: string, done: boolean) => void; onFav: (note: Note) => void }) {
  // tasks ticked here stay listed until the visitor leaves the desk
  const [ticked, setTicked] = useState<string[]>([]);
  const [title, setTitle] = useState('');
  const [error, setError] = useState('');
  const [pending, run] = usePending();
  const live = notes.filter((n) => !n.trashedAt);
  const pages = [...live].sort(byRecent);
  const today = todayIso();
  const tasks = live
    .flatMap((n) => n.blocks.filter((b) => b.type === 'todo' && b.text && (!b.done || ticked.includes(`${n.id}/${b.id}`))).map((b) => ({ n, b, due: dueOf(b.text) })))
    .sort((a, b) => (a.due ?? '9999').localeCompare(b.due ?? '9999'));
  const openCount = tasks.filter((t) => !t.b.done).length;

  const submit = (e: FormEvent) => {
    e.preventDefault();
    const value = title.trim();
    if (value.length < 2) return setError('اكتب عنواناً من حرفين على الأقل.');
    run(() => onCreate(value), 450);
  };

  return (
    <div className={x.desk}>
      <header className={x.headStart}>
        <h1>المكتب</h1>
        <p className={x.muted}>{gDate(today, { weekday: 'long', day: 'numeric', month: 'long' })}، الموافق {hijri(today)}</p>
      </header>
      <div>
        <form onSubmit={submit} noValidate className={x.capture}>
          <input
            className={x.input}
            value={title}
            maxLength={80}
            placeholder="عنوان صفحة جديدة"
            aria-label="عنوان صفحة جديدة"
            aria-invalid={!!error}
            onChange={(e) => { setTitle(e.target.value); setError(''); }}
          />
          <button className={x.btnPrimary} disabled={pending}>{pending ? 'جار الفتح' : 'أضف'}</button>
        </form>
        {error && <p className={x.error} role="alert">{error}</p>}
      </div>

      {pages.length === 0 ? (
        <Blank title="الدفتر فارغ" hint="أضف صفحة من الحقل أعلاه." />
      ) : (
        <div className={x.tableWrap}>
          <table className={x.table}>
            <thead>
              <tr>
                <th className={x.colStar}><span className={x.sr}>المفضلة</span></th>
                <th className={x.colTitle}>الصفحة</th>
                <th className={`${x.colMeta} ${x.colParent}`}>داخل</th>
                <th className={`${x.colMeta} ${x.colTasks}`}>مهام مفتوحة</th>
                <th className={x.colMeta}>آخر تعديل</th>
              </tr>
            </thead>
            <tbody>
              {pages.map((n) => {
                const stats = todoStats(n);
                const parent = live.find((p) => p.id === n.parent);
                return (
                  <tr key={n.id}>
                    <td className={x.colStar}>
                      <button type="button" className={`${x.star} ${n.fav ? x.starOn : ''}`} aria-pressed={n.fav} aria-label={`المفضلة: ${titleOf(n)}`} onClick={() => onFav(n)}>
                        <Icon name="star" size={16} />
                      </button>
                    </td>
                    <td className={x.colTitle}>
                      <Link to={nav.href('page', n.id)} go={() => nav.go('page', n.id)}>{titleOf(n)}</Link>
                    </td>
                    <td className={`${x.colMeta} ${x.colParent}`}>{parent ? titleOf(parent) : ''}</td>
                    <td className={`${x.colMeta} ${x.colTasks}`}>{stats.total - stats.done > 0 && <span className={s.num}>{stats.total - stats.done}</span>}</td>
                    <td className={x.colMeta}>{when(n.updated)}</td>
                  </tr>
                );
              })}
            </tbody>
            <tfoot>
              <tr>
                <td colSpan={5}>{pagesCount(pages.length)}، المهام المفتوحة: <span className={s.num}>{openCount}</span></td>
              </tr>
            </tfoot>
          </table>
        </div>
      )}

      <section className={x.tasks} aria-labelledby="mf-open">
        <h2 id="mf-open">مهام تنتظر</h2>
          {tasks.length === 0 ? (
            <Blank title="لا مهام مفتوحة" hint="أضف مهمة داخل أي صفحة." />
          ) : (
            <ul>
              {tasks.map(({ n, b, due }) => {
                const key = `${n.id}/${b.id}`;
                const late = !b.done && !!due && due < today;
                return (
                  <li key={key} className={`${x.task} ${b.done ? x.taskDone : ''} ${late ? x.taskLate : ''}`}>
                    <label className={x.check}>
                      <input type="checkbox" checked={!!b.done} onChange={(e) => { setTicked((t) => [...t, key]); onToggle(n.id, b.id, e.target.checked); }} />
                      <span aria-hidden="true">{b.done && <Icon name="check" size={14} />}</span>
                      <span className={x.sr}>{`إنجاز المهمة: ${b.text}`}</span>
                    </label>
                    <Link to={nav.href('page', n.id)} go={() => nav.go('page', n.id)} className={x.taskLink}>
                      <span>{due ? b.text.replace(DUE_SUFFIX, '') || b.text : b.text}</span>
                      <small>{[titleOf(n), due && `${late ? 'متأخرة منذ' : 'موعدها'} ${gDate(due)}`].filter(Boolean).join('، ')}</small>
                    </Link>
                    {b.done && <button type="button" className={x.btn} onClick={() => onToggle(n.id, b.id, false)}>تراجع</button>}
                  </li>
                );
              })}
            </ul>
          )}
      </section>
    </div>
  );
}

/* ───────── search ───────── */
function Search({ notes, nav, tag }: { notes: Note[]; nav: Nav; tag: string }) {
  const [q, setQ] = useState('');
  const [favOnly, setFavOnly] = useState(false);
  const live = notes.filter((n) => !n.trashedAt);
  const tags = [...new Set(live.flatMap((n) => n.tags))];
  const needle = fold(q.trim());
  const results = live
    .filter((n) => !tag || n.tags.includes(tag))
    .filter((n) => !favOnly || n.fav)
    .filter((n) => !needle || fold(`${n.title} ${plain(n)} ${n.tags.join(' ')}`).includes(needle))
    .sort(byRecent);

  // Cut at a word boundary so a snippet never ends mid-word.
  const clip = (text: string, max: number) => {
    if (text.length <= max) return text;
    const space = text.lastIndexOf(' ', max);
    return `${text.slice(0, space < 0 ? max : space)}…`;
  };

  const snippet = (n: Note) => {
    const text = plain(n);
    const at = needle ? fold(text).indexOf(needle) : -1;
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
    <div className={x.panel}>
      <h1>البحث</h1>
      <div className={x.searchBox}>
        <Icon name="search" size={16} />
        <input id="mf-q" type="search" value={q} placeholder="ابحث في العناوين والمحتوى والوسوم" aria-label="ابحث في العناوين والمحتوى والوسوم" onChange={(e) => setQ(e.target.value)} />
      </div>
      <div className={x.chips} role="group" aria-label="التصفية">
        <button type="button" className={x.chip} aria-pressed={favOnly} onClick={() => setFavOnly(!favOnly)}>
          المفضلة
          <b className={s.num}>{live.filter((n) => n.fav).length}</b>
        </button>
        {tags.map((t) => (
          <button type="button" key={t} className={x.chip} aria-pressed={tag === t} onClick={() => nav.go('search', tag === t ? undefined : t)}>
            {t}
            <b className={s.num}>{live.filter((n) => n.tags.includes(t)).length}</b>
          </button>
        ))}
      </div>
      {tag && !tags.includes(tag) ? (
        <Blank title={`لا يوجد وسم باسم ${tag}`} hint="اعرض كل الصفحات واختر وسماً آخر." action={<button className={x.btn} onClick={clear}>عرض كل الصفحات</button>} />
      ) : results.length === 0 ? (
        <Blank title="لا نتائج" hint="جرّب كلمة أقصر أو أزل التصفية." action={<button className={x.btn} onClick={clear}>مسح البحث</button>} />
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
      <form className={x.form} onSubmit={submit} noValidate>
        <label className={x.field}>
          <span>العنوان</span>
          <input className={x.input} value={title} maxLength={80} aria-invalid={!!error} onChange={(e) => { setTitle(e.target.value); setError(''); }} />
        </label>
        {error && <p className={x.error} role="alert">{error}</p>}
        <label className={x.field}>
          <span>ضعها داخل</span>
          <select className={x.input} value={parent} onChange={(e) => setParent(e.target.value)}>
            <option value="">أعلى الدفتر</option>
            {notes.filter((n) => !n.trashedAt).map((n) => (
              <option key={n.id} value={n.id}>{titleOf(n)}</option>
            ))}
          </select>
        </label>
        <div className={x.actions}>
          <button className={x.btnPrimary} disabled={pending}>{pending ? 'جار الإنشاء' : 'أنشئ الصفحة'}</button>
          <button type="button" className={x.btn} onClick={onClose}>إلغاء</button>
        </div>
      </form>
    </Dialog>
  );
}

function Templates({ custom, onPick, onDelete }: { custom: Template[]; onPick: (t: Template) => void; onDelete: (id: string) => void }) {
  const [selected, setSelected] = useState(TEMPLATES[0].id);
  const current = [...TEMPLATES, ...custom].find((t) => t.id === selected) ?? TEMPLATES[0];
  const item = (t: Template) => (
    <li key={t.id}>
      <button type="button" className={x.templateItem} aria-pressed={current.id === t.id} onClick={() => setSelected(t.id)}>
        {t.name}
      </button>
    </li>
  );
  return (
    <div className={x.panel}>
      <h1>القوالب</h1>
      <div className={x.templates}>
        <div className={x.templateList}>
          <ul>{TEMPLATES.map(item)}</ul>
          <h2>قوالبك</h2>
          {custom.length === 0 ? <Blank title="لا قوالب محفوظة" hint="افتح صفحة واختر حفظ كقالب." /> : <ul>{custom.map(item)}</ul>}
        </div>
        <section className={x.preview} aria-label={`معاينة قالب ${current.name}`}>
          <div className={x.previewHead}>
            <h2>{current.name}</h2>
            <div className={x.actions}>
              {custom.some((t) => t.id === current.id) && (
                <button type="button" className={x.btnDanger} onClick={() => onDelete(current.id)}>حذف القالب</button>
              )}
              <button type="button" className={x.btnPrimary} onClick={() => onPick(current)}>استخدم القالب</button>
            </div>
          </div>
          <div className={x.previewBody}>
            {current.blocks.map(([type, text], i) => (
              <p key={i} className={x[`p_${type}`]}>{text}</p>
            ))}
          </div>
        </section>
      </div>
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
      <div className={x.panel}>
        <div className={x.head}>
          <h1>المهملات</h1>
          {!!roots.length && (
            <button type="button" className={x.btnDanger} onClick={() => setConfirm({ title: 'إفراغ المهملات', ids: trashed.map((n) => n.id) })}>
              إفراغ المهملات
            </button>
          )}
        </div>
        {roots.length === 0 ? (
          <Blank title="المهملات فارغة" hint="انقل صفحة إلى المهملات لتظهر هنا." />
        ) : (
          <div className={x.tableWrap}>
            <table className={x.table}>
              <thead>
                <tr>
                  <th className={x.colTitle}>الصفحة</th>
                  <th className={x.colMeta}>حُذفت</th>
                  <th className={x.colMeta}>داخلها</th>
                  <th><span className={x.sr}>إجراءات</span></th>
                </tr>
              </thead>
              <tbody>
                {roots.map((n) => {
                  const inside = subtreeIds(notes, n.id);
                  return (
                    <tr key={n.id}>
                      <td className={x.colTitle}>{titleOf(n)}</td>
                      <td className={x.colMeta}>{when(n.trashedAt ?? todayIso())}</td>
                      <td className={x.colMeta}>{inside.length > 1 ? pagesCount(inside.length - 1) : ''}</td>
                      <td className={x.colActions}>
                        <div className={x.actions}>
                          <button type="button" className={x.btn} onClick={() => onRestore(n)}>استعادة</button>
                          <button type="button" className={x.btnDanger} onClick={() => setConfirm({ title: `حذف ${titleOf(n)} نهائياً`, ids: inside })}>
                            حذف نهائي
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>
      {confirm && (
        <Dialog title={confirm.title} onClose={() => setConfirm(null)}>
          <p>حذف نهائي: {pagesCount(confirm.ids.length)}. لا يمكن التراجع.</p>
          <div className={x.actions}>
            <button type="button" className={x.btnDanger} onClick={() => { onDelete(confirm.ids); setConfirm(null); }}>احذف نهائياً</button>
            <button type="button" className={x.btn} onClick={() => setConfirm(null)}>إلغاء</button>
          </div>
        </Dialog>
      )}
    </>
  );
}

/* ───────── app ───────── */
const TOP: { page: PageId; label: string; key?: string }[] = [
  { page: 'desk', label: 'المكتب' },
  { page: 'search', label: 'البحث', key: '/' },
  { page: 'templates', label: 'القوالب' },
  { page: 'trash', label: 'المهملات' },
];

const HEADINGS: Record<PageId, string> = { desk: 'المكتب', page: 'صفحة', search: 'البحث', templates: 'القوالب', trash: 'المهملات' };

export default function Mufakkira() {
  const { page, param, go, href } = useRoute('mufakkira', PAGES, PAGES[0]);
  const nav: Nav = { go, href };
  const [notes, setNotes] = usePersisted<Note[]>('mufakkira:notes:v2', seedNotes);
  const [custom, setCustom] = usePersisted<Template[]>('mufakkira:templates', []);
  const [open, setOpen] = usePersisted<string[]>('mufakkira:open', ['studio', 'home']);
  const [drawer, setDrawer] = useState(false);
  const [picked, setPicked] = useState<Template | null>(null);
  const [trashing, setTrashing] = useState<Note | null>(null);
  const [toast, showToast] = useToast();
  const [undo, setUndo] = useState<{ text: string; run: () => void; n: number } | null>(null);
  const [incoming, setIncoming] = useState<{ notes: Note[]; templates: Template[] } | null>(null);
  const offerUndo = (text: string, run: () => void) => setUndo({ text, run, n: Date.now() });

  useEffect(() => {
    if (!undo) return;
    const t = setTimeout(() => setUndo(null), 8000);
    return () => clearTimeout(t);
  }, [undo]);

  useStartBlank(() => {
    const seeded = new Set(seedNotes().map((n) => n.id));
    setNotes((all) =>
      all.filter((n) => !seeded.has(n.id)).map((n) => (n.parent && seeded.has(n.parent) ? { ...n, parent: null } : n)),
    );
    setOpen([]);
    setUndo(null);
    setPicked(null);
    setTrashing(null);
    setIncoming(null);
    setDrawer(false);
    go('desk');
  });

  const note = page === 'page' ? notes.find((n) => n.id === param) : undefined;
  useTitle(`${note ? titleOf(note) : HEADINGS[page]} | مفكّرة`);

  useEffect(() => setDrawer(false), [page, param]);

  // keep the path to the current page expanded in the tree
  useEffect(() => {
    const current = notes.find((n) => n.id === param);
    if (page !== 'page' || !current) return;
    const ids = trail(notes, current).map((n) => n.id);
    setOpen((o) => (ids.every((id) => o.includes(id)) ? o : [...new Set([...o, ...ids])]));
    // only on navigation, so the visitor can still collapse a branch
  }, [page, param]);

  // N: new page, /: search. Physical keys, so an Arabic layout works too.
  useEffect(() => {
    const onKey = (e: globalThis.KeyboardEvent) => {
      if (e.ctrlKey || e.metaKey || e.altKey || e.shiftKey || e.repeat) return;
      if ((e.target as Element).closest?.('input, textarea, select') || document.querySelector('[role="dialog"]')) return;
      if (e.code === 'KeyN') {
        e.preventDefault();
        create('', null);
      } else if (e.code === 'Slash') {
        e.preventDefault();
        go('search');
        setTimeout(() => document.getElementById('mf-q')?.focus(), 60);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  });

  const patch = (id: string, part: Partial<Note>) =>
    setNotes((all) =>
      all.map((n) => (n.id === id ? { ...n, ...part, updated: 'title' in part || 'blocks' in part || 'tags' in part ? todayIso() : n.updated } : n)),
    );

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
    const stamp = new Date().toISOString();
    setNotes((all) => all.map((n) => (ids.includes(n.id) && !n.trashedAt ? { ...n, trashedAt: stamp } : n)));
    setTrashing(null);
    showToast('نُقلت إلى المهملات');
    go('trash');
  };

  const restore = (target: Note) => {
    const ids = subtreeIds(notes, target.id);
    const parentGone = !notes.some((n) => n.id === target.parent && !n.trashedAt);
    setNotes((all) =>
      all.map((n) => (ids.includes(n.id) && n.trashedAt === target.trashedAt ? { ...n, trashedAt: null, parent: n.id === target.id && parentGone ? null : n.parent } : n)),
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

  const toggleTask = (noteId: string, blockId: string, done: boolean) =>
    setNotes((all) => all.map((n) => (n.id === noteId ? { ...n, updated: todayIso(), blocks: n.blocks.map((b) => (b.id === blockId ? { ...b, done } : b)) } : n)));

  const copyNote = async (target: Note) => {
    try {
      await navigator.clipboard.writeText(toWhatsApp(target));
      showToast('نُسخ النص، الصقه في واتساب');
    } catch {
      showToast('تعذر النسخ من هذا المتصفح', 'err');
    }
  };

  const restoreLine = (noteId: string, block: Block, index: number) =>
    setNotes((all) => all.map((n) => (n.id === noteId ? { ...n, blocks: [...n.blocks.slice(0, index), block, ...n.blocks.slice(index)] } : n)));

  const restoreTag = (noteId: string, tag: string) =>
    setNotes((all) => all.map((n) => (n.id === noteId && !n.tags.includes(tag) ? { ...n, tags: [...n.tags, tag] } : n)));

  const removeTemplate = (id: string) => {
    const at = custom.findIndex((t) => t.id === id);
    const gone = custom[at];
    setCustom((l) => l.filter((t) => t.id !== id));
    if (gone) offerUndo(`حُذف القالب ${gone.name}`, () => setCustom((l) => [...l.slice(0, at), gone, ...l.slice(at)]));
  };

  const backup = () => {
    const url = URL.createObjectURL(new Blob([JSON.stringify({ notes, templates: custom }, null, 2)], { type: 'application/json' }));
    const a = document.createElement('a');
    a.href = url;
    a.download = `mufakkira-${todayIso()}.json`;
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  };

  const importFile = async (e: ChangeEvent<HTMLInputElement>) => {
    const input = e.target;
    const file = input.files?.[0];
    if (!file) return;
    const data = file.size > 2_000_000 ? null : readBackup(await file.text());
    input.value = '';
    if (!data) return showToast('الملف ليس نسخة احتياطية من مفكّرة', 'err');
    setDrawer(false);
    setIncoming(data);
  };

  const replaceAll = (data: { notes: Note[]; templates: Template[] }, message: string) => {
    setNotes(data.notes);
    setCustom(data.templates);
    setOpen([]);
    setUndo(null);
    setIncoming(null);
    showToast(message);
    go('desk');
  };

  let body: ReactNode;
  if (page === 'desk') body = <Desk notes={notes} nav={nav} onCreate={(title) => create(title, null)} onToggle={toggleTask} onFav={(n) => patch(n.id, { fav: !n.fav })} />;
  else if (page === 'search') body = <Search notes={notes} nav={nav} tag={param} />;
  else if (page === 'templates')
    body = <Templates custom={custom} onPick={setPicked} onDelete={removeTemplate} />;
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
        onCopy={() => copyNote(note)}
        onRemovedLine={(block, index) => offerUndo('حُذف السطر', () => restoreLine(note.id, block, index))}
        onRemovedTag={(tag) => offerUndo(`أُزيل الوسم ${tag}`, () => restoreTag(note.id, tag))}
      />
    );
  else
    body = (
      <div className={x.panel}>
        <h1>{note ? 'هذه الصفحة في المهملات' : 'لم نجد هذه الصفحة'}</h1>
        <Blank
          title={note ? titleOf(note) : 'الرابط لا يشير إلى صفحة.'}
          action={
            <Link to={href(note ? 'trash' : 'desk')} go={() => go(note ? 'trash' : 'desk')} className={x.btnPrimary}>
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
          <Icon name="book" size={18} />
          مفكّرة
        </Link>
        <nav className={x.crumbs} aria-label="مسار الصفحة">
          {note ? (
            <>
              <Link to={href('desk')} go={() => go('desk')}>المكتب</Link>
              {trail(notes, note).map((p) => (
                <span key={p.id}>
                  <b aria-hidden="true">/</b>
                  <Link to={href('page', p.id)} go={() => go('page', p.id)}>{titleOf(p)}</Link>
                </span>
              ))}
              <b aria-hidden="true">/</b>
              <em aria-current="page">{titleOf(note)}</em>
            </>
          ) : (
            <em>{HEADINGS[page]}</em>
          )}
        </nav>
      </header>

      <div className={x.shell}>
        <aside id="mf-side" className={`${x.side} ${drawer ? x.sideOpen : ''}`} onKeyDown={(e) => e.key === 'Escape' && setDrawer(false)} onClick={(e) => (e.target as Element).closest('a') && setDrawer(false)}>
          <button type="button" className={x.btn} aria-keyshortcuts="N" onClick={() => create('', null)}>
            صفحة جديدة
            <kbd className={x.kbd} aria-hidden="true">N</kbd>
          </button>
          <nav aria-label="أقسام مفكّرة">
            {TOP.map((t) => (
              <Link key={t.page} to={href(t.page)} go={() => go(t.page)} current={page === t.page} className={x.navLink}>
                {t.label}
                {t.key && <kbd className={x.kbd} aria-hidden="true">{t.key}</kbd>}
              </Link>
            ))}
          </nav>
          <nav aria-label="شجرة الصفحات" className={x.pagesNav}>
            {childrenOf(notes, null).length === 0 ? (
              <p className={x.muted}>لا صفحات، أضف صفحة جديدة.</p>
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
          <div className={x.data}>
            <button type="button" className={x.dataBtn} onClick={backup}>نسخة احتياطية</button>
            <label className={x.dataBtn}>
              استيراد
              <input type="file" accept="application/json,.json" className={x.sr} onChange={importFile} />
            </label>
            <p className={x.sideNote}>تُحفظ في هذا المتصفح فقط.</p>
          </div>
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
          <div className={x.actions}>
            <button type="button" className={x.btnDanger} onClick={() => moveToTrash(trashing)}>انقلها</button>
            <button type="button" className={x.btn} onClick={() => setTrashing(null)}>إلغاء</button>
          </div>
        </Dialog>
      )}
      {incoming && (
        <Dialog title="استيراد النسخة" onClose={() => setIncoming(null)}>
          <p>في الملف {arCount(incoming.notes.length, 'صفحة واحدة', 'صفحتان', 'صفحات', 'صفحة')}. تحل محل الدفتر الحالي وقوالبه.</p>
          <div className={x.actions}>
            <button type="button" className={x.btnDanger} onClick={() => replaceAll(incoming, 'استُوردت النسخة')}>استبدل</button>
            <button type="button" className={x.btn} onClick={() => setIncoming(null)}>إلغاء</button>
          </div>
        </Dialog>
      )}
      {undo && (
        <div key={undo.n} className={x.undo} role="status">
          <span>{undo.text}</span>
          <button type="button" className={x.btn} onClick={() => { undo.run(); setUndo(null); }}>تراجع</button>
        </div>
      )}
      <div className={x.toastHost}>
        <Toast toast={toast} />
      </div>
    </div>
  );
}
