import '@fontsource/readex-pro/300.css';
import '@fontsource/readex-pro/400.css';
import '@fontsource/readex-pro/600.css';
import '@fontsource/reem-kufi/700.css';
import { useRef, useState, type FormEvent, type InputHTMLAttributes, type PointerEvent as ReactPointerEvent } from 'react';
import { arCount, Empty, gDate, timeLabel, usePending } from '../gulf';
import { Icon, type IconName } from '../icons';
import { addDays, todayIso, uid, usePersisted, useRoute, useTitle, useToast } from '../kit';
import { Dialog, Link, s, Toast } from '../ui';
import x from './jadwala.module.css';

type NetId = 'sada' | 'adasa' | 'mawja' | 'multaqa';
type Status = 'draft' | 'review' | 'changes' | 'scheduled' | 'published';
interface Note { who: string; text: string; date: string; }
interface Post { id: string; text: string; nets: NetId[]; date: string; time: number; status: Status; media: string; log: Note[]; }
interface Media { id: string; name: string; tag: string; art: number; tone: number; }
interface Draft { text: string; nets: NetId[]; date: string; time: number; media: string; }

const NETS: Record<NetId, { name: string; limit: number; needsMedia: boolean; shape: string; kind: string }> = {
  sada: { name: 'صدى', limit: 280, needsMedia: false, shape: x.circle, kind: 'تدوينات قصيرة' },
  adasa: { name: 'عدسة', limit: 1200, needsMedia: true, shape: x.square, kind: 'صور مربعة' },
  mawja: { name: 'موجة', limit: 150, needsMedia: true, shape: x.triangle, kind: 'مقاطع طولية' },
  multaqa: { name: 'ملتقى', limit: 1500, needsMedia: false, shape: x.diamond, kind: 'شبكة مهنية' },
};
const NET_IDS = Object.keys(NETS) as NetId[];
const STATUS: Record<Status, { label: string; icon: IconName; cls: string }> = {
  draft: { label: 'مسودة', icon: 'edit', cls: x.stDraft },
  review: { label: 'بانتظار الموافقة', icon: 'clock', cls: x.stReview },
  changes: { label: 'مطلوب تعديل', icon: 'alert', cls: x.stChanges },
  scheduled: { label: 'مجدول', icon: 'check', cls: x.stScheduled },
  published: { label: 'منشور', icon: 'send', cls: x.stPublished },
};
const ARTS = [x.art0, x.art1, x.art2, x.art3];
const ART_NAMES = ['شمس وتلال', 'أمواج', 'أقواس', 'رقعة هندسية'];
const TONES = [x.tone0, x.tone1, x.tone2, x.tone3];
const TONE_NAMES = ['بنفسجي', 'سماوي', 'رملي', 'ليلي'];
const HOURS = [540, 720, 900, 1080, 1260];
const TIMES = Array.from({ length: 29 }, (_, i) => 480 + i * 30);
const WEEKDAYS = ['الأحد', 'الاثنين', 'الثلاثاء', 'الأربعاء', 'الخميس', 'الجمعة', 'السبت'];
const BRAND = 'محمصة سحابة';

const weekday = (iso: string) => new Date(`${iso}T00:00:00`).getDay();
/** fictional engagement score, 0-100, stable per weekday and hour */
const score = (day: number, time: number) => {
  const base = [42, 30, 55, 68, 96][HOURS.indexOf(HOURS.reduce((a, h) => (Math.abs(h - time) < Math.abs(a - time) ? h : a), HOURS[0]))];
  return Math.min(98, base + ((day * 17 + 5) % 23) - (day === 5 && time < 720 ? 20 : 0));
};
const bestTimes = (iso: string) => [...HOURS].sort((a, b) => score(weekday(iso), b) - score(weekday(iso), a)).slice(0, 3);
const byWhen = (a: Post, b: Post) => a.date.localeCompare(b.date) || a.time - b.time;
const postsCount = (n: number) => arCount(n, 'منشور واحد', 'منشوران', 'منشورات', 'منشوراً');

const seedMedia = (): Media[] => [
  { id: 'm1', name: 'صباح المحمصة', tag: 'منتجات', art: 0, tone: 2 },
  { id: 'm2', name: 'قهوة باردة', tag: 'عروض', art: 1, tone: 1 },
  { id: 'm3', name: 'ركن القراءة', tag: 'المكان', art: 2, tone: 0 },
  { id: 'm4', name: 'محصول الموسم', tag: 'منتجات', art: 3, tone: 2 },
  { id: 'm5', name: 'مساء الخميس', tag: 'فعاليات', art: 0, tone: 3 },
  { id: 'm6', name: 'ورشة التقطير', tag: 'فعاليات', art: 2, tone: 1 },
  { id: 'm7', name: 'خصم نهاية الأسبوع', tag: 'عروض', art: 3, tone: 0 },
  { id: 'm8', name: 'واجهة الفرع', tag: 'المكان', art: 1, tone: 3 },
];

