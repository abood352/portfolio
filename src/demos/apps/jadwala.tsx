import '@fontsource/ibm-plex-sans-arabic/400.css';
import '@fontsource/ibm-plex-sans-arabic/500.css';
import '@fontsource/ibm-plex-sans-arabic/600.css';
import '@fontsource/noto-kufi-arabic/700.css';
import { useEffect, useRef, useState, type FormEvent, type InputHTMLAttributes, type PointerEvent as ReactPointerEvent } from 'react';
import { arCount, gDate, timeLabel, usePending } from '../gulf';
import { Icon, type IconName } from '../icons';
import { addDays, todayIso, uid, usePersisted, useRoute, useStartBlank, useTitle, useToast } from '../kit';
import { Dialog, Link, Toast } from '../ui';
import x from './jadwala.module.css';

type NetId = 'sada' | 'adasa' | 'mawja' | 'multaqa';
type Status = 'draft' | 'review' | 'changes' | 'scheduled' | 'published';
interface Note { who: string; text: string; date: string; }
interface Post { id: string; text: string; nets: NetId[]; date: string; time: number; status: Status; media: string; log: Note[]; ref: string; }
interface Media { id: string; name: string; tag: string; art: number; tone: number; src?: string; }
interface Team { business: string; writer: string; approver: string; own: boolean; }
interface Draft { text: string; nets: NetId[]; date: string; time: number; media: string; }

const NETS: Record<NetId, { name: string; limit: number; needsMedia: boolean; shape: string; kind: string }> = {
  sada: { name: 'X', limit: 280, needsMedia: false, shape: x.circle, kind: 'تغريدة' },
  adasa: { name: 'إنستغرام', limit: 2200, needsMedia: true, shape: x.square, kind: 'صورة مربعة' },
  mawja: { name: 'تيك توك', limit: 2200, needsMedia: true, shape: x.triangle, kind: 'فيديو طولي' },
  multaqa: { name: 'لينكدإن', limit: 3000, needsMedia: false, shape: x.diamond, kind: 'صفحة الشركة' },
};
const NET_IDS = Object.keys(NETS) as NetId[];
const STATUS: Record<Status, { label: string; icon: IconName; cls: string }> = {
  draft: { label: 'مسودة', icon: 'edit', cls: x.stDraft },
  review: { label: 'ينتظر الاعتماد', icon: 'clock', cls: x.stReview },
  changes: { label: 'مطلوب تعديل', icon: 'alert', cls: x.stChanges },
  scheduled: { label: 'مجدول', icon: 'check', cls: x.stScheduled },
  published: { label: 'منشور', icon: 'send', cls: x.stPublished },
};
const LATE = { label: 'فات موعده', icon: 'alert' as IconName, cls: x.stChanges };
const ARTS = [x.art0, x.art1, x.art2, x.art3];
const TONES = [x.roast, x.cream, x.olive, x.charcoal];
const HOURS = [540, 720, 900, 1080, 1260];
const TIMES = Array.from({ length: 29 }, (_, i) => 480 + i * 30);
const WEEKDAYS = ['الأحد', 'الاثنين', 'الثلاثاء', 'الأربعاء', 'الخميس', 'الجمعة', 'السبت'];
const SAMPLE_TEAM: Team = { business: 'محمصة سحابة', writer: 'ريم الحربي', approver: 'نورة العتيبي', own: false };

const weekday = (iso: string) => new Date(`${iso}T00:00:00`).getDay();
// the times this team usually posts at
const USUAL = [1260, 1080, 720];
const nowMinutes = () => new Date().getHours() * 60 + new Date().getMinutes();
const isPast = (date: string, time: number) => date < todayIso() || (date === todayIso() && time <= nowMinutes());
const statusOf = (p: Post) => (p.status === 'scheduled' && isPast(p.date, p.time) ? LATE : STATUS[p.status]);
const byWhen = (a: Post, b: Post) => a.date.localeCompare(b.date) || a.time - b.time;
const postsCount = (n: number) => arCount(n, 'منشور واحد', 'منشوران', 'منشورات', 'منشوراً');

const seedMedia = (): Media[] => [
  { id: 'm1', name: 'IMG_2291 رف الأكياس', tag: 'منتجات', art: 2, tone: 1 },
  { id: 'm2', name: 'لاتيه الهيل 04', tag: 'عروض', art: 0, tone: 0 },
  { id: 'm3', name: 'IMG_2307 الطاولة الطويلة', tag: 'المكان', art: 0, tone: 2 },
  { id: 'm4', name: 'كيس قوجي 250', tag: 'منتجات', art: 1, tone: 2 },
  { id: 'm5', name: 'بوستر أمسية الخميس', tag: 'فعاليات', art: 1, tone: 3 },
  { id: 'm6', name: 'ورشة V60 لقطة اليدين', tag: 'فعاليات', art: 0, tone: 1 },
  { id: 'm7', name: 'منيو الشتاء v3', tag: 'عروض', art: 3, tone: 3 },
  { id: 'm8', name: 'باب فرع النرجس ليلاً', tag: 'المكان', art: 2, tone: 3 },
];

// days from today to the next given weekday (0 = Sunday), never today
const until = (day: number) => ((day - weekday(todayIso()) + 6) % 7) + 1;

function seedPosts(): Post[] {
  const t = todayIso();
  const thu = until(4);
  const sat = until(6);
  const { writer, approver } = SAMPLE_TEAM;
  const second = 'سلمان الدوسري';
  const rows: [number, number, Status, NetId[], string, string, string, string][] = [
    [-9, 574, 'published', ['sada', 'adasa'], 'm1', writer, 'كتبت النسخة الأولى', 'إثيوبيا قوجي 250 جم بـ68 ر.س. التحميص يوم الأحد.'],
    [-6, 1093, 'published', ['mawja'], 'm6', second, 'رفع المقطع والكابشن', 'ليش يطلع التقطير مر يوم وحامض يوم؟ الطحنة قبل أي شيء.'],
    [-4, 988, 'published', ['adasa'], 'm3', writer, 'بدلت الصورة', 'الطاولة الطويلة صارت تكفي ثمانية، وتحتها أفياش للابتوب.'],
    [-1, 727, 'published', ['sada', 'multaqa'], '', second, 'أضاف الدوام', 'مطلوب باريستا لفرع النرجس، دوام مسائي 4 م إلى 12 ص. خبرة سنة على الأقل.'],
    [-1, 1260, 'review', ['sada'], '', second, 'أرسلها للاعتماد', 'اليوم نفد الكرواسون بدري. بكرة الكمية أكبر، من 7 ص.'],
    [1, 990, 'scheduled', ['sada', 'adasa'], 'm2', writer, 'حدثت السعر', 'لاتيه الهيل رجع.\nمن 7 ص حتى 11 م، 19 ر.س.\n\nفرع النرجس\n#قهوة_مختصة #الرياض #لاتيه_الهيل'],
    [until(5), 1080, 'review', ['adasa', 'mawja'], 'm7', writer, 'اعتمدي الخصم قبل الجمعة لو سمحتي', 'خصم 15% على أكياس البن الجمعة والسبت، في الفرع والمتجر.'],
    [2, 720, 'draft', ['multaqa'], '', second, 'مسودة، تنقصها أرقام التحميص', 'كيف رتبنا جدول التحميص وقللنا الأكياس الراجعة خلال ستة أشهر.'],
    [thu, 720, 'scheduled', ['mawja'], 'm5', writer, 'أضفت البوستر', 'أمسية الخميس 9 م: قهوة وحكايات من المزارع. 20 مقعداً فقط.'],
    [4, 900, 'changes', ['sada'], '', writer, 'أرسلتها للاعتماد', 'وصل محصول الموسم الجديد.'],
    [6, 1080, 'review', ['adasa', 'multaqa'], 'm4', second, 'صور الكيس وأرفقها', 'من المزرعة إلى الفنجان: محصول قوجي في أربع محطات.'],
    [9, 1260, 'scheduled', ['sada', 'adasa'], '', writer, 'أرفقت صورة الباب', 'فرع النرجس يستقبلكم حتى 12 ص طوال الأسبوع.'],
    [sat, 510, 'draft', ['adasa'], '', writer, 'السعر لم يتأكد بعد', 'ورشة التقطير المنزلي يوم السبت 10 ص. المقعد 120 ر.س شامل الأدوات.'],
  ];
  return rows.map(([offset, time, status, nets, media, by, said, text], i) => {
    const log: Note[] = [{ who: by, text: said, date: addDays(t, Math.min(offset, 0) - 2) }];
    if (status === 'changes') log.push({ who: approver, text: 'السعر ناقص، ووزن الكيس؟ لا تنشريه قبل وصول الشحنة', date: addDays(t, -1) });
    if (status === 'scheduled' || status === 'published') log.push({ who: approver, text: i % 2 ? 'تمام، جدولوه' : 'معتمد', date: addDays(t, Math.min(offset, 0) - 1) });
    // only image-free networks may stay without a picture once scheduled
    const picture = status === 'scheduled' && !media && nets.includes('adasa') ? 'm8' : media;
    return { id: `p${i + 1}`, ref: `SHB-${String(412 + i).padStart(4, '0')}`, text, nets, date: addDays(t, offset), time, status, media: picture, log };
  });
}

