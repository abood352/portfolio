import '@fontsource/readex-pro/400.css';
import '@fontsource/readex-pro/500.css';
import '@fontsource/readex-pro/600.css';
import '@fontsource/noto-naskh-arabic/700.css';
import '@fontsource/reem-kufi/700.css';
import { useEffect, useRef, useState, type CSSProperties, type FormEvent, type PointerEvent as ReactPointerEvent, type ReactNode } from 'react';
import { arCount, gDate, usePending } from '../gulf';
import { Icon } from '../icons';
import { todayIso, addDays, uid, usePersisted, useRoute, useStartBlank, useTitle, useToast } from '../kit';
import { Dialog, Link, Toast } from '../ui';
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

const KINDS: Record<Kind, { label: string }> = {
  hero: { label: 'الواجهة' },
  features: { label: 'المزايا' },
  pricing: { label: 'الأسعار' },
  testimonial: { label: 'رأي عميل' },
  cta: { label: 'شريط الطلب' },
};
const KIND_LIST = Object.keys(KINDS) as Kind[];

const DEFAULTS: Record<Kind, Data> = {
  hero: { title: 'اكتب هنا ما تبيعه ولمن', sub: 'اكتب مكان التوصيل ووقته.', button: 'اطلب واتساب', link: '' },
  features: {
    title: 'قبل ما تطلب',
    f1t: 'التوصيل', f1d: 'اكتب أيام التوصيل والأحياء.',
    f2t: 'الدفع', f2d: 'اكتب طرق الدفع.',
    f3t: 'الإلغاء', f3d: 'اكتب آخر موعد للإلغاء.',
  },
  pricing: {
    title: 'الأسعار',
    unit: 'ريال شامل الضريبة',
    p1n: 'صغير', p1p: '0', p1d: 'اكتب الوزن أو العدد', b1: 'اطلب الصغير', l1: '',
    p2n: 'وسط', p2p: '0', p2d: 'اكتب الوزن أو العدد', b2: 'اطلب الوسط', l2: '',
    p3n: 'كبير', p3p: '0', p3d: 'اكتب الوزن أو العدد', b3: 'اطلب الكبير', l3: '',
  },
  testimonial: { quote: 'اكتب رأي عميل كما قاله.', name: 'اكتب اسم العميل', role: 'اكتب حيه' },
  cta: { title: 'للطلب راسلنا واتساب', sub: 'نرد من 9 ص إلى 9 م.', button: 'راسلنا واتساب', link: '' },
};

const FIELD_NAMES: Record<string, string> = {
  title: 'العنوان', sub: 'النص الفرعي', button: 'نص الزر', quote: 'الاقتباس', name: 'اسم العميل', role: 'صفة العميل', unit: 'سطر السعر',
  f1t: 'عنوان الميزة الأولى', f1d: 'وصف الميزة الأولى', f2t: 'عنوان الميزة الثانية', f2d: 'وصف الميزة الثانية', f3t: 'عنوان الميزة الثالثة', f3d: 'وصف الميزة الثالثة',
  p1n: 'اسم الباقة الأولى', p1p: 'سعر الباقة الأولى', p1d: 'وصف الباقة الأولى', p2n: 'اسم الباقة الثانية', p2p: 'سعر الباقة الثانية', p2d: 'وصف الباقة الثانية',
  p3n: 'اسم الباقة الثالثة', p3p: 'سعر الباقة الثالثة', p3d: 'وصف الباقة الثالثة', b1: 'زر الباقة الأولى', b2: 'زر الباقة الثانية', b3: 'زر الباقة الثالثة',
};

const LINK_NAMES: Record<string, string> = { link: 'وجهة الزر', l1: 'وجهة زر الباقة الأولى', l2: 'وجهة زر الباقة الثانية', l3: 'وجهة زر الباقة الثالثة' };
const linkKeys = (c: Section) => Object.keys(c.data).filter((k) => k in LINK_NAMES);

const ANCHORS: Record<Kind, string> = { hero: 'top', features: 'details', pricing: 'plans', testimonial: 'reviews', cta: 'order' };
/* One unique anchor per section, in page order. */
function anchorsOf(list: Section[]) {
  const used: string[] = [];
  for (const c of list) {
    const base = c.data.anchor || ANCHORS[c.kind];
    let next = base;
    for (let n = 2; used.includes(next); n++) next = `${base}-${n}`;
    used.push(next);
  }
  return used;
}

const ACCENTS = [
  { hex: '#8f3b1f', name: 'طوبي' },
  { hex: '#ea580c', name: 'برتقالي' },
  { hex: '#0f766e', name: 'أخضر مزرق' },
  { hex: '#1f5a55', name: 'أخضر داكن' },
  { hex: '#a16207', name: 'خردلي' },
  { hex: '#18181b', name: 'أسود' },
];
const PAPERS = [
  { hex: '#ffffff', name: 'أبيض' },
  { hex: '#fdf2f4', name: 'وردي فاتح' },
  { hex: '#f4f4f5', name: 'رمادي' },
  { hex: '#f1f6f3', name: 'نعناعي' },
];
const SAMPLE_IDS = ['lp-qahwa', 'lp-noor', 'lp-cake', 'lp-wash', 'lp-abaya', 'lp-tents'];
const BASE_THEME: Theme = { accent: '#8f3b1f', ink: '#18181b', paper: '#ffffff', radius: 2, kufi: false };

const sec = (id: string, kind: Kind, data: Data = {}, alt = false): Section => ({ id, kind, alt, data: { ...DEFAULTS[kind], ...data } });

/* ما يراه الزائر بعد النشر: كل ما يغيّر الصفحة */
const snapshot = (p: Landing) => JSON.stringify([p.name, p.slug, p.description, p.theme, p.sections]);

