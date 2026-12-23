import '@fontsource/rubik/400.css';
import '@fontsource/rubik/500.css';
import '@fontsource/rubik/700.css';
import '@fontsource/reem-kufi/700.css';
import { useEffect, useRef, useState, type CSSProperties, type FormEvent, type PointerEvent as ReactPointerEvent } from 'react';
import { arCount, Empty, gDate, usePending } from '../gulf';
import { Icon, type IconName } from '../icons';
import { addDays, fmt, todayIso, uid, usePersisted, useRoute, useTitle, useToast } from '../kit';
import { Dialog, Link, s, Tag, Toast, type Tone } from '../ui';
import r from './rabit.module.css';

/* ───────── البيانات التجريبية ───────── */
const pages = ['links', 'design', 'stats', 'account'] as const;
type Page = (typeof pages)[number];
const pageLabel: Record<Page, string> = { links: 'الروابط', design: 'المظهر', stats: 'النقرات', account: 'الحساب' };
const pageIcon: Record<Page, IconName> = { links: 'link', design: 'sparkle', stats: 'chart', account: 'user' };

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
}
interface Profile {
  name: string;
  handle: string;
  bio: string;
}

const themes = {
  lime: { label: 'ليموني', bg: '#a3e635', fg: '#111111', btn: '#111111', btnFg: '#ffffff' },
  ink: { label: 'حبر', bg: '#111111', fg: '#f5f7ee', btn: '#a3e635', btnFg: '#111111' },
  chalk: { label: 'طباشير', bg: '#f4f6ee', fg: '#111111', btn: '#ffffff', btnFg: '#111111' },
  palm: { label: 'نخيل', bg: '#1f3d24', fg: '#f1fbe2', btn: '#f1fbe2', btnFg: '#16301b' },
  dusk: { label: 'غروب', bg: '#3b2f63', fg: '#ffffff', btn: '#d9f99d', btnFg: '#22193f' },
  stripes: { label: 'مخطط', bg: 'repeating-linear-gradient(135deg, #dcf5ac 0 18px, #cdee8b 18px 36px)', fg: '#111111', btn: '#111111', btnFg: '#d9f99d' },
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
  { id: 'shop', title: 'متجر الفخار اليدوي', url: 'noura.test/shop', icon: 'bag', on: true, from: '', to: '', base: 34 },
  { id: 'class', title: 'احجز مقعدك في ورشة السبت', url: 'noura.test/workshop', icon: 'calendar', on: true, from: '', to: addDays(t0, 9), base: 21 },
  { id: 'work', title: 'أعمالي لهذا الموسم', url: 'noura.test/gallery', icon: 'image', on: true, from: '', to: '', base: 16 },
  { id: 'offer', title: 'عرض نهاية العام', url: 'noura.test/offer', icon: 'gift', on: true, from: addDays(t0, 4), to: addDays(t0, 12), base: 0 },
  { id: 'talk', title: 'حلقة: كيف بدأت من البيت', url: 'noura.test/podcast', icon: 'mic', on: true, from: '', to: '', base: 8 },
  { id: 'wa', title: 'راسلني للطلبات الخاصة', url: 'noura.test/contact', icon: 'message', on: false, from: '', to: '', base: 12 },
];
const seedProfile: Profile = { name: 'نورة القحطاني', handle: 'noura', bio: 'أصنع الفخار في الرياض، وأعلّمه في ورش صغيرة كل سبت.' };
const seedLook: Look = { theme: 'lime', shape: 'pill', fill: 'solid', avatar: 'round' };

/* ───────── منطق مشتق ───────── */
type Status = 'live' | 'hidden' | 'soon' | 'ended';
const statusInfo: Record<Status, { label: string; tone: Tone }> = {
  live: { label: 'ظاهر', tone: 'ok' },
  soon: { label: 'مجدول', tone: 'info' },
  ended: { label: 'انتهى', tone: 'bad' },
  hidden: { label: 'مخفي', tone: 'warn' },
};
const statusOf = (l: LinkItem, day: string): Status => {
  if (!l.on) return 'hidden';
  if (l.from && day < l.from) return 'soon';
  if (l.to && day > l.to) return 'ended';
  return 'live';
};

const hash = (text: string) => [...text].reduce((a, c) => (Math.imul(a, 31) + c.charCodeAt(0)) >>> 0, 7);

