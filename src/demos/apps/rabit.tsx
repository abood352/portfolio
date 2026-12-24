import '@fontsource/ibm-plex-sans-arabic/400.css';
import '@fontsource/ibm-plex-sans-arabic/500.css';
import '@fontsource/ibm-plex-sans-arabic/600.css';
import '@fontsource/noto-kufi-arabic/700.css';
import '@fontsource/noto-kufi-arabic/800.css';
import { useEffect, useRef, useState, type CSSProperties, type FormEvent, type PointerEvent as ReactPointerEvent } from 'react';
import { arCount, gDate, usePending } from '../gulf';
import { Icon, type IconName } from '../icons';
import { addDays, fmt, todayIso, uid, usePersisted, useRoute, useStartBlank, useTitle, useToast } from '../kit';
import { Dialog, Link, Toast } from '../ui';
import r from './rabit.module.css';

/* ───────── البيانات التجريبية ───────── */
const pages = ['links', 'design', 'stats', 'account'] as const;
type Page = (typeof pages)[number];
const pageLabel: Record<Page, string> = { links: 'الروابط', design: 'المظهر', stats: 'النقرات', account: 'الحساب' };

const icons = {
  link: 'رابط عام',
  bag: 'متجر',
  calendar: 'حجز موعد',
  message: 'تواصل',
  image: 'معرض أعمال',
  mic: 'بودكاست',
  gift: 'عرض خاص',
  doc: 'ملف',
} as const satisfies Partial<Record<IconName, string>>;
type LinkIcon = keyof typeof icons;

interface LinkItem {
  id: string;
  title: string;
  url: string;
  icon: LinkIcon;
  on: boolean;
  from: string;
  to: string;
  /** متوسط النقرات اليومية للبيانات المزروعة. الرابط الجديد يبدأ من صفر. */
  base: number;
  /** Day the link was switched off: seeded clicks stop there. */
  offSince?: string;
}
interface Profile {
  name: string;
  handle: string;
  bio: string;
}

const themes = {
  amber: { label: 'كهرماني', bg: '#f2a900', fg: '#111827', btn: '#111827', btnFg: '#ffffff' },
  ink: { label: 'حبر', bg: '#111827', fg: '#f7f4ec', btn: '#f2a900', btnFg: '#111827' },
  chalk: { label: 'طباشير', bg: '#f7f4ec', fg: '#111827', btn: '#fffdf8', btnFg: '#111827' },
  palm: { label: 'نخيل', bg: '#1f3d24', fg: '#f4f1e6', btn: '#f4f1e6', btnFg: '#16301b' },
  brick: { label: 'طوبي', bg: '#7a2e1f', fg: '#ffffff', btn: '#f7e3c8', btnFg: '#3d150d' },
  sand: { label: 'رملي', bg: '#d8c3a5', fg: '#111827', btn: '#111827', btnFg: '#fffdf8' },
} as const;
type ThemeId = keyof typeof themes;

const shapes = { pill: 'دائري', soft: 'ناعم', square: 'حاد' } as const;
const fills = { solid: 'ممتلئ', outline: 'محدد', shadow: 'بظل' } as const;
const avatars = { round: 'دائرة', tile: 'مربع' } as const;
interface Look {
  theme: ThemeId;
  shape: keyof typeof shapes;
  fill: keyof typeof fills;
  avatar: keyof typeof avatars;
}

const t0 = todayIso();
const seedLinks: LinkItem[] = [
  { id: 'k7f2qx9', title: 'أكواب وصحون جاهزة، من 85 ر.س', url: 'alanoudclay.test/shop/cups?size=250ml&glaze=sand&utm_source=instagram&utm_medium=bio', icon: 'bag', on: true, from: '', to: '', base: 34 },
  { id: 'm3d8vta', title: 'ورشة السبت 4:30 م · 220 ر.س · 3 مقاعد', url: 'alanoudclay.test/workshop', icon: 'calendar', on: true, from: '', to: addDays(t0, 9), base: 21 },
  { id: 'p9c4hne', title: 'صور دفعة الفرن الأخيرة', url: 'alanoudclay.test/kiln', icon: 'image', on: true, from: '', to: '', base: 16 },
  { id: 'r2j6wbs', title: 'خصم 15% على طقم 6 فناجين', url: 'alanoudclay.test/offer', icon: 'gift', on: true, from: addDays(t0, 4), to: addDays(t0, 12), base: 0 },
  { id: 'h5n1zkd', title: 'حلقة: كيف بدأت من البيت', url: 'alanoudclay.test/podcast', icon: 'mic', on: true, from: '', to: '', base: 8 },
  { id: 'v8s3mly', title: 'أسعار الجملة للمقاهي والمطاعم PDF', url: 'alanoudclay.test/wholesale.pdf', icon: 'doc', on: true, from: '', to: '', base: 3 },
  { id: 't4b7ugf', title: 'طلبات خاصة (واتساب)', url: 'alanoudclay.test/contact', icon: 'message', on: false, from: '', to: '', base: 12, offSince: addDays(t0, -5) },
  { id: 'q6w1pdc', title: 'حجز ورشة الأطفال، دفعة الإجازة', url: 'alanoudclay.test/kids', icon: 'calendar', on: true, from: '', to: addDays(t0, -3), base: 17 },
];
const seedProfile: Profile = { name: 'العنود الدوسري · فخار', handle: 'alanoud_clay', bio: 'فخار يدوي من حي الملقا، الرياض. التسليم خلال 5 أيام.' };
const seedLook: Look = { theme: 'chalk', shape: 'square', fill: 'solid', avatar: 'round' };