function seed(): Landing[] {
  const t = todayIso();
  const phone = '0538204719';
  const wa = `wa:${phone}`;
  const roast: Landing = {
    id: 'lp-qahwa',
    name: 'محمصة الديرة، اشتراك البن (حي الملقا)',
    slug: 'deera-roast',
    description: 'بن محمص يوم الأحد، يوصلك داخل الرياض كل أسبوعين.',
    theme: { ...BASE_THEME },
    updated: addDays(t, -1),
    publishedAt: '',
    publishedCopy: '',
    sections: [
      sec('s1', 'hero', { title: 'نحمص الأحد ونوصل داخل الرياض الثلاثاء والأربعاء', sub: 'إثيوبي قوجي هذه الدفعة، حبوب أو مطحون.', button: 'شوف الأسعار', link: '#plans' }),
      sec('s2', 'features', { title: 'ما يصلك في الصندوق', f1t: 'تاريخ التحميص على الكيس', f1d: 'تعرف متى تحمص البن قبل ما تفتحه.', f2t: 'إثيوبي قوجي هذه الدفعة', f2d: 'نكهة مشمش وشاي أسود، تحميص فاتح.', f3t: 'أوقف قبل السبت 9 م', f3d: 'رسالة واتساب توقف شحنة الأسبوع.' }, true),
      sec('s3', 'pricing', { title: 'اشتراك كل أسبوعين', unit: 'ريال شامل الضريبة، التوصيل 18', p1n: 'كيس', p1p: '64', p1d: '250 غرام', b1: 'اطلب الكيس', l1: wa, p2n: 'بيت', p2p: '118', p2d: '500 غرام', b2: 'اطلب للبيت', l2: wa, p3n: 'مكتب', p3p: '327', p3d: 'كيلو ونصف', b3: 'اطلب للمكتب', l3: wa }),
      sec('s4', 'testimonial', { quote: 'طلبت مطحون للـV60، وصل الأربعاء وتاريخ التحميص قبلها بثلاثة أيام.', name: 'أبو راكان', role: 'مشترك من حي النرجس' }, true),
      sec('s5', 'cta', { title: 'للطلب راسلنا واتساب', sub: 'اطلب قبل السبت 9 م وتلحق تحميصة الأحد.', button: 'راسلنا واتساب', link: wa }),
    ],
  };
  const course: Landing = {
    id: 'lp-noor',
    name: 'دورة التصوير المنزلي',
    slug: 'home-photo',
    description: 'أربعة لقاءات مسائية في جدة لتصوير المنتجات بالجوال.',
    theme: { ...BASE_THEME, accent: '#1f5a55', paper: '#f4f4f5', radius: 4, kufi: false },
    updated: addDays(t, -6),
    publishedAt: addDays(t, -6),
    publishedCopy: '',
    sections: [
      sec('s1', 'hero', { title: 'صوّر منتجاتك من طاولة البيت', sub: 'أربعة لقاءات مسائية في حي الروضة بجدة.', button: 'احجز مقعد', link: '#seat' }),
      sec('s2', 'cta', { title: 'باقي 3 مقاعد من 12، الرسوم 385 ريال', sub: 'أرسل اسمك ونثبت المقعد.', button: 'احجز واتساب', link: wa, anchor: 'seat' }),
    ],
  };
  course.publishedCopy = snapshot(course);
  const cakes: Landing = {
    id: 'lp-cake',
    name: 'حلا أم سلطان، كيك المناسبات والضيافة (حي العقيق، الطلب قبل يومين)',
    slug: 'umsultan-cake',
    description: 'كيك مناسبات من حي العقيق، الطلب قبل يومين.',
    theme: { ...BASE_THEME, accent: '#a16207' },
    updated: addDays(t, -23),
    publishedAt: '',
    publishedCopy: '',
    sections: [sec('s1', 'hero', { title: 'كيك المناسبات يطلب قبل يومين', sub: 'الاستلام من حي العقيق.', button: 'اطلب واتساب', link: wa })],
  };
  const wash: Landing = {
    id: 'lp-wash',
    name: 'غسيل سجاد الياسمين',
    slug: 'yasmin-carpet',
    description: '',
    theme: { ...BASE_THEME, accent: '#0f766e' },
    updated: addDays(t, -2),
    publishedAt: addDays(t, -41),
    publishedCopy: '',
    sections: [
      sec('s1', 'hero', { title: 'نستلم السجاد من بيتك ونرجعه خلال 3 أيام', sub: 'أحياء الياسمين والصحافة والنرجس.', button: 'احجز استلام', link: phone }),
    ],
  };
  wash.publishedCopy = snapshot(wash);
  wash.sections.push(sec('s2', 'cta', { sub: 'سعر المتر 14 ريال.', link: wa }));
  const abaya: Landing = {
    id: 'lp-abaya',
    name: 'مشغل نوف للعبايات',
    slug: 'nouf-abaya',
    description: 'تفصيل وتقصير عبايات في حي الورود، التسليم خلال أسبوع.',
    theme: { ...BASE_THEME, accent: '#18181b', paper: '#f4f4f5' },
    updated: addDays(t, -143),
    publishedAt: addDays(t, -143),
    publishedCopy: '',
    sections: [
      sec('s1', 'hero', { title: 'نفصل العباية على مقاسك خلال أسبوع', sub: 'المشغل في حي الورود، السبت إلى الخميس.', button: 'احجز موعد قياس', link: wa }),
      sec('s2', 'pricing', { title: 'أسعار التفصيل', p1n: 'تقصير', p1p: '35', p1d: 'يوم واحد', b1: 'اسأل عن التقصير', l1: wa, p2n: 'سادة', p2p: '265', p2d: 'كريب، بدون تطريز', b2: 'اطلب السادة', l2: wa, p3n: 'مطرزة', p3p: '440', p3d: 'تطريز على الأكمام', b3: 'اطلب المطرزة', l3: wa }),
      sec('s3', 'cta', { title: 'القياس بموعد', sub: 'نرد من 4 م إلى 10 م.', button: 'راسلنا واتساب', link: wa }),
    ],
  };
  abaya.publishedCopy = snapshot(abaya);
  const tents: Landing = {
    id: 'lp-tents',
    name: 'تأجير خيام البر',
    slug: 'barr-tents',
    description: 'خيام وجلسات للإيجار اليومي شمال الرياض.',
    theme: { ...BASE_THEME, accent: '#a16207' },
    updated: addDays(t, -58),
    publishedAt: '',
    publishedCopy: '',
    sections: [
      sec('s1', 'hero', { title: 'خيمة وجلسة تنصب قبل وصولك', sub: 'شمال الرياض، الحجز قبل يوم.', button: 'احجز', link: phone }),
      sec('s2', 'features'),
    ],
  };
  return [roast, course, cakes, wash, abaya, tents];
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
    '--p-head': t.kufi ? "'Reem Kufi', 'Noto Naskh Arabic', serif" : "'Noto Naskh Arabic', serif",
  }) as CSSProperties;

