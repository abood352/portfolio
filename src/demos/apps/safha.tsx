import '@fontsource/readex-pro/300.css';
import '@fontsource/readex-pro/400.css';
import '@fontsource/readex-pro/500.css';
import '@fontsource/readex-pro/600.css';
import '@fontsource/reem-kufi/700.css';
import { useState, type CSSProperties, type FormEvent, type PointerEvent as ReactPointerEvent, type ReactNode } from 'react';
import { gDate, usePending } from '../gulf';
import { Icon, type IconName } from '../icons';
import { todayIso, addDays, uid, usePersisted, useRoute, useTitle, useToast } from '../kit';
import { Dialog, Link, s, Toast } from '../ui';
import x from './safha.module.css';

const PAGES = ['pages', 'editor', 'preview', 'publish'] as const;
type PageSlug = (typeof PAGES)[number];

type Kind = 'hero' | 'features' | 'pricing' | 'testimonial' | 'cta';
type Data = Record<string, string>;
interface Section {
  id: string;
  kind: Kind;
  alt: boolean;
  data: Data;
}
interface Theme {
  accent: string;
  ink: string;
  paper: string;
  radius: number;
  kufi: boolean;
}
interface Landing {
  id: string;
  name: string;
  slug: string;
  description: string;
  theme: Theme;
  sections: Section[];
  updated: string;
  publishedAt: string;
  publishedCopy: string;
}

const KINDS: Record<Kind, { label: string; hint: string; icon: IconName }> = {
  hero: { label: 'الواجهة', hint: 'عنوان رئيسي وزر', icon: 'layers' },
  features: { label: 'المزايا', hint: 'ثلاث مزايا متجاورة', icon: 'grid' },
  pricing: { label: 'الأسعار', hint: 'ثلاث باقات', icon: 'tag' },
  testimonial: { label: 'رأي عميل', hint: 'اقتباس باسم صاحبه', icon: 'message' },
  cta: { label: 'دعوة للإجراء', hint: 'شريط ختامي بزر', icon: 'send' },
};
const KIND_LIST = Object.keys(KINDS) as Kind[];

const DEFAULTS: Record<Kind, Data> = {
  hero: { title: 'عنوان يشرح ما تقدمه في سطر', sub: 'جملة قصيرة توضح من يستفيد وكيف يبدأ.', button: 'ابدأ الآن', link: '' },
  features: {
    title: 'لماذا يختارنا العملاء',
    f1t: 'سرعة التنفيذ', f1d: 'نبدأ خلال يوم عمل من تأكيد الطلب.',
    f2t: 'سعر واضح', f2d: 'تعرف التكلفة كاملة قبل أن تدفع.',
    f3t: 'متابعة مستمرة', f3d: 'فريق يرد على رسائلك طوال الأسبوع.',
  },
  pricing: {
    title: 'اختر الباقة المناسبة',
    p1n: 'أساسية', p1p: '99', p1d: 'طلب واحد في الشهر',
    p2n: 'متقدمة', p2p: '249', p2d: 'أربعة طلبات في الشهر',
    p3n: 'شاملة', p3p: '499', p3d: 'طلبات غير محدودة',
    button: 'اشترك',
    link: '',
  },
  testimonial: { quote: 'تجربة مريحة من أول طلب حتى الاستلام، وسأعيدها.', name: 'نورة القحطاني', role: 'صاحبة متجر هدايا في الرياض' },
  cta: { title: 'جاهز للبدء؟', sub: 'سجل رقمك ونتصل بك خلال ساعات العمل.', button: 'اطلب مكالمة', link: '' },
};

const FIELD_NAMES: Record<string, string> = {
  title: 'العنوان', sub: 'النص الفرعي', button: 'نص الزر', quote: 'الاقتباس', name: 'اسم العميل', role: 'صفة العميل',
  f1t: 'عنوان الميزة الأولى', f1d: 'وصف الميزة الأولى', f2t: 'عنوان الميزة الثانية', f2d: 'وصف الميزة الثانية', f3t: 'عنوان الميزة الثالثة', f3d: 'وصف الميزة الثالثة',
  p1n: 'اسم الباقة الأولى', p1p: 'سعر الباقة الأولى', p1d: 'وصف الباقة الأولى', p2n: 'اسم الباقة الثانية', p2p: 'سعر الباقة الثانية', p2d: 'وصف الباقة الثانية',
  p3n: 'اسم الباقة الثالثة', p3p: 'سعر الباقة الثالثة', p3d: 'وصف الباقة الثالثة',
};

const ACCENTS = [
  { hex: '#f43f5e', name: 'وردي' },
  { hex: '#ea580c', name: 'برتقالي' },
  { hex: '#0f766e', name: 'أخضر مزرق' },
  { hex: '#4338ca', name: 'نيلي' },
  { hex: '#a16207', name: 'خردلي' },
  { hex: '#18181b', name: 'أسود' },
];
const PAPERS = [
  { hex: '#ffffff', name: 'أبيض' },
  { hex: '#fdf2f4', name: 'وردي فاتح' },
  { hex: '#f4f4f5', name: 'رمادي' },
  { hex: '#f1f6f3', name: 'نعناعي' },
];
const BASE_THEME: Theme = { accent: '#f43f5e', ink: '#18181b', paper: '#ffffff', radius: 12, kufi: true };

const sec = (id: string, kind: Kind, data: Data = {}, alt = false): Section => ({ id, kind, alt, data: { ...DEFAULTS[kind], ...data } });