type Clicks = Record<string, Record<string, number>>;
const dayClicks = (l: LinkItem, day: string, live: Clicks) => {
  const seeded = l.base && day <= t0 && statusOf({ ...l, on: true }, day) === 'live' ? Math.round(l.base * (0.55 + (hash(l.id + day) % 90) / 100)) : 0;
  return seeded + (live[l.id]?.[day] ?? 0);
};
const lastDays = (n: number) => Array.from({ length: n }, (_, i) => addDays(t0, i - n + 1));
const sum = (list: number[]) => list.reduce((a, b) => a + b, 0);
const clicksText = (n: number) => arCount(n, 'نقرة واحدة', 'نقرتان', 'نقرات', 'نقرة');
const validUrl = (v: string) => /^[a-z0-9-]+(\.[a-z0-9-]+)+(\/\S*)?$/i.test(v);

/* ───────── المعاينة على الهاتف ───────── */
function Preview({ links, profile, look, live, onClick }: { links: LinkItem[]; profile: Profile; look: Look; live: Clicks; onClick: (l: LinkItem, day: string) => void }) {
  const [day, setDay] = useState(t0);
  const [tapped, setTapped] = useState('');
  const theme = themes[look.theme];
  const shown = links.filter((l) => statusOf(l, day) === 'live');
  const style = { '--pbg': theme.bg, '--pfg': theme.fg, '--pbtn': theme.btn, '--pbtnfg': theme.btnFg } as CSSProperties;
  const today = shown.reduce((a, l) => a + (live[l.id]?.[t0] ?? 0), 0);
  return (
    <section className={r.stageSlab} aria-label="معاينة الصفحة على الهاتف">
      <div className={r.phone} style={style}>
        <span className={r.notch} aria-hidden="true" />
        <div className={r.screen}>
          <span className={`${r.face} ${look.avatar === 'tile' ? r.faceTile : ''}`} aria-hidden="true">
            {profile.name.trim()[0]}
          </span>
          <strong className={r.pName}>{profile.name}</strong>
          <span className={r.pHandle} dir="ltr">
            @{profile.handle}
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
                    className={`${r.pBtn} ${r[look.shape]} ${r[look.fill]} ${tapped === l.id ? r.tapped : ''}`}
                    onAnimationEnd={() => setTapped('')}
                    onClick={() => {
                      setTapped(l.id);
                      onClick(l, day);
                    }}
                  >
                    <Icon name={l.icon} size={17} />
                    <span>{l.title}</span>
                  </button>
                </li>
              ))}
            </ul>
          )}
          <span className={r.pFoot} dir="ltr">
            rabit.test/{profile.handle}
          </span>
        </div>
      </div>
      <div className={r.previewTools}>
        <label className={s.field}>
          <span>شاهد الصفحة كما ستظهر بتاريخ</span>
          <DateInput value={day} onChange={(v) => setDay(v || t0)} />
        </label>
        <p>{day === t0 ? `اضغط أي رابط لتسجيل نقرة. نقرات اليوم من المعاينة: ${fmt(today)}` : 'النقرات لا تُحتسب إلا في معاينة اليوم.'}</p>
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
        className={s.input}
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
  const errors = {
    title: form.title.trim().length < 2 ? 'اكتب عنواناً من حرفين على الأقل.' : form.title.length > 40 ? 'العنوان أطول من 40 حرفاً.' : '',
    url: validUrl(form.url.trim()) ? '' : 'اكتب العنوان بصيغة مثل noura.test/shop دون مسافات.',
    to: form.from && form.to && form.to < form.from ? 'تاريخ الانتهاء قبل تاريخ البداية.' : '',
  };
  const submit = (e: FormEvent) => {
    e.preventDefault();
    setTried(true);
    if (errors.title || errors.url || errors.to) return;
    run(() => onSave({ ...form, title: form.title.trim(), url: form.url.trim() }), 500);
  };
  return (
    <Dialog title={initial ? 'تعديل الرابط' : 'رابط جديد'} onClose={onClose}>
      <form onSubmit={submit} noValidate className={s.stack}>
        <label className={s.field}>
          <span>العنوان الظاهر على الزر</span>
          <input className={s.input} value={form.title} onChange={(e) => set({ title: e.target.value })} aria-invalid={tried && !!errors.title} />
          {tried && errors.title && <em className={r.error}>{errors.title}</em>}
        </label>
        <label className={s.field}>
          <span>العنوان الذي يفتحه</span>
          <input className={s.input} dir="ltr" value={form.url} placeholder="noura.test/shop" onChange={(e) => set({ url: e.target.value })} aria-invalid={tried && !!errors.url} />
          {tried && errors.url && <em className={r.error}>{errors.url}</em>}
        </label>
        <label className={s.field}>
          <span>الأيقونة</span>
          <select className={s.input} value={form.icon} onChange={(e) => set({ icon: e.target.value as LinkIcon })}>
            {Object.entries(icons).map(([id, label]) => (
              <option key={id} value={id}>
                {label}
              </option>
            ))}
          </select>
        </label>
        <fieldset className={r.schedule}>
          <legend>جدولة الظهور (اختيارية)</legend>
          <div className={s.formGrid}>
            <label className={s.field}>
              <span>يظهر من</span>
              <DateInput value={form.from} onChange={(from) => set({ from })} />
            </label>
            <label className={s.field}>
              <span>حتى نهاية يوم</span>
              <DateInput value={form.to} onChange={(to) => set({ to })} />
            </label>
          </div>
          {errors.to && <em className={r.error}>{errors.to}</em>}
        </fieldset>
        <div className={s.row}>
          <button type="submit" className={s.btnPrimary} disabled={pending}>
            {pending ? 'جارٍ الحفظ' : 'حفظ الرابط'}
          </button>
          <button type="button" className={s.btn} onClick={onClose}>
            إلغاء
          </button>
        </div>
      </form>
    </Dialog>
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
}: {
  links: LinkItem[];
  live: Clicks;
  setLinks: (fn: (list: LinkItem[]) => LinkItem[]) => void;
  href: (p: Page, param?: string) => string;
  go: (p: Page, param?: string) => void;
  notify: (text: string) => void;
}) {
  const [editing, setEditing] = useState<LinkItem | 'new' | null>(null);
  const [removing, setRemoving] = useState<LinkItem | null>(null);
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
      <div className={s.spread}>
        <div>
          <h1 className={r.h1}>روابطك</h1>
          <p className={r.lede}>
            {fmt(visible)} من {fmt(links.length)} تظهر للزوار الآن. اسحب المقبض أو استخدم الأسهم لترتيبها.
          </p>
        </div>
        <button type="button" className={`${s.btnPrimary} ${r.addBtn}`} onClick={() => setEditing('new')}>
          <Icon name="plus" />
          أضف رابطاً
        </button>
      </div>
      <input type="search" className={s.input} value={query} onChange={(e) => setQuery(e.target.value)} placeholder="ابحث في العناوين" aria-label="ابحث في الروابط" />
      {links.length === 0 ? (
        <Empty icon="link" title="صفحتك بلا روابط" hint="أضف أول رابط ليظهر في المعاينة." />
      ) : list.length === 0 ? (
        <Empty
          icon="search"
          title="لا نتائج لهذا البحث"
          action={
            <button type="button" className={s.btn} onClick={() => setQuery('')}>
              مسح البحث
            </button>
          }
        />
      ) : (
        <ol className={r.cards}>
          {list.map((l) => {
            const index = links.indexOf(l);
            const status = statusOf(l, t0);
            const total = sum(lastDays(14).map((d) => dayClicks(l, d, live)));
            return (
              <li key={l.id} data-index={index} className={`${r.card} ${dragging === l.id ? r.dragging : ''} ${status !== 'live' ? r.off : ''}`}>
                <div className={r.order}>
                  <button type="button" className={r.icon} disabled={index === 0 || !!q} onClick={() => moveTo(l.id, index - 1)} aria-label={`انقل «${l.title}» للأعلى`}>
                    <Icon name="chevD" className={r.up} />
                  </button>
                  <button type="button" className={`${r.icon} ${r.handle}`} disabled={!!q} onPointerDown={(e) => startDrag(e, l.id)} aria-label={`اسحب «${l.title}» لتغيير ترتيبه`}>
                    <Icon name="grid" />
                  </button>
                  <button type="button" className={r.icon} disabled={index === links.length - 1 || !!q} onClick={() => moveTo(l.id, index + 1)} aria-label={`انقل «${l.title}» للأسفل`}>
                    <Icon name="chevD" />
                  </button>
                </div>
                <div className={r.cardBody}>
                  <div className={r.cardHead}>
                    <Icon name={l.icon} />
                    <strong>{l.title}</strong>
                    <Tag t={statusInfo[status].tone}>{statusInfo[status].label}</Tag>
                  </div>
                  <span className={r.url} dir="ltr">
                    {l.url}
                  </span>
                  {(l.from || l.to) && (
                    <span className={r.when}>
                      <Icon name="clock" size={14} />
                      {l.from ? `من ${gDate(l.from)}` : ''} {l.to ? `حتى ${gDate(l.to)}` : ''}
                    </span>
                  )}
                  <div className={r.cardFoot}>
                    <Link to={href('stats', l.id)} go={() => go('stats', l.id)} className={r.statLink}>
                      <Icon name="chart" size={15} />
                      {clicksText(total)} في 14 يوماً
                    </Link>
                    <span className={s.grow} />
                    <button
                      type="button"
                      role="switch"
                      aria-checked={l.on}
                      className={r.switch}
                      aria-label={`إظهار «${l.title}»`}
                      onClick={() => setLinks((all) => all.map((x) => (x.id === l.id ? { ...x, on: !x.on } : x)))}
                    >
                      <i />
                      <span>{l.on ? 'مفعّل' : 'متوقف'}</span>
                    </button>
                    <button type="button" className={r.icon} onClick={() => setEditing(l)} aria-label={`تعديل «${l.title}»`}>
                      <Icon name="edit" />
                    </button>
                    <button type="button" className={r.icon} onClick={() => setRemoving(l)} aria-label={`حذف «${l.title}»`}>
                      <Icon name="trash" />
                    </button>
                  </div>
                </div>
              </li>
            );
          })}
        </ol>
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
      {removing && (
        <Dialog title="حذف الرابط" onClose={() => setRemoving(null)}>
          <p className={r.lede}>سيُحذف «{removing.title}» مع سجل نقراته من هذه الصفحة.</p>
          <div className={s.row}>
            <button
              type="button"
              className={s.btnDanger}
              onClick={() => {
                setLinks((all) => all.filter((x) => x.id !== removing.id));
                setRemoving(null);
                notify('حُذف الرابط');
              }}
            >
              احذف الرابط
            </button>
            <button type="button" className={s.btn} onClick={() => setRemoving(null)}>
              إبقاؤه
            </button>
          </div>
        </Dialog>
      )}
    </>
  );
}

/* ───────── صفحة المظهر ───────── */
function Choice<T extends string>({ label, options, value, onPick }: { label: string; options: Record<T, string>; value: T; onPick: (v: T) => void }) {
  return (
    <div className={r.block}>
      <h2 className={r.h2}>{label}</h2>
      <div className={s.segmented} role="group" aria-label={label}>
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
      <div>
        <h1 className={r.h1}>مظهر الصفحة</h1>
        <p className={r.lede}>كل تغيير يظهر فوراً في المعاينة ويُحفظ تلقائياً.</p>
      </div>
      <div className={r.block}>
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
      <div>
        <h1 className={r.h1}>حسابك</h1>
        <p className={r.lede}>الاسم والنبذة واسم المستخدم كما يراها زوارك.</p>
      </div>
      <form
        className={`${r.block} ${s.stack}`}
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
        <label className={s.field}>
          <span>الاسم</span>
          <input className={s.input} value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} aria-invalid={!!errors.name} />
          {errors.name && <em className={r.error}>{errors.name}</em>}
        </label>
        <label className={s.field}>
          <span>اسم المستخدم</span>
          <input className={s.input} dir="ltr" value={form.handle} onChange={(e) => setForm({ ...form, handle: e.target.value.toLowerCase() })} aria-invalid={!!errors.handle} />
          {errors.handle && <em className={r.error}>{errors.handle}</em>}
        </label>
        <label className={s.field}>
          <span>النبذة ({fmt(form.bio.length)} من 90)</span>
          <textarea className={s.input} value={form.bio} onChange={(e) => setForm({ ...form, bio: e.target.value })} aria-invalid={!!errors.bio} />
          {errors.bio && <em className={r.error}>{errors.bio}</em>}
        </label>
        <button type="submit" className={s.btnPrimary} disabled={pending || bad || !dirty}>
          {pending ? 'جارٍ الحفظ' : 'حفظ التغييرات'}
        </button>
      </form>
    </>
  );
}