/* ───────── منطق مشتق ───────── */
type Status = 'live' | 'hidden' | 'soon' | 'ended';
const statusLabel: Record<Status, string> = { live: 'ظاهر', soon: 'مجدول', ended: 'انتهى', hidden: 'مخفي' };
const statusOf = (l: LinkItem, day: string): Status => {
  if (!l.on) return 'hidden';
  if (l.from && day < l.from) return 'soon';
  if (l.to && day > l.to) return 'ended';
  return 'live';
};

const hash = (text: string) => [...text].reduce((a, c) => (Math.imul(a, 31) + c.charCodeAt(0)) >>> 0, 7);

type Clicks = Record<string, Record<string, number>>;
const dayClicks = (l: LinkItem, day: string, live: Clicks) => {
  const active = l.on || (!!l.offSince && day < l.offSince);
  const seeded = l.base && active && day <= t0 && statusOf({ ...l, on: true }, day) === 'live' ? Math.round(l.base * (0.55 + (hash(l.id + day) % 90) / 100) * ([4, 5].includes(new Date(day).getUTCDay()) ? 1.7 : 1)) : 0;
  return seeded + (live[l.id]?.[day] ?? 0);
};
const lastDays = (n: number) => Array.from({ length: n }, (_, i) => addDays(t0, i - n + 1));
const sum = (list: number[]) => list.reduce((a, b) => a + b, 0);
const clicksText = (n: number) => arCount(n, 'نقرة واحدة', 'نقرتان', 'نقرات', 'نقرة');
const cleanUrl = (v: string) => v.trim().replace(/^https?:\/\//i, '');
const validUrl = (v: string) => /^[a-z0-9-]+(\.[a-z0-9-]+)+([/?#]\S*)?$/i.test(cleanUrl(v));
const isSample = (url: string) => cleanUrl(url).split(/[/?#]/)[0].toLowerCase().endsWith('.test');

function download(name: string, text: string, type: string) {
  const href = URL.createObjectURL(new Blob([text], { type }));
  const a = document.createElement('a');
  a.href = href;
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(href), 1000);
}

const esc = (v: string) => v.replace(/[&<>"']/g, (ch) => `&#${ch.charCodeAt(0)};`);

/** Standalone page with the switched-on links; the inline script applies the from/to dates on the visitor's device. */
function pageHtml(links: LinkItem[], profile: Profile, look: Look) {
  const theme = themes[look.theme];
  const radius = { pill: '999px', soft: '12px', square: '0' }[look.shape];
  const fill = {
    solid: `background:${theme.btn};color:${theme.btnFg};border:2px solid ${theme.btn}`,
    outline: `background:transparent;color:${theme.fg};border:2px solid ${theme.fg}`,
    shadow: `background:${theme.btn};color:${theme.btnFg};border:2px solid ${theme.fg};box-shadow:0 5px 0 ${theme.fg}`,
  }[look.fill];
  const items = links
    .filter((l) => l.on)
    .map((l) => `<li data-from="${esc(l.from)}" data-to="${esc(l.to)}"><a href="https://${esc(cleanUrl(l.url))}">${esc(l.title)}</a></li>`)
    .join('\n');
  return `<!doctype html>
<html lang="ar" dir="rtl">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${esc(profile.name || profile.handle)}</title>
<style>
body{margin:0;min-height:100vh;background:${theme.bg};color:${theme.fg};font-family:system-ui,sans-serif;text-align:center}
main{max-width:420px;margin-inline:auto;padding:40px 18px}
.face{display:inline-grid;place-items:center;width:80px;height:80px;border-radius:${look.avatar === 'tile' ? '8px' : '50%'};background:${theme.btn};color:${theme.btnFg};font-size:2rem}
h1{font-size:1.3rem;margin:12px 0 4px}
p{line-height:1.7;overflow-wrap:anywhere}
ul{list-style:none;padding:0;display:grid;gap:12px}
a{display:block;padding:14px 18px;text-decoration:none;font-weight:600;overflow-wrap:anywhere;border-radius:${radius};${fill}}
a:focus-visible{outline:3px solid ${theme.fg};outline-offset:3px}
</style>
</head>
<body>
<main>
<div class="face" aria-hidden="true">${esc(profile.name.trim().slice(0, 1))}</div>
<h1>${esc(profile.name)}</h1>
<div dir="ltr">${profile.handle ? `@${esc(profile.handle)}` : ''}</div>
<p>${esc(profile.bio)}</p>
<ul>
${items}
</ul>
</main>
<script>
var d=new Date(),t=new Date(d-d.getTimezoneOffset()*6e4).toISOString().slice(0,10);
document.querySelectorAll('li').forEach(function(li){var f=li.dataset.from,e=li.dataset.to;if((f&&t<f)||(e&&t>e))li.hidden=true});
</script>
</body>
</html>
`;
}

/** 05XXXXXXXX to a wa.me address; empty string when the number is not a Saudi mobile. */
function waUrl(phone: string, text: string) {
  const digits = phone.replace(/[\s-]/g, '');
  if (!/^05\d{8}$/.test(digits)) return '';
  return `wa.me/966${digits.slice(1)}${text.trim() ? `?text=${encodeURIComponent(text.trim())}` : ''}`;
}
function waParts(url: string) {
  const m = /^wa\.me\/966(5\d{8})(?:\?text=([^&]*))?$/.exec(url);
  if (!m) return { phone: '', text: '' };
  let text = '';
  try {
    text = decodeURIComponent(m[2] ?? '');
  } catch {
    /* hand-typed address with a broken escape */
  }
  return { phone: `0${m[1]}`, text };
}

/* ───────── المعاينة على الهاتف ───────── */
function Preview({ links, profile, look, live, onClick }: { links: LinkItem[]; profile: Profile; look: Look; live: Clicks; onClick: (l: LinkItem, day: string) => void }) {
  const [day, setDay] = useState(t0);
  const theme = themes[look.theme];
  const shown = links.filter((l) => statusOf(l, day) === 'live');
  const style = { '--pbg': theme.bg, '--pfg': theme.fg, '--pbtn': theme.btn, '--pbtnfg': theme.btnFg } as CSSProperties;
  const today = shown.reduce((a, l) => a + (live[l.id]?.[t0] ?? 0), 0);
  return (
    <section className={r.stage} aria-label="معاينة الصفحة على الهاتف">
      <div className={r.phone} style={style}>
        <p className={r.addressBar} dir="ltr">
          rabit.test/{profile.handle || 'username'}
        </p>
        <div className={r.screen}>
          <span className={`${r.face} ${look.avatar === 'tile' ? r.faceTile : ''}`} aria-hidden="true">
            {profile.name.trim()[0] ?? <Icon name="user" size={30} />}
          </span>
          <strong className={r.pName}>{profile.name || 'اسمك'}</strong>
          <span className={r.pHandle} dir="ltr">
            @{profile.handle || 'username'}
          </span>
          <p className={r.pBio}>{profile.bio}</p>
          {shown.length === 0 ? (
            <p className={r.pEmpty}>لا توجد روابط ظاهرة في هذا التاريخ.</p>
          ) : (
            <ul className={r.pList}>
              {shown.map((l) => (
                <li key={l.id}>
                  <button
                    type="button"
                    className={`${r.pBtn} ${r[look.shape]} ${r[look.fill]}`}
                    onClick={() => onClick(l, day)}
                  >
                    <Icon name={l.icon} size={17} />
                    <span>{l.title}</span>
                  </button>
                </li>
              ))}
            </ul>
          )}
        </div>
      </div>
      <div className={r.previewTools}>
        <label className={r.field}>
          <span>عاين بتاريخ</span>
          <DateInput value={day} onChange={(v) => setDay(v || t0)} />
        </label>
        <p>{day === t0 ? `نقرات المعاينة اليوم: ${fmt(today)}` : 'النقرات لا تُحتسب إلا في معاينة اليوم.'}</p>
      </div>
    </section>
  );
}

/* ───────── حقل التاريخ ───────── */
/** الحقل الأصلي يتبع لغة المتصفح في الأرقام، فنعرض فوقه التاريخ بأرقام لاتينية ونُظهر خاناته عند الكتابة فقط. */
function DateInput({ value, onChange }: { value: string; onChange: (v: string) => void }) {
  const [typing, setTyping] = useState(false);
  return (
    <bdi className={`${r.date} ${typing ? r.typing : ''}`}>
      <input
        type="date"
        className={r.input}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        onKeyDown={(e) => !['Tab', 'Shift', 'Enter', ' ', 'Escape'].includes(e.key) && setTyping(true)}
        onBlur={() => setTyping(false)}
        onClick={(e) => {
          setTyping(false);
          try {
            e.currentTarget.showPicker?.();
          } catch {
            /* المتصفح يمنع فتح المنتقي هنا، ويبقى زر التقويم الأصلي. */
          }
        }}
      />
      <span aria-hidden="true">{value ? gDate(value, { day: 'numeric', month: 'long', year: 'numeric' }) : 'اختر تاريخاً'}</span>
    </bdi>
  );
}

/* ───────── محرر الرابط ───────── */
function LinkForm({ initial, onSave, onClose }: { initial?: LinkItem; onSave: (l: LinkItem) => void; onClose: () => void }) {
  const [form, setForm] = useState<LinkItem>(initial ?? { id: uid(), title: '', url: '', icon: 'link', on: true, from: '', to: '', base: 0 });
  const [tried, setTried] = useState(false);
  const [pending, run] = usePending();
  const set = (patch: Partial<LinkItem>) => setForm((f) => ({ ...f, ...patch }));
  const [wa, setWa] = useState(() => waParts(initial?.url ?? ''));
  const useWa = form.icon === 'message' && wa.phone.trim() !== '';
  const url = useWa ? waUrl(wa.phone, wa.text) : cleanUrl(form.url);
  const errors = {
    title: form.title.trim().length < 2 ? 'اكتب عنواناً من حرفين على الأقل.' : form.title.length > 40 ? 'العنوان أطول من 40 حرفاً.' : '',
    phone: useWa && !url ? 'رقم الجوال 10 أرقام تبدأ بـ 05.' : '',
    url: useWa || validUrl(form.url) ? '' : 'اكتب العنوان بصيغة مثل instagram.com/name دون مسافات.',
    to: form.from && form.to && form.to < form.from ? 'تاريخ الانتهاء قبل تاريخ البداية.' : '',
  };
  const submit = (e: FormEvent) => {
    e.preventDefault();
    setTried(true);
    if (errors.title || errors.phone || errors.url || errors.to) return;
    run(() => onSave({ ...form, title: form.title.trim(), url }), 500);
  };
  return (
    <Dialog title={initial ? 'تعديل الرابط' : 'رابط جديد'} onClose={onClose}>
      <form onSubmit={submit} noValidate className={r.stack}>
        <label className={r.field}>
          <span>العنوان الظاهر على الزر</span>
          <input className={r.input} value={form.title} onChange={(e) => set({ title: e.target.value })} aria-invalid={tried && !!errors.title} />
          {tried && errors.title && <em className={r.error}>{errors.title}</em>}
        </label>
        {!useWa && (
          <label className={r.field}>
            <span>العنوان الذي يفتحه</span>
            <input className={r.input} dir="ltr" value={form.url} placeholder="instagram.com/name" onChange={(e) => set({ url: e.target.value })} aria-invalid={tried && !!errors.url} />
            {tried && errors.url && <em className={r.error}>{errors.url}</em>}
          </label>
        )}
        <label className={r.field}>
          <span>الأيقونة</span>
          <select className={r.input} value={form.icon} onChange={(e) => set({ icon: e.target.value as LinkIcon })}>
            {Object.entries(icons).map(([id, label]) => (
              <option key={id} value={id}>
                {label}
              </option>
            ))}
          </select>
        </label>
        {form.icon === 'message' && (
          <fieldset className={r.schedule}>
            <legend>رابط واتساب</legend>
            <div className={r.stack}>
              <label className={r.field}>
                <span>رقم الجوال</span>
                <input className={r.input} dir="ltr" type="tel" inputMode="numeric" placeholder="05XXXXXXXX" value={wa.phone} onChange={(e) => setWa({ ...wa, phone: e.target.value })} aria-invalid={tried && !!errors.phone} />
                {tried && errors.phone && <em className={r.error}>{errors.phone}</em>}
              </label>
              <label className={r.field}>
                <span>نص الرسالة</span>
                <textarea className={r.input} value={wa.text} onChange={(e) => setWa({ ...wa, text: e.target.value })} />
              </label>
              {useWa && url && (
                <span className={r.url} dir="ltr">
                  {url}
                </span>
              )}
            </div>
          </fieldset>
        )}
        <fieldset className={r.schedule}>
          <legend>جدولة الظهور (اختيارية)</legend>
          <div className={r.formGrid}>
            <label className={r.field}>
              <span>يظهر من</span>
              <DateInput value={form.from} onChange={(from) => set({ from })} />
            </label>
            <label className={r.field}>
              <span>حتى نهاية يوم</span>
              <DateInput value={form.to} onChange={(to) => set({ to })} />
            </label>
          </div>
          {errors.to && <em className={r.error}>{errors.to}</em>}
        </fieldset>
        <div className={r.row}>
          <button type="submit" className={r.btnPrimary} disabled={pending}>
            {pending ? 'جارٍ الحفظ' : 'احفظ الرابط'}
          </button>
          <button type="button" className={r.btn} onClick={onClose}>
            إلغاء
          </button>
        </div>
      </form>
    </Dialog>
  );
}

/* ───────── Posting strip ───────── */
/** 21 day cells, 7 days back to 13 ahead; grid order follows RTL so the oldest day sits on the right. */
function Strip({ link }: { link: LinkItem }) {
  const days = Array.from({ length: 21 }, (_, i) => addDays(t0, i - 7));
  const shown = days.filter((d) => statusOf(link, d) === 'live');
  const span = shown.length ? `ظاهر من ${gDate(shown[0])} حتى ${gDate(shown[shown.length - 1])}` : 'لا يظهر في هذه المدة';
  return (
    <span className={r.strip} role="img" aria-label={`الأيام من ${gDate(days[0])} إلى ${gDate(days[20])}: ${span}`}>
      {days.map((d) => (
        <i key={d} className={`${statusOf(link, d) === 'live' ? r.dayOn : ''} ${d === t0 ? r.dayToday : ''}`} title={gDate(d)} />
      ))}
    </span>
  );
}

/* ───────── صفحة الروابط ───────── */
function LinksEditor({
  links,
  live,
  setLinks,
  href,
  go,
  notify,
  onRemove,
}: {
  onRemove: (l: LinkItem) => void;
  links: LinkItem[];
  live: Clicks;
  setLinks: (fn: (list: LinkItem[]) => LinkItem[]) => void;
  href: (p: Page, param?: string) => string;
  go: (p: Page, param?: string) => void;
  notify: (text: string) => void;
}) {
  const [editing, setEditing] = useState<LinkItem | 'new' | null>(null);
  const [query, setQuery] = useState('');
  const [dragging, setDragging] = useState('');
  const stopDrag = useRef<(() => void) | null>(null);
  useEffect(() => () => stopDrag.current?.(), []);

  const moveTo = (id: string, index: number) =>
    setLinks((list) => {
      const from = list.findIndex((l) => l.id === id);
      if (from < 0 || index < 0 || index >= list.length || from === index) return list;
      const next = [...list];
      next.splice(index, 0, ...next.splice(from, 1));
      return next;
    });

  const startDrag = (e: ReactPointerEvent, id: string) => {
    e.preventDefault();
    stopDrag.current?.();
    setDragging(id);
    const move = (ev: PointerEvent) => {
      const over = document.elementFromPoint(ev.clientX, ev.clientY)?.closest<HTMLElement>('[data-index]');
      if (over) moveTo(id, Number(over.dataset.index));
    };
    const end = () => {
      window.removeEventListener('pointermove', move);
      window.removeEventListener('pointerup', end);
      window.removeEventListener('pointercancel', end);
      setDragging('');
      stopDrag.current = null;
    };
    stopDrag.current = end;
    window.addEventListener('pointermove', move);
    window.addEventListener('pointerup', end);
    window.addEventListener('pointercancel', end);
  };

  const q = query.trim().toLowerCase();
  const list = links.filter((l) => !q || l.title.toLowerCase().includes(q) || l.url.toLowerCase().includes(q));
  const visible = links.filter((l) => statusOf(l, t0) === 'live').length;

  return (
    <>
      <div className={r.spread}>
        <div>
          <h1 className={r.h1}>الروابط</h1>
          <p className={r.lede}>
            {fmt(visible)} من {fmt(links.length)} ظاهرة الآن
          </p>
        </div>
        <button type="button" className={`${r.btnPrimary} ${r.addBtn}`} onClick={() => setEditing('new')}>
          <Icon name="plus" />
          أضف رابطاً
        </button>
      </div>
      <input type="search" className={r.input} value={query} onChange={(e) => setQuery(e.target.value)} placeholder="عنوان أو رابط" aria-label="ابحث في الروابط" />
      {q && <p className={r.searchNote}>امسح البحث لإعادة الترتيب</p>}
      {links.length === 0 ? (
        <div className={r.empty}>
          <strong>لا روابط بعد</strong>
          <p>أضف رابطاً ليظهر في المعاينة.</p>
        </div>
      ) : list.length === 0 ? (
        <div className={r.empty}>
          <strong>لا نتائج لهذا البحث</strong>
          <button type="button" className={r.btn} onClick={() => setQuery('')}>
            امسح البحث
          </button>
        </div>
      ) : (
        <>
          <p className={r.meta}>شريط كل رابط يعرض 21 يوماً: الكهرماني يوم ظهور، والإطار الأسود هو اليوم.</p>
          <ol className={r.list}>
            {list.map((l) => {
              const index = links.indexOf(l);
              const status = statusOf(l, t0);
              const total = sum(lastDays(14).map((d) => dayClicks(l, d, live)));
              return (
                <li key={l.id} data-index={index} className={`${r.linkRow} ${dragging === l.id ? r.dragging : ''}`}>
                  <button type="button" className={r.handle} disabled={!!q} onPointerDown={(e) => startDrag(e, l.id)} aria-label={`اسحب «${l.title}» لتغيير ترتيبه، موقعه ${index + 1}`}>
                    {index + 1}
                  </button>
                  <div className={r.linkBody}>
                    <div className={r.linkTitle}>
                      <Icon name={l.icon} size={16} />
                      <strong>{l.title}</strong>
                      <span className={`${r.status} ${r[status]}`}>{statusLabel[status]}</span>
                    </div>
                    <span className={r.url} dir="ltr">
                      {l.url}
                    </span>
                    <div className={r.linkMeta}>
                      {(l.from || l.to) && (
                        <span>
                          {l.from ? `من ${gDate(l.from)}` : ''} {l.to ? `حتى ${gDate(l.to)}` : ''}
                        </span>
                      )}
                      <Link to={href('stats', l.id)} go={() => go('stats', l.id)} className={r.statLink}>
                        {clicksText(total)} في 14 يوماً
                      </Link>
                    </div>
                  </div>
                  <Strip link={l} />
                  <button
                    type="button"
                    role="switch"
                    aria-checked={l.on}
                    className={r.switch}
                    aria-label={`إظهار «${l.title}»`}
                    onClick={() => setLinks((all) => all.map((x) => (x.id === l.id ? { ...x, on: !x.on, offSince: x.on ? t0 : undefined } : x)))}
                  >
                    <i />
                    <span>{l.on ? 'مفعّل' : 'متوقف'}</span>
                  </button>
                  <div className={r.tools}>
                    <button type="button" className={r.icon} disabled={index === 0 || !!q} onClick={() => moveTo(l.id, index - 1)} aria-label={`انقل «${l.title}» للأعلى`}>
                      <Icon name="chevD" className={r.up} />
                    </button>
                    <button type="button" className={r.icon} disabled={index === links.length - 1 || !!q} onClick={() => moveTo(l.id, index + 1)} aria-label={`انقل «${l.title}» للأسفل`}>
                      <Icon name="chevD" />
                    </button>
                    <button type="button" className={r.icon} onClick={() => setEditing(l)} aria-label={`تعديل «${l.title}»`}>
                      <Icon name="edit" />
                    </button>
                    <button type="button" className={r.icon} onClick={() => onRemove(l)} aria-label={`حذف «${l.title}»`}>
                      <Icon name="trash" />
                    </button>
                  </div>
                </li>
              );
            })}
          </ol>
        </>
      )}
      {editing && (
        <LinkForm
          initial={editing === 'new' ? undefined : editing}
          onClose={() => setEditing(null)}
          onSave={(saved) => {
            setLinks((all) => (all.some((x) => x.id === saved.id) ? all.map((x) => (x.id === saved.id ? saved : x)) : [saved, ...all]));
            setEditing(null);
            setQuery('');
            notify(editing === 'new' ? 'أُضيف الرابط إلى أعلى الصفحة' : 'حُفظت التعديلات');
          }}
        />
      )}
    </>
  );
}

/* ───────── صفحة المظهر ───────── */
function Choice<T extends string>({ label, options, value, onPick }: { label: string; options: Record<T, string>; value: T; onPick: (v: T) => void }) {
  return (
    <div className={r.setting}>
      <h2 className={r.h2}>{label}</h2>
      <div className={r.seg} role="group" aria-label={label}>
        {(Object.keys(options) as T[]).map((key) => (
          <button key={key} type="button" aria-pressed={value === key} onClick={() => onPick(key)}>
            {options[key]}
          </button>
        ))}
      </div>
    </div>
  );
}

function Design({ look, setLook }: { look: Look; setLook: (l: Look) => void }) {
  return (
    <>
      <h1 className={r.h1}>المظهر</h1>
      <div className={r.setting}>
        <h2 className={r.h2}>السمة</h2>
        <div className={r.swatches}>
          {(Object.keys(themes) as ThemeId[]).map((id) => (
            <button key={id} type="button" className={r.swatch} aria-pressed={look.theme === id} onClick={() => setLook({ ...look, theme: id })}>
              <span className={r.swatchArt} style={{ background: themes[id].bg }}>
                <i style={{ background: themes[id].btn }} />
                <i style={{ background: themes[id].btn }} />
              </span>
              <span className={r.swatchName}>
                {look.theme === id && <Icon name="check" size={15} />}
                {themes[id].label}
              </span>
            </button>
          ))}
        </div>
      </div>
      <Choice label="شكل الأزرار" options={shapes} value={look.shape} onPick={(shape) => setLook({ ...look, shape })} />
      <Choice label="تعبئة الأزرار" options={fills} value={look.fill} onPick={(fill) => setLook({ ...look, fill })} />
      <Choice label="إطار الصورة" options={avatars} value={look.avatar} onPick={(avatar) => setLook({ ...look, avatar })} />
    </>
  );
}

/* ───────── صفحة الحساب ───────── */
function Account({ profile, onSave }: { profile: Profile; onSave: (p: Profile) => void }) {
  const [form, setForm] = useState(profile);
  const [pending, run] = usePending();
  const errors = {
    name: form.name.trim().length < 2 ? 'الاسم مطلوب.' : '',
    handle: /^[a-z0-9_]{3,20}$/.test(form.handle) ? '' : 'من 3 إلى 20 حرفاً إنجليزياً صغيراً أو رقماً أو شرطة سفلية.',
    bio: form.bio.length > 90 ? 'النبذة أطول من 90 حرفاً.' : '',
  };
  const bad = !!(errors.name || errors.handle || errors.bio);
  const dirty = JSON.stringify(form) !== JSON.stringify(profile);
  return (
    <>
      <h1 className={r.h1}>الحساب</h1>
      <form
        className={`${r.stack} ${r.account}`}
        noValidate
        onSubmit={(e) => {
          e.preventDefault();
          if (bad) return;
          const saved = { ...form, name: form.name.trim() };
          run(() => {
            setForm(saved);
            onSave(saved);
          });
        }}
      >
        <label className={r.field}>
          <span>الاسم</span>
          <input className={r.input} value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} aria-invalid={dirty && !!errors.name} />
          {dirty && errors.name && <em className={r.error}>{errors.name}</em>}
        </label>
        <label className={r.field}>
          <span>اسم المستخدم</span>
          <input className={r.input} dir="ltr" value={form.handle} onChange={(e) => setForm({ ...form, handle: e.target.value.toLowerCase() })} aria-invalid={dirty && !!errors.handle} />
          {dirty && errors.handle && <em className={r.error}>{errors.handle}</em>}
        </label>
        <label className={r.field}>
          <span>النبذة ({fmt(form.bio.length)} من 90)</span>
          <textarea className={r.input} value={form.bio} onChange={(e) => setForm({ ...form, bio: e.target.value })} aria-invalid={dirty && !!errors.bio} />
          {dirty && errors.bio && <em className={r.error}>{errors.bio}</em>}
        </label>
        <button type="submit" className={r.btnPrimary} disabled={pending || bad || !dirty}>
          {pending ? 'جارٍ الحفظ' : 'احفظ'}
        </button>
      </form>
    </>
  );
}

/* ───────── صفحة النقرات ───────── */
function Chart({ days, values }: { days: string[]; values: number[] }) {
  const max = Math.max(1, ...values);
  const w = 640 / days.length;
  const peak = values.indexOf(Math.max(...values));
  return (
    <figure className={r.chart}>
      <svg viewBox="0 0 640 220" role="img" aria-label={`النقرات اليومية، المجموع ${fmt(sum(values))} وأعلى يوم ${fmt(max)}`}>
        {values.map((v, i) => {
          const h = (v / max) * 180;
          return (
            <g key={days[i]} transform={`translate(${640 - (i + 1) * w} 0)`}>
              <rect x={w * 0.16} y={196 - h} width={w * 0.68} height={Math.max(h, 2)} className={days[i] === t0 ? r.barToday : r.barDay}>
                <title>{`${gDate(days[i])}: ${fmt(v)}`}</title>
              </rect>
              {(i === peak || days[i] === t0) && (
                <text x={w / 2} y={190 - h} textAnchor="middle" className={r.barValue}>
                  {v}
                </text>
              )}
              <text x={w / 2} y={214} textAnchor="middle" className={r.barDate}>
                {Number(days[i].slice(8))}
              </text>
            </g>
          );
        })}
      </svg>
      <figcaption>
        من {gDate(days[0])} إلى {gDate(days[days.length - 1])}. العمود الأسود هو اليوم.
      </figcaption>
    </figure>
  );
}

function Stats({ links, live, param, href, go }: { links: LinkItem[]; live: Clicks; param: string; href: (p: Page, param?: string) => string; go: (p: Page, param?: string) => void }) {
  const [range, setRange] = useState<7 | 14>(14);
  const one = links.find((l) => l.id === param);
  if (param && !one) {
    return (
      <>
        <h1 className={r.h1}>الرابط غير موجود</h1>
        <div className={r.empty}>
          <strong>ربما حُذف هذا الرابط</strong>
          <Link to={href('stats')} go={() => go('stats')} className={r.btnPrimary}>
            اعرض كل النقرات
          </Link>
        </div>
      </>
    );
  }
  const days = lastDays(range);
  const scope = one ? [one] : links;
  const values = days.map((d) => sum(scope.map((l) => dayClicks(l, d, live))));
  const total = sum(values);
  const ranked = links.map((l) => ({ l, n: sum(days.map((d) => dayClicks(l, d, live))) })).sort((a, b) => b.n - a.n);
  const share = (n: number) => `${total ? Math.round((n / total) * 100) : 0}%`;
  const fromPreview = sum(scope.map((l) => sum(days.map((d) => live[l.id]?.[d] ?? 0))));
  const exportCsv = () => {
    const cell = (v: string) => `"${(/^[=+\-@]/.test(v) ? `'${v}` : v).replace(/"/g, '""')}"`;
    const rows = days.flatMap((d) => scope.map((l) => [d, cell(l.title), dayClicks(l, d, live)].join(',')));
    download('clicks.csv', `\uFEFF${['التاريخ,الرابط,النقرات', ...rows].join('\r\n')}`, 'text/csv;charset=utf-8');
  };
  return (
    <>
      <div className={r.spread}>
        <h1 className={r.h1}>{one ? one.title : 'النقرات'}</h1>
        <div className={r.seg} role="group" aria-label="المدة">
          {([7, 14] as const).map((n) => (
            <button key={n} type="button" aria-pressed={range === n} onClick={() => setRange(n)}>
              {n === 7 ? '7 أيام' : '14 يوماً'}
            </button>
          ))}
        </div>
      </div>
      <p className={r.totalLine}>
        <strong>{clicksText(total)}</strong> خلال {range === 7 ? '7 أيام' : '14 يوماً'}.{' '}
        {`اليوم ${fmt(values[values.length - 1])}، ومن المعاينة ${fmt(fromPreview)}`}
      </p>
      {one && (
        <Link to={href('stats')} go={() => go('stats')} className={r.statLink}>
          <Icon name="arrowR" size={16} />
          كل الروابط
        </Link>
      )}
      {scope.length > 0 && (
        <button type="button" className={r.textLink} onClick={exportCsv}>
          تصدير CSV
        </button>
      )}
      {total === 0 ? (
        <div className={r.empty}>
          <strong>لا نقرات بعد</strong>
          <p>اضغط الرابط في معاينة الهاتف لتظهر أول نقرة.</p>
        </div>
      ) : (
        <Chart days={days} values={values} />
      )}
      {!one && (
        <section>
          <h2 className={r.h2}>الترتيب حسب النقرات</h2>
          {ranked.length === 0 ? (
            <div className={r.empty}>
              <strong>لا توجد روابط لقياسها</strong>
            </div>
          ) : (
            <div className={r.tableWrap}>
              <table className={r.rank}>
                <thead>
                  <tr>
                    <th scope="col">الترتيب</th>
                    <th scope="col">الرابط</th>
                    <th scope="col">النقرات</th>
                    <th scope="col">النسبة</th>
                  </tr>
                </thead>
                <tbody>
                  {ranked.map(({ l, n }, i) => (
                    <tr key={l.id}>
                      <td>{i + 1}</td>
                      <td>
                        <Link to={href('stats', l.id)} go={() => go('stats', l.id)} className={r.statLink}>
                          {l.title}
                        </Link>
                      </td>
                      <td>{fmt(n)}</td>
                      <td>{share(n)}</td>
                    </tr>
                  ))}
                </tbody>
                <tfoot>
                  <tr>
                    <td colSpan={2}>المجموع</td>
                    <td>{fmt(total)}</td>
                    <td>{share(total)}</td>
                  </tr>
                </tfoot>
              </table>
            </div>
          )}
        </section>
      )}
    </>
  );
}

/* ───────── المشاركة ───────── */
function Share({ links, profile, look, onClose, notify }: { links: LinkItem[]; profile: Profile; look: Look; onClose: () => void; notify: (text: string, tone?: 'ok' | 'err') => void }) {
  const shown = links.filter((l) => statusOf(l, t0) === 'live');
  const full = (l: LinkItem) => `${l.title}: https://${cleanUrl(l.url)}`;
  const name = profile.name || 'صفحتي';
  const captions = {
    short: shown[0] ? `${name} · ${full(shown[0])}` : name,
    whatsapp: [`أهلاً، هذه روابط ${name}:`, ...shown.map(full)].join('\n'),
  };
  const [tone, setTone] = useState<keyof typeof captions>('short');
  const empty = !links.some((l) => l.on);
  const address = `rabit.test/${profile.handle || 'username'}`;
  const copy = async (text: string, done: string) => {
    try {
      await navigator.clipboard.writeText(text);
      notify(done);
    } catch {
      notify('تعذر النسخ. حدّد النص وانسخه يدوياً.', 'err');
    }
  };
  return (
    <Dialog title="شارك صفحتك" onClose={onClose}>
      <div className={r.stack}>
        <button
          type="button"
          className={`${r.btnPrimary} ${r.exportBtn}`}
          disabled={empty}
          onClick={() => {
            const file = `${profile.handle || 'page'}.html`;
            download(file, pageHtml(links, profile, look), 'text/html;charset=utf-8');
            notify(`نُزّل ${file}`);
          }}
        >
          تنزيل صفحتي HTML
        </button>
        <p className={r.note}>{empty ? 'أضف رابطاً أو أظهر واحداً أولاً' : 'ارفع الملف على أي استضافة'}</p>
        <div className={r.shareAddress}>
          <span dir="ltr">{address}</span>
          <button type="button" className={r.textLink} onClick={() => copy(address, 'نُسخ العنوان')}>
            انسخ العنوان
          </button>
        </div>
        <div className={r.seg} role="group" aria-label="صيغة الرسالة">
          <button type="button" aria-pressed={tone === 'short'} onClick={() => setTone('short')}>
            سطر واحد
          </button>
          <button type="button" aria-pressed={tone === 'whatsapp'} onClick={() => setTone('whatsapp')}>
            رسالة واتساب
          </button>
        </div>
        <p className={r.caption}>{captions[tone]}</p>
        <div className={r.row}>
          <button type="button" className={r.btn} onClick={() => copy(captions[tone], 'نُسخت الرسالة')}>
            انسخ الرسالة
          </button>
          <button type="button" className={r.btn} onClick={onClose}>
            أغلق
          </button>
        </div>
      </div>
    </Dialog>
  );
}

/* ───────── التطبيق ───────── */
export default function Rabit() {
  const { page, param, go, href } = useRoute('rabit', pages, pages[0]);
  const [links, setLinks] = usePersisted<LinkItem[]>('rabit:links-v3', seedLinks);
  const [profile, setProfile] = usePersisted<Profile>('rabit:profile-v3', seedProfile);
  const [look, setLook] = usePersisted<Look>('rabit:look-v2', seedLook);
  const [live, setLive] = usePersisted<Clicks>('rabit:clicks-v3', {});
  const [sharing, setSharing] = useState(false);
  const [view, setView] = useState<'edit' | 'preview'>('edit');
  const [toast, notify] = useToast();
  useTitle(`${pageLabel[page]} · رابط`);

  const [removed, setRemoved] = useState<{ link: LinkItem; index: number } | null>(null);
  const purge = (id: string) => setLive((c) => Object.fromEntries(Object.entries(c).filter(([key]) => key !== id)));
  // drop clicks left behind by a delete whose undo window was cut short by a reload
  useEffect(() => {
    setLive((c) => (Object.keys(c).every((id) => links.some((l) => l.id === id)) ? c : Object.fromEntries(Object.entries(c).filter(([id]) => links.some((l) => l.id === id)))));
  }, []); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {
    if (!removed) return;
    const timer = setTimeout(() => {
      purge(removed.link.id);
      setRemoved(null);
    }, 6000);
    return () => clearTimeout(timer);
  }, [removed]); // eslint-disable-line react-hooks/exhaustive-deps
  const remove = (link: LinkItem) => {
    if (removed) purge(removed.link.id);
    setRemoved({ link, index: links.indexOf(link) });
    setLinks((all) => all.filter((x) => x.id !== link.id));
  };
  const undo = () => {
    if (!removed) return;
    setLinks((all) => [...all.slice(0, removed.index), removed.link, ...all.slice(removed.index)]);
    setRemoved(null);
  };
  // removes the seeded links and profile; links and details entered here stay
  useStartBlank(() => {
    const seeded = new Set(seedLinks.map((l) => l.id));
    const own = links.filter((l) => !seeded.has(l.id));
    const blank = (Object.keys(seedProfile) as (keyof Profile)[]).every((k) => profile[k] === seedProfile[k]);
    setRemoved(null);
    setLinks(own);
    setLive((c) => Object.fromEntries(Object.entries(c).filter(([id]) => own.some((l) => l.id === id))));
    if (blank) setProfile({ name: '', handle: '', bio: '' });
    go(blank ? 'account' : 'links');
  });

  const click = (l: LinkItem, day: string) => {
    if (day !== t0) return notify('هذه معاينة لتاريخ آخر، لم تُحتسب النقرة', 'err');
    setLive((c) => ({ ...c, [l.id]: { ...c[l.id], [t0]: (c[l.id]?.[t0] ?? 0) + 1 } }));
    if (!isSample(l.url)) window.open(`https://${cleanUrl(l.url)}`, '_blank', 'noopener,noreferrer');
    notify(`سُجلت نقرة على «${l.title}»`);
  };
  const split = page !== 'stats';

  return (
    <div className={r.theme}>
      <header className={r.top}>
        <Link to={href('links')} go={() => go('links')} className={r.brand}>
          رابط
        </Link>
        <nav className={r.nav} aria-label="أقسام رابط">
          {pages.map((p) => (
            <Link key={p} to={href(p)} go={() => go(p)} current={page === p} className={r.navLink}>
              {pageLabel[p]}
            </Link>
          ))}
        </nav>
        <button type="button" className={`${r.btnPrimary} ${r.shareBtn}`} onClick={() => setSharing(true)}>
          <Icon name="share" />
          مشاركة
        </button>
      </header>

      {split && (
        <div className={r.viewSwitch}>
          <div className={r.seg} role="group" aria-label="التحرير أو المعاينة">
            <button type="button" aria-pressed={view === 'edit'} onClick={() => setView('edit')}>
              التحرير
            </button>
            <button type="button" aria-pressed={view === 'preview'} onClick={() => setView('preview')}>
              المعاينة
            </button>
          </div>
        </div>
      )}

      <main className={split ? `${r.split} ${view === 'preview' ? r.showPreview : ''}` : r.wide}>
        <div className={r.editor} key={page}>
          {page === 'links' && <LinksEditor links={links} live={live} setLinks={setLinks} href={href} go={go} notify={notify} onRemove={remove} />}
          {page === 'design' && <Design look={look} setLook={setLook} />}
          {page === 'stats' && <Stats links={links} live={live} param={param} href={href} go={go} />}
          {page === 'account' && (
            <Account
              profile={profile}
              onSave={(p) => {
                setProfile(p);
                notify('حُفظ الحساب');
              }}
            />
          )}
        </div>
        {split && <Preview links={links} profile={profile} look={look} live={live} onClick={click} />}
      </main>

      {sharing && <Share links={links} profile={profile} look={look} onClose={() => setSharing(false)} notify={notify} />}
      {removed && (
        <div className={r.undo} role="status">
          <span>حُذف «{removed.link.title}»</span>
          <button type="button" onClick={undo}>
            تراجع
          </button>
        </div>
      )}
      <Toast toast={toast} />
    </div>
  );
}