/* ما يراه الزائر بعد النشر: كل ما يغيّر الصفحة */
const snapshot = (p: Landing) => JSON.stringify([p.name, p.slug, p.description, p.theme, p.sections]);

function seed(): Landing[] {
  const t = todayIso();
  const roast: Landing = {
    id: 'lp-qahwa',
    name: 'اشتراك محمصة الديرة',
    slug: 'deera-roast',
    description: 'قهوة محمصة طازجة تصلك كل أسبوعين في الرياض.',
    theme: { ...BASE_THEME },
    updated: addDays(t, -1),
    publishedAt: '',
    publishedCopy: '',
    sections: [
      sec('s1', 'hero', { title: 'قهوتك محمصة هذا الأسبوع', sub: 'نحمصها يوم الأحد وتصلك في الرياض قبل الخميس.', button: 'اشترك الآن', link: '#plans' }),
      sec('s2', 'features', { title: 'ما يصلك في كل صندوق', f1t: 'تحميص حديث', f1d: 'لا يمضي على الكيس أكثر من أربعة أيام.', f2t: 'محصول متغير', f2d: 'تجرب منشأ جديدا في كل شحنة.', f3t: 'إيقاف متى شئت', f3d: 'أوقف الاشتراك من رسالة واحدة.' }, true),
      sec('s3', 'pricing', { title: 'ثلاثة أحجام', p1n: 'كيس', p1p: '69', p1d: '250 غرام كل أسبوعين', p2n: 'بيت', p2p: '119', p2d: '500 غرام كل أسبوعين', p3n: 'مكتب', p3p: '299', p3d: 'كيلو ونصف كل أسبوعين', link: '#plans' }),
      sec('s4', 'testimonial', { quote: 'صار صباح المكتب يبدأ من رائحة الصندوق.', name: 'سلطان الدوسري', role: 'مدير مكتب هندسي' }, true),
      sec('s5', 'cta', { title: 'أول شحنة يوم الأحد', sub: 'سجل قبل مساء السبت لتلحق بها.', button: 'احجز مكانك' }),
    ],
  };
  const gym: Landing = {
    id: 'lp-noor',
    name: 'دورة التصوير المنزلي',
    slug: 'home-photo',
    description: '',
    theme: { ...BASE_THEME, accent: '#4338ca', paper: '#f4f4f5', radius: 4, kufi: false },
    updated: addDays(t, -6),
    publishedAt: addDays(t, -6),
    publishedCopy: '',
    sections: [
      sec('s1', 'hero', { title: 'صوّر منتجاتك من طاولة البيت', sub: 'أربعة لقاءات مسائية في جدة.', button: 'سجل مقعدك', link: '#seat' }),
      sec('s2', 'cta', { title: 'المقاعد محدودة', sub: 'اثنا عشر متدربا في كل دفعة.', button: 'راسلنا', link: '0551234567' }),
    ],
  };
  gym.publishedCopy = snapshot(gym);
  return [roast, gym];
}

/* ───────── تباين الألوان ───────── */
function lum(hex: string) {
  const c = [1, 3, 5].map((i) => {
    const v = parseInt(hex.slice(i, i + 2), 16) / 255;
    return v <= 0.03928 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4);
  });
  return 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2];
}
const ratio = (a: string, b: string) => {
  const [hi, lo] = [lum(a), lum(b)].sort((m, n) => n - m);
  return (hi + 0.05) / (lo + 0.05);
};
const onColor = (hex: string) => (ratio(hex, '#ffffff') >= ratio(hex, '#111113') ? '#ffffff' : '#111113');

const themeVars = (t: Theme) =>
  ({
    '--p-accent': t.accent,
    '--p-on': onColor(t.accent),
    '--p-ink': t.ink,
    '--p-paper': t.paper,
    '--p-radius': `${t.radius}px`,
    '--p-head': t.kufi ? "'Reem Kufi', sans-serif" : "'Readex Pro', sans-serif",
  }) as CSSProperties;

/* ───────── فحوص النشر ───────── */
interface Check {
  id: string;
  label: string;
  fix: string;
  ok: boolean;
  required: boolean;
}
const validLink = (v: string) => /^#[a-z0-9-]+$/i.test(v) || /^05\d{8}$/.test(v) || /^\/[a-z0-9\-/]*$/i.test(v);
const validSlug = (v: string) => /^[a-z0-9]+(-[a-z0-9]+)*$/.test(v);

function checksFor(p: Landing, all: Landing[]): Check[] {
  const empty = p.sections.filter((c) => Object.entries(c.data).some(([k, v]) => k !== 'link' && !v.trim()));
  const unlinked = p.sections.filter((c) => 'link' in c.data && !validLink(c.data.link));
  const names = (list: Section[]) => list.map((c) => KINDS[c.kind].label).join('، ');
  return [
    { id: 'hero', label: 'الصفحة تبدأ بقسم الواجهة', fix: 'أضف قسم الواجهة أو انقله إلى الأعلى.', ok: p.sections[0]?.kind === 'hero', required: true },
    { id: 'text', label: 'لا توجد نصوص فارغة', fix: `أكمل النصوص في: ${names(empty)}.`, ok: p.sections.length > 0 && !empty.length, required: true },
    { id: 'links', label: 'كل زر له وجهة', fix: unlinked.length ? `حدد وجهة الزر في: ${names(unlinked)}.` : '', ok: !unlinked.length, required: true },
    { id: 'slug', label: 'رابط الصفحة صالح وغير مستخدم', fix: 'استخدم حروفا إنجليزية صغيرة وأرقاما وشرطات.', ok: validSlug(p.slug) && !all.some((o) => o.id !== p.id && o.slug === p.slug), required: true },
    { id: 'contrast', label: 'نص الزر مقروء على لون التمييز', fix: 'اختر لون تمييز أغمق أو أفتح.', ok: ratio(p.theme.accent, onColor(p.theme.accent)) >= 4.5, required: true },
    { id: 'desc', label: 'وصف مختصر لمحركات البحث', fix: 'اكتب وصفا من 20 حرفا على الأقل.', ok: p.description.trim().length >= 20, required: false },
    { id: 'close', label: 'دعوة للإجراء في أسفل الصفحة', fix: 'أضف قسم دعوة للإجراء في النهاية.', ok: p.sections[p.sections.length - 1]?.kind === 'cta', required: false },
  ];
}