const pages = ['calendar', 'compose', 'post', 'approvals', 'queue', 'library'] as const;
type Page = (typeof pages)[number];
const pageTitle: Record<Page, string> = { calendar: 'التقويم', compose: 'منشور جديد', post: 'تفاصيل المنشور', approvals: 'الموافقات', queue: 'طابور النشر', library: 'مكتبة الوسائط' };
type Href = (p: Page, param?: string) => string;
type Go = (p: Page, param?: string) => void;
type Show = (text: string, tone?: 'ok' | 'err') => void;
interface Nav { href: Href; go: Go; show: Show; team: Team; copy: (text: string, done: string) => void; }
const newRef = () => `SHB-${String(500 + Math.floor(Math.random() * 9000)).padStart(4, '0')}`;

// bare-key shortcuts stay quiet while typing or while a dialog is open
function useKey(code: string, fn: () => void) {
  const latest = useRef(fn);
  useEffect(() => {
    latest.current = fn;
  });
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.code !== code || e.ctrlKey || e.metaKey || e.altKey || e.repeat) return;
      if ((e.target as HTMLElement).closest?.('input, textarea, select, [contenteditable]') || document.querySelector('[role="dialog"]')) return;
      e.preventDefault();
      latest.current();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [code]);
}

function Blank({ title, hint, action }: { title: string; hint?: string; action?: React.ReactNode }) {
  return (
    <div className={x.blank}>
      <p>{title}</p>
      {hint && <small>{hint}</small>}
      {action}
    </div>
  );
}

function Shapes({ nets }: { nets: NetId[] }) {
  return (
    <span className={x.shapes} role="img" aria-label={nets.map((n) => NETS[n].name).join('، ')}>
      {nets.map((n) => (
        <i key={n} className={NETS[n].shape} />
      ))}
    </span>
  );
}

function StatusPill({ post }: { post: Post }) {
  const st = statusOf(post);
  return (
    <span className={`${x.status} ${st.cls}`}>
      <Icon name={st.icon} size={13} />
      {st.label}
    </span>
  );
}

function Art({ media, className }: { media: Media | undefined; className?: string }) {
  if (!media) return <span className={`${x.art} ${x.artNone} ${className ?? ''}`} aria-hidden="true" />;
  if (media.src) return <img className={`${x.art} ${x.upload} ${className ?? ''}`} src={media.src} alt={media.name} />;
  return (
    <span className={`${x.art} ${ARTS[media.art]} ${TONES[media.tone]} ${className ?? ''}`} role="img" aria-label={media.name}>
      <i />
      <b />
    </span>
  );
}

function PostRow({ post, media, nav, children }: { post: Post; media: Media[]; nav: Nav; children?: React.ReactNode }) {
  return (
    <li className={x.postRow}>
      <Art media={media.find((m) => m.id === post.media)} className={x.thumb} />
      <div className={x.grow}>
        <Link to={nav.href('post', post.id)} go={() => nav.go('post', post.id)} className={x.rowText}>{post.text}</Link>
        <div className={x.meta}>
          <Shapes nets={post.nets} />
          <span>{gDate(post.date, { weekday: 'long', day: 'numeric', month: 'short' })}</span>
          <span>{timeLabel(post.time)}</span>
          <span className={x.num}>{post.ref}</span>
          <StatusPill post={post} />
        </div>
      </div>
      {children && <div className={x.rowActions}>{children}</div>}
    </li>
  );
}