function seedPosts(): Post[] {
  const t = todayIso();
  const rows: [number, number, Status, NetId[], string, string][] = [
    [-9, 1260, 'published', ['sada', 'adasa'], 'm1', 'صباحكم يبدأ من الساعة 7. فنجان اليوم من محصول جبلي بنكهة الكاكاو.'],
    [-6, 1080, 'published', ['mawja'], 'm6', 'دقيقة واحدة نشرح فيها لماذا يختلف طعم التقطير بين يوم وآخر.'],
    [-3, 1260, 'published', ['adasa'], 'm3', 'الركن الهادئ صار أوسع. أحضر كتابك ونحن نتكفل بالباقي.'],
    [-1, 720, 'published', ['sada', 'multaqa'], '', 'نبحث عن محضّر قهوة ينضم إلى فريقنا في فرع الرياض.'],
    [0, 1260, 'scheduled', ['sada', 'adasa'], 'm2', 'الحر لا يزال هنا، والقهوة الباردة جاهزة من الصباح.'],
    [1, 1080, 'review', ['adasa', 'mawja'], 'm7', 'خصم 15% على أكياس البن طوال نهاية الأسبوع في الفرع والمتجر.'],
    [2, 720, 'draft', ['multaqa'], '', 'كيف رتبنا جدول التحميص لنقلل الهدر خلال ستة أشهر.'],
    [2, 1260, 'scheduled', ['mawja'], 'm5', 'أمسية الخميس: قهوة وحكايات من المزارع. المقاعد محدودة.'],
    [4, 900, 'changes', ['sada'], '', 'وصل محصول الموسم الجديد.'],
    [5, 1080, 'review', ['adasa', 'multaqa'], 'm4', 'من المزرعة إلى الفنجان: رحلة محصول هذا الموسم في أربع محطات.'],
    [8, 1260, 'scheduled', ['sada', 'adasa'], 'm8', 'فرعنا في حي النرجس يفتح أبوابه حتى منتصف الليل.'],
    [11, 720, 'draft', ['adasa'], 'm6', 'سجّل في ورشة التقطير المنزلي يوم السبت.'],
  ];
  return rows.map(([offset, time, status, nets, media, text], i) => ({
    id: `p${i + 1}`,
    text,
    nets,
    date: addDays(t, offset),
    time,
    status,
    media,
    log:
      status === 'changes'
        ? [{ who: 'نورة العتيبي', text: 'النص قصير. أضيفي اسم المحصول وموعد توفره.', date: addDays(t, -1) }]
        : [{ who: 'ريم الحربي', text: 'أُنشئ المنشور', date: addDays(t, Math.min(offset, 0) - 2) }],
  }));
}

const pages = ['calendar', 'compose', 'post', 'approvals', 'queue', 'library'] as const;
type Page = (typeof pages)[number];
const pageTitle: Record<Page, string> = { calendar: 'التقويم', compose: 'منشور جديد', post: 'تفاصيل المنشور', approvals: 'الموافقات', queue: 'طابور النشر', library: 'مكتبة الوسائط' };
type Href = (p: Page, param?: string) => string;
type Go = (p: Page, param?: string) => void;
type Show = (text: string, tone?: 'ok' | 'err') => void;
interface Nav { href: Href; go: Go; show: Show; }

function Shapes({ nets }: { nets: NetId[] }) {
  return (
    <span className={x.shapes} role="img" aria-label={nets.map((n) => NETS[n].name).join('، ')}>
      {nets.map((n) => (
        <i key={n} className={NETS[n].shape} />
      ))}
    </span>
  );
}

function StatusPill({ status }: { status: Status }) {
  const st = STATUS[status];
  return (
    <span className={`${x.pill} ${st.cls}`}>
      <Icon name={st.icon} size={13} />
      {st.label}
    </span>
  );
}