/* ───────── صفحة النقرات ───────── */
function Chart({ days, values }: { days: string[]; values: number[] }) {
  const max = Math.max(1, ...values);
  const w = 640 / days.length;
  return (
    <figure className={r.chart}>
      <svg viewBox="0 0 640 220" role="img" aria-label={`النقرات اليومية، المجموع ${fmt(sum(values))} وأعلى يوم ${fmt(max)}`}>
        {values.map((v, i) => {
          const h = (v / max) * 180;
          return (
            <g key={days[i]}>
              <rect x={i * w + w * 0.18} y={196 - h} width={w * 0.64} height={Math.max(h, 2)} rx={6} className={days[i] === t0 ? r.barToday : r.barDay}>
                <title>{`${gDate(days[i])}: ${fmt(v)}`}</title>
              </rect>
              <text x={i * w + w / 2} y={190 - h} textAnchor="middle" className={r.barValue}>
                {v}
              </text>
              <text x={i * w + w / 2} y={214} textAnchor="middle" className={r.barDate}>
                {Number(days[i].slice(8))}
              </text>
            </g>
          );
        })}
      </svg>
      <figcaption>
        من {gDate(days[0])} إلى {gDate(days[days.length - 1])}. العمود الداكن هو اليوم.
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
        <Empty
          icon="search"
          title="ربما حُذف هذا الرابط"
          action={
            <Link to={href('stats')} go={() => go('stats')} className={s.btnPrimary}>
              عرض كل النقرات
            </Link>
          }
        />
      </>
    );
  }
  const days = lastDays(range);
  const scope = one ? [one] : links;
  const values = days.map((d) => sum(scope.map((l) => dayClicks(l, d, live))));
  const total = sum(values);
  const ranked = links.map((l) => ({ l, n: sum(days.map((d) => dayClicks(l, d, live))) })).sort((a, b) => b.n - a.n);
  const top = Math.max(1, ranked[0]?.n ?? 0);
  const fromPreview = sum(scope.map((l) => sum(days.map((d) => live[l.id]?.[d] ?? 0))));
  return (
    <>
      <div className={s.spread}>
        <h1 className={r.h1}>{one ? one.title : 'نقرات روابطك'}</h1>
        <div className={s.segmented} role="group" aria-label="المدة">
          {([7, 14] as const).map((n) => (
            <button key={n} type="button" aria-pressed={range === n} onClick={() => setRange(n)}>
              {n === 7 ? '7 أيام' : '14 يوماً'}
            </button>
          ))}
        </div>
      </div>
      {one && (
        <Link to={href('stats')} go={() => go('stats')} className={r.statLink}>
          <Icon name="arrowR" size={16} />
          كل الروابط
        </Link>
      )}
      <div className={r.hero}>
        <p>
          <strong className={s.num}>{fmt(total)}</strong>
          <span>نقرة خلال {range === 7 ? '7 أيام' : '14 يوماً'}</span>
        </p>
        <span>
          اليوم {fmt(values[values.length - 1])}، ومن المعاينة {fmt(fromPreview)}. الأرقام السابقة بيانات تجريبية.
        </span>
      </div>
      {total === 0 ? <Empty icon="chart" title="لا نقرات بعد" hint="اضغط الرابط في معاينة الهاتف لتظهر أول نقرة." /> : <Chart days={days} values={values} />}
      {!one && (
        <div className={r.block}>
          <h2 className={r.h2}>الترتيب حسب النقرات</h2>
          {ranked.length === 0 ? (
            <Empty icon="link" title="لا توجد روابط لقياسها" />
          ) : (
            <ol className={r.rank}>
              {ranked.map(({ l, n }) => (
                <li key={l.id}>
                  <Link to={href('stats', l.id)} go={() => go('stats', l.id)} className={r.rankRow}>
                    <span className={r.rankTitle}>{l.title}</span>
                    <span className={s.num}>{fmt(n)}</span>
                    <span className={r.meter} aria-hidden="true">
                      <i style={{ transform: `scaleX(${n / top})` }} />
                    </span>
                  </Link>
                </li>
              ))}
            </ol>
          )}
        </div>
      )}
    </>
  );
}