/* ───────── التقويم ───────── */
function Calendar({ posts, media, nav, move }: { posts: Post[]; media: Media[]; nav: Nav; move: (id: string, date: string) => void }) {
  const today = todayIso();
  const [mode, setMode] = useState<'month' | 'week'>('month');
  const [offset, setOffset] = useState(0);
  const [day, setDay] = useState(today);
  const [net, setNet] = useState<NetId | 'all'>('all');
  const [over, setOver] = useState('');
  const drag = useRef<{ id: string; x: number; y: number; moved: boolean } | null>(null);
  const dragged = useRef(false);
  useKey('KeyT', () => {
    setOffset(0);
    setDay(todayIso());
  });
  const shown = posts.filter((p) => net === 'all' || p.nets.includes(net)).sort(byWhen);

  const [ty, tm] = today.split('-').map(Number);
  const first = new Date(Date.UTC(ty, tm - 1 + (mode === 'month' ? offset : 0), 1)).toISOString().slice(0, 10);
  const monthStart = addDays(first, -new Date(first).getUTCDay());
  const weekStart = addDays(today, -weekday(today) + offset * 7);
  const inMonth = (iso: string) => iso.slice(0, 7) === first.slice(0, 7);
  const cellCount = Array.from({ length: 6 }, (_, w) => inMonth(addDays(monthStart, w * 7))).filter((v, i) => v || i === 0).length * 7;
  const days = Array.from({ length: mode === 'month' ? cellCount : 7 }, (_, i) => addDays(mode === 'month' ? monthStart : weekStart, i));
  const heading = mode === 'month' ? gDate(first, { month: 'long', year: 'numeric' }) : `${gDate(days[0])} إلى ${gDate(days[6])}`;

  const dayAt = (e: ReactPointerEvent) => document.elementFromPoint(e.clientX, e.clientY)?.closest<HTMLElement>('[data-day]')?.dataset.day ?? '';
  const dragProps = (p: Post) =>
    p.status === 'published'
      ? {}
      : {
          onPointerDown: (e: ReactPointerEvent<HTMLSpanElement>) => {
            if (e.button !== 0) return;
            dragged.current = false;
            drag.current = { id: p.id, x: e.clientX, y: e.clientY, moved: false };
          },
          onPointerMove: (e: ReactPointerEvent<HTMLSpanElement>) => {
            const d = drag.current;
            if (!d) return;
            if (!d.moved && Math.hypot(e.clientX - d.x, e.clientY - d.y) > 6) {
              d.moved = true;
              e.currentTarget.setPointerCapture(e.pointerId);
            }
            if (d.moved) setOver(dayAt(e));
          },
          onPointerUp: (e: ReactPointerEvent<HTMLSpanElement>) => {
            const d = drag.current;
            drag.current = null;
            setOver('');
            if (!d?.moved) return;
            dragged.current = true;
            const target = dayAt(e);
            if (target && target !== p.date) move(d.id, target);
          },
          onPointerCancel: () => {
            drag.current = null;
            setOver('');
          },
        };

  const chip = (p: Post) => (
    <span key={p.id} className={x.chipWrap} {...dragProps(p)}>
      <Link to={nav.href('post', p.id)} go={() => nav.go('post', p.id)} className={`${x.chip} ${statusOf(p).cls}`}>
        <span className={x.chipBody}>
          <span className={x.chipMeta}>
            <Icon name={statusOf(p).icon} size={11} />
            <span className={x.num}>{timeLabel(p.time)}</span>
            <Shapes nets={p.nets} />
          </span>
          <span className={x.chipText}>{p.text}</span>
          <span className={x.srOnly}>{statusOf(p).label}</span>
        </span>
      </Link>
    </span>
  );

  const copyPlan = () => {
    const from = addDays(today, -weekday(today));
    const to = addDays(from, 6);
    const plan = posts.filter((p) => p.date >= from && p.date <= to).sort(byWhen);
    if (!plan.length) return nav.show('لا منشورات هذا الأسبوع', 'err');
    const lines = plan.map((p) => `${WEEKDAYS[weekday(p.date)]} ${gDate(p.date)}، ${timeLabel(p.time)}\n${p.nets.map((n) => NETS[n].name).join('، ')} | ${statusOf(p).label}\n${p.text}`);
    nav.copy(`خطة النشر، ${nav.team.business}\n\n${lines.join('\n\n')}`, 'نُسخت خطة الأسبوع');
  };

  const agenda = shown.filter((p) => p.date === day);
  const reset = (m: 'month' | 'week') => {
    setMode(m);
    setOffset(0);
  };

  return (
    <div className={x.calLayout}>
      <section className={x.calMain}>
        <div className={x.calHead}>
          <h1 className={x.monthName}>{heading}</h1>
          <div className={x.stepper}>
            <button type="button" className={x.iconBtn} onClick={() => setOffset(offset - 1)} aria-label="السابق"><Icon name="chevR" size={16} /></button>
            <button type="button" className={x.btn} onClick={() => { setOffset(0); setDay(today); }}>اليوم <kbd>T</kbd></button>
            <button type="button" className={x.iconBtn} onClick={() => setOffset(offset + 1)} aria-label="التالي"><Icon name="chevL" size={16} /></button>
          </div>
          <div className={x.segmented}>
            <button type="button" aria-pressed={mode === 'month'} onClick={() => reset('month')}>شهر</button>
            <button type="button" aria-pressed={mode === 'week'} onClick={() => reset('week')}>أسبوع</button>
          </div>
          <div className={x.segmented} role="group" aria-label="تصفية حسب الشبكة">
            <button type="button" aria-pressed={net === 'all'} onClick={() => setNet('all')}>كل الشبكات</button>
            {NET_IDS.map((n) => (
              <button key={n} type="button" aria-pressed={net === n} onClick={() => setNet(n)}>
                <i className={NETS[n].shape} />
                {NETS[n].name}
              </button>
            ))}
          </div>
          <button type="button" className={`${x.btn} ${x.copyPlan}`} onClick={copyPlan}>انسخ خطة الأسبوع</button>
        </div>

        {!posts.length && (
          <Blank title="التقويم فاضي" action={<Link to={nav.href('compose')} go={() => nav.go('compose')} className={x.btnPrimary}>أضف أول منشور</Link>} />
        )}

        <div
          className={mode === 'week' ? x.scrollX : undefined}
          onDragStart={(e) => e.preventDefault()}
          onClickCapture={(e) => {
            if (!dragged.current) return;
            dragged.current = false;
            e.preventDefault();
            e.stopPropagation();
          }}
        >
          {mode === 'month' ? (
            <div className={x.month}>
              {WEEKDAYS.map((w) => (
                <span key={w} className={x.weekday}>{w}</span>
              ))}
              {days.map((d) => {
                const list = shown.filter((p) => p.date === d);
                return (
                  <div key={d} data-day={d} className={`${x.cell} ${inMonth(d) ? '' : x.outside} ${d === day ? x.selected : ''} ${d === over ? x.over : ''}`}>
                    <button type="button" className={`${x.dayNum} ${d === today ? x.today : ''}`} onClick={() => setDay(d)} aria-pressed={d === day} aria-label={`${gDate(d)}، ${list.length ? postsCount(list.length) : 'لا منشورات'}`}>
                      {Number(d.slice(8))}
                    </button>
                    <div className={x.chips}>
                      {list.slice(0, 2).map(chip)}
                      {list.length > 2 && (
                        <button type="button" className={x.more} onClick={() => setDay(d)}>+{list.length - 2} أخرى</button>
                      )}
                    </div>
                    <span className={x.dots} aria-hidden="true">
                      {list.slice(0, 3).map((p) => (
                        <i key={p.id} className={`${NETS[p.nets[0]].shape} ${statusOf(p).cls}`} />
                      ))}
                    </span>
                  </div>
                );
              })}
            </div>
          ) : (
            <div className={x.week}>
              <span />
              {days.map((d) => (
                <span key={d} className={`${x.weekHead} ${d === today ? x.weekToday : ''}`}>{WEEKDAYS[weekday(d)]} <b className={x.num}>{Number(d.slice(8))}</b></span>
              ))}
              {HOURS.map((h, hi) => (
                <div key={h} className={x.weekRow}>
                  <span className={x.hour}>{timeLabel(h)}</span>
                  {days.map((d) => {
                    const list = shown.filter((p) => p.date === d && HOURS.reduce((a, v, i) => (p.time >= v ? i : a), 0) === hi);
                                        return (
                      <div key={d} data-day={d} className={`${x.slot} ${d === over ? x.over : ''}`}>
                        {list.map(chip)}
                        {d >= today && !list.length && (
                          <Link to={nav.href('compose', `d-${d}-${h}`)} go={() => nav.go('compose', `d-${d}-${h}`)} className={x.addSlot}>
                            <Icon name="plus" size={14} />
                            <span className={x.srOnly}>منشور يوم {gDate(d)} عند {timeLabel(h)}</span>
                          </Link>
                        )}
                      </div>
                    );
                  })}
                </div>
              ))}
            </div>
          )}
        </div>
      </section>

      <aside className={x.agenda} aria-label="منشورات اليوم المحدد">
        <h2>{gDate(day, { weekday: 'long', day: 'numeric', month: 'long' })}</h2>
        {agenda.length ? (
          <ul className={x.postList}>
            {agenda.map((p) => (
              <PostRow key={p.id} post={p} media={media} nav={nav} />
            ))}
          </ul>
        ) : (
          <Blank title="لا منشورات في هذا اليوم" hint={day < today ? 'يوم مضى.' : 'لا شيء مجدول.'} />
        )}
        {day >= today && (
          <>
            <h3>أوقاتكم المعتادة</h3>
            <div className={x.times}>
              {USUAL.map((t) => (
                <Link key={t} to={nav.href('compose', `d-${day}-${t}`)} go={() => nav.go('compose', `d-${day}-${t}`)} className={x.time}>
                  <b>{timeLabel(t)}</b>
                  <span>منشور جديد</span>
                </Link>
              ))}
            </div>
          </>
        )}
      </aside>
    </div>
  );
}

/* ───────── المحرر والمعاينات ───────── */
function DateField({ value, ...props }: InputHTMLAttributes<HTMLInputElement> & { value: string }) {
  return (
    <span className={x.dateWrap}>
      <input {...props} type="date" className={`${x.input} ${x.dateInput}`} value={value} />
      {value && <span className={x.dateText} aria-hidden="true">{gDate(value, { day: 'numeric', month: 'long', year: 'numeric' })}</span>}
    </span>
  );
}