function Art({ media, className }: { media: Media | undefined; className?: string }) {
  if (!media) return <span className={`${x.art} ${x.artNone} ${className ?? ''}`} aria-hidden="true" />;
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
      <div className={s.grow}>
        <Link to={nav.href('post', post.id)} go={() => nav.go('post', post.id)} className={x.rowText}>{post.text}</Link>
        <div className={x.meta}>
          <Shapes nets={post.nets} />
          <span>{gDate(post.date, { weekday: 'long', day: 'numeric', month: 'short' })}</span>
          <span>{timeLabel(post.time)}</span>
          <StatusPill status={post.status} />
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
      <Link to={nav.href('post', p.id)} go={() => nav.go('post', p.id)} className={`${x.chip} ${STATUS[p.status].cls}`}>
        <Art media={media.find((m) => m.id === p.media)} className={x.chipArt} />
        <span className={x.chipBody}>
          <span className={x.chipMeta}>
            <Icon name={STATUS[p.status].icon} size={11} />
            <span className={s.num}>{timeLabel(p.time)}</span>
            <Shapes nets={p.nets} />
          </span>
          <span className={x.chipText}>{p.text}</span>
          <span className={x.srOnly}>{STATUS[p.status].label}</span>
        </span>
      </Link>
    </span>
  );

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
          <div className={x.calTools}>
            <button type="button" className={x.iconBtn} onClick={() => setOffset(offset - 1)} aria-label="السابق"><Icon name="chevR" /></button>
            <button type="button" className={`${s.btn} ${s.sm} ${x.tall}`} onClick={() => { setOffset(0); setDay(today); }}>اليوم</button>
            <button type="button" className={x.iconBtn} onClick={() => setOffset(offset + 1)} aria-label="التالي"><Icon name="chevL" /></button>
            <div className={`${s.segmented} ${x.tabs}`}>
              <button type="button" aria-pressed={mode === 'month'} onClick={() => reset('month')}>شهر</button>
              <button type="button" aria-pressed={mode === 'week'} onClick={() => reset('week')}>أسبوع</button>
            </div>
          </div>
        </div>
        <div className={x.filters}>
          <button type="button" className={x.filter} aria-pressed={net === 'all'} onClick={() => setNet('all')}>كل الشبكات</button>
          {NET_IDS.map((n) => (
            <button key={n} type="button" className={x.filter} aria-pressed={net === n} onClick={() => setNet(n)}>
              <i className={NETS[n].shape} />
              {NETS[n].name}
            </button>
          ))}
        </div>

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
                        <i key={p.id} className={`${NETS[p.nets[0]].shape} ${STATUS[p.status].cls}`} />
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
                <span key={d} className={`${x.weekHead} ${d === today ? x.weekToday : ''}`}>{WEEKDAYS[weekday(d)]} <b className={s.num}>{Number(d.slice(8))}</b></span>
              ))}
              {HOURS.map((h, hi) => (
                <div key={h} className={x.weekRow}>
                  <span className={x.hour}>{timeLabel(h)}</span>
                  {days.map((d) => {
                    const list = shown.filter((p) => p.date === d && HOURS.reduce((a, v, i) => (p.time >= v ? i : a), 0) === hi);
                    const best = bestTimes(d)[0] === h;
                    return (
                      <div key={d} data-day={d} className={`${x.slot} ${best ? x.best : ''} ${d === over ? x.over : ''}`}>
                        {best && (
                          <span className={x.bestTag}><Icon name="sparkle" size={11} /> أفضل وقت</span>
                        )}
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
        <p className={x.hint}>اسحب المنشور غير المنشور إلى يوم آخر، أو افتحه لتغيير موعده من صفحته.</p>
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
          <Empty icon="calendar" title="لا منشورات في هذا اليوم" hint={day < today ? 'هذا اليوم مضى.' : 'احجز وقتاً قبل أن يمر.'} />
        )}
        {day >= today && (
          <>
            <h3>أوقات يُقترح النشر فيها</h3>
            <div className={x.times}>
              {bestTimes(day).map((t) => (
                <Link key={t} to={nav.href('compose', `d-${day}-${t}`)} go={() => nav.go('compose', `d-${day}-${t}`)} className={x.time}>
                  <b>{timeLabel(t)}</b>
                  <span>تفاعل متوقع <span className={s.num}>{score(weekday(day), t)}%</span></span>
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
      <input {...props} type="date" className={`${s.input} ${x.dateInput}`} value={value} />
      {value && <span className={x.dateText} aria-hidden="true">{gDate(value, { day: 'numeric', month: 'long', year: 'numeric' })}</span>}
    </span>
  );
}

function Preview({ net, draft, media }: { net: NetId; draft: Draft; media: Media | undefined }) {
  const text = draft.text.trim() || 'اكتب نص المنشور ليظهر هنا.';
  const head = (
    <div className={x.pvHead}>
      <span className={x.avatar} aria-hidden="true">س</span>
      <span>
        <b>{BRAND}</b>
        <small>{gDate(draft.date)} عند {timeLabel(draft.time)}</small>
      </span>
    </div>
  );
  if (net === 'mawja')
    return (
      <div className={x.pvTall}>
        <Art media={media} className={x.pvFill} />
        <div className={x.pvOverlay}>
          <b>{BRAND}</b>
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

function Compose({ initial, editing, media, onSave, nav }: { initial: Draft; editing: boolean; media: Media[]; onSave: (d: Draft, status: Status) => void; nav: Nav }) {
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
    date: !draft.date ? 'اختر تاريخ النشر.' : draft.date < today ? 'التاريخ مضى، اختر اليوم أو بعده.' : '',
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
        <form className={x.panel} onSubmit={submit} noValidate>
          <fieldset className={x.fieldset}>
            <legend>أين يُنشر</legend>
            <div className={x.netPick}>
              {NET_IDS.map((n) => {
                const on = draft.nets.includes(n);
                return (
                  <button key={n} type="button" className={x.netBtn} aria-pressed={on} onClick={() => { set({ nets: on ? draft.nets.filter((v) => v !== n) : [...draft.nets, n] }); if (!on) setPreview(n); }}>
                    <i className={NETS[n].shape} />
                    <span>
                      <b>{NETS[n].name}</b>
                      <small>{NETS[n].kind}</small>
                    </span>
                    {on && <Icon name="check" size={16} />}
                  </button>
                );
              })}
            </div>
            {err(errors.nets)}
          </fieldset>

          <label className={s.field}>
            <span>نص المنشور</span>
            <textarea className={s.input} rows={5} value={draft.text} onChange={(e) => set({ text: e.target.value })} aria-invalid={tried && !!errors.text} placeholder="ماذا تريد أن يعرف متابعوك؟" />
          </label>
          <div className={x.limits}>
            {draft.nets.map((n) => {
              const left = NETS[n].limit - draft.text.length;
              return (
                <span key={n} className={left < 0 ? x.limitOver : undefined}>
                  <i className={NETS[n].shape} />
                  {left < 0 ? 'تجاوزت' : 'بقي'} <span className={s.num}>{Math.abs(left)}</span>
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

          <div className={s.formGrid}>
            <label className={s.field}>
              <span>التاريخ</span>
              <DateField value={draft.date} min={today} onChange={(e) => set({ date: e.target.value })} />
            </label>
            <label className={s.field}>
              <span>الوقت</span>
              <select className={s.input} value={draft.time} onChange={(e) => set({ time: Number(e.target.value) })}>
                {TIMES.map((t) => (
                  <option key={t} value={t}>{timeLabel(t)}</option>
                ))}
              </select>
            </label>
          </div>
          {err(errors.date)}
          {draft.date && (
            <div className={x.suggest}>
              <span>
                <Icon name="sparkle" size={14} /> الأفضل يوم {WEEKDAYS[weekday(draft.date)]}
              </span>
              {bestTimes(draft.date).map((t) => (
                <button key={t} type="button" aria-pressed={draft.time === t} onClick={() => set({ time: t })}>{timeLabel(t)}</button>
              ))}
            </div>
          )}

          <div className={x.formActions}>
            <button type="submit" className={s.btnPrimary} disabled={pending}>
              <Icon name="send" size={16} />
              {pending ? 'جارٍ الإرسال…' : 'أرسل للموافقة'}
            </button>
            <button type="button" className={s.btn} onClick={saveDraft} disabled={pending}>احفظ مسودة</button>
          </div>
        </form>

        <section className={x.previewCol} aria-label="معاينة المنشور">
          <div className={x.filters}>
            {draft.nets.map((n) => (
              <button key={n} type="button" className={x.filter} aria-pressed={shownNet === n} onClick={() => setPreview(n)}>
                <i className={NETS[n].shape} />
                {NETS[n].name}
              </button>
            ))}
          </div>
          {draft.nets.length ? (
            <Preview net={shownNet} draft={draft} media={media.find((m) => m.id === draft.media)} />
          ) : (
            <Empty icon="eye" title="لا معاينة بعد" hint="اختر شبكة لترى شكل المنشور عليها." />
          )}
        </section>
      </div>
    </div>
  );
}

/* ───────── صفحة المنشور ───────── */
function PostPage({ post, media, nav, update, move, remove }: { post: Post; media: Media[]; nav: Nav; update: (p: Post) => void; move: (id: string, date: string, time?: number) => void; remove: (id: string) => void }) {
  const [note, setNote] = useState('');
  const [error, setError] = useState('');
  const [confirm, setConfirm] = useState(false);
  const locked = post.status === 'published';
  const item = media.find((m) => m.id === post.media);
  const step = post.status === 'published' ? 3 : post.status === 'scheduled' ? 2 : post.status === 'review' ? 1 : 0;
  const push = (status: Status, who: string, text: string) => update({ ...post, status, log: [...post.log, { who, text, date: todayIso() }] });

  const reject = () => {
    if (!note.trim()) return setError('اكتب ما المطلوب تعديله.');
    push('changes', 'نورة العتيبي', note.trim());
    setNote('');
    setError('');
    nav.show('أُعيد المنشور للتعديل');
  };
  const approve = () => {
    if (post.date < todayIso()) return nav.show('موعد المنشور مضى، غيّر التاريخ أولاً', 'err');
    push('scheduled', 'نورة العتيبي', note.trim() || 'تمت الموافقة على النشر');
    setNote('');
    setError('');
    nav.show('تمت الموافقة وأصبح المنشور مجدولاً');
  };

  return (
    <div className={x.page}>
      <Link to={nav.href('calendar')} go={() => nav.go('calendar')} className={x.back}><Icon name="arrowR" size={16} /> التقويم</Link>
      <div className={x.pageHead}>
        <h1 className={x.title}>تفاصيل المنشور</h1>
        <StatusPill status={post.status} />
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
          <div className={s.formGrid}>
            <label className={s.field}>
              <span>تاريخ النشر</span>
              <DateField value={post.date} min={todayIso()} disabled={locked} onChange={(e) => e.target.value && move(post.id, e.target.value)} />
            </label>
            <label className={s.field}>
              <span>الوقت</span>
              <select className={s.input} value={post.time} disabled={locked} onChange={(e) => move(post.id, post.date, Number(e.target.value))}>
                {TIMES.map((t) => (
                  <option key={t} value={t}>{timeLabel(t)}</option>
                ))}
              </select>
            </label>
          </div>

          {post.status === 'review' && (
            <div className={x.review}>
              <label className={s.field}>
                <span>ملاحظة المراجِعة</span>
                <textarea className={s.input} rows={3} value={note} onChange={(e) => { setNote(e.target.value); setError(''); }} aria-invalid={!!error} />
              </label>
              {error && <em className={x.error}>{error}</em>}
              <div className={x.formActions}>
                <button type="button" className={s.btnPrimary} onClick={approve}><Icon name="check" size={16} /> وافق وجدول</button>
                <button type="button" className={s.btn} onClick={reject}>اطلب تعديلاً</button>
              </div>
            </div>
          )}
          <div className={x.formActions}>
            {!locked && (
              <Link to={nav.href('compose', post.id)} go={() => nav.go('compose', post.id)} className={s.btn}><Icon name="edit" size={16} /> عدّل</Link>
            )}
            {(post.status === 'draft' || post.status === 'changes') && (
              <button type="button" className={s.btn} onClick={() => { push('review', 'ريم الحربي', 'أُرسل للموافقة'); nav.show('أُرسل للموافقة'); }}>أرسل للموافقة</button>
            )}
            <button type="button" className={s.btnDanger} onClick={() => setConfirm(true)}><Icon name="trash" size={16} /> احذف</button>
          </div>

          <h2 className={x.sub}>سجل المنشور</h2>
          <ul className={x.log}>
            {[...post.log].reverse().map((l, i) => (
              <li key={post.log.length - i}>
                <b>{l.who}</b>
                <small>{gDate(l.date)}</small>
                <p>{l.text}</p>
              </li>
            ))}
          </ul>
        </div>
        <div className={x.previewCol}>
          {post.nets.map((n) => (
            <div key={n}>
              <h2 className={x.sub}><i className={NETS[n].shape} /> على {NETS[n].name}</h2>
              <Preview net={n} draft={post} media={item} />
            </div>
          ))}
        </div>
      </div>
      {confirm && (
        <Dialog title="حذف المنشور" onClose={() => setConfirm(false)}>
          <p>سيُحذف المنشور وسجله من التقويم والطابور.</p>
          <div className={x.formActions}>
            <button type="button" className={s.btnDanger} onClick={() => remove(post.id)}>احذف المنشور</button>
            <button type="button" className={s.btn} onClick={() => setConfirm(false)}>تراجع</button>
          </div>
        </Dialog>
      )}
    </div>
  );
}

/* ───────── الموافقات ───────── */
function Approvals({ posts, media, nav, approve }: { posts: Post[]; media: Media[]; nav: Nav; approve: (id: string) => void }) {
  const [tab, setTab] = useState<'review' | 'changes' | 'draft'>('review');
  const list = posts.filter((p) => p.status === tab).sort(byWhen);
  return (
    <div className={x.page}>
      <h1 className={x.title}>الموافقات</h1>
      <p className={x.lead}>لا يدخل منشور إلى الطابور قبل أن توافق عليه المسؤولة نورة العتيبي.</p>
      <div className={`${s.segmented} ${x.tabs}`}>
        {(['review', 'changes', 'draft'] as const).map((t) => (
          <button key={t} type="button" aria-pressed={tab === t} onClick={() => setTab(t)}>{STATUS[t].label} ({posts.filter((p) => p.status === t).length})</button>
        ))}
      </div>
      {list.length ? (
        <ul className={x.postList}>
          {list.map((p) => (
            <PostRow key={p.id} post={p} media={media} nav={nav}>
              {tab === 'review' && (
                <button type="button" className={`${s.btnPrimary} ${s.sm} ${x.tall}`} onClick={() => approve(p.id)}>وافق</button>
              )}
              <Link to={nav.href('post', p.id)} go={() => nav.go('post', p.id)} className={`${s.btn} ${s.sm} ${x.tall}`}>{tab === 'review' ? 'راجع' : 'افتح'}</Link>
            </PostRow>
          ))}
        </ul>
      ) : (
        <Empty icon="check" title={tab === 'review' ? 'لا شيء ينتظر موافقتك' : tab === 'changes' ? 'لا تعديلات مطلوبة' : 'لا مسودات'} action={<Link to={nav.href('compose')} go={() => nav.go('compose')} className={s.btn}>اكتب منشوراً</Link>} />
      )}
    </div>
  );
}

/* ───────── الطابور ───────── */
function Queue({ posts, media, nav, slots, setSlots, publish, swap, fill }: { posts: Post[]; media: Media[]; nav: Nav; slots: number[]; setSlots: (v: number[]) => void; publish: (id: string) => void; swap: (a: Post, b: Post) => void; fill: () => void }) {
  const [query, setQuery] = useState('');
  const queued = posts.filter((p) => p.status === 'scheduled').sort(byWhen);
  const list = queued.filter((p) => p.text.includes(query.trim()));
  const drafts = posts.filter((p) => p.status === 'draft').length;
  return (
    <div className={x.page}>
      <h1 className={x.title}>طابور النشر</h1>
      <p className={x.lead}>{queued.length ? `${postsCount(queued.length)} بانتظار موعده، بالترتيب.` : 'الطابور فارغ.'}</p>
      <div className={x.queueGrid}>
        <section>
          <label className={x.search}>
            <Icon name="search" size={16} />
            <span className={x.srOnly}>ابحث في الطابور</span>
            <input className={s.input} value={query} onChange={(e) => setQuery(e.target.value)} placeholder="ابحث في نص المنشورات" />
          </label>
          {list.length ? (
            <ol className={x.postList}>
              {list.map((p) => {
                const i = queued.indexOf(p);
                return (
                  <PostRow key={p.id} post={p} media={media} nav={nav}>
                    <button type="button" className={x.iconBtn} disabled={i === 0} onClick={() => swap(p, queued[i - 1])} aria-label="قدّم موعده">
                      <span className={x.up}><Icon name="down" size={16} /></span>
                    </button>
                    <button type="button" className={x.iconBtn} disabled={i === queued.length - 1} onClick={() => swap(p, queued[i + 1])} aria-label="أخّر موعده">
                      <Icon name="down" size={16} />
                    </button>
                    <button type="button" className={`${s.btn} ${s.sm} ${x.tall}`} onClick={() => publish(p.id)}>انشر الآن</button>
                  </PostRow>
                );
              })}
            </ol>
          ) : query ? (
            <Empty icon="search" title="لا نتائج مطابقة" action={<button type="button" className={s.btn} onClick={() => setQuery('')}>امسح البحث</button>} />
          ) : (
            <Empty icon="inbox" title="لا منشورات مجدولة" hint="وافق على منشور ليظهر هنا." />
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
          <button type="button" className={s.btnPrimary} onClick={fill} disabled={!slots.length || !drafts}>وزّع المسودات على الأوقات</button>
          <p className={x.hint}>{drafts ? `لديك ${arCount(drafts, 'مسودة واحدة', 'مسودتان', 'مسودات', 'مسودة')}. تُرسل للموافقة بأقرب موعد خالٍ.` : 'لا مسودات لتوزيعها.'}</p>
        </aside>
      </div>
    </div>
  );
}

/* ───────── المكتبة ───────── */
function Library({ media, posts, nav, add, remove }: { media: Media[]; posts: Post[]; nav: Nav; add: (m: Media) => void; remove: (id: string) => void }) {
  const [query, setQuery] = useState('');
  const [tag, setTag] = useState('الكل');
  const [creating, setCreating] = useState(false);
  const [doomed, setDoomed] = useState<Media | null>(null);
  const [form, setForm] = useState({ name: '', tag: 'منتجات', art: 0, tone: 0 });
  const [error, setError] = useState('');
  const list = media.filter((m) => (tag === 'الكل' || m.tag === tag) && m.name.includes(query.trim()));
  const usage = (id: string) => posts.filter((p) => p.media === id).length;

  const submit = (e: FormEvent) => {
    e.preventDefault();
    if (!form.name.trim()) return setError('سمّ التصميم لتجده لاحقاً.');
    add({ ...form, name: form.name.trim(), id: uid() });
    setForm({ ...form, name: '' });
    setCreating(false);
    setTag('الكل');
    setQuery('');
    nav.show('أضيف التصميم إلى المكتبة');
  };

  return (
    <div className={x.page}>
      <div className={x.pageHead}>
        <h1 className={x.title}>مكتبة الوسائط</h1>
        <button type="button" className={s.btnPrimary} onClick={() => { setCreating(true); setError(''); }}><Icon name="plus" size={16} /> صمّم صورة</button>
      </div>
      <label className={x.search}>
        <Icon name="search" size={16} />
        <span className={x.srOnly}>ابحث في المكتبة</span>
        <input className={s.input} value={query} onChange={(e) => setQuery(e.target.value)} placeholder="ابحث باسم التصميم" />
      </label>
      <div className={x.filters}>
        {['الكل', 'منتجات', 'عروض', 'المكان', 'فعاليات'].map((t) => (
          <button key={t} type="button" className={x.filter} aria-pressed={tag === t} onClick={() => setTag(t)}>{t}</button>
        ))}
      </div>
      {list.length ? (
        <ul className={x.gallery}>
          {list.map((m) => (
            <li key={m.id}>
              <Art media={m} className={x.galleryArt} />
              <b>{m.name}</b>
              <small>{m.tag} {usage(m.id) ? `وفي ${postsCount(usage(m.id))}` : 'ولم يُستخدم بعد'}</small>
              <div className={x.galleryActions}>
                <Link to={nav.href('compose', `m-${m.id}`)} go={() => nav.go('compose', `m-${m.id}`)} className={`${s.btn} ${s.sm} ${x.tall}`}>انشرها</Link>
                <button type="button" className={x.iconBtn} onClick={() => setDoomed(m)} aria-label={`احذف ${m.name}`}><Icon name="trash" size={16} /></button>
              </div>
            </li>
          ))}
        </ul>
      ) : (
        <Empty icon="image" title="لا تصاميم مطابقة" action={<button type="button" className={s.btn} onClick={() => { setQuery(''); setTag('الكل'); }}>امسح البحث</button>} />
      )}
      {creating && (
        <Dialog title="تصميم جديد" onClose={() => setCreating(false)}>
          <form onSubmit={submit} className={s.stack} noValidate>
            <Art media={{ ...form, id: 'new' }} className={x.dialogArt} />
            <label className={s.field}>
              <span>اسم التصميم</span>
              <input className={s.input} value={form.name} onChange={(e) => { setForm({ ...form, name: e.target.value }); setError(''); }} aria-invalid={!!error} />
            </label>
            {error && <em className={x.error}>{error}</em>}
            <div className={s.formGrid}>
              <label className={s.field}>
                <span>النقش</span>
                <select className={s.input} value={form.art} onChange={(e) => setForm({ ...form, art: Number(e.target.value) })}>
                  {ART_NAMES.map((n, i) => <option key={n} value={i}>{n}</option>)}
                </select>
              </label>
              <label className={s.field}>
                <span>اللون</span>
                <select className={s.input} value={form.tone} onChange={(e) => setForm({ ...form, tone: Number(e.target.value) })}>
                  {TONE_NAMES.map((n, i) => <option key={n} value={i}>{n}</option>)}
                </select>
              </label>
              <label className={s.field}>
                <span>التصنيف</span>
                <select className={s.input} value={form.tag} onChange={(e) => setForm({ ...form, tag: e.target.value })}>
                  {['منتجات', 'عروض', 'المكان', 'فعاليات'].map((n) => <option key={n}>{n}</option>)}
                </select>
              </label>
            </div>
            <button type="submit" className={s.btnPrimary}>أضف إلى المكتبة</button>
          </form>
        </Dialog>
      )}
      {doomed && (
        <Dialog title="حذف التصميم" onClose={() => setDoomed(null)}>
          <p>{usage(doomed.id) ? `«${doomed.name}» مستخدم في ${postsCount(usage(doomed.id))}، وستبقى بلا صورة.` : `سيُحذف «${doomed.name}» من المكتبة.`}</p>
          <div className={x.formActions}>
            <button type="button" className={s.btnDanger} onClick={() => { remove(doomed.id); setDoomed(null); nav.show('حُذف التصميم'); }}>احذف التصميم</button>
            <button type="button" className={s.btn} onClick={() => setDoomed(null)}>تراجع</button>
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
  const [posts, setPosts] = usePersisted<Post[]>('jadwala:posts', seedPosts);
  const [media, setMedia] = usePersisted<Media[]>('jadwala:media', seedMedia);
  const [slots, setSlots] = usePersisted<number[]>('jadwala:slots', [720, 1080, 1260]);
  const [toast, show] = useToast();
  const nav: Nav = { href, go, show };
  useTitle(`${pageTitle[page]} — جدولة`);
  const today = todayIso();
  const waiting = posts.filter((p) => p.status === 'review').length;

  const update = (next: Post) => setPosts((list) => list.map((p) => (p.id === next.id ? next : p)));
  const move = (id: string, date: string, time?: number) => {
    if (date < today) return show('لا يمكن النقل إلى يوم مضى', 'err');
    setPosts((list) => list.map((p) => (p.id === id ? { ...p, date, time: time ?? p.time } : p)));
    show(`نُقل المنشور إلى ${gDate(date)}`);
  };
  const remove = (id: string) => {
    setPosts((list) => list.filter((p) => p.id !== id));
    show('حُذف المنشور');
    go('calendar');
  };
  const approve = (id: string) => {
    const post = posts.find((p) => p.id === id);
    if (!post) return;
    if (post.date < today) return show('موعد المنشور مضى، غيّر التاريخ أولاً', 'err');
    update({ ...post, status: 'scheduled', log: [...post.log, { who: 'نورة العتيبي', text: 'تمت الموافقة على النشر', date: today }] });
    show('تمت الموافقة وأضيف إلى الطابور');
  };
  const publish = (id: string) => {
    const now = new Date();
    setPosts((list) => list.map((p) => (p.id === id ? { ...p, status: 'published', date: today, time: now.getHours() * 60 + now.getMinutes(), log: [...p.log, { who: 'ريم الحربي', text: 'نُشر يدوياً (محاكاة)', date: today }] } : p)));
    show('نُشر المنشور في هذا النموذج');
  };
  const swap = (a: Post, b: Post) => {
    setPosts((list) => list.map((p) => (p.id === a.id ? { ...p, date: b.date, time: b.time } : p.id === b.id ? { ...p, date: a.date, time: a.time } : p)));
    show('تبدّل الموعدان');
  };
  const fill = () => {
    const taken = new Set(posts.filter((p) => p.status !== 'draft').map((p) => `${p.date}-${p.time}`));
    let d = 1;
    let i = 0;
    const next = posts.map((p): Post => {
      if (p.status !== 'draft') return p;
      while (taken.has(`${addDays(today, d)}-${slots[i]}`)) {
        i = (i + 1) % slots.length;
        if (i === 0) d++;
      }
      const date = addDays(today, d);
      taken.add(`${date}-${slots[i]}`);
      return { ...p, date, time: slots[i], status: 'review', log: [...p.log, { who: 'ريم الحربي', text: 'وُزّع على الطابور وأُرسل للموافقة', date: today }] };
    });
    setPosts(next);
    show('وُزّعت المسودات وأُرسلت للموافقة');
  };

  const notFound = (
    <div className={x.page}>
      <h1 className={x.title}>المنشور غير موجود</h1>
      <Empty icon="search" title="ربما حُذف أو تغيّر رابطه" action={<Link to={href('calendar')} go={() => go('calendar')} className={s.btnPrimary}>ارجع إلى التقويم</Link>} />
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
      : { text: '', nets: ['sada', 'adasa'], date, time: slot ? Number(slot[2]) : bestTimes(date)[0], media: fromMedia?.id ?? '' };
    const save = (d: Draft, status: Status) => {
      const entry: Note = { who: 'ريم الحربي', text: status === 'review' ? 'أُرسل للموافقة' : 'حُفظت المسودة', date: today };
      const id = post?.id ?? uid();
      setPosts((list) => (post ? list.map((p) => (p.id === id ? { ...p, ...d, status, log: [...p.log, entry] } : p)) : [...list, { ...d, id, status, log: [entry] }]));
      show(status === 'review' ? 'أُرسل للموافقة' : 'حُفظت المسودة');
      go('post', id);
    };
    return <Compose key={param} initial={initial} editing={!!post} media={media} onSave={save} nav={nav} />;
  };

  const current = posts.find((p) => p.id === param);

  return (
    <div className={x.theme}>
      <header className={x.side}>
        <div className={x.brand}>
          <span className={x.logo} aria-hidden="true"><i /><i /><i /><i /></span>
          <span>
            <b>جدولة</b>
            <small>{BRAND}</small>
          </span>
        </div>
        <nav className={x.nav} aria-label="أقسام التطبيق">
          {NAV.map((n) => (
            <Link key={n.id} to={href(n.id)} go={() => go(n.id)} current={page === n.id} className={x.navLink}>
              <Icon name={n.icon} size={19} />
              <span>{n.label}</span>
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
        {page === 'calendar' && <Calendar posts={posts} media={media} nav={nav} move={move} />}
        {page === 'compose' && compose()}
        {page === 'post' && (current ? <PostPage key={current.id} post={current} media={media} nav={nav} update={update} move={move} remove={remove} /> : notFound)}
        {page === 'approvals' && <Approvals posts={posts} media={media} nav={nav} approve={approve} />}
        {page === 'queue' && <Queue posts={posts} media={media} nav={nav} slots={slots} setSlots={setSlots} publish={publish} swap={swap} fill={fill} />}
        {page === 'library' && (
          <Library
            media={media}
            posts={posts}
            nav={nav}
            add={(m) => setMedia((list) => [m, ...list])}
            remove={(id) => {
              setMedia((list) => list.filter((m) => m.id !== id));
              setPosts((list) => list.map((p) => (p.media === id ? { ...p, media: '' } : p)));
            }}
          />
        )}
      </main>
      <Toast toast={toast} />
    </div>
  );
}