/* ───────── فحوص النشر ───────── */
interface Check {
  id: string;
  label: string;
  fix: string;
  ok: boolean;
  required: boolean;
  section?: string;
}
const validLink = (v: string, anchors: string[]) =>
  v.startsWith('#') ? anchors.includes(v.slice(1)) : /^(wa:)?05\d{8}$/.test(v) || /^https:\/\/[^\s/]+\.\S+$/.test(v);
const validSlug = (v: string) => /^[a-z0-9]+(-[a-z0-9]+)*$/.test(v);

/* Turns a stored destination into a real href. */
function hrefOf(link: string, pageName: string) {
  if (link.startsWith('wa:')) return `https://wa.me/966${link.slice(4)}?text=${encodeURIComponent(`السلام عليكم، أبي أطلب من ${pageName}`)}`;
  if (/^05\d{8}$/.test(link)) return `tel:+966${link.slice(1)}`;
  return link;
}

const unwritten = (k: string, v: string) => !(k in LINK_NAMES) && k !== 'anchor' && (!v.trim() || v.startsWith('اكتب ') || (/^p\dp$/.test(k) && v.trim() === '0'));

function checksFor(p: Landing, all: Landing[]): Check[] {
  const anchors = anchorsOf(p.sections);
  const any = p.sections.length > 0;
  const empty = p.sections.filter((c) => Object.entries(c.data).some(([k, v]) => unwritten(k, v)));
  const unlinked = p.sections.filter((c) => linkKeys(c).some((k) => !validLink(c.data[k], anchors)));
  const names = (list: Section[]) => list.map((c) => KINDS[c.kind].label).join('، ');
  const t = p.theme;
  return [
    { id: 'hero', label: 'الصفحة تبدأ بقسم الواجهة', fix: 'أضف قسم الواجهة أو انقله إلى الأعلى.', ok: p.sections[0]?.kind === 'hero', required: true },
    { id: 'text', label: 'النصوص والأسعار مكتوبة', fix: any ? `اكتب النصوص والأسعار في: ${names(empty)}.` : 'أضف قسما واحدا على الأقل.', ok: any && !empty.length, required: true, section: empty[0]?.id },
    { id: 'links', label: 'كل زر له وجهة', fix: any ? `حدد وجهة الزر في: ${names(unlinked)}.` : 'أضف قسما فيه زر.', ok: any && !unlinked.length, required: true, section: unlinked[0]?.id },
    { id: 'slug', label: 'رابط الصفحة صالح وغير مستخدم', fix: 'استخدم حروفا إنجليزية صغيرة وأرقاما وشرطات.', ok: validSlug(p.slug) && !all.some((o) => o.id !== p.id && o.slug === p.slug), required: true },
    { id: 'contrast', label: 'الألوان مقروءة على الخلفية', fix: 'اختر لون تمييز أغمق.', ok: ratio(t.accent, onColor(t.accent)) >= 4.5 && ratio(t.ink, t.paper) >= 4.5 && ratio(t.accent, t.paper) >= 3, required: true },
    { id: 'desc', label: 'وصف مختصر لمحركات البحث', fix: 'اكتب وصفا من 20 حرفا على الأقل.', ok: p.description.trim().length >= 20, required: false },
    { id: 'close', label: 'شريط الطلب في آخر الصفحة', fix: 'أضف قسم شريط الطلب في النهاية.', ok: p.sections[p.sections.length - 1]?.kind === 'cta', required: false },
  ];
}