/* ───────── المشاركة ───────── */
function Code({ text }: { text: string }) {
  const n = 21;
  const finder = (x: number, y: number) => x < 8 && y < 8;
  const cells = [];
  for (let y = 0; y < n; y++)
    for (let x = 0; x < n; x++) {
      if (finder(x, y) || finder(n - 1 - x, y) || finder(x, n - 1 - y)) continue;
      if (hash(`${text}:${x * 37 + y * 101}`) % 7 < 3) cells.push(<rect key={`${x}-${y}`} x={x} y={y} width={0.92} height={0.92} rx={0.3} />);
    }
  return (
    <svg className={r.code} viewBox="-1 -1 23 23" role="img" aria-label="رمز زخرفي للعرض فقط، لا يمكن مسحه">
      {cells}
      {[
        [0, 0],
        [14, 0],
        [0, 14],
      ].map(([x, y]) => (
        <g key={`${x}${y}`}>
          <rect x={x + 0.5} y={y + 0.5} width={6} height={6} rx={1.6} fill="none" stroke="currentColor" strokeWidth={1} />
          <rect x={x + 2} y={y + 2} width={3} height={3} rx={0.8} />
        </g>
      ))}
    </svg>
  );
}

function Share({ profile, onClose, notify }: { profile: Profile; onClose: () => void; notify: (text: string, tone?: 'ok' | 'err') => void }) {
  const address = `rabit.test/${profile.handle}`;
  const captions = {
    short: `كل روابطي في مكان واحد: ${address}`,
    warm: `أهلاً، أنا ${profile.name}. تجد متجري وورشي هنا: ${address}`,
  };
  const [tone, setTone] = useState<keyof typeof captions>('short');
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
      <div className={s.stack}>
        <Code text={profile.handle} />
        <p className={r.note}>الرمز والعنوان للعرض فقط ولا يفتحان صفحة حقيقية.</p>
        <div className={r.address}>
          <span dir="ltr">{address}</span>
          <button type="button" className={s.btnPrimary} onClick={() => copy(address, 'نُسخ العنوان')}>
            <Icon name="copy" />
            نسخ العنوان
          </button>
        </div>
        <div className={s.segmented} role="group" aria-label="صيغة الرسالة">
          <button type="button" aria-pressed={tone === 'short'} onClick={() => setTone('short')}>
            مختصرة
          </button>
          <button type="button" aria-pressed={tone === 'warm'} onClick={() => setTone('warm')}>
            ودودة
          </button>
        </div>
        <p className={r.caption}>{captions[tone]}</p>
        <div className={s.row}>
          <button type="button" className={s.btn} onClick={() => copy(captions[tone], 'نُسخت الرسالة')}>
            نسخ الرسالة
          </button>
          <button type="button" className={s.btn} onClick={onClose}>
            تم
          </button>
        </div>
      </div>
    </Dialog>
  );
}