const statusOf = (p: Landing) => (!p.publishedAt ? 'مسودة' : p.publishedCopy === snapshot(p) ? 'منشورة' : 'تعديلات لم تنشر');
const statusClass = (p: Landing) => (!p.publishedAt ? x.draft : p.publishedCopy === snapshot(p) ? x.live : x.stale);

/* ───────── نص قابل للتحرير داخل اللوحة ───────── */
type Edit = (key: string, value: string) => void;

function T({ as: Tag = 'span', k, data, edit, className }: { as?: 'h2' | 'h3' | 'p' | 'span' | 'blockquote' | 'strong'; k: string; data: Data; edit?: Edit; className?: string }) {
  const value = data[k] ?? '';
  if (!edit) return <Tag className={className}>{value}</Tag>;
  return (
    <Tag
      key={value}
      className={`${className ?? ''} ${x.editable}`}
      contentEditable
      suppressContentEditableWarning
      role="textbox"
      aria-label={FIELD_NAMES[k]}
      data-empty={value.trim() ? undefined : FIELD_NAMES[k]}
      spellCheck={false}
      onKeyDown={(e) => {
        if (e.key === 'Enter') {
          e.preventDefault();
          e.currentTarget.blur();
        } else if (e.key === 'Escape') {
          e.stopPropagation();
          e.currentTarget.textContent = value;
          e.currentTarget.blur();
        }
      }}
      onPaste={(e) => {
        e.preventDefault();
        const text = e.clipboardData.getData('text/plain').replace(/\s+/g, ' ');
        const sel = window.getSelection();
        if (!sel?.rangeCount) return;
        const range = sel.getRangeAt(0);
        range.deleteContents();
        range.insertNode(document.createTextNode(text));
        range.collapse(false);
      }}
      onBlur={(e) => {
        const next = (e.currentTarget.textContent ?? '').trim().slice(0, 140);
        if (next !== value) edit(k, next);
        else e.currentTarget.textContent = value;
      }}
    >
      {value}
    </Tag>
  );
}

/* زر الصفحة المصممة: في اللوحة نص قابل للتحرير، وفي المعاينة زر تجريبي */
function PageButton({ data, edit, onTry, k = 'button' }: { data: Data; edit?: Edit; onTry?: (link: string) => void; k?: string }) {
  if (edit) return <T k={k} data={data} edit={edit} className={x.pBtn} />;
  return (
    <button type="button" className={x.pBtn} onClick={() => onTry?.(data.link)}>
      {data[k]}
    </button>
  );
}

function SectionView({ section, edit, onTry }: { section: Section; edit?: Edit; onTry?: (link: string) => void }) {
  const d = section.data;
  const common = { data: d, edit };
  let body: ReactNode;
  switch (section.kind) {
    case 'hero':
      body = (
        <div className={x.pHero}>
          <T as="h2" k="title" {...common} className={x.pTitle} />
          <T as="p" k="sub" {...common} className={x.pSub} />
          <PageButton {...common} onTry={onTry} />
        </div>
      );
      break;
    case 'features':
      body = (
        <>
          <T as="h2" k="title" {...common} className={x.pHead} />
          <div className={x.pCols}>
            {['1', '2', '3'].map((n) => (
              <div key={n} className={x.pFeature}>
                <i aria-hidden="true" />
                <T as="h3" k={`f${n}t`} {...common} />
                <T as="p" k={`f${n}d`} {...common} />
              </div>
            ))}
          </div>
        </>
      );
      break;
    case 'pricing':
      body = (
        <>
          <T as="h2" k="title" {...common} className={x.pHead} />
          <div className={x.pCols}>
            {['1', '2', '3'].map((n) => (
              <div key={n} className={`${x.pPlan} ${n === '2' ? x.pPlanMain : ''}`}>
                <T as="h3" k={`p${n}n`} {...common} />
                <div className={x.pPrice}>
                  <T as="strong" k={`p${n}p`} {...common} className={s.num} />
                  <span>ريال شهريا</span>
                </div>
                <T as="p" k={`p${n}d`} {...common} />
                <PageButton data={d} edit={n === '2' ? edit : undefined} onTry={onTry} />
              </div>
            ))}
          </div>
        </>
      );
      break;
    case 'testimonial':
      body = (
        <figure className={x.pQuote}>
          <T as="blockquote" k="quote" {...common} />
          <figcaption>
            <T as="strong" k="name" {...common} />
            <T k="role" {...common} />
          </figcaption>
        </figure>
      );
      break;
    case 'cta':
      body = (
        <div className={x.pCta}>
          <div>
            <T as="h2" k="title" {...common} />
            <T as="p" k="sub" {...common} />
          </div>
          <PageButton {...common} onTry={onTry} />
        </div>
      );
      break;
  }
  return <div className={`${x.pSection} ${section.alt ? x.pAlt : ''}`}>{body}</div>;
}