/* ───────── تنزيل الصفحة ملفا واحدا ───────── */
const esc = (v: string) => v.replace(/[&<>"]/g, (ch) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[ch] ?? ch);

function buildHtml(p: Landing) {
  const anchors = anchorsOf(p.sections);
  const t = p.theme;
  const btn = (label: string, link: string) => (validLink(link, anchors) ? `<a class="btn" href="${esc(hrefOf(link, p.name))}">${esc(label)}</a>` : '');
  const body = p.sections.map((c, i) => {
    const d = c.data;
    const v = (k: string) => esc(d[k] ?? '');
    let inner = '';
    if (c.kind === 'hero') inner = `<h1>${v('title')}</h1><p>${v('sub')}</p>${btn(d.button, d.link)}`;
    else if (c.kind === 'features') inner = `<h2>${v('title')}</h2><div class="cols">${[1, 2, 3].map((n) => `<div><h3>${v(`f${n}t`)}</h3><p>${v(`f${n}d`)}</p></div>`).join('')}</div>`;
    else if (c.kind === 'pricing') inner = `<h2>${v('title')}</h2><div class="cols">${[1, 2, 3].map((n) => `<div class="plan"><h3>${v(`p${n}n`)}</h3><p><strong>${v(`p${n}p`)}</strong> ${v('unit')}</p><p>${v(`p${n}d`)}</p>${btn(d[`b${n}`], d[`l${n}`])}</div>`).join('')}</div>`;
    else if (c.kind === 'testimonial') inner = `<blockquote>${v('quote')}</blockquote><p><strong>${v('name')}</strong>، ${v('role')}</p>`;
    else inner = `<h2>${v('title')}</h2><p>${v('sub')}</p>${btn(d.button, d.link)}`;
    return `<section id="${esc(anchors[i])}"${c.alt ? ' class="alt"' : ''}><div>${inner}</div></section>`;
  });
  const css = `*{box-sizing:border-box}html{scroll-behavior:smooth}body{margin:0;background:${t.paper};color:${t.ink};font-family:'Segoe UI',Tahoma,sans-serif;line-height:1.7;overflow-wrap:anywhere}section{padding:48px 20px}section>div{max-width:900px;margin-inline:auto}.alt{background:color-mix(in srgb,${t.accent} 9%,${t.paper})}h1{font-size:clamp(1.8rem,6vw,3rem);line-height:1.4}.cols{display:grid;grid-template-columns:repeat(auto-fit,minmax(220px,1fr));gap:20px}.plan{padding:20px;border:1px solid ${t.accent};border-radius:${t.radius}px}.plan strong{font-size:2rem}.btn{display:inline-block;min-height:44px;padding:9px 24px;border-radius:${t.radius}px;background:${t.accent};color:${onColor(t.accent)};font-weight:700;text-decoration:none}a:focus-visible{outline:3px solid ${t.ink};outline-offset:2px}@media (prefers-reduced-motion:reduce){html{scroll-behavior:auto}}`;
  return `<!doctype html>
<html lang="ar" dir="rtl">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${esc(p.name)}</title>
<meta name="description" content="${esc(p.description)}">
<style>${css}</style>
</head>
<body>
${body.join('\n')}
</body>
</html>
`;
}

function DownloadButton({ page }: { page: Landing }) {
  const download = () => {
    const url = URL.createObjectURL(new Blob([buildHtml(page)], { type: 'text/html;charset=utf-8' }));
    const a = document.createElement('a');
    a.href = url;
    a.download = `${validSlug(page.slug) ? page.slug : 'page'}.html`;
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  };
  return (
    <button type="button" className={`${x.btn} ${x.download}`} onClick={download} disabled={!page.sections.length}>
      نزّل HTML
    </button>
  );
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
function PageButton({ data, edit, onTry, k = 'button', to = 'link' }: { data: Data; edit?: Edit; onTry?: (link: string) => void; k?: string; to?: string }) {
  if (edit) return <T k={k} data={data} edit={edit} className={x.pBtn} />;
  return (
    <button type="button" className={x.pBtn} onClick={() => onTry?.(data[to])}>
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
                  <T as="strong" k={`p${n}p`} {...common} className={x.num} />
                  <T k="unit" {...common} />
                </div>
                <T as="p" k={`p${n}d`} {...common} />
                <PageButton {...common} k={`b${n}`} to={`l${n}`} onTry={onTry} />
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

const sectionCount = (n: number) => (n ? arCount(n, 'قسم واحد', 'قسمان', 'أقسام', 'قسما') : 'بلا أقسام');
/* Arabic keyboards type Arabic-Indic digits; phones and prices are stored in Latin ones. */
const latinDigits = (v: string) => v.replace(/[٠-٩]/g, (d) => String(d.charCodeAt(0) - 0x660));

type Device = 'desktop' | 'mobile';
function DeviceSwitch({ device, set }: { device: Device; set: (d: Device) => void }) {
  return (
    <div className={x.seg} role="group" aria-label="مقاس المعاينة">
      <button type="button" aria-pressed={device === 'desktop'} onClick={() => set('desktop')}>سطح المكتب</button>
      <button type="button" aria-pressed={device === 'mobile'} onClick={() => set('mobile')}>الجوال</button>
    </div>
  );
}

/* ───────── وجهة الزر ───────── */
type Dest = 'wa' | 'call' | 'url' | 'anchor';
const destOf = (v: string): Dest => (v.startsWith('#') ? 'anchor' : v.startsWith('http') ? 'url' : v.startsWith('0') ? 'call' : 'wa');

function LinkField({ label, value, anchors, sections, onChange }: { label: string; value: string; anchors: string[]; sections: Section[]; onChange: (v: string) => void }) {
  const [dest, setDest] = useState<Dest>(destOf(value));
  const raw = value.replace(/^wa:/, '');
  const isPhone = /^(wa:)?0/.test(value);
  const text = destOf(value) === dest || (dest !== 'url' && isPhone) ? raw : '';
  const bad = !validLink(value, anchors);
  return (
    <div className={x.linkField}>
      <label className={x.field}>
        <span>{label}</span>
        <select
          className={x.input}
          value={dest}
          onChange={(e) => {
            const next = e.target.value as Dest;
            setDest(next);
            if (next === 'anchor') onChange(`#${anchors[0]}`);
            else if (isPhone && next !== 'url') onChange(next === 'wa' ? `wa:${raw}` : raw);
          }}
        >
          <option value="wa">واتساب</option>
          <option value="call">اتصال</option>
          <option value="url">رابط https</option>
          <option value="anchor">قسم في الصفحة</option>
        </select>
      </label>
      {dest === 'anchor' ? (
        <select className={x.input} aria-label={`${label}: القسم`} value={value} onChange={(e) => onChange(e.target.value)}>
          {!anchors.includes(value.slice(1)) && <option value={value}>اختر القسم</option>}
          {sections.map((c, i) => (
            <option key={c.id} value={`#${anchors[i]}`}>{`${i + 1}. ${KINDS[c.kind].label}`}</option>
          ))}
        </select>
      ) : (
        <input
          key={`${dest}-${value}`}
          className={x.input}
          dir="ltr"
          inputMode={dest === 'url' ? 'url' : 'tel'}
          aria-label={`${label}: ${dest === 'url' ? 'الرابط' : 'الجوال'}`}
          defaultValue={text}
          placeholder={dest === 'url' ? 'https://' : '05XXXXXXXX'}
          aria-invalid={bad}
          onBlur={(e) => {
            const next = latinDigits(e.target.value.trim());
            if (next !== text) onChange(dest === 'wa' && next ? `wa:${next}` : next);
          }}
          onKeyDown={(e) => e.key === 'Enter' && e.currentTarget.blur()}
        />
      )}
      {bad && <small className={x.error}>{dest === 'url' ? 'الرابط يبدأ بـ https://' : dest === 'anchor' ? 'اختر قسما موجودا.' : 'الجوال 10 أرقام يبدأ بـ05.'}</small>}
    </div>
  );
}

/* ───────── البروفة ───────── */
/* Printer's proof around the page: crop marks at the trim corners and a slug line with the real width. */
function Proof({ page, device, children }: { page: Landing; device: Device; children: ReactNode }) {
  const frame = useRef<HTMLDivElement>(null);
  const [width, setWidth] = useState(0);
  useEffect(() => {
    const el = frame.current;
    if (!el) return;
    const watch = new ResizeObserver(() => setWidth(el.offsetWidth));
    watch.observe(el);
    return () => watch.disconnect();
  }, []);
  return (
    <div className={`${x.proof} ${device === 'mobile' ? x.proofMobile : ''}`}>
      <div className={x.trim}>
        {[x.cropA, x.cropB, x.cropC, x.cropD].map((corner) => (
          <span key={corner} className={`${x.crop} ${corner}`} aria-hidden="true" />
        ))}
        <div ref={frame} className={x.frame} style={themeVars(page.theme)}>
          {children}
        </div>
      </div>
      <p className={x.slugLine}>
        <span>{page.name}</span>
        {width > 0 && <span className={x.num}>{width} px</span>}
        <span>{sectionCount(page.sections.length)}</span>
        <span>آخر تعديل {gDate(page.updated)}</span>
        <span>{page.publishedAt ? `نشرت ${gDate(page.publishedAt)}` : 'بروفة'}</span>
      </p>
    </div>
  );
}

/* ───────── المحرر ───────── */
type Panel = 'canvas' | 'library' | 'props';

function Editor({ page, focus, update, href, go, say }: { focus: string; page: Landing; update: (fn: (p: Landing) => Landing) => void; href: (p: PageSlug, id?: string) => string; go: (p: PageSlug, id?: string) => void; say: (t: string, tone?: 'ok' | 'err') => void }) {
  const [selected, setSelected] = useState(page.sections.some((c) => c.id === focus) ? focus : (page.sections[0]?.id ?? ''));
  const [device, setDevice] = useState<Device>('desktop');
  const [panel, setPanel] = useState<Panel>('canvas');
  const [history, setHistory] = useState<Landing[]>([]);
  const [dragging, setDragging] = useState('');
  const current = page.sections.find((c) => c.id === selected);
  const index = page.sections.findIndex((c) => c.id === selected);
  const anchors = anchorsOf(page.sections);
  useEffect(() => {
    if (focus) document.querySelector(`[data-sec="${focus}"]`)?.scrollIntoView({ block: 'center' });
  }, [focus]);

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
          <button type="button" className={x.btn} onClick={undo} disabled={!history.length}>
            <Icon name="refresh" size={16} /> تراجع
          </button>
          <Link to={href('preview', page.id)} go={() => go('preview', page.id)} className={x.btn}>
            <Icon name="eye" size={16} /> معاينة
          </Link>
          <Link to={href('publish', page.id)} go={() => go('publish', page.id)} className={x.primary}>
            النشر
          </Link>
        </div>
      </div>

      <div className={`${x.seg} ${x.panelSwitch}`} role="group" aria-label="لوحات المحرر">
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
            <strong>{KINDS[k].label}</strong>
            <Icon name="plus" size={16} />
          </button>
        ))}
      </aside>

      <section className={x.stage} aria-label="لوحة التصميم">
        <Proof page={page} device={device}>
          {!page.sections.length && (
            <div className={x.blank}>
              <Icon name="layers" size={28} />
              <strong>الصفحة فارغة</strong>
              <p>أول قسم: الواجهة.</p>
              <button type="button" className={x.primary} onClick={() => add('hero')}>أضف قسم الواجهة</button>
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
                  <svg width="10" height="16" viewBox="0 0 10 16" fill="currentColor" aria-hidden="true">
                    {[3, 8, 13].map((y) => (
                      <path key={y} d={`M1 ${y - 1}h2v2H1zM7 ${y - 1}h2v2H7z`} />
                    ))}
                  </svg>
                </button>
                <button type="button" className={x.tabName} aria-pressed={c.id === selected} onClick={() => setSelected(c.id)}>
                  {KINDS[c.kind].label} <span className={x.num}>{i + 1}</span>
                </button>
                <button type="button" aria-label="انقل للأعلى" disabled={i === 0} onClick={() => move(c.id, i - 1)}><Icon name="chevD" size={14} className={x.flip} /></button>
                <button type="button" aria-label="انقل للأسفل" disabled={i === page.sections.length - 1} onClick={() => move(c.id, i + 1)}><Icon name="chevD" size={14} /></button>
                <button type="button" aria-label="كرر القسم" onClick={() => duplicate(c)}><Icon name="copy" size={14} /></button>
                <button type="button" aria-label="احذف القسم" onClick={() => remove(c.id)}><Icon name="trash" size={14} /></button>
              </div>
              <SectionView section={c} edit={(k, v) => patch(c.id, { [k]: v })} />
            </div>
          ))}
        </Proof>
      </section>

      <aside className={x.props} aria-label="الخصائص">
        <h2>{current ? `قسم ${KINDS[current.kind].label}` : 'لا يوجد قسم محدد'}</h2>
        {current ? (
          <div className={x.stack}>
            <p className={x.note}>اضغط النص، عدله، ثم Enter.</p>
            {linkKeys(current).map((k) => (
              <LinkField key={`${current.id}-${k}-${destOf(current.data[k])}`} label={LINK_NAMES[k]} value={current.data[k]} anchors={anchors} sections={page.sections} onChange={(v) => patch(current.id, { [k]: v })} />
            ))}
            <label className={x.check}>
              <input type="checkbox" checked={current.alt} onChange={() => setSections((list) => list.map((c) => (c.id === current.id ? { ...c, alt: !c.alt } : c)))} />
              خلفية مظللة بلون التمييز
            </label>
            <div className={x.row}>
              <button type="button" className={x.btn} disabled={index === 0} onClick={() => move(current.id, 0)}>إلى الأعلى</button>
              <button type="button" className={x.danger} onClick={() => remove(current.id)}>حذف القسم</button>
            </div>
          </div>
        ) : (
          <p className={x.note}>أضف قسما من المكتبة لتظهر خصائصه.</p>
        )}

        <h2 className={x.themeHead}>ألوان الصفحة</h2>
        <div className={x.stack}>
          <fieldset className={x.swatches}>
            <legend>لون التمييز</legend>
            {ACCENTS.map((a) => (
              <button key={a.hex} type="button" aria-label={a.name} aria-pressed={page.theme.accent === a.hex} onClick={() => setTheme({ accent: a.hex })}>
                <span style={{ background: a.hex, color: onColor(a.hex) }}>{page.theme.accent === a.hex && <Icon name="check" size={16} />}</span>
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
              <button key={a.hex} type="button" aria-label={a.name} aria-pressed={page.theme.paper === a.hex} onClick={() => setTheme({ paper: a.hex })}>
                <span style={{ background: a.hex }}>{page.theme.paper === a.hex && <Icon name="check" size={16} />}</span>
              </button>
            ))}
          </fieldset>
          <label className={x.field}>
            <span>استدارة الحواف <b className={x.num}>{page.theme.radius}</b></span>
            <input type="range" min={0} max={28} step={2} value={page.theme.radius} className={x.range} onChange={(e) => setTheme({ radius: Number(e.target.value) })} />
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
  const [own, setOwn] = useState(false);
  const [biz, setBiz] = useState({ phone: '', district: '', i1: '', c1: '', i2: '', c2: '', i3: '', c3: '' });
  const [removed, setRemoved] = useState<{ page: Landing; at: number } | null>(null);
  useEffect(() => {
    if (!removed) return;
    const timer = setTimeout(() => setRemoved(null), 7000);
    return () => clearTimeout(timer);
  }, [removed]);
  const unpublished = list.filter((p) => !p.publishedAt).length;
  const stale = list.filter((p) => statusOf(p) === 'تعديلات لم تنشر').length;
  const bizError = (k: keyof typeof biz) => {
    const v = biz[k].trim();
    if (k === 'phone') return /^05\d{8}$/.test(v) ? '' : 'الجوال 10 أرقام يبدأ بـ05.';
    if (k.startsWith('c')) return /^[1-9]\d*$/.test(v) ? '' : 'اكتب السعر بالأرقام، مثل 45.';
    return v ? '' : k === 'district' ? 'اكتب اسم الحي.' : 'اكتب اسم الصنف.';
  };
  const openNew = (business: boolean) => {
    setName('');
    setSlug('');
    setTried(false);
    setOwn(business);
    setCreating(true);
  };
  const [pending, run] = usePending();
  const found = list.filter((p) => `${p.name} ${p.slug}`.toLowerCase().includes(query.trim().toLowerCase()));
  const nameError = name.trim().length < 3 ? 'اكتب اسما من 3 أحرف على الأقل.' : '';
  const slugError = !validSlug(slug) ? 'حروف إنجليزية صغيرة وأرقام وشرطات فقط.' : list.some((p) => p.slug === slug) ? 'هذا الرابط مستخدم في صفحة أخرى.' : '';

  const create = (e: FormEvent) => {
    e.preventDefault();
    setTried(true);
    if (nameError || slugError || (own && (Object.keys(biz) as (keyof typeof biz)[]).some(bizError))) return;
    run(() => {
      const title = name.trim();
      const district = biz.district.trim().replace(/^حي /, '');
      const wa = `wa:${biz.phone.trim()}`;
      const sections = own
        ? [
            sec(uid(), 'hero', { title, sub: `حي ${district}. الطلب على واتساب.`, link: wa }),
            sec(uid(), 'pricing', {
              p1n: biz.i1.trim(), p1p: biz.c1.trim(), p1d: 'السعر للحبة', b1: 'اطلب', l1: wa,
              p2n: biz.i2.trim(), p2p: biz.c2.trim(), p2d: 'السعر للحبة', b2: 'اطلب', l2: wa,
              p3n: biz.i3.trim(), p3p: biz.c3.trim(), p3d: 'السعر للحبة', b3: 'اطلب', l3: wa,
            }, true),
            sec(uid(), 'cta', { link: wa }),
          ]
        : [sec(uid(), 'hero')];
      const page: Landing = {
        id: `lp-${uid()}`, name: title, slug, description: own ? `${title} في حي ${district}. الأسعار والطلب على واتساب.` : '', theme: { ...BASE_THEME },
        sections, updated: todayIso(), publishedAt: '', publishedCopy: '',
      };
      setList((l) => [page, ...l]);
      setCreating(false);
      say('أنشئت الصفحة');
      go('editor', page.id);
    });
  };

  return (
    <main className={x.sheet}>
      <header className={`${x.sheetHead} ${x.listHead}`}>
        <h1>صفحاتك</h1>
        <div className={x.headTools}>
          <label className={x.search}>
            <Icon name="search" size={16} />
            <input type="search" aria-label="ابحث في الصفحات" placeholder="ابحث بالاسم أو الرابط" value={query} onChange={(e) => setQuery(e.target.value)} />
          </label>
          <button type="button" className={x.primary} onClick={() => openNew(false)}>
            <Icon name="plus" size={16} /> صفحة جديدة
          </button>
        </div>
      </header>
      {!list.length && (
        <div className={x.empty}>
          <p>ما عندك صفحات.</p>
          <button type="button" className={x.primary} onClick={() => openNew(true)}>صفحة لنشاطك</button>
        </div>
      )}
      {!!list.length && !found.length && (
        <div className={x.empty}>
          <p>لا توجد نتائج لعبارة «{query}».</p>
          <button type="button" className={x.btn} onClick={() => setQuery('')}>امسح البحث</button>
        </div>
      )}
      {!!found.length && (
        <ul className={x.index}>
          {found.map((p) => (
            <li key={p.id} className={x.entry}>
              <Miniature page={p} />
              <div className={x.entryName}>
                <Link to={href('editor', p.id)} go={() => go('editor', p.id)} className={x.entryLink}>{p.name}</Link>
                <span className={x.path} dir="ltr">/{p.slug}</span>
              </div>
              <span className={x.count}>{sectionCount(p.sections.length)}</span>
              <span className={`${x.status} ${statusClass(p)}`}>{statusOf(p)}</span>
              <span className={x.date}>عدلت {gDate(p.updated)}</span>
              <div className={x.entryActions}>
                <Link to={href('preview', p.id)} go={() => go('preview', p.id)} className={x.btn}>معاينة</Link>
                <button type="button" className={x.danger} onClick={() => setDoomed(p)}>حذف</button>
              </div>
            </li>
          ))}
        </ul>
      )}
      {!!list.length && (
        <p className={x.foot}>
          {arCount(list.length, 'صفحة واحدة', 'صفحتان', 'صفحات', 'صفحة')}، غير المنشورة <span className={x.num}>{unpublished}</span>
          {stale > 0 && <>، بتعديلات لم تنشر <span className={x.num}>{stale}</span></>}
        </p>
      )}
      {creating && (
        <Dialog title="صفحة جديدة" onClose={() => setCreating(false)}>
          <form className={x.stack} onSubmit={create} noValidate>
            <div className={x.seg} role="group" aria-label="نوع الصفحة">
              <button type="button" aria-pressed={!own} onClick={() => setOwn(false)}>فارغة</button>
              <button type="button" aria-pressed={own} onClick={() => setOwn(true)}>صفحة لنشاطك</button>
            </div>
            <label className={x.field}>
              <span>{own ? 'اسم النشاط' : 'اسم الصفحة'}</span>
              <input className={x.input} value={name} onChange={(e) => setName(e.target.value)} aria-invalid={tried && !!nameError} />
              {tried && nameError && <small className={x.error}>{nameError}</small>}
            </label>
            <label className={x.field}>
              <span>رابط الصفحة</span>
              <input className={x.input} dir="ltr" value={slug} placeholder="summer-offer" onChange={(e) => setSlug(e.target.value.toLowerCase().replace(/\s+/g, '-'))} aria-invalid={tried && !!slugError} />
              {tried && slugError && <small className={x.error}>{slugError}</small>}
            </label>
            {own && (
              <div className={x.bizForm}>
                {([['phone', 'الجوال'], ['district', 'الحي'], ['i1', 'الصنف الأول'], ['c1', 'سعره بالريال'], ['i2', 'الصنف الثاني'], ['c2', 'سعره بالريال'], ['i3', 'الصنف الثالث'], ['c3', 'سعره بالريال']] as const).map(([k, label]) => (
                  <label key={k} className={x.field}>
                    <span>{label}</span>
                    <input className={x.input} inputMode={k === 'phone' ? 'tel' : k.startsWith('c') ? 'numeric' : undefined} value={biz[k]} onChange={(e) => setBiz((b) => ({ ...b, [k]: latinDigits(e.target.value) }))} aria-invalid={tried && !!bizError(k)} />
                    {tried && bizError(k) && <small className={x.error}>{bizError(k)}</small>}
                  </label>
                ))}
              </div>
            )}
            <div className={x.row}>
              <button type="submit" className={x.primary} disabled={pending}>{pending ? 'ننشئ الصفحة…' : 'أنشئ الصفحة'}</button>
              <button type="button" className={x.btn} onClick={() => setCreating(false)}>إلغاء</button>
            </div>
          </form>
        </Dialog>
      )}
      {doomed && (
        <Dialog title="حذف الصفحة" onClose={() => setDoomed(null)}>
          <p>ستحذف «{doomed.name}» بكل أقسامها.</p>
          <div className={x.row}>
            <button type="button" className={x.btn} onClick={() => setDoomed(null)}>أبقها</button>
            <button type="button" className={x.danger} onClick={() => { setRemoved({ page: doomed, at: list.findIndex((p) => p.id === doomed.id) }); setList((l) => l.filter((p) => p.id !== doomed.id)); setDoomed(null); }}>احذف الصفحة</button>
          </div>
        </Dialog>
      )}
      {removed && (
        <div className={x.undoBar} role="status">
          <span>حذفت الصفحة</span>
          <button type="button" className={x.btn} onClick={() => { setList((l) => [...l.slice(0, removed.at), removed.page, ...l.slice(removed.at)]); setRemoved(null); }}>تراجع</button>
        </div>
      )}
    </main>
  );
}

/* ───────── المعاينة ───────── */
function Preview({ page, href, go, say }: { page: Landing; href: (p: PageSlug, id?: string) => string; go: (p: PageSlug, id?: string) => void; say: (t: string, tone?: 'ok' | 'err') => void }) {
  const [device, setDevice] = useState<Device>('desktop');
  const anchors = anchorsOf(page.sections);
  const tryLink = (link: string) => {
    if (!validLink(link, anchors)) say('هذا الزر بلا وجهة', 'err');
    else if (link.startsWith('#')) document.querySelector(`[data-anchor="${link.slice(1)}"]`)?.scrollIntoView({ behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' });
    else say(link.startsWith('wa:') ? `يفتح واتساب ${link.slice(3)}` : link.startsWith('0') ? `يتصل على ${link}` : `يفتح ${link}`);
  };
  return (
    <main className={x.previewWrap}>
      <div className={x.toolbar}>
        <div className={x.docTitle}>
          <h1>معاينة {page.name}</h1>
        </div>
        <DeviceSwitch device={device} set={setDevice} />
        <div className={x.toolbarEnd}>
          <Link to={href('editor', page.id)} go={() => go('editor', page.id)} className={x.btn}>
            <Icon name="arrowR" size={16} /> عد للمحرر
          </Link>
          <DownloadButton page={page} />
          <Link to={href('publish', page.id)} go={() => go('publish', page.id)} className={x.primary}>النشر</Link>
        </div>
      </div>
      <div className={x.stage}>
        <Proof page={page} device={device}>
          <div className={x.address} dir="ltr"><Icon name="eye" size={12} /> {page.slug}.html</div>
          {page.sections.map((c, i) => (
            <div key={c.id} data-anchor={anchors[i]}>
              <SectionView section={c} onTry={tryLink} />
            </div>
          ))}
          {!page.sections.length && <p className={x.blank}>لا توجد أقسام لعرضها.</p>}
        </Proof>
      </div>
    </main>
  );
}

/* ───────── النشر ───────── */
const STEPS = ['تجهيز النصوص والألوان', 'حجز الرابط', 'تحديث الصفحة'];

function Publish({ page, all, update, href, go, say, fix }: { fix: (section: string) => void; page: Landing; all: Landing[]; update: (fn: (p: Landing) => Landing) => void; href: (p: PageSlug, id?: string) => string; go: (p: PageSlug, id?: string) => void; say: (t: string) => void }) {
  const [step, setStep] = useState(-1);
  const [pending, run] = usePending();
  const [asking, setAsking] = useState(false);
  const checks = checksFor(page, all);
  const blockers = checks.filter((c) => c.required && !c.ok).length;
  const passed = checks.filter((c) => c.ok).length;
  const rank = (c: Check) => (c.ok ? 2 : c.required ? 0 : 1);
  const ordered = [...checks].sort((a, b) => rank(a) - rank(b));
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
        <h1>نشر {page.name}</h1>
        <Link to={href('editor', page.id)} go={() => go('editor', page.id)} className={x.btn}>
          <Icon name="arrowR" size={16} /> عد للمحرر
        </Link>
      </header>
      <div className={x.publishGrid}>
        <div>
        <ul className={x.checks}>
          {ordered.map((c) => (
            <li key={c.id} className={c.ok ? x.checkOk : c.required ? x.checkBad : x.checkWarn}>
              <span className={x.mark} aria-hidden="true"><Icon name={c.ok ? 'check' : c.required ? 'x' : 'alert'} size={16} /></span>
              <div>
                <strong>{c.label}</strong>
                <small>{c.ok ? 'مكتمل' : `${c.required ? 'مطلوب' : 'مقترح'}: ${c.fix}`}</small>
              </div>
              {!c.ok && c.id !== 'desc' && c.id !== 'slug' && (
                <Link to={href('editor', page.id)} go={() => { fix(c.section ?? ''); go('editor', page.id); }} className={x.fixLink}>أصلح</Link>
              )}
            </li>
          ))}
        </ul>
          <p className={x.foot}>اجتازت الصفحة <span className={x.num}>{passed}</span> من <span className={x.num}>{checks.length}</span> فحوص.</p>
        </div>
        <div className={x.release}>
          <label className={x.field}>
            <span>رابط الصفحة</span>
            <input className={x.input} dir="ltr" value={page.slug} disabled={publishing} onChange={(e) => update((p) => ({ ...p, slug: e.target.value.toLowerCase().replace(/\s+/g, '-') }))} />
          </label>
          <label className={x.field}>
            <span>وصف محركات البحث <b className={x.num}>{page.description.length}/160</b></span>
            <textarea className={`${x.input} ${x.area}`} maxLength={160} value={page.description} disabled={publishing} onChange={(e) => update((p) => ({ ...p, description: e.target.value }))} />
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
          <button type="button" className={`${x.primary} ${x.publishBtn}`} disabled={!!blockers || publishing || pending || upToDate} onClick={() => advance(0)}>
            {publishing ? 'ننشر الصفحة…' : upToDate ? 'النسخة المنشورة محدثة' : page.publishedAt ? 'انشر التعديلات' : 'انشر الصفحة'}
          </button>
          <DownloadButton page={page} />
          {!!blockers && (
            <p className={x.error}>
              {blockers === 1 ? 'بقي فحص مطلوب واحد' : blockers === 2 ? 'بقي فحصان مطلوبان' : <>بقيت <span className={x.num}>{blockers}</span> فحوص مطلوبة</>} قبل النشر.
            </p>
          )}
          {page.publishedAt && !publishing && (
            <div className={x.liveBox}>
              <strong>آخر نشر {gDate(page.publishedAt)}</strong>
              <small>الصفحة محفوظة في متصفحك. نزّل الملف وارفعه على استضافتك.</small>
              <button type="button" className={x.danger} onClick={() => setAsking(true)}>إيقاف النشر</button>
            </div>
          )}
        </div>
      </div>
      {asking && (
        <Dialog title="إيقاف النشر" onClose={() => setAsking(false)}>
          <p>ستعود الصفحة مسودة ولن يراها الزوار.</p>
          <div className={x.row}>
            <button type="button" className={x.btn} onClick={() => setAsking(false)}>أبقها منشورة</button>
            <button type="button" className={x.danger} onClick={() => { update((p) => ({ ...p, publishedAt: '', publishedCopy: '' })); setStep(-1); setAsking(false); say('أوقف النشر'); }}>أوقف النشر</button>
          </div>
        </Dialog>
      )}
    </main>
  );
}

export default function Safha() {
  const { page, param, go, href } = useRoute('safha', PAGES, PAGES[0]);
  const [list, setList] = usePersisted<Landing[]>('safha:pages-v2', seed);
  const [focus, setFocus] = useState('');
  const [toast, say] = useToast();
  const current = param ? list.find((p) => p.id === param) : list[0];
  const titles: Record<PageSlug, string> = { pages: 'صفحاتك', editor: 'المحرر', preview: 'المعاينة', publish: 'النشر' };
  useTitle(`${titles[page]} | صفحة`);

  const update = (fn: (p: Landing) => Landing) =>
    setList((l) => l.map((p) => (p.id === current?.id ? { ...fn(p), updated: todayIso() } : p)));
  const nav: PageSlug[] = ['pages', 'editor', 'preview', 'publish'];
  const linkParam = (id: PageSlug) => (id === 'pages' ? undefined : current?.id);
  useStartBlank(() => {
    setList((l) => l.filter((p) => !SAMPLE_IDS.includes(p.id)));
    setFocus('');
    go('pages');
  });

  return (
    <div className={x.theme}>
      <header className={x.top}>
        <Link to={href('pages')} go={() => go('pages')} className={x.brand}>
          صفحة
        </Link>
        <nav aria-label="أقسام التطبيق" className={x.nav}>
          {nav.map((id) => (
            <Link key={id} to={href(id, linkParam(id))} go={() => { setFocus(''); go(id, linkParam(id)); }} current={page === id} className={x.navLink}>
              {titles[id]}
            </Link>
          ))}
        </nav>
      </header>
      {page === 'pages' ? (
        <PagesList list={list} setList={setList} href={href} go={go} say={say} />
      ) : !current ? (
        <main className={x.sheet}>
          <div className={x.empty}>
            <h1>هذه الصفحة غير موجودة</h1>
            <p>ربما حذفت، أو أن الرابط ناقص.</p>
            <Link to={href('pages')} go={() => go('pages')} className={x.primary}>عد إلى صفحاتك</Link>
          </div>
        </main>
      ) : page === 'editor' ? (
        <Editor key={current.id} focus={focus} page={current} update={update} href={href} go={go} say={say} />
      ) : page === 'preview' ? (
        <Preview key={current.id} page={current} href={href} go={go} say={say} />
      ) : (
        <Publish key={current.id} fix={setFocus} page={current} all={list} update={update} href={href} go={go} say={say} />
      )}
      <Toast toast={toast} />
    </div>
  );
}