function Preview({ net, draft, media, brand }: { net: NetId; draft: Draft; media: Media | undefined; brand: string }) {
  const text = draft.text.trim() || 'اكتب نص المنشور ليظهر هنا.';
  const head = (
    <div className={x.pvHead}>
      <span className={x.avatar} aria-hidden="true">{brand.replace(/^محمصة /, '').charAt(0)}</span>
      <span>
        <b>{brand}</b>
        <small>{gDate(draft.date)} عند {timeLabel(draft.time)}</small>
      </span>
    </div>
  );
  if (net === 'mawja')
    return (
      <div className={x.pvTall}>
        <Art media={media} className={x.pvFill} />
        <div className={x.pvOverlay}>
          <b>{brand}</b>
          <p>{text}</p>
        </div>
        <div className={x.pvSide} aria-hidden="true">
          <Icon name="heart" />
          <Icon name="message" />
          <Icon name="share" />
        </div>
      </div>
    );
  return (
    <div className={`${x.pv} ${net === 'multaqa' ? x.pvPro : ''}`}>
      {head}
      {net === 'adasa' && <Art media={media} className={x.pvSquare} />}
      <p>{text}</p>
      {net !== 'adasa' && media && <Art media={media} className={x.pvWide} />}
      <div className={x.pvActions} aria-hidden="true">
        <span><Icon name="heart" size={15} /> إعجاب</span>
        <span><Icon name="message" size={15} /> رد</span>
        <span><Icon name="share" size={15} /> مشاركة</span>
      </div>
    </div>
  );
}

function Compose({ initial, editing, scheduled, media, onSave, nav }: { initial: Draft; editing: boolean; scheduled: boolean; media: Media[]; onSave: (d: Draft, status: Status) => void; nav: Nav }) {
  const today = todayIso();
  const [draft, setDraft] = useState(initial);
  const [preview, setPreview] = useState<NetId>(initial.nets[0] ?? 'sada');
  const [tried, setTried] = useState(false);
  const [pending, run] = usePending();
  const set = (patch: Partial<Draft>) => setDraft((d) => ({ ...d, ...patch }));
  const shownNet = draft.nets.includes(preview) ? preview : (draft.nets[0] ?? 'sada');

  const errors = {
    nets: draft.nets.length ? '' : 'اختر شبكة واحدة على الأقل.',
    text: !draft.text.trim()
      ? 'اكتب نص المنشور.'
      : draft.nets.filter((n) => draft.text.length > NETS[n].limit).map((n) => `النص أطول من حد ${NETS[n].name}.`).join(' '),
    media: !draft.media && draft.nets.some((n) => NETS[n].needsMedia) ? 'الشبكات المختارة تحتاج صورة من المكتبة.' : '',
    date: !draft.date ? 'اختر تاريخ النشر.' : isPast(draft.date, draft.time) ? 'الموعد مضى، اختر وقتاً قادماً.' : '',
  };
  const invalid = Object.values(errors).some(Boolean);

  const submit = (e: FormEvent) => {
    e.preventDefault();
    setTried(true);
    if (invalid) return nav.show('راجع الحقول المعلّمة', 'err');
    run(() => onSave(draft, 'review'));
  };
  const saveDraft = () => {
    if (!draft.text.trim() || !draft.nets.length) {
      setTried(true);
      return nav.show('اكتب نصاً واختر شبكة قبل حفظ المسودة', 'err');
    }
    onSave({ ...draft, date: draft.date || today }, 'draft');
  };
  const err = (msg: string) => tried && msg && <em className={x.error}>{msg}</em>;

  return (
    <div className={x.page}>
      <h1 className={x.title}>{editing ? 'تعديل المنشور' : 'منشور جديد'}</h1>
      <div className={x.composeGrid}>
        <form
          className={x.panel}
          onSubmit={submit}
          noValidate
          onKeyDown={(e) => {
            if ((e.ctrlKey || e.metaKey) && (e.code === 'Enter' || e.code === 'NumpadEnter')) {
              e.preventDefault();
              e.currentTarget.requestSubmit();
            }
          }}
        >
          <fieldset className={x.fieldset}>
            <legend>أين يُنشر</legend>
            <div className={x.netPick}>
              {NET_IDS.map((n) => {
                const on = draft.nets.includes(n);
                return (
                  <label key={n} className={x.netBtn}>
                    <input type="checkbox" checked={on} onChange={() => { set({ nets: on ? draft.nets.filter((v) => v !== n) : [...draft.nets, n] }); if (!on) setPreview(n); }} />
                    <i className={NETS[n].shape} />
                    <b>{NETS[n].name}</b>
                    <small>{NETS[n].kind}</small>
                  </label>
                );
              })}
            </div>
            {err(errors.nets)}
          </fieldset>

          <label className={x.field}>
            <span>الكابشن</span>
            <textarea className={x.input} rows={5} value={draft.text} onChange={(e) => set({ text: e.target.value })} aria-invalid={tried && !!errors.text} placeholder="نص المنشور والوسوم" />
          </label>
          <div className={x.limits}>
            {draft.nets.map((n) => {
              const left = NETS[n].limit - draft.text.length;
              return (
                <span key={n} className={left < 0 ? x.limitOver : undefined}>
                  <i className={NETS[n].shape} />
                  {left < 0 ? 'تجاوزت' : 'بقي'} <span className={x.num}>{Math.abs(left)}</span>
                </span>
              );
            })}
          </div>
          {err(errors.text)}

          <fieldset className={x.fieldset}>
            <legend>الصورة</legend>
            <div className={x.mediaStrip}>
              <button type="button" className={x.pick} aria-pressed={!draft.media} onClick={() => set({ media: '' })}>بلا صورة</button>
              {media.map((m) => (
                <button key={m.id} type="button" className={x.pick} aria-pressed={draft.media === m.id} onClick={() => set({ media: m.id })} aria-label={m.name}>
                  <Art media={m} className={x.pickArt} />
                </button>
              ))}
            </div>
            {err(errors.media)}
          </fieldset>

          <div className={x.formGrid}>
            <label className={x.field}>
              <span>التاريخ</span>
              <DateField value={draft.date} min={today} onChange={(e) => set({ date: e.target.value })} />
            </label>
            <label className={x.field}>
              <span>الوقت</span>
              <select className={x.input} value={draft.time} onChange={(e) => set({ time: Number(e.target.value) })}>
                {(TIMES.includes(draft.time) ? TIMES : [...TIMES, draft.time].sort((a, b) => a - b)).map((t) => (
                  <option key={t} value={t}>{timeLabel(t)}</option>
                ))}
              </select>
            </label>
          </div>
          {err(errors.date)}
          {draft.date && (
            <div className={x.suggest}>
              <span>
                <Icon name="clock" size={14} /> أوقاتكم المعتادة
              </span>
              {USUAL.map((t) => (
                <button key={t} type="button" aria-pressed={draft.time === t} onClick={() => set({ time: t })}>{timeLabel(t)}</button>
              ))}
            </div>
          )}

          <div className={x.formActions}>
            <button type="submit" className={x.btnPrimary} disabled={pending}>
              <Icon name="send" size={16} />
              {pending ? 'جارٍ الإرسال…' : 'أرسل للموافقة'}
              {!pending && <kbd>Ctrl+Enter</kbd>}
            </button>
            <button type="button" className={x.btn} onClick={saveDraft} disabled={pending}>{scheduled ? 'أرجعه مسودة' : 'احفظ مسودة'}</button>
          </div>
        </form>

        <section className={x.previewCol} aria-label="معاينة المنشور">
          <div className={x.segmented}>
            {draft.nets.map((n) => (
              <button key={n} type="button" aria-pressed={shownNet === n} onClick={() => setPreview(n)}>
                <i className={NETS[n].shape} />
                {NETS[n].name}
              </button>
            ))}
          </div>
          {draft.nets.length ? (
            <Preview net={shownNet} draft={draft} media={media.find((m) => m.id === draft.media)} brand={nav.team.business} />
          ) : (
            <Blank title="لا معاينة بعد" hint="اختر شبكة لترى شكل المنشور عليها." />
          )}
        </section>
      </div>
    </div>
  );
}