type Device = 'desktop' | 'mobile';
function DeviceSwitch({ device, set }: { device: Device; set: (d: Device) => void }) {
  return (
    <div className={s.segmented} role="group" aria-label="مقاس المعاينة">
      <button type="button" aria-pressed={device === 'desktop'} onClick={() => set('desktop')}>سطح المكتب</button>
      <button type="button" aria-pressed={device === 'mobile'} onClick={() => set('mobile')}>الجوال</button>
    </div>
  );
}

/* ───────── المحرر ───────── */
type Panel = 'canvas' | 'library' | 'props';

function Editor({ page, update, href, go, say }: { page: Landing; update: (fn: (p: Landing) => Landing) => void; href: (p: PageSlug, id?: string) => string; go: (p: PageSlug, id?: string) => void; say: (t: string, tone?: 'ok' | 'err') => void }) {
  const [selected, setSelected] = useState(page.sections[0]?.id ?? '');
  const [device, setDevice] = useState<Device>('desktop');
  const [panel, setPanel] = useState<Panel>('canvas');
  const [history, setHistory] = useState<Landing[]>([]);
  const [dragging, setDragging] = useState('');
  const current = page.sections.find((c) => c.id === selected);
  const index = page.sections.findIndex((c) => c.id === selected);

  const commit = (fn: (p: Landing) => Landing) => {
    setHistory((h) => [...h.slice(-29), page]);
    update(fn);
  };
  const setSections = (fn: (list: Section[]) => Section[]) => commit((p) => ({ ...p, sections: fn(p.sections) }));
  const undo = () => {
    const last = history[history.length - 1];
    if (!last) return;
    setHistory((h) => h.slice(0, -1));
    update(() => last);
    say('تم التراجع');
  };
  const add = (kind: Kind) => {
    const next = sec(uid(), kind, {}, page.sections.length % 2 === 1);
    setSections((list) => {
      const at = list.findIndex((c) => c.id === selected);
      const copy = [...list];
      copy.splice(at < 0 ? list.length : at + 1, 0, next);
      return copy;
    });
    setSelected(next.id);
    setPanel('canvas');
    say(`أضيف قسم ${KINDS[kind].label}`);
  };
  const move = (id: string, to: number) => {
    const from = page.sections.findIndex((c) => c.id === id);
    if (from < 0 || to < 0 || to >= page.sections.length || from === to) return;
    setSections((list) => {
      const copy = [...list];
      const [item] = copy.splice(from, 1);
      copy.splice(to, 0, item);
      return copy;
    });
  };
  const remove = (id: string) => {
    const at = page.sections.findIndex((c) => c.id === id);
    setSections((list) => list.filter((c) => c.id !== id));
    setSelected(page.sections[at + 1]?.id ?? page.sections[at - 1]?.id ?? '');
    say('حذف القسم، ويمكنك التراجع');
  };
  const duplicate = (section: Section) => {
    const copy = { ...section, id: uid(), data: { ...section.data } };
    setSections((list) => list.flatMap((c) => (c.id === section.id ? [c, copy] : [c])));
    setSelected(copy.id);
  };
  const patch = (id: string, data: Data) => setSections((list) => list.map((c) => (c.id === id ? { ...c, data: { ...c.data, ...data } } : c)));
  const setTheme = (t: Partial<Theme>) => commit((p) => ({ ...p, theme: { ...p.theme, ...t } }));

  const drop = (e: ReactPointerEvent<HTMLButtonElement>) => {
    if (!dragging) return;
    const target = document.elementFromPoint(e.clientX, e.clientY)?.closest<HTMLElement>('[data-sec]');
    setDragging('');
    if (!target) return;
    move(dragging, page.sections.findIndex((c) => c.id === target.dataset.sec));
  };

  return (
    <div className={x.editor} data-panel={panel}>
      <div className={x.toolbar}>
        <div className={x.docTitle}>
          <h1>{page.name}</h1>
          <span className={`${x.status} ${statusClass(page)}`}>{statusOf(page)}</span>
        </div>
        <DeviceSwitch device={device} set={setDevice} />
        <div className={x.toolbarEnd}>
          <button type="button" className={s.btn} onClick={undo} disabled={!history.length}>
            <Icon name="refresh" size={16} /> تراجع
          </button>
          <Link to={href('preview', page.id)} go={() => go('preview', page.id)} className={s.btn}>
            <Icon name="eye" size={16} /> معاينة
          </Link>
          <Link to={href('publish', page.id)} go={() => go('publish', page.id)} className={s.btnPrimary}>
            النشر
          </Link>
        </div>
      </div>

      <div className={`${s.segmented} ${x.panelSwitch}`} role="group" aria-label="لوحات المحرر">
        {([['library', 'المكتبة'], ['canvas', 'الصفحة'], ['props', 'الخصائص']] as const).map(([id, label]) => (
          <button key={id} type="button" aria-pressed={panel === id} onClick={() => setPanel(id)}>{label}</button>
        ))}
      </div>

      <aside className={x.library} aria-label="مكتبة الأقسام">
        <h2>الأقسام</h2>
        <p>يضاف القسم أسفل القسم المحدد.</p>
        {KIND_LIST.map((k) => (
          <button key={k} type="button" className={x.block} onClick={() => add(k)}>
            <span className={`${x.thumb} ${x[`thumb_${k}`]}`} aria-hidden="true"><i /><i /><i /></span>
            <span>
              <strong>{KINDS[k].label}</strong>
              <small>{KINDS[k].hint}</small>
            </span>
            <Icon name="plus" size={16} />
          </button>
        ))}
      </aside>

      <section className={x.stage} aria-label="لوحة التصميم">
        <div className={`${x.frame} ${device === 'mobile' ? x.frameMobile : ''}`} style={themeVars(page.theme)}>
          {!page.sections.length && (
            <div className={x.blank}>
              <Icon name="layers" size={28} />
              <strong>الصفحة فارغة</strong>
              <p>ابدأ بقسم الواجهة، ثم أضف ما يحتاجه زوارك.</p>
              <button type="button" className={s.btnPrimary} onClick={() => add('hero')}>أضف قسم الواجهة</button>
            </div>
          )}
          {page.sections.map((c, i) => (
            <div
              key={c.id}
              data-sec={c.id}
              className={`${x.outline} ${c.id === selected ? x.outlineOn : ''} ${c.id === dragging ? x.outlineDrag : ''}`}
              onPointerDown={() => setSelected(c.id)}
              onFocus={() => setSelected(c.id)}
            >
              <div className={x.tab}>
                <button
                  type="button"
                  className={x.grip}
                  aria-label={`اسحب لإعادة ترتيب ${KINDS[c.kind].label}، أو استخدم زري الأعلى والأسفل`}
                  onPointerDown={(e) => {
                    e.currentTarget.setPointerCapture(e.pointerId);
                    setDragging(c.id);
                  }}
                  onPointerUp={drop}
                  onPointerCancel={() => setDragging('')}
                >
                  <Icon name="grid" size={14} />
                </button>
                <button type="button" className={x.tabName} aria-pressed={c.id === selected} onClick={() => setSelected(c.id)}>
                  {KINDS[c.kind].label} <span className={s.num}>{i + 1}</span>
                </button>
                <button type="button" aria-label="انقل للأعلى" disabled={i === 0} onClick={() => move(c.id, i - 1)}><Icon name="chevD" size={14} className={x.flip} /></button>
                <button type="button" aria-label="انقل للأسفل" disabled={i === page.sections.length - 1} onClick={() => move(c.id, i + 1)}><Icon name="chevD" size={14} /></button>
                <button type="button" aria-label="كرر القسم" onClick={() => duplicate(c)}><Icon name="copy" size={14} /></button>
                <button type="button" aria-label="احذف القسم" onClick={() => remove(c.id)}><Icon name="trash" size={14} /></button>
              </div>
              <SectionView section={c} edit={(k, v) => patch(c.id, { [k]: v })} />
            </div>
          ))}
        </div>
      </section>

      <aside className={x.props} aria-label="الخصائص">
        <h2>{current ? `قسم ${KINDS[current.kind].label}` : 'لا يوجد قسم محدد'}</h2>
        {current ? (
          <div className={s.stack}>
            <p className={x.note}>اضغط أي نص في الصفحة لتعديله، ثم اضغط Enter للحفظ.</p>
            {'link' in current.data && (
              <label className={s.field}>
                <span>وجهة الزر</span>
                <input
                  key={`${current.id}-${current.data.link}`}
                  className={s.input}
                  dir="ltr"
                  defaultValue={current.data.link}
                  placeholder="#plans"
                  aria-invalid={!validLink(current.data.link)}
                  onBlur={(e) => e.target.value.trim() !== current.data.link && patch(current.id, { link: e.target.value.trim() })}
                  onKeyDown={(e) => e.key === 'Enter' && e.currentTarget.blur()}
                />
                {!validLink(current.data.link) && <small className={x.error}>اكتب مرساة مثل #plans أو مسارا يبدأ بشرطة مائلة أو رقم جوال من 10 أرقام يبدأ بـ 05.</small>}
              </label>
            )}
            <label className={x.check}>
              <input type="checkbox" checked={current.alt} onChange={() => setSections((list) => list.map((c) => (c.id === current.id ? { ...c, alt: !c.alt } : c)))} />
              خلفية مظللة بلون التمييز
            </label>
            <div className={s.row}>
              <button type="button" className={s.btn} disabled={index === 0} onClick={() => move(current.id, 0)}>إلى الأعلى</button>
              <button type="button" className={s.btnDanger} onClick={() => remove(current.id)}>حذف القسم</button>
            </div>
          </div>
        ) : (
          <p className={x.note}>أضف قسما من المكتبة لتظهر خصائصه.</p>
        )}

        <h2 className={x.themeHead}>ألوان الصفحة</h2>
        <div className={s.stack}>
          <fieldset className={x.swatches}>
            <legend>لون التمييز</legend>
            {ACCENTS.map((a) => (
              <button key={a.hex} type="button" style={{ background: a.hex, color: onColor(a.hex) }} aria-label={a.name} aria-pressed={page.theme.accent === a.hex} onClick={() => setTheme({ accent: a.hex })}>
                {page.theme.accent === a.hex && <Icon name="check" size={16} />}
              </button>
            ))}
            <label className={x.custom}>
              <input type="color" value={page.theme.accent} onChange={(e) => setTheme({ accent: e.target.value })} />
              <span>لون خاص</span>
            </label>
          </fieldset>
          <fieldset className={x.swatches}>
            <legend>خلفية الصفحة</legend>
            {PAPERS.map((a) => (
              <button key={a.hex} type="button" style={{ background: a.hex }} aria-label={a.name} aria-pressed={page.theme.paper === a.hex} onClick={() => setTheme({ paper: a.hex })}>
                {page.theme.paper === a.hex && <Icon name="check" size={16} />}
              </button>
            ))}
          </fieldset>
          <label className={s.field}>
            <span>استدارة الحواف <b className={s.num}>{page.theme.radius}</b></span>
            <input type="range" min={0} max={28} step={4} value={page.theme.radius} className={x.range} onChange={(e) => setTheme({ radius: Number(e.target.value) })} />
          </label>
          <label className={x.check}>
            <input type="checkbox" checked={page.theme.kufi} onChange={() => setTheme({ kufi: !page.theme.kufi })} />
            عناوين بالخط الكوفي
          </label>
        </div>
      </aside>
    </div>
  );
}

/* ───────── قائمة الصفحات ───────── */
function Miniature({ page }: { page: Landing }) {
  return (
    <div className={x.mini} style={themeVars(page.theme)} aria-hidden="true">
      {page.sections.slice(0, 5).map((c) => (
        <span key={c.id} className={`${x.miniSec} ${x[`thumb_${c.kind}`]} ${c.alt ? x.miniAlt : ''}`}><i /><i /><i /></span>
      ))}
    </div>
  );
}

function PagesList({ list, setList, href, go, say }: { list: Landing[]; setList: (fn: (l: Landing[]) => Landing[]) => void; href: (p: PageSlug, id?: string) => string; go: (p: PageSlug, id?: string) => void; say: (t: string) => void }) {
  const [query, setQuery] = useState('');
  const [creating, setCreating] = useState(false);
  const [doomed, setDoomed] = useState<Landing | null>(null);
  const [name, setName] = useState('');
  const [slug, setSlug] = useState('');
  const [tried, setTried] = useState(false);
  const [pending, run] = usePending();
  const found = list.filter((p) => `${p.name} ${p.slug}`.includes(query.trim()));
  const nameError = name.trim().length < 3 ? 'اكتب اسما من 3 أحرف على الأقل.' : '';
  const slugError = !validSlug(slug) ? 'حروف إنجليزية صغيرة وأرقام وشرطات فقط.' : list.some((p) => p.slug === slug) ? 'هذا الرابط مستخدم في صفحة أخرى.' : '';

  const create = (e: FormEvent) => {
    e.preventDefault();
    setTried(true);
    if (nameError || slugError) return;
    run(() => {
      const page: Landing = {
        id: `lp-${uid()}`, name: name.trim(), slug, description: '', theme: { ...BASE_THEME },
        sections: [sec(uid(), 'hero')], updated: todayIso(), publishedAt: '', publishedCopy: '',
      };
      setList((l) => [page, ...l]);
      setCreating(false);
      say('أنشئت الصفحة');
      go('editor', page.id);
    });
  };

  return (
    <main className={x.sheet}>
      <header className={x.sheetHead}>
        <div>
          <h1>صفحاتك</h1>
          <p>رتب الأقسام، واكتب فوقها مباشرة، ثم انشر بعد اجتياز الفحص.</p>
        </div>
        <button type="button" className={s.btnPrimary} onClick={() => { setName(''); setSlug(''); setTried(false); setCreating(true); }}>
          <Icon name="plus" size={16} /> صفحة جديدة
        </button>
      </header>
      <label className={x.search}>
        <Icon name="search" size={16} />
        <input type="search" aria-label="ابحث في الصفحات" placeholder="ابحث بالاسم أو الرابط" value={query} onChange={(e) => setQuery(e.target.value)} />
      </label>
      {!list.length && <p className={s.empty}>لا توجد صفحات بعد. أنشئ أول صفحة من الزر في الأعلى.</p>}
      {!!list.length && !found.length && (
        <div className={s.empty}>
          <p>لا توجد نتائج لعبارة «{query}».</p>
          <button type="button" className={s.btn} onClick={() => setQuery('')}>امسح البحث</button>
        </div>
      )}
      <ul className={x.cards}>
        {found.map((p) => (
          <li key={p.id} className={x.card}>
            <Link to={href('editor', p.id)} go={() => go('editor', p.id)} className={x.cardLink}>
              <Miniature page={p} />
              <strong>{p.name}</strong>
            </Link>
            <span className={x.path} dir="ltr">/{p.slug}</span>
            <div className={s.spread}>
              <span className={`${x.status} ${statusClass(p)}`}>{statusOf(p)}</span>
              <small>عدلت {gDate(p.updated)}</small>
            </div>
            <div className={x.cardActions}>
              <Link to={href('preview', p.id)} go={() => go('preview', p.id)} className={s.btn}>معاينة</Link>
              <button type="button" className={s.btnDanger} onClick={() => setDoomed(p)}>حذف</button>
            </div>
          </li>
        ))}
      </ul>
      {creating && (
        <Dialog title="صفحة جديدة" onClose={() => setCreating(false)}>
          <form className={s.stack} onSubmit={create} noValidate>
            <label className={s.field}>
              <span>اسم الصفحة</span>
              <input className={s.input} value={name} onChange={(e) => setName(e.target.value)} aria-invalid={tried && !!nameError} />
              {tried && nameError && <small className={x.error}>{nameError}</small>}
            </label>
            <label className={s.field}>
              <span>رابط الصفحة</span>
              <input className={s.input} dir="ltr" value={slug} placeholder="summer-offer" onChange={(e) => setSlug(e.target.value.toLowerCase().replace(/\s+/g, '-'))} aria-invalid={tried && !!slugError} />
              {tried && slugError && <small className={x.error}>{slugError}</small>}
            </label>
            <div className={s.row}>
              <button type="submit" className={s.btnPrimary} disabled={pending}>{pending ? 'ننشئ الصفحة…' : 'أنشئ الصفحة'}</button>
              <button type="button" className={s.btn} onClick={() => setCreating(false)}>إلغاء</button>
            </div>
          </form>
        </Dialog>
      )}
      {doomed && (
        <Dialog title="حذف الصفحة" onClose={() => setDoomed(null)}>
          <p>ستحذف «{doomed.name}» بكل أقسامها ولا يمكن استرجاعها.</p>
          <div className={s.row}>
            <button type="button" className={s.btn} onClick={() => setDoomed(null)}>أبقها</button>
            <button type="button" className={s.btnDanger} onClick={() => { setList((l) => l.filter((p) => p.id !== doomed.id)); setDoomed(null); say('حذفت الصفحة'); }}>احذف الصفحة</button>
          </div>
        </Dialog>
      )}
    </main>
  );
}

/* ───────── المعاينة ───────── */
function Preview({ page, href, go, say }: { page: Landing; href: (p: PageSlug, id?: string) => string; go: (p: PageSlug, id?: string) => void; say: (t: string, tone?: 'ok' | 'err') => void }) {
  const [device, setDevice] = useState<Device>('desktop');
  const tryLink = (link: string) => (validLink(link) ? say(`في الصفحة المنشورة ينتقل الزر إلى ${link}`) : say('هذا الزر بلا وجهة بعد', 'err'));
  return (
    <main className={x.previewWrap}>
      <div className={x.toolbar}>
        <div className={x.docTitle}>
          <h1>معاينة {page.name}</h1>
        </div>
        <DeviceSwitch device={device} set={setDevice} />
        <div className={x.toolbarEnd}>
          <Link to={href('editor', page.id)} go={() => go('editor', page.id)} className={s.btn}>
            <Icon name="arrowR" size={16} /> عد للمحرر
          </Link>
          <Link to={href('publish', page.id)} go={() => go('publish', page.id)} className={s.btnPrimary}>النشر</Link>
        </div>
      </div>
      <div className={x.stage}>
        <div className={`${x.frame} ${device === 'mobile' ? x.frameMobile : ''}`} style={themeVars(page.theme)}>
          <div className={x.address} dir="ltr"><Icon name="lock" size={12} /> safha.example/{page.slug}</div>
          {page.sections.map((c) => <SectionView key={c.id} section={c} onTry={tryLink} />)}
          {!page.sections.length && <p className={x.blank}>لا توجد أقسام لعرضها.</p>}
        </div>
      </div>
    </main>
  );
}

/* ───────── النشر ───────── */
const STEPS = ['تجهيز النصوص والألوان', 'ضبط نسخة الجوال', 'حجز الرابط', 'تحديث الصفحة'];

function Publish({ page, all, update, href, go, say }: { page: Landing; all: Landing[]; update: (fn: (p: Landing) => Landing) => void; href: (p: PageSlug, id?: string) => string; go: (p: PageSlug, id?: string) => void; say: (t: string) => void }) {
  const [step, setStep] = useState(-1);
  const [pending, run] = usePending();
  const [asking, setAsking] = useState(false);
  const checks = checksFor(page, all);
  const blockers = checks.filter((c) => c.required && !c.ok).length;
  const passed = checks.filter((c) => c.ok).length;
  const upToDate = !!page.publishedAt && page.publishedCopy === snapshot(page);

  /* كل خطوة تبدأ بعد أن ينتهي مؤقت التي قبلها */
  const advance = (i: number) => {
    setStep(i);
    if (i < STEPS.length) {
      run(() => advance(i + 1), 550);
      return;
    }
    update((p) => ({ ...p, publishedAt: todayIso(), publishedCopy: snapshot(p) }));
    say('نشرت الصفحة');
  };
  const publishing = step >= 0 && step < STEPS.length;

  return (
    <main className={x.sheet}>
      <header className={x.sheetHead}>
        <div>
          <h1>نشر {page.name}</h1>
          <p>اجتازت الصفحة <span className={s.num}>{passed}</span> من <span className={s.num}>{checks.length}</span> فحوص.</p>
        </div>
        <Link to={href('editor', page.id)} go={() => go('editor', page.id)} className={s.btn}>
          <Icon name="arrowR" size={16} /> عد للمحرر
        </Link>
      </header>
      <div className={x.publishGrid}>
        <ul className={x.checks}>
          {checks.map((c) => (
            <li key={c.id} className={c.ok ? x.checkOk : c.required ? x.checkBad : x.checkWarn}>
              <span aria-hidden="true"><Icon name={c.ok ? 'check' : c.required ? 'x' : 'alert'} size={16} /></span>
              <div>
                <strong>{c.label}</strong>
                <small>{c.ok ? 'مكتمل' : `${c.required ? 'مطلوب' : 'مقترح'}: ${c.fix}`}</small>
              </div>
              {!c.ok && c.id !== 'desc' && c.id !== 'slug' && (
                <Link to={href('editor', page.id)} go={() => go('editor', page.id)} className={x.fixLink}>أصلح</Link>
              )}
            </li>
          ))}
        </ul>
        <div className={x.release}>
          <label className={s.field}>
            <span>رابط الصفحة</span>
            <input className={s.input} dir="ltr" value={page.slug} disabled={publishing} onChange={(e) => update((p) => ({ ...p, slug: e.target.value.toLowerCase().replace(/\s+/g, '-') }))} />
          </label>
          <label className={s.field}>
            <span>وصف محركات البحث <b className={s.num}>{page.description.length}/160</b></span>
            <textarea className={`${s.input} ${x.area}`} maxLength={160} value={page.description} disabled={publishing} onChange={(e) => update((p) => ({ ...p, description: e.target.value }))} />
          </label>
          {step >= 0 && (
            <ol className={x.steps} aria-live="polite">
              {STEPS.map((label, i) => (
                <li key={label} className={i < step ? x.stepDone : i === step ? x.stepNow : ''}>
                  {label}
                  <span>{i < step ? 'تم' : i === step ? 'جار' : 'بالانتظار'}</span>
                </li>
              ))}
            </ol>
          )}
          <button type="button" className={`${s.btnPrimary} ${x.publishBtn}`} disabled={!!blockers || publishing || pending || upToDate} onClick={() => advance(0)}>
            {publishing ? 'ننشر الصفحة…' : upToDate ? 'النسخة المنشورة محدثة' : page.publishedAt ? 'انشر التعديلات' : 'انشر الصفحة'}
          </button>
          {!!blockers && (
            <p className={x.error}>
              {blockers === 1 ? 'بقي فحص مطلوب واحد' : blockers === 2 ? 'بقي فحصان مطلوبان' : <>بقيت <span className={s.num}>{blockers}</span> فحوص مطلوبة</>} قبل النشر.
            </p>
          )}
          {page.publishedAt && !publishing && (
            <div className={x.liveBox}>
              <strong>آخر نشر {gDate(page.publishedAt)}</strong>
              <span dir="ltr">safha.example/{page.slug}</span>
              <small>هذا نشر تجريبي داخل متصفحك، والرابط لا يفتح على الشبكة.</small>
              <button type="button" className={s.btnDanger} onClick={() => setAsking(true)}>إيقاف النشر</button>
            </div>
          )}
        </div>
      </div>
      {asking && (
        <Dialog title="إيقاف النشر" onClose={() => setAsking(false)}>
          <p>ستعود الصفحة مسودة ولن يراها الزوار.</p>
          <div className={s.row}>
            <button type="button" className={s.btn} onClick={() => setAsking(false)}>أبقها منشورة</button>
            <button type="button" className={s.btnDanger} onClick={() => { update((p) => ({ ...p, publishedAt: '', publishedCopy: '' })); setStep(-1); setAsking(false); say('أوقف النشر'); }}>أوقف النشر</button>
          </div>
        </Dialog>
      )}
    </main>
  );
}

export default function Safha() {
  const { page, param, go, href } = useRoute('safha', PAGES, PAGES[0]);
  const [list, setList] = usePersisted<Landing[]>('safha:pages', seed);
  const [toast, say] = useToast();
  const current = param ? list.find((p) => p.id === param) : list[0];
  const titles: Record<PageSlug, string> = { pages: 'صفحاتك', editor: 'المحرر', preview: 'المعاينة', publish: 'النشر' };
  useTitle(`${titles[page]} — صفحة`);

  const update = (fn: (p: Landing) => Landing) =>
    setList((l) => l.map((p) => (p.id === current?.id ? { ...fn(p), updated: todayIso() } : p)));
  const nav: { id: PageSlug; icon: IconName }[] = [
    { id: 'pages', icon: 'doc' },
    { id: 'editor', icon: 'edit' },
    { id: 'preview', icon: 'eye' },
    { id: 'publish', icon: 'globe' },
  ];
  const linkParam = (id: PageSlug) => (id === 'pages' ? undefined : current?.id);

  return (
    <div className={x.theme}>
      <header className={x.top}>
        <Link to={href('pages')} go={() => go('pages')} className={x.brand}>
          <span aria-hidden="true" />
          صفحة
        </Link>
        <nav aria-label="أقسام التطبيق" className={x.nav}>
          {nav.map((n) => (
            <Link key={n.id} to={href(n.id, linkParam(n.id))} go={() => go(n.id, linkParam(n.id))} current={page === n.id} className={x.navLink}>
              <Icon name={n.icon} size={18} />
              {titles[n.id]}
            </Link>
          ))}
        </nav>
      </header>
      {page === 'pages' ? (
        <PagesList list={list} setList={setList} href={href} go={go} say={say} />
      ) : !current ? (
        <main className={x.sheet}>
          <div className={s.empty}>
            <h1>هذه الصفحة غير موجودة</h1>
            <p>ربما حذفت، أو أن الرابط ناقص.</p>
            <Link to={href('pages')} go={() => go('pages')} className={s.btnPrimary}>عد إلى صفحاتك</Link>
          </div>
        </main>
      ) : page === 'editor' ? (
        <Editor key={current.id} page={current} update={update} href={href} go={go} say={say} />
      ) : page === 'preview' ? (
        <Preview key={current.id} page={current} href={href} go={go} say={say} />
      ) : (
        <Publish key={current.id} page={current} all={list} update={update} href={href} go={go} say={say} />
      )}
      <Toast toast={toast} />
    </div>
  );
}