/* ───────── التطبيق ───────── */
export default function Rabit() {
  const { page, param, go, href } = useRoute('rabit', pages, pages[0]);
  const [links, setLinks] = usePersisted<LinkItem[]>('rabit:links', seedLinks);
  const [profile, setProfile] = usePersisted<Profile>('rabit:profile', seedProfile);
  const [look, setLook] = usePersisted<Look>('rabit:look', seedLook);
  const [live, setLive] = usePersisted<Clicks>('rabit:clicks', {});
  const [sharing, setSharing] = useState(false);
  const [view, setView] = useState<'edit' | 'preview'>('edit');
  const [toast, notify] = useToast();
  useTitle(`${pageLabel[page]} — رابط`);

  const click = (l: LinkItem, day: string) => {
    if (day !== t0) return notify('هذه معاينة لتاريخ آخر، لم تُحتسب النقرة', 'err');
    setLive((c) => ({ ...c, [l.id]: { ...c[l.id], [t0]: (c[l.id]?.[t0] ?? 0) + 1 } }));
    notify(`سُجلت نقرة على «${l.title}»`);
  };
  const split = page !== 'stats';

  return (
    <div className={r.theme}>
      <header className={r.top}>
        <Link to={href('links')} go={() => go('links')} className={r.brand}>
          <span className={r.mark} aria-hidden="true">
            <Icon name="link" size={20} />
          </span>
          رابط
        </Link>
        <nav className={r.nav} aria-label="أقسام رابط">
          {pages.map((p) => (
            <Link key={p} to={href(p)} go={() => go(p)} current={page === p} className={r.navLink}>
              <Icon name={pageIcon[p]} size={17} />
              {pageLabel[p]}
            </Link>
          ))}
        </nav>
        <button type="button" className={`${s.btnPrimary} ${r.shareBtn}`} onClick={() => setSharing(true)}>
          <Icon name="share" />
          مشاركة
        </button>
      </header>

      {split && (
        <div className={r.viewSwitch}>
          <div className={s.segmented} role="group" aria-label="التحرير أو المعاينة">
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
          {page === 'links' && <LinksEditor links={links} live={live} setLinks={setLinks} href={href} go={go} notify={notify} />}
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

      {sharing && <Share profile={profile} onClose={() => setSharing(false)} notify={notify} />}
      <Toast toast={toast} />
    </div>
  );
}