/* ───────── صفحة المنشور ───────── */
function PostPage({ post, media, nav, update, move, remove, publish }: { post: Post; media: Media[]; nav: Nav; update: (p: Post) => void; move: (id: string, date: string, time?: number) => void; remove: (id: string) => void; publish: (id: string) => void }) {
  const [note, setNote] = useState('');
  const [error, setError] = useState('');
  const [confirm, setConfirm] = useState(false);
  const locked = post.status === 'published';
  const item = media.find((m) => m.id === post.media);
  const step = post.status === 'published' ? 3 : post.status === 'scheduled' ? 2 : post.status === 'review' ? 1 : 0;
  const push = (status: Status, who: string, text: string) => update({ ...post, status, log: [...post.log, { who, text, date: todayIso() }] });

  const reject = () => {
    if (!note.trim()) return setError('اكتب ما المطلوب تعديله.');
    push('changes', nav.team.approver, note.trim());
    setNote('');
    setError('');
    nav.show('أُعيد المنشور للتعديل');
  };
  const approve = () => {
    if (isPast(post.date, post.time)) return nav.show('الموعد مضى، غيّر التاريخ أو الوقت', 'err');
    push('scheduled', nav.team.approver, note.trim() || 'معتمد');
    setNote('');
    setError('');
    nav.show('اعتُمد وجُدول');
  };

  return (
    <div className={x.page}>
      <Link to={nav.href('calendar')} go={() => nav.go('calendar')} className={x.back}><Icon name="arrowR" size={16} /> التقويم</Link>
      <div className={x.pageHead}>
        <h1 className={x.title}>منشور {post.ref}</h1>
        <StatusPill post={post} />
      </div>
      <ol className={x.flow} aria-label="مسار الموافقة">
        {['كتابة', 'موافقة', 'مجدول', 'منشور'].map((label, i) => (
          <li key={label} className={i <= step ? x.done : undefined} aria-current={i === step ? 'step' : undefined}>{label}</li>
        ))}
      </ol>
      <div className={x.composeGrid}>
        <div className={x.panel}>
          <p className={x.body}>{post.text}</p>
          <div className={x.meta}>
            <Shapes nets={post.nets} />
            <span>{post.nets.map((n) => NETS[n].name).join('، ')}</span>
          </div>
          <div className={x.formGrid}>
            <label className={x.field}>
              <span>تاريخ النشر</span>
              <DateField value={post.date} min={todayIso()} disabled={locked} onChange={(e) => e.target.value && move(post.id, e.target.value)} />
            </label>
            <label className={x.field}>
              <span>الوقت</span>
              <select className={x.input} value={post.time} disabled={locked} onChange={(e) => move(post.id, post.date, Number(e.target.value))}>
                {(TIMES.includes(post.time) ? TIMES : [...TIMES, post.time].sort((a, b) => a - b)).map((t) => (
                  <option key={t} value={t}>{timeLabel(t)}</option>
                ))}
              </select>
            </label>
          </div>

          {post.status === 'scheduled' && (
            <div className={`${x.formActions} ${x.handoff}`}>
              <button type="button" className={x.btnPrimary} onClick={() => nav.copy(post.text, 'نُسخ الكابشن')}>انسخ للنشر</button>
              <button type="button" className={x.btn} onClick={() => publish(post.id)}>علّمه منشوراً</button>
            </div>
          )}

          {post.status === 'review' && (
            <div className={x.review}>
              <label className={x.field}>
                <span>ملاحظة الاعتماد</span>
                <textarea className={x.input} rows={3} value={note} onChange={(e) => { setNote(e.target.value); setError(''); }} aria-invalid={!!error} />
              </label>
              {error && <em className={x.error}>{error}</em>}
              <div className={x.formActions}>
                <button type="button" className={x.btnPrimary} onClick={approve}><Icon name="check" size={16} /> وافق وجدول</button>
                <button type="button" className={x.btn} onClick={reject}>اطلب تعديلاً</button>
              </div>
            </div>
          )}
          <div className={x.formActions}>
            {!locked && (
              <Link to={nav.href('compose', post.id)} go={() => nav.go('compose', post.id)} className={x.btn}><Icon name="edit" size={16} /> عدّل</Link>
            )}
            {(post.status === 'draft' || post.status === 'changes') && (
              <button type="button" className={x.btn} onClick={() => { push('review', nav.team.writer, 'أرسله للاعتماد'); nav.show('أُرسل للاعتماد'); }}>أرسل للاعتماد</button>
            )}
            <button type="button" className={x.btnDanger} onClick={() => setConfirm(true)}><Icon name="trash" size={16} /> احذف</button>
          </div>

          <h2 className={x.sub}>سجل المنشور</h2>
          <div className={x.tableWrap}>
            <table className={x.log}>
              <thead>
                <tr><th scope="col">التاريخ</th><th scope="col">من</th><th scope="col">الملاحظة</th></tr>
              </thead>
              <tbody>
                {[...post.log].reverse().map((l, i) => (
                  <tr key={post.log.length - i}>
                    <td>{gDate(l.date)}</td>
                    <td>{l.who}</td>
                    <td>{l.text}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
        <div className={x.previewCol}>
          {post.nets.map((n) => (
            <div key={n}>
              <h2 className={x.sub}><i className={NETS[n].shape} /> على {NETS[n].name}</h2>
              <Preview net={n} draft={post} media={item} brand={nav.team.business} />
            </div>
          ))}
        </div>
      </div>
      {confirm && (
        <Dialog title="حذف المنشور" onClose={() => setConfirm(false)}>
          <p>يُحذف من التقويم والطابور مع سجله.</p>
          <div className={x.formActions}>
            <button type="button" className={x.btnDanger} onClick={() => remove(post.id)}>احذف المنشور</button>
            <button type="button" className={x.btn} onClick={() => setConfirm(false)}>تراجع</button>
          </div>
        </Dialog>
      )}
    </div>
  );
}

/* ───────── الموافقات ───────── */
function Approvals({ posts, media, nav, approve, reject }: { posts: Post[]; media: Media[]; nav: Nav; approve: (id: string) => void; reject: (id: string, note: string) => void }) {
  const [rejecting, setRejecting] = useState('');
  const [note, setNote] = useState('');
  const send = (e: FormEvent) => {
    e.preventDefault();
    if (!note.trim()) return nav.show('اكتب المطلوب تعديله', 'err');
    reject(rejecting, note.trim());
    setRejecting('');
    setNote('');
  };
  const [tab, setTab] = useState<'review' | 'changes' | 'draft'>('review');
  const list = posts.filter((p) => p.status === tab).sort(byWhen);
  return (
    <div className={x.page}>
      <h1 className={x.title}>الموافقات</h1>
      <div className={x.segmented}>
        {(['review', 'changes', 'draft'] as const).map((t) => (
          <button key={t} type="button" aria-pressed={tab === t} onClick={() => setTab(t)}>{STATUS[t].label} ({posts.filter((p) => p.status === t).length})</button>
        ))}
      </div>
      {list.length ? (
        <ul className={x.postList}>
          {list.map((p) => (
            <PostRow key={p.id} post={p} media={media} nav={nav}>
              {tab === 'review' && (
                <button type="button" className={x.btnPrimary} onClick={() => approve(p.id)}>وافق</button>
              )}
              {tab === 'review' && (
                <button type="button" className={x.btn} aria-expanded={rejecting === p.id} onClick={() => { setRejecting(rejecting === p.id ? '' : p.id); setNote(''); }}>اطلب تعديلاً</button>
              )}
              {tab === 'review' && rejecting === p.id && (
                <form className={x.rejectForm} onSubmit={send}>
                  <input className={x.input} aria-label={`المطلوب تعديله في ${p.ref}`} placeholder="وش المطلوب تعديله؟" value={note} onChange={(e) => setNote(e.target.value)} />
                  <button type="submit" className={x.btn}>أرسل</button>
                </form>
              )}
              <Link to={nav.href('post', p.id)} go={() => nav.go('post', p.id)} className={x.btn}>{tab === 'review' ? 'راجع' : 'افتح'}</Link>
            </PostRow>
          ))}
        </ul>
      ) : (
        <Blank title={tab === 'review' ? 'لا شيء ينتظر الاعتماد' : tab === 'changes' ? 'لا تعديلات مطلوبة' : 'لا مسودات'} action={<Link to={nav.href('compose')} go={() => nav.go('compose')} className={x.btn}>اكتب منشوراً</Link>} />
      )}
    </div>
  );
}

/* ───────── الطابور ───────── */
function Queue({ posts, media, nav, slots, setSlots, publish, swap, fill }: { posts: Post[]; media: Media[]; nav: Nav; slots: number[]; setSlots: (v: number[]) => void; publish: (id: string) => void; swap: (a: Post, b: Post) => void; fill: () => void }) {
  const [query, setQuery] = useState('');
  const queued = posts.filter((p) => p.status === 'scheduled').sort(byWhen);
  const list = queued.filter((p) => `${p.ref} ${p.text} ${p.nets.map((n) => NETS[n].name).join(' ')} ${gDate(p.date, { weekday: 'long', day: 'numeric', month: 'long' })}`.toLowerCase().includes(query.trim().toLowerCase()));
  const drafts = posts.filter((p) => p.status === 'draft').length;
  const searching = !!query.trim();
  const search = useRef<HTMLInputElement>(null);
  useKey('Slash', () => search.current?.focus());
  const today = todayIso();
  const now = nowMinutes();
  // every day from today to the last queued one (a week at least), after any overdue days
  const lastDate = queued.length ? queued[queued.length - 1].date : today;
  const ahead: string[] = [];
  for (let d = today; d <= lastDate || ahead.length < 7; d = addDays(d, 1)) ahead.push(d);
  const overdue = [...new Set(queued.filter((p) => p.date < today).map((p) => p.date))];
  type Line = { time: number; post?: Post; now?: boolean };
  const days = [...overdue, ...ahead]
    .map((date) => {
      const lines: Line[] = list.filter((p) => p.date === date).map((post) => ({ time: post.time, post }));
      if (!searching && date >= today) {
        for (const time of slots) if (!posts.some((p) => p.date === date && p.time === time && (p.status === 'scheduled' || p.status === 'published'))) lines.push({ time });
      }
      if (!searching && date === today) lines.push({ time: now, now: true });
      lines.sort((a, b) => a.time - b.time);
      return { date, lines };
    })
    .filter((d) => d.lines.length);
  return (
    <div className={x.page}>
      <h1 className={x.title}>طابور النشر</h1>
      <div className={x.queueGrid}>
        <section>
          <div className={x.toolbar}>
            <label className={x.search}>
              <Icon name="search" size={16} />
              <span className={x.srOnly}>ابحث في الطابور</span>
              <input ref={search} className={x.input} value={query} onChange={(e) => setQuery(e.target.value)} placeholder="نص، شبكة، يوم أو رقم" />
              <kbd>/</kbd>
            </label>
            <span className={x.total}>{queued.length ? `${postsCount(queued.length)} في الطابور` : 'الطابور فاضي'}</span>
          </div>
          {!queued.length && !searching && <Blank title="لا منشورات مجدولة" />}
          {searching && !list.length ? (
            <Blank title="لا نتائج مطابقة" action={<button type="button" className={x.btn} onClick={() => setQuery('')}>امسح البحث</button>} />
          ) : (
            <div className={x.sheet}>
              {days.map(({ date, lines }) => (
                <section key={date}>
                  <h2>{date === today ? 'اليوم، ' : ''}{gDate(date, { weekday: 'long', day: 'numeric', month: 'long' })}</h2>
                  <ol>
                    {lines.map((line) => {
                      const p = line.post;
                      if (line.now)
                        return (
                          <li key="now" className={x.nowLine}>
                            <span className={x.gutter}>{timeLabel(line.time)}</span>
                            <span>الآن</span>
                          </li>
                        );
                      if (!p)
                        return (
                          <li key={`free-${line.time}`} className={x.free}>
                            <span className={x.gutter}>{timeLabel(line.time)}</span>
                            {isPast(date, line.time) ? (
                              <span className={x.freeText}>خالٍ</span>
                            ) : (
                              <Link to={nav.href('compose', `d-${date}-${line.time}`)} go={() => nav.go('compose', `d-${date}-${line.time}`)} className={x.freeText}>
                                خالٍ<span className={x.srOnly}>، اكتب منشوراً لهذا الموعد</span>
                              </Link>
                            )}
                          </li>
                        );
                      const i = queued.indexOf(p);
                      return (
                        <li key={p.id}>
                          <span className={x.gutter}>{timeLabel(p.time)}</span>
                          <div className={x.grow}>
                            <Link to={nav.href('post', p.id)} go={() => nav.go('post', p.id)} className={x.rowText}>{p.text}</Link>
                            <div className={x.meta}>
                              <Shapes nets={p.nets} />
                              <span className={x.num}>{p.ref}</span>
                              <StatusPill post={p} />
                              {!media.some((m) => m.id === p.media) && <span>بلا صورة</span>}
                            </div>
                          </div>
                          <div className={x.rowActions}>
                            <button type="button" className={x.iconBtn} disabled={i === 0} onClick={() => swap(p, queued[i - 1])} aria-label="قدّم موعده">
                              <span className={x.up}><Icon name="down" size={16} /></span>
                            </button>
                            <button type="button" className={x.iconBtn} disabled={i === queued.length - 1} onClick={() => swap(p, queued[i + 1])} aria-label="أخّر موعده">
                              <Icon name="down" size={16} />
                            </button>
                            <button type="button" className={x.btn} onClick={() => publish(p.id)}>علّمه منشوراً</button>
                          </div>
                        </li>
                      );
                    })}
                  </ol>
                </section>
              ))}
            </div>
          )}
        </section>
        <aside className={x.panel}>
          <h2 className={x.sub}>أوقات الطابور اليومية</h2>
          {HOURS.map((h) => (
            <label key={h} className={x.toggle}>
              <input type="checkbox" checked={slots.includes(h)} onChange={() => setSlots(slots.includes(h) ? slots.filter((v) => v !== h) : [...slots, h].sort((a, b) => a - b))} />
              {timeLabel(h)}
            </label>
          ))}
          {!slots.length && <em className={x.error}>اختر وقتاً واحداً على الأقل لملء الطابور.</em>}
          <button type="button" className={x.btnPrimary} onClick={fill} disabled={!slots.length || !drafts}>وزّع المسودات</button>
          <p className={x.hint}>{drafts ? arCount(drafts, 'مسودة واحدة', 'مسودتان', 'مسودات', 'مسودة') : 'لا مسودات لتوزيعها.'}</p>
        </aside>
      </div>
    </div>
  );
}

/* ───────── المكتبة ───────── */
// resize an uploaded photo so it fits in browser storage
async function shrink(file: File) {
  const bitmap = await createImageBitmap(file);
  const scale = Math.min(1, 800 / Math.max(bitmap.width, bitmap.height));
  const canvas = document.createElement('canvas');
  canvas.width = Math.round(bitmap.width * scale);
  canvas.height = Math.round(bitmap.height * scale);
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('canvas unavailable');
  ctx.fillStyle = '#fff';
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
  bitmap.close();
  return canvas.toDataURL('image/jpeg', 0.8);
}

function Library({ media, posts, nav, add, remove }: { media: Media[]; posts: Post[]; nav: Nav; add: (m: Media) => boolean; remove: (id: string) => void }) {
  const [query, setQuery] = useState('');
  const [tag, setTag] = useState('الكل');
  const [doomed, setDoomed] = useState<Media | null>(null);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const picker = useRef<HTMLInputElement>(null);
  const list = media.filter((m) => (tag === 'الكل' || m.tag === tag) && m.name.includes(query.trim()));
  const usage = (id: string) => posts.filter((p) => p.media === id).length;
  const search = useRef<HTMLInputElement>(null);
  useKey('Slash', () => search.current?.focus());

  const upload = async (file: File | undefined) => {
    if (!file) return;
    setError('');
    setBusy(true);
    try {
      const src = await shrink(file);
      const name = file.name.replace(/\.[^.]+$/, '') || 'صورة';
      if (!add({ id: uid(), name, tag: tag === 'الكل' ? 'منتجات' : tag, art: 0, tone: 0, src })) {
        setError('مساحة المتصفح امتلأت. احذف صورة مرفوعة ثم أعد المحاولة.');
        return;
      }
      setQuery('');
      nav.show('رُفعت الصورة');
    } catch {
      setError('تعذرت قراءة الملف. اختر صورة JPG أو PNG.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className={x.page}>
      <div className={x.pageHead}>
        <h1 className={x.title}>مكتبة الوسائط</h1>
        <button type="button" className={x.btnPrimary} disabled={busy} onClick={() => picker.current?.click()}><Icon name="plus" size={16} /> {busy ? 'جارٍ الرفع…' : 'ارفع صورة'}</button>
        <input ref={picker} type="file" accept="image/*" hidden aria-label="ارفع صورة" onChange={(e) => { void upload(e.target.files?.[0]); e.target.value = ''; }} />
      </div>
      {error && <em className={x.error} role="alert">{error}</em>}
      <label className={x.search}>
        <Icon name="search" size={16} />
        <span className={x.srOnly}>ابحث في المكتبة</span>
        <input ref={search} className={x.input} value={query} onChange={(e) => setQuery(e.target.value)} placeholder="ابحث باسم الملف" />
        <kbd>/</kbd>
      </label>
      <div className={x.segmented}>
        {['الكل', 'منتجات', 'عروض', 'المكان', 'فعاليات'].map((t) => (
          <button key={t} type="button" aria-pressed={tag === t} onClick={() => setTag(t)}>{t}</button>
        ))}
      </div>
      {list.length ? (
        <div className={x.tableWrap}>
          <table className={x.files}>
            <thead>
              <tr><th scope="col">الصورة</th><th scope="col">الاسم</th><th scope="col">التصنيف</th><th scope="col">الاستخدام</th><th scope="col"><span className={x.srOnly}>إجراءات</span></th></tr>
            </thead>
            <tbody>
              {list.map((m) => (
                <tr key={m.id}>
                  <td><Art media={m} className={x.thumb} /></td>
                  <td><b>{m.name}</b></td>
                  <td>{m.tag}</td>
                  <td>{usage(m.id) ? postsCount(usage(m.id)) : 'لم تُستخدم'}</td>
                  <td>
                    <div className={x.rowActions}>
                      <Link to={nav.href('compose', `m-${m.id}`)} go={() => nav.go('compose', `m-${m.id}`)} className={x.btn}>انشرها</Link>
                      <button type="button" className={x.iconBtn} onClick={() => setDoomed(m)} aria-label={`احذف ${m.name}`}><Icon name="trash" size={16} /></button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : !media.length ? (
        <Blank title="المكتبة فاضية" hint="ارفع أول صورة من جهازك." />
      ) : (
        <Blank title="لا صور مطابقة" action={<button type="button" className={x.btn} onClick={() => { setQuery(''); setTag('الكل'); }}>امسح البحث</button>} />
      )}
      {doomed && (
        <Dialog title="حذف الصورة" onClose={() => setDoomed(null)}>
          <p>{usage(doomed.id) ? `الصورة «${doomed.name}» مستخدمة (${postsCount(usage(doomed.id))}). حذفها يزيلها من هناك.` : `تُحذف «${doomed.name}» من المكتبة.`}</p>
          <div className={x.formActions}>
            <button type="button" className={x.btnDanger} onClick={() => { remove(doomed.id); setDoomed(null); }}>احذف الصورة</button>
            <button type="button" className={x.btn} onClick={() => setDoomed(null)}>تراجع</button>
          </div>
        </Dialog>
      )}
    </div>
  );
}

const NAV: { id: Page; label: string; icon: IconName }[] = [
  { id: 'calendar', label: 'التقويم', icon: 'calendar' },
  { id: 'compose', label: 'اكتب', icon: 'edit' },
  { id: 'approvals', label: 'الموافقات', icon: 'check' },
  { id: 'queue', label: 'الطابور', icon: 'layers' },
  { id: 'library', label: 'المكتبة', icon: 'image' },
];

export default function Jadwala() {
  const { page, param, go, href } = useRoute('jadwala', pages, 'calendar');
  const [posts, setPosts] = usePersisted<Post[]>('jadwala:posts2', seedPosts);
  const [media, setMedia] = usePersisted<Media[]>('jadwala:media2', seedMedia);
  const [team, setTeam] = usePersisted<Team>('jadwala:team', SAMPLE_TEAM);
  const [slots, setSlots] = usePersisted<number[]>('jadwala:slots', [720, 1080, 1260]);
  const [toast, show] = useToast();
  const [undo, setUndo] = useState<{ label: string; run: () => void } | null>(null);
  const [setup, setSetup] = useState({ business: '', writer: '', approver: '' });
  useEffect(() => {
    if (!undo) return;
    const timer = setTimeout(() => setUndo(null), 8000);
    return () => clearTimeout(timer);
  }, [undo]);
  const copy = (text: string, done: string) => {
    const failed = () => show('تعذر النسخ، حدد النص وانسخه يدوياً', 'err');
    if (!navigator.clipboard) return failed();
    navigator.clipboard.writeText(text).then(() => show(done), failed);
  };
  const nav: Nav = { href, go, show, team, copy };
  useTitle(`${pageTitle[page]} | جدولة`);
  useKey('KeyN', () => go('compose'));
  const today = todayIso();
  const waiting = posts.filter((p) => p.status === 'review').length;

  const createAccount = (e: FormEvent) => {
    e.preventDefault();
    const next = { business: setup.business.trim(), writer: setup.writer.trim(), approver: setup.approver.trim(), own: true };
    if (!next.business || !next.writer || !next.approver) return show('عبّئ الحقول الثلاثة', 'err');
    setTeam(next);
    go('calendar');
  };
  useStartBlank(() => {
    const seededPosts = new Set(seedPosts().map((p) => p.id));
    const seededMedia = new Set(seedMedia().map((m) => m.id));
    setPosts((list) => list.filter((p) => !seededPosts.has(p.id)).map((p) => (seededMedia.has(p.media) ? { ...p, media: '' } : p)));
    setMedia((list) => list.filter((m) => !seededMedia.has(m.id)));
    // an account the visitor set up stays; otherwise the first-run form takes over
    if (!team.own) setTeam({ business: '', writer: '', approver: '', own: true });
    setUndo(null);
    go('calendar');
  });

  const update = (next: Post) => setPosts((list) => list.map((p) => (p.id === next.id ? next : p)));
  const when = (date: string, time: number) => `${gDate(date)} ${timeLabel(time)}`;
  const move = (id: string, date: string, time?: number) => {
    const post = posts.find((p) => p.id === id);
    if (!post) return;
    const at = time ?? post.time;
    if (date < today || (post.status === 'scheduled' && isPast(date, at))) return show('الموعد مضى، اختر وقتاً قادماً', 'err');
    update({ ...post, date, time: at, log: [...post.log, { who: team.writer, text: `نقل الموعد من ${when(post.date, post.time)} إلى ${when(date, at)}`, date: today }] });
    show(`نُقل إلى ${gDate(date)}`);
  };
  const remove = (id: string) => {
    const post = posts.find((p) => p.id === id);
    if (!post) return;
    setPosts((list) => list.filter((p) => p.id !== id));
    setUndo({ label: `حُذف ${post.ref}`, run: () => setPosts((list) => [...list, post]) });
    go('calendar');
  };
  const approve = (id: string) => {
    const post = posts.find((p) => p.id === id);
    if (!post) return;
    if (isPast(post.date, post.time)) return show('الموعد مضى، غيّر التاريخ أو الوقت', 'err');
    update({ ...post, status: 'scheduled', log: [...post.log, { who: team.approver, text: 'معتمد', date: today }] });
    show('اعتُمد ودخل الطابور');
  };
  const reject = (id: string, note: string) => {
    const post = posts.find((p) => p.id === id);
    if (!post) return;
    update({ ...post, status: 'changes', log: [...post.log, { who: team.approver, text: note, date: today }] });
    show('رجع للتعديل');
  };
  const publish = (id: string) => {
    const post = posts.find((p) => p.id === id);
    if (!post) return;
    update({ ...post, status: 'published', log: [...post.log, { who: team.writer, text: 'عُلّم منشوراً', date: today }] });
    setUndo({ label: `عُلّم ${post.ref} منشوراً`, run: () => update(post) });
  };
  const swap = (a: Post, b: Post) => {
    const moved = (p: Post, to: Post): Post => ({ ...p, date: to.date, time: to.time, log: [...p.log, { who: team.writer, text: `بدّل الموعد إلى ${when(to.date, to.time)}`, date: today }] });
    setPosts((list) => list.map((p) => (p.id === a.id ? moved(a, b) : p.id === b.id ? moved(b, a) : p)));
    show('تبدّل الموعدان');
  };
  const fill = () => {
    const ready = (p: Post) => p.status === 'draft' && !!p.text.trim() && p.nets.every((n) => p.text.length <= NETS[n].limit && (!!p.media || !NETS[n].needsMedia));
    const count = posts.filter(ready).length;
    const skipped = posts.filter((p) => p.status === 'draft').length - count;
    if (!count) return show('المسودات تنقصها صورة، أضفها أولاً', 'err');
    const taken = new Set(posts.filter((p) => p.status !== 'draft').map((p) => `${p.date}-${p.time}`));
    let d = 1;
    let i = 0;
    const next = posts.map((p): Post => {
      if (!ready(p)) return p;
      while (taken.has(`${addDays(today, d)}-${slots[i]}`)) {
        i = (i + 1) % slots.length;
        if (i === 0) d++;
      }
      const date = addDays(today, d);
      taken.add(`${date}-${slots[i]}`);
      return { ...p, date, time: slots[i], status: 'review', log: [...p.log, { who: team.writer, text: 'وزّعه على الطابور وأرسله للاعتماد', date: today }] };
    });
    setPosts(next);
    show(skipped ? `أُرسل ${postsCount(count)}، والباقي ينقصه صورة أو نصه أطول من الحد` : 'أُرسلت المسودات للاعتماد');
  };

  const notFound = (
    <div className={x.page}>
      <h1 className={x.title}>المنشور غير موجود</h1>
      <Blank title="ربما حُذف أو تغيّر رابطه" action={<Link to={href('calendar')} go={() => go('calendar')} className={x.btnPrimary}>ارجع إلى التقويم</Link>} />
    </div>
  );

  const compose = () => {
    const post = posts.find((p) => p.id === param);
    const slot = /^d-(\d{4}-\d{2}-\d{2})-(\d+)$/.exec(param);
    const fromMedia = param.startsWith('m-') ? media.find((m) => m.id === param.slice(2)) : undefined;
    if (param && !post && !fromMedia && (!slot || Number.isNaN(Date.parse(slot[1])))) return notFound;
    if (post?.status === 'published') return notFound;
    const date = slot ? slot[1] : addDays(today, 1);
    const initial: Draft = post
      ? { text: post.text, nets: post.nets, date: post.date, time: post.time, media: post.media }
      : { text: '', nets: ['sada', 'adasa'], date, time: slot ? Number(slot[2]) : USUAL[0], media: fromMedia?.id ?? '' };
    const save = (d: Draft, status: Status) => {
      const entry: Note = { who: team.writer, text: status === 'review' ? (post ? 'عدّله وأرسله للاعتماد' : 'أرسله للاعتماد') : post?.status === 'scheduled' ? 'ألغى الجدولة وأرجعه مسودة' : post ? 'عدّل المسودة' : 'بدأ مسودة', date: today };
      const id = post?.id ?? uid();
      setPosts((list) => (post ? list.map((p) => (p.id === id ? { ...p, ...d, status, log: [...p.log, entry] } : p)) : [...list, { ...d, id, ref: newRef(), status, log: [entry] }]));
      show(status === 'review' ? 'أُرسل للاعتماد' : 'حُفظت المسودة');
      go('post', id);
    };
    return <Compose key={param} initial={initial} editing={!!post} scheduled={post?.status === 'scheduled'} media={media} onSave={save} nav={nav} />;
  };

  const current = posts.find((p) => p.id === param);

  return (
    <div className={x.theme}>
      <header className={x.side}>
        <div className={x.brand}>
          <span className={x.logo} aria-hidden="true" />
          <span>
            <b>جدولة</b>
            <small>{team.business}</small>
          </span>
        </div>
        <nav className={x.nav} aria-label="أقسام التطبيق">
          {NAV.map((n) => (
            <Link key={n.id} to={href(n.id)} go={() => go(n.id)} current={page === n.id} className={x.navLink}>
              <Icon name={n.icon} size={17} />
              <span>{n.label}</span>
              {n.id === 'compose' && <kbd>N</kbd>}
              {n.id === 'approvals' && waiting > 0 && <em className={x.badge}>{waiting}</em>}
            </Link>
          ))}
        </nav>
        <ul className={x.legend} aria-label="رموز الشبكات">
          {NET_IDS.map((n) => (
            <li key={n}><i className={NETS[n].shape} /> {NETS[n].name}</li>
          ))}
        </ul>
      </header>
      <main className={x.main} key={page}>
        {!team.business ? (
          <div className={x.page}>
            <h1 className={x.title}>جهّز حسابك</h1>
            <form className={`${x.stack} ${x.setup}`} onSubmit={createAccount} noValidate>
              {([['business', 'اسم النشاط'], ['writer', 'من يكتب المنشورات'], ['approver', 'من يعتمدها']] as const).map(([key, label]) => (
                <label key={key} className={x.field}>
                  <span>{label}</span>
                  <input className={x.input} value={setup[key]} onChange={(e) => setSetup({ ...setup, [key]: e.target.value })} />
                </label>
              ))}
              <button type="submit" className={x.btnPrimary}>ابدأ</button>
            </form>
          </div>
        ) : (
          <>
            {page === 'calendar' && <Calendar posts={posts} media={media} nav={nav} move={move} />}
            {page === 'compose' && compose()}
            {page === 'post' && (current ? <PostPage key={current.id} post={current} media={media} nav={nav} update={update} move={move} remove={remove} publish={publish} /> : notFound)}
            {page === 'approvals' && <Approvals posts={posts} media={media} nav={nav} approve={approve} reject={reject} />}
            {page === 'queue' && <Queue posts={posts} media={media} nav={nav} slots={slots} setSlots={setSlots} publish={publish} swap={swap} fill={fill} />}
            {page === 'library' && (
              <Library
                media={media}
                posts={posts}
                nav={nav}
                add={(m) => {
                  // usePersisted swallows quota errors, so probe the write first
                  try {
                    localStorage.setItem('pf-demo:jadwala:probe', JSON.stringify([m, ...media]));
                    localStorage.removeItem('pf-demo:jadwala:probe');
                  } catch {
                    return false;
                  }
                  setMedia((list) => [m, ...list]);
                  return true;
                }}
                remove={(id) => {
                  const gone = media.find((m) => m.id === id);
                  const used = posts.filter((p) => p.media === id).map((p) => p.id);
                  if (!gone) return;
                  setMedia((list) => list.filter((m) => m.id !== id));
                  setPosts((list) => list.map((p) => (p.media === id ? { ...p, media: '' } : p)));
                  setUndo({
                    label: 'حُذفت الصورة',
                    run: () => {
                      setMedia((list) => [gone, ...list]);
                      setPosts((list) => list.map((p) => (used.includes(p.id) ? { ...p, media: id } : p)));
                    },
                  });
                }}
              />
            )}
          </>
        )}
      </main>
      {undo && (
        <div className={x.undoBar} role="status">
          <span>{undo.label}</span>
          <button type="button" onClick={() => { undo.run(); setUndo(null); }}>تراجع</button>
        </div>
      )}
      <div className={x.toastHost}>
        <Toast toast={toast} />
      </div>
    </div>
  );
}
