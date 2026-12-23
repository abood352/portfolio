import '@fontsource/baloo-bhaijaan-2/600.css';
import '@fontsource/baloo-bhaijaan-2/700.css';
import '@fontsource/rubik/400.css';
import '@fontsource/rubik/500.css';
import '@fontsource/rubik/600.css';
import { useEffect, useId, useRef, useState, type CSSProperties, type KeyboardEvent, type PointerEvent, type ReactNode } from 'react';
import { Empty, gDate, timeLabel, usePending } from '../gulf';
import { Icon, type IconName } from '../icons';
import { addDays, fmt, todayIso, uid, usePersisted, useRoute, useTitle, useToast } from '../kit';
import { CountUp, Dialog, Link, s, Tag, Toast } from '../ui';
import x from './rasd.module.css';

/* ───────── القنوات ───────── */
type Channel = 'photo' | 'video' | 'text';
type Mood = 'pos' | 'neu' | 'neg';

const channelIds: Channel[] = ['photo', 'video', 'text'];
const channels: Record<Channel, { name: string; icon: IconName; color: string; dash: string; limit: number; share: number }> = {
  photo: { name: 'منصة الصور', icon: 'image', color: '#ff3d81', dash: '', limit: 2200, share: 1 },
  video: { name: 'منصة الفيديو', icon: 'play', color: '#ffc45c', dash: '8 5', limit: 150, share: 0.74 },
  text: { name: 'المنصة النصية', icon: 'message', color: '#29d3e8', dash: '2 4', limit: 280, share: 0.56 },
};
const moods: Record<Mood, { name: string; color: string; t: 'ok' | 'info' | 'bad' }> = {
  pos: { name: 'إيجابي', color: '#29d3e8', t: 'ok' },
  neu: { name: 'محايد', color: '#6e67a8', t: 'info' },
  neg: { name: 'سلبي', color: '#ff3d81', t: 'bad' },
};

/** رقم ثابت بين 0 و1 لكل بذرة، حتى لا تتغير البيانات بين عمليات الرسم */
const seeded = (n: number) => {
  const v = Math.sin(n * 12.9898) * 43758.5453;
  return v - Math.floor(v);
};

/* ───────── الذكر اليومي: آخر 14 يوماً ───────── */
const DAYS = 14;
type DayMood = Record<Mood, number>;
const daily: Record<Channel, DayMood[]> = Object.fromEntries(
  channelIds.map((c, ci) => [
    c,
    Array.from({ length: DAYS }, (_, d) => {
      const base = 120 * channels[c].share * (1 + 0.35 * Math.sin(d / 1.9 + ci * 2));
      const spike = d === 9 ? 1.6 : 1;
      return {
        pos: Math.round(base * spike * (0.45 + seeded(d + ci * 31) * 0.3)),
        neu: Math.round(base * (0.28 + seeded(d * 3 + ci * 17) * 0.2)),
        neg: Math.round(base * (0.08 + seeded(d * 7 + ci * 11) * 0.14) * (d === 5 ? 2.4 : 1)),
      };
    }),
  ]),
) as Record<Channel, DayMood[]>;

const sumDays = (on: Channel[]): DayMood[] =>
  Array.from({ length: DAYS }, (_, d) =>
    on.reduce((a, c) => ({ pos: a.pos + daily[c][d].pos, neu: a.neu + daily[c][d].neu, neg: a.neg + daily[c][d].neg }), { pos: 0, neu: 0, neg: 0 }),
  );
const dayIso = (i: number) => addDays(todayIso(), i - DAYS + 1);
const shortDay = (iso: string) => gDate(iso, { day: 'numeric', month: 'short' });

/* ───────── المنشورات ───────── */
interface Stats {
  reach: number;
  likes: number;
  comments: number;
  shares: number;
}
interface Post {
  id: string;
  title: string;
  text: string;
  date: string;
  time: number;
  channels: Channel[];
  /** يغيب حتى يُنشر المنشور */
  stats?: Partial<Record<Channel, Stats>>;
}

const published: [string, string, number, Channel[]][] = [
  ['قهوة الصباح الجديدة', 'وصلت خلطة الصباح بنكهة الهيل، جرّبوها في فروعنا بالرياض وجدة.', -1, ['photo', 'video', 'text']],
  ['خلف الكواليس في المحمصة', 'نحمّص كل دفعة على نار هادئة، شاهدوا الرحلة من الحبة إلى الكوب.', -2, ['video']],
  ['مسابقة نهاية الأسبوع', 'شاركونا صورة قهوتكم المفضلة وادخلوا السحب على 5 بطاقات هدايا.', -4, ['photo', 'text']],
  ['ساعات العمل في الدمام', 'فرع الكورنيش يستقبلكم من 6 صباحاً حتى 1 بعد منتصف الليل.', -5, ['text']],
  ['طريقة التقطير في البيت', 'ثلاث خطوات فقط لكوب مقطّر متوازن بأدوات بسيطة.', -7, ['video', 'photo']],
  ['وجوه من فريقنا', 'سارة القحطاني تحدثنا عن أول يوم لها خلف آلة القهوة.', -9, ['photo']],
  ['عرض العودة للدوام', 'كوب ثانٍ بنصف السعر من الأحد إلى الأربعاء قبل 10 صباحاً.', -11, ['photo', 'video', 'text']],
  ['رأيكم يهمنا', 'أي نكهة تريدون أن نعيدها هذا الشتاء؟ اكتبوا لنا.', -13, ['text']],
  ['حلى اليوم', 'كيكة التمر بصوص الكراميل، تُخبز كل صباح.', -15, ['photo']],
];
const planned: [string, string, number, number, Channel[]][] = [
  ['إطلاق القائمة الشتوية', 'القائمة الشتوية بين أيديكم ابتداءً من هذا الأسبوع.', 2, 21 * 60, ['photo', 'video']],
  ['نصيحة حفظ البن', 'احفظوا البن في علبة محكمة بعيداً عن الضوء.', 4, 13 * 60, ['text']],
  ['جولة في فرع أبها', 'إطلالة جديدة وجلسات خارجية بين الضباب.', 7, 18 * 60, ['video', 'photo']],
];

function seedPosts(): Post[] {
  return [
    ...published.map(([title, text, off, on], i): Post => ({
      id: `p${i + 1}`,
      title,
      text,
      date: addDays(todayIso(), off),
      time: (12 + ((i * 3) % 10)) * 60,
      channels: on,
      stats: Object.fromEntries(
        on.map((c, k) => {
          const reach = Math.round((4000 + seeded(i * 13 + k + channelIds.indexOf(c) * 5) * 26000) * channels[c].share);
          return [c, { reach, likes: Math.round(reach * (0.03 + seeded(i + k * 9) * 0.07)), comments: Math.round(reach * (0.004 + seeded(i * 2 + k) * 0.009)), shares: Math.round(reach * (0.003 + seeded(i * 5 + k) * 0.012)) }];
        }),
      ),
    })),
    ...planned.map(([title, text, off, time, on], i): Post => ({ id: `s${i + 1}`, title, text, date: addDays(todayIso(), off), time, channels: on })),
  ];
}

/** أرقام المنشور على القنوات المفعّلة فقط */
function totals(p: Post, on: Channel[]) {
  const t = { reach: 0, likes: 0, comments: 0, shares: 0 };
  for (const c of on) {
    const v = p.stats?.[c];
    if (!v) continue;
    t.reach += v.reach;
    t.likes += v.likes;
    t.comments += v.comments;
    t.shares += v.shares;
  }
  return { ...t, rate: t.reach ? ((t.likes + t.comments + t.shares) / t.reach) * 100 : 0 };
}
const visible = (posts: Post[], on: Channel[]) => posts.filter((p) => p.channels.some((c) => on.includes(c)));

/* ───────── تدفق الذكر ───────── */
interface Mention {
  id: number;
  who: string;
  city: string;
  channel: Channel;
  mood: Mood;
  text: string;
}
const pool: Omit<Mention, 'id'>[] = [
  { who: 'نورة العتيبي', city: 'الرياض', channel: 'photo', mood: 'pos', text: 'خلطة الهيل صارت طقسي اليومي، شكراً لكم.' },
  { who: 'فهد الشمري', city: 'حائل', channel: 'text', mood: 'neg', text: 'انتظرت الطلب 20 دقيقة وقت الذروة.' },
  { who: 'ريم الزهراني', city: 'جدة', channel: 'video', mood: 'pos', text: 'فيديو المحمصة ممتع، نبي جزء ثاني.' },
  { who: 'عبدالله القرني', city: 'أبها', channel: 'text', mood: 'neu', text: 'هل فرع أبها يفتح بعد منتصف الليل؟' },
  { who: 'لمى الدوسري', city: 'الدمام', channel: 'photo', mood: 'pos', text: 'جلسة الكورنيش وقت الغروب لا تفوّت.' },
  { who: 'تركي الحربي', city: 'المدينة المنورة', channel: 'video', mood: 'neu', text: 'متى توصلون المدينة المنورة بفرع ثاني؟' },
  { who: 'هند المطيري', city: 'الرياض', channel: 'text', mood: 'neg', text: 'التطبيق ما قبل كود الخصم مرتين.' },
  { who: 'سلطان الغامدي', city: 'الطائف', channel: 'photo', mood: 'pos', text: 'كيكة التمر مع القهوة السعودية تركيبة ممتازة.' },
  { who: 'جود السبيعي', city: 'الخبر', channel: 'video', mood: 'pos', text: 'جربت طريقة التقطير وضبطت من أول مرة.' },
  { who: 'ماجد العنزي', city: 'تبوك', channel: 'text', mood: 'neu', text: 'قرأت أن القائمة الشتوية قريبة، متى بالضبط؟' },
  { who: 'أسماء البقمي', city: 'مكة المكرمة', channel: 'photo', mood: 'neg', text: 'وصلني الكوب بارداً مع التوصيل.' },
  { who: 'خالد الرشيدي', city: 'بريدة', channel: 'video', mood: 'pos', text: 'طاقم الفرع بشوش وسريع.' },
];
const firstFeed = (): Mention[] => pool.slice(0, 7).map((m, i) => ({ ...m, id: 7 - i }));

/* ───────── أفضل وقت للنشر ───────── */
const weekdays = ['الأحد', 'الاثنين', 'الثلاثاء', 'الأربعاء', 'الخميس', 'الجمعة', 'السبت'];
const slots = Array.from({ length: 12 }, (_, i) => i * 2);
const peakHour: Record<Channel, number> = { photo: 20, video: 22, text: 12 };
function heat(day: number, hour: number, on: Channel[]) {
  const sum = on.reduce((a, c) => {
    const near = Math.exp(-((hour - peakHour[c]) ** 2) / 18);
    const weekend = day === 4 || day === 5 ? (c === 'text' ? 0.9 : 1.18) : 1;
    return a + (12 + 74 * near) * weekend + seeded(day * 41 + hour * 3 + channelIds.indexOf(c)) * 14;
  }, 0);
  return Math.min(100, Math.round(sum / on.length));
}
const bestSlots = (on: Channel[]) =>
  weekdays
    .flatMap((_, day) => slots.map((hour) => ({ day, hour, v: heat(day, hour, on) })))
    .sort((a, b) => b.v - a.v)
    .filter((c, i, all) => all.findIndex((o) => o.day === c.day) === i)
    .slice(0, 3);
const nextDateFor = (day: number) => addDays(todayIso(), (day - new Date(`${todayIso()}T00:00:00`).getDay() + 7) % 7 || 7);

/* ───────── الصفحات ───────── */
const pages = ['pulse', 'content', 'planner', 'audience', 'report'] as const;
type Page = (typeof pages)[number];
const nav: Record<Page, { label: string; title: string; icon: IconName }> = {
  pulse: { label: 'النبض', title: 'نبض العلامة', icon: 'activity' },
  content: { label: 'المحتوى', title: 'أداء المحتوى', icon: 'grid' },
  planner: { label: 'المخطط', title: 'مخطط النشر', icon: 'calendar' },
  audience: { label: 'الجمهور', title: 'الجمهور وأوقاته', icon: 'users' },
  report: { label: 'التقرير', title: 'التقرير الأسبوعي', icon: 'doc' },
};

interface Nav {
  go: (p: Page, param?: string) => void;
  href: (p: Page, param?: string) => string;
}

export default function Rasd() {
  const { page, param, go, href } = useRoute('rasd', pages, 'pulse');
  const [on, setOn] = usePersisted<Channel[]>('rasd:channels', channelIds);
  const [posts, setPosts] = usePersisted<Post[]>('rasd:posts', seedPosts);
  const [presetTime, setPresetTime] = useState(21 * 60);
  const [toast, show] = useToast();
  const post = page === 'content' && param ? posts.find((p) => p.id === param) : undefined;
  useTitle(`${post?.title ?? nav[page].title} — رصد`);

  const toggle = (c: Channel) => {
    if (on.includes(c) && on.length === 1) return show('أبقِ قناة واحدة على الأقل', 'err');
    setOn(channelIds.filter((id) => (id === c ? !on.includes(c) : on.includes(id))));
  };

  const badParam =
    !!param &&
    ((page === 'content' && !post) ||
      (page === 'planner' && !(/^\d{4}-\d{2}-\d{2}$/.test(param) && !Number.isNaN(Date.parse(param)))) ||
      (page === 'report' && param !== 'print') ||
      page === 'pulse' ||
      page === 'audience');
  const route: Nav = { go, href };

  return (
    <div className={x.theme}>
      <aside className={x.side}>
        <div className={x.brand}>
          <svg viewBox="0 0 40 40" width="34" height="34" aria-hidden="true">
            <path d="M2 22c6 0 6-12 12-12s6 22 12 22 6-16 12-16" fill="none" stroke="#ff3d81" strokeWidth="4" strokeLinecap="round" />
            <path d="M2 30c6 0 6-7 12-7s6 7 12 7 6-5 12-5" fill="none" stroke="#29d3e8" strokeWidth="3" strokeLinecap="round" />
          </svg>
          <span>رصد</span>
        </div>
        <nav className={x.nav} aria-label="أقسام رصد">
          {pages.map((p) => (
            <Link key={p} to={href(p)} go={() => go(p)} current={p === page} className={x.navItem}>
              <Icon name={nav[p].icon} size={20} />
              <span>{nav[p].label}</span>
            </Link>
          ))}
        </nav>
        <p className={x.sideNote}>حساب تجريبي لمقهى افتراضي، وكل الأرقام للعرض فقط.</p>
      </aside>

      <main className={x.main}>
        <header className={x.head}>
          <h1>{nav[page].title}</h1>
          <div className={x.toggles} role="group" aria-label="القنوات المعروضة">
            {channelIds.map((c) => (
              <button key={c} type="button" className={x.toggle} style={{ '--c': channels[c].color } as CSSProperties} aria-pressed={on.includes(c)} onClick={() => toggle(c)}>
                <Icon name={on.includes(c) ? 'check' : channels[c].icon} size={16} />
                {channels[c].name}
              </button>
            ))}
          </div>
        </header>

        <div key={`${page}/${post?.id ?? ''}`} className={x.body}>
          {badParam ? (
            <Empty
              icon="search"
              title="لم نجد هذه الصفحة"
              hint="ربما حُذف المنشور أو أن الرابط غير صحيح."
              action={
                <Link to={href(page)} go={() => go(page)} className={s.btnPrimary}>
                  العودة إلى {nav[page].label}
                </Link>
              }
            />
          ) : page === 'pulse' ? (
            <Pulse on={on} />
          ) : page === 'content' ? (
            post ? (
              <PostView
                post={post}
                on={on}
                nav={route}
                onDelete={() => {
                  setPosts(posts.filter((p) => p.id !== post.id));
                  show('حُذف المنشور المجدول');
                  go('content');
                }}
              />
            ) : (
              <Content posts={posts} on={on} nav={route} />
            )
          ) : page === 'planner' ? (
            <Planner
              posts={posts}
              on={on}
              nav={route}
              selected={param || addDays(todayIso(), 1)}
              presetTime={presetTime}
              onSchedule={(p) => {
                setPosts((list) => [...list, p]);
                show('جُدول المنشور');
              }}
            />
          ) : page === 'audience' ? (
            <Audience
              on={on}
              onPick={(day, hour) => {
                setPresetTime(hour * 60);
                go('planner', nextDateFor(day));
              }}
            />
          ) : (
            <Report posts={posts} on={on} nav={route} print={param === 'print'} />
          )}
        </div>
      </main>
      <Toast toast={toast} />
    </div>
  );
}

/* ───────── الرسوم ───────── */
const W = 700;
const H = 200;
const xAt = (i: number) => (i / (DAYS - 1)) * W;
function curve(pts: [number, number][]) {
  return pts.reduce((d, [px, py], i) => {
    if (!i) return `M${px},${py}`;
    const [qx, qy] = pts[i - 1];
    const mid = (qx + px) / 2;
    return `${d}C${mid},${qy} ${mid},${py} ${px},${py}`;
  }, '');
}

interface Cursor {
  cursor: number;
  setCursor: (i: number) => void;
}

/** إطار مشترك: مؤشر رأسي يتبع اللمس والفأرة، والأسهم من لوحة المفاتيح */
function Plot({ label, valueText, cursor, setCursor, children }: Cursor & { label: string; valueText: string; children: ReactNode }) {
  const move = (e: PointerEvent<HTMLDivElement>) => {
    const r = e.currentTarget.getBoundingClientRect();
    setCursor(Math.max(0, Math.min(DAYS - 1, Math.round(((e.clientX - r.left) / r.width) * (DAYS - 1)))));
  };
  const key = (e: KeyboardEvent) => {
    const next = { ArrowRight: cursor + 1, ArrowUp: cursor + 1, ArrowLeft: cursor - 1, ArrowDown: cursor - 1, Home: 0, End: DAYS - 1 }[e.key];
    if (next === undefined) return;
    e.preventDefault();
    setCursor(Math.max(0, Math.min(DAYS - 1, next)));
  };
  return (
    <div
      className={x.plot}
      role="slider"
      tabIndex={0}
      aria-label={label}
      aria-valuemin={1}
      aria-valuemax={DAYS}
      aria-valuenow={cursor + 1}
      aria-valuetext={valueText}
      onPointerMove={move}
      onPointerDown={move}
      onKeyDown={key}
    >
      <svg viewBox={`0 0 ${W} ${H}`} preserveAspectRatio="none" aria-hidden="true">
        {children}
        <line className={x.cross} x1={xAt(cursor)} x2={xAt(cursor)} y1="0" y2={H} />
      </svg>
    </div>
  );
}

function Axis() {
  return (
    <div className={x.axis} aria-hidden="true">
      {[0, 4, 9, DAYS - 1].map((i) => (
        <span key={i}>{shortDay(dayIso(i))}</span>
      ))}
    </div>
  );
}

/** نهر المشاعر: ثلاث طبقات مكدّسة حول خط وسط */
function river(data: DayMood[]) {
  const max = Math.max(...data.map((d) => d.pos + d.neu + d.neg));
  const scale = (H - 16) / max;
  const tops = data.map((d) => H / 2 - ((d.pos + d.neu + d.neg) * scale) / 2);
  let lower = tops;
  return (['pos', 'neu', 'neg'] as Mood[]).map((m) => {
    const upper = lower;
    lower = upper.map((y, i) => y + data[i][m] * scale);
    const top = curve(upper.map((y, i) => [xAt(i), y]));
    const back = curve(lower.map((y, i): [number, number] => [xAt(i), y]).reverse());
    return { m, d: `${top}L${back.slice(1)}Z` };
  });
}

function River({ data }: { data: DayMood[] }) {
  const hatch = useId();
  return (
    <g className={x.fade}>
      <defs>
        <pattern id={hatch} width="7" height="7" patternUnits="userSpaceOnUse" patternTransform="rotate(45)">
          <rect width="7" height="7" fill={moods.neg.color} />
          <rect width="2" height="7" fill="#141225" opacity="0.45" />
        </pattern>
      </defs>
      {river(data).map((layer) => (
        <path key={layer.m} d={layer.d} fill={layer.m === 'neg' ? `url(#${hatch})` : moods[layer.m].color} />
      ))}
    </g>
  );
}

function Legend() {
  return (
    <ul className={x.legend}>
      {(Object.keys(moods) as Mood[]).map((m) => (
        <li key={m}>
          <i className={m === 'neg' ? x.hatched : ''} style={{ backgroundColor: moods[m].color }} />
          {moods[m].name}
        </li>
      ))}
    </ul>
  );
}

/* ───────── صفحة النبض ───────── */
function Pulse({ on }: { on: Channel[] }) {
  const [cursor, setCursor] = useState(DAYS - 1);
  const [feed, setFeed] = useState(firstFeed);
  const [paused, setPaused] = useState(false);
  const [mood, setMood] = useState<Mood | 'all'>('all');
  const [query, setQuery] = useState('');

  useEffect(() => {
    if (paused) return;
    const t = setInterval(() => {
      setFeed((list) => {
        const id = list[0].id + 1;
        return [{ ...pool[(id - 1) % pool.length], id }, ...list].slice(0, 30);
      });
    }, 3500);
    return () => clearInterval(t);
  }, [paused]);

  const data = sumDays(on);
  const total = data.reduce((a, d) => a + d.pos + d.neu + d.neg, 0);
  const pos = data.reduce((a, d) => a + d.pos, 0);
  const neg = data.reduce((a, d) => a + d.neg, 0);
  const day = data[cursor];
  const maxLine = Math.max(...on.flatMap((c) => daily[c].map((d) => d.pos + d.neu + d.neg)));
  const count = (c: Channel) => daily[c][cursor].pos + daily[c][cursor].neu + daily[c][cursor].neg;
  const shown = feed.filter((m) => on.includes(m.channel) && (mood === 'all' || m.mood === mood) && `${m.who} ${m.text} ${m.city}`.includes(query.trim()));

  return (
    <>
      <dl className={x.ticker}>
        <div>
          <dt>إشارات إلى العلامة خلال 14 يوماً</dt>
          <dd className={s.num}>
            <CountUp value={total} format={(n) => fmt(n)} />
          </dd>
        </div>
        <div>
          <dt>نسبة الإيجابي</dt>
          <dd className={s.num}>{fmt((pos / total) * 100, 1)}%</dd>
        </div>
        <div>
          <dt>نسبة السلبي</dt>
          <dd className={s.num}>{fmt((neg / total) * 100, 1)}%</dd>
        </div>
      </dl>

      <section className={x.section} aria-label="اتجاه المشاعر والحجم">
        <div className={s.spread}>
          <h2>نهر المشاعر</h2>
          <Legend />
        </div>
        <p className={x.readout} aria-live="polite">
          <strong>{gDate(dayIso(cursor))}</strong>
          <span>
            إيجابي <b className={s.num}>{fmt(day.pos)}</b>
          </span>
          <span>
            محايد <b className={s.num}>{fmt(day.neu)}</b>
          </span>
          <span>
            سلبي <b className={s.num}>{fmt(day.neg)}</b>
          </span>
        </p>
        <Plot label="نهر المشاعر، تنقّل بين الأيام بالأسهم" valueText={`${gDate(dayIso(cursor))}: إيجابي ${day.pos}، محايد ${day.neu}، سلبي ${day.neg}`} cursor={cursor} setCursor={setCursor}>
          <River key={on.join()} data={data} />
        </Plot>
        <Axis />

        <h2 className={x.sub}>حجم الإشارات لكل قناة</h2>
        <p className={x.readout}>
          {on.map((c) => (
            <span key={c}>
              <svg width="22" height="8" aria-hidden="true">
                <line x1="0" y1="4" x2="22" y2="4" stroke={channels[c].color} strokeWidth="3" strokeDasharray={channels[c].dash} />
              </svg>
              {channels[c].name} <b className={s.num}>{fmt(count(c))}</b>
            </span>
          ))}
        </p>
        <Plot label="حجم الإشارات لكل قناة، تنقّل بين الأيام بالأسهم" valueText={`${gDate(dayIso(cursor))}: ${on.map((c) => `${channels[c].name} ${count(c)}`).join('، ')}`} cursor={cursor} setCursor={setCursor}>
          <g className={x.fade} key={on.join()}>
            {on.map((c) => (
              <path
                key={c}
                d={curve(daily[c].map((d, i) => [xAt(i), H - 6 - ((d.pos + d.neu + d.neg) / maxLine) * (H - 14)]))}
                fill="none"
                stroke={channels[c].color}
                strokeWidth="2.5"
                strokeDasharray={channels[c].dash}
                vectorEffect="non-scaling-stroke"
              />
            ))}
          </g>
        </Plot>
        <Axis />
      </section>

      <section className={x.section} aria-labelledby="rasd-feed">
        <div className={s.spread}>
          <div>
            <h2 id="rasd-feed">ما يقوله الناس</h2>
            <p className={s.small}>{paused ? 'البث التجريبي متوقف' : 'بث تجريبي يضيف إشارة كل بضع ثوانٍ'}</p>
          </div>
          <button type="button" className={s.btn} aria-pressed={paused} onClick={() => setPaused(!paused)}>
            <Icon name={paused ? 'play' : 'pause'} size={16} />
            {paused ? 'استئناف البث' : 'إيقاف البث'}
          </button>
        </div>
        <div className={x.filters}>
          <label className={`${s.field} ${s.grow}`}>
            <span>بحث في الإشارات</span>
            <input className={s.input} type="search" value={query} onChange={(e) => setQuery(e.target.value)} placeholder="اسم أو مدينة أو كلمة" />
          </label>
          <div className={`${s.segmented} ${x.seg}`} role="group" aria-label="تصفية حسب الشعور">
            {(['all', 'pos', 'neu', 'neg'] as const).map((m) => (
              <button key={m} type="button" aria-pressed={mood === m} onClick={() => setMood(m)}>
                {m === 'all' ? 'الكل' : moods[m].name}
              </button>
            ))}
          </div>
        </div>
        {shown.length === 0 ? (
          <Empty
            icon="search"
            title="لا إشارات تطابق التصفية"
            action={
              <button
                type="button"
                className={s.btn}
                onClick={() => {
                  setQuery('');
                  setMood('all');
                }}
              >
                مسح التصفية
              </button>
            }
          />
        ) : (
          <ul className={x.feed}>
            {shown.map((m) => (
              <li key={m.id} style={{ '--c': channels[m.channel].color } as CSSProperties}>
                <span className={x.badge}>
                  <Icon name={channels[m.channel].icon} size={18} />
                </span>
                <div>
                  <p>{m.text}</p>
                  <small>
                    {m.who}، {m.city}، عبر {channels[m.channel].name}
                  </small>
                </div>
                <Tag t={moods[m.mood].t}>{moods[m.mood].name}</Tag>
              </li>
            ))}
          </ul>
        )}
      </section>
    </>
  );
}

/* ───────── المحتوى ───────── */
function Art({ post }: { post: Post }) {
  const n = [...post.title].reduce((a, c) => a + c.charCodeAt(0), 0);
  const color = channels[post.channels[0]].color;
  return (
    <svg className={x.art} viewBox="0 0 200 110" preserveAspectRatio="xMidYMid slice" aria-hidden="true">
      <rect width="200" height="110" fill="#2a2550" />
      <circle cx={30 + (n % 140)} cy={20 + (n % 60)} r={34 + (n % 18)} fill={color} opacity="0.85" />
      <path d={`M0 ${70 + (n % 25)}C50 ${30 + (n % 40)} 110 ${110 - (n % 30)} 200 ${55 + (n % 30)}V110H0Z`} fill="#141225" opacity="0.7" />
    </svg>
  );
}

function ChannelMarks({ list }: { list: Channel[] }) {
  return (
    <span className={x.marks}>
      {list.map((c) => (
        <span key={c} style={{ color: channels[c].color }} title={channels[c].name} role="img" aria-label={channels[c].name}>
          <Icon name={channels[c].icon} size={16} />
        </span>
      ))}
    </span>
  );
}

const sorts = { reach: 'الأكثر وصولاً', rate: 'أعلى تفاعل', date: 'الأحدث' };

function Content({ posts, on, nav: n }: { posts: Post[]; on: Channel[]; nav: Nav }) {
  const [sort, setSort] = useState<keyof typeof sorts>('reach');
  const [status, setStatus] = useState<'all' | 'published' | 'scheduled'>('all');
  const [query, setQuery] = useState('');
  const list = visible(posts, on)
    .filter((p) => (status === 'all' || (status === 'published') === !!p.stats) && `${p.title} ${p.text}`.includes(query.trim()))
    .sort((a, b) => (sort === 'date' ? b.date.localeCompare(a.date) : totals(b, on)[sort] - totals(a, on)[sort] || a.date.localeCompare(b.date)));
  const reach = list.reduce((a, p) => a + totals(p, on).reach, 0);
  const top = Math.max(1, ...list.map((p) => totals(p, on).reach));

  return (
    <>
      <div className={x.filters}>
        <label className={`${s.field} ${s.grow}`}>
          <span>بحث في المنشورات</span>
          <input className={s.input} type="search" value={query} onChange={(e) => setQuery(e.target.value)} placeholder="عنوان أو كلمة من النص" />
        </label>
        <label className={s.field}>
          <span>الترتيب</span>
          <select className={s.input} value={sort} onChange={(e) => setSort(e.target.value as keyof typeof sorts)}>
            {Object.entries(sorts).map(([k, v]) => (
              <option key={k} value={k}>
                {v}
              </option>
            ))}
          </select>
        </label>
        <div className={`${s.segmented} ${x.seg}`} role="group" aria-label="حالة المنشور">
          {(
            [
              ['all', 'الكل'],
              ['published', 'منشور'],
              ['scheduled', 'مجدول'],
            ] as const
          ).map(([k, v]) => (
            <button key={k} type="button" aria-pressed={status === k} onClick={() => setStatus(k)}>
              {v}
            </button>
          ))}
        </div>
      </div>
      <p className={s.small} role="status">
        المنشورات المعروضة <span className={s.num}>{list.length}</span>، بوصول إجمالي <span className={s.num}>{fmt(reach)}</span>
      </p>
      {list.length === 0 ? (
        <Empty
          icon="search"
          title="لا منشورات تطابق البحث"
          action={
            <button
              type="button"
              className={s.btn}
              onClick={() => {
                setQuery('');
                setStatus('all');
              }}
            >
              مسح البحث
            </button>
          }
        />
      ) : (
        <ul className={x.posts}>
          {list.map((p) => {
            const t = totals(p, on);
            return (
              <li key={p.id}>
                <Link to={n.href('content', p.id)} go={() => n.go('content', p.id)} className={x.post}>
                  <Art post={p} />
                  <div className={x.postBody}>
                    <div className={s.spread}>
                      <Tag t={p.stats ? 'ok' : 'warn'}>{p.stats ? 'منشور' : 'مجدول'}</Tag>
                      <ChannelMarks list={p.channels.filter((c) => on.includes(c))} />
                    </div>
                    <h2>{p.title}</h2>
                    <small>
                      {shortDay(p.date)}، {timeLabel(p.time)}
                    </small>
                    {p.stats ? (
                      <>
                        <span className={x.meter} aria-hidden="true">
                          <i style={{ inlineSize: `${(t.reach / top) * 100}%` }} />
                        </span>
                        <div className={s.spread}>
                          <span>
                            وصول <b className={s.num}>{fmt(t.reach)}</b>
                          </span>
                          <span>
                            تفاعل <b className={s.num}>{fmt(t.rate, 1)}%</b>
                          </span>
                        </div>
                      </>
                    ) : (
                      <span className={s.muted}>تظهر الأرقام بعد النشر</span>
                    )}
                  </div>
                </Link>
              </li>
            );
          })}
        </ul>
      )}
    </>
  );
}

function PostView({ post, on, nav: n, onDelete }: { post: Post; on: Channel[]; nav: Nav; onDelete: () => void }) {
  const [confirm, setConfirm] = useState(false);
  const shown = post.channels.filter((c) => on.includes(c));
  const t = totals(post, on);
  return (
    <>
      <Link to={n.href('content')} go={() => n.go('content')} className={s.btn}>
        <Icon name="arrowR" size={16} />
        كل المحتوى
      </Link>
      <article className={x.detail}>
        <Art post={post} />
        <div className={s.stack}>
          <h2>{post.title}</h2>
          <p>{post.text}</p>
          <p className={s.muted}>
            {post.stats ? 'نُشر' : 'موعد النشر'} {gDate(post.date, { weekday: 'long', day: 'numeric', month: 'long' })}، {timeLabel(post.time)}
          </p>
          {!post.stats && (
            <button type="button" className={s.btnDanger} onClick={() => setConfirm(true)}>
              <Icon name="trash" size={16} />
              حذف من الجدول
            </button>
          )}
        </div>
      </article>
      {shown.length === 0 ? (
        <Empty icon="filter" title="هذا المنشور خارج القنوات المفعّلة" hint="فعّل إحدى قنواته من أعلى الصفحة لعرض تفاصيلها." />
      ) : (
        <div className={x.tableWrap}>
          <table className={x.table}>
            <thead>
              <tr>
                <th>القناة</th>
                <th>الوصول</th>
                <th>الإعجابات</th>
                <th>التعليقات</th>
                <th>المشاركات</th>
              </tr>
            </thead>
            <tbody>
              {shown.map((c) => {
                const v = post.stats?.[c];
                return (
                  <tr key={c}>
                    <th scope="row">{channels[c].name}</th>
                    {(['reach', 'likes', 'comments', 'shares'] as const).map((k) => (
                      <td key={k} className={s.num}>
                        {v ? fmt(v[k]) : 'لم يُنشر'}
                      </td>
                    ))}
                  </tr>
                );
              })}
            </tbody>
            {post.stats && (
              <tfoot>
                <tr>
                  <th scope="row">المجموع</th>
                  <td className={s.num}>{fmt(t.reach)}</td>
                  <td className={s.num}>{fmt(t.likes)}</td>
                  <td className={s.num}>{fmt(t.comments)}</td>
                  <td className={s.num}>{fmt(t.shares)}</td>
                </tr>
              </tfoot>
            )}
          </table>
        </div>
      )}
      {confirm && (
        <Dialog title="حذف المنشور المجدول" onClose={() => setConfirm(false)}>
          <p>سيُزال «{post.title}» من المخطط ولن يُنشر.</p>
          <div className={x.dialogActions}>
            <button type="button" className={s.btn} onClick={() => setConfirm(false)}>
              إبقاء المنشور
            </button>
            <button type="button" className={s.btnDanger} onClick={onDelete}>
              حذف المنشور
            </button>
          </div>
        </Dialog>
      )}
    </>
  );
}

/* ───────── المخطط ───────── */
function Planner({ posts, on, nav: n, selected, presetTime, onSchedule }: { posts: Post[]; on: Channel[]; nav: Nav; selected: string; presetTime: number; onSchedule: (p: Post) => void }) {
  const [month, setMonth] = useState(selected.slice(0, 7));
  useEffect(() => setMonth(selected.slice(0, 7)), [selected]);
  const [y, m] = month.split('-').map(Number);
  const lead = new Date(y, m - 1, 1).getDay();
  const length = new Date(y, m, 0).getDate();
  const list = visible(posts, on);
  const dayPosts = list.filter((p) => p.date === selected).sort((a, b) => a.time - b.time);
  const shift = (by: number) => {
    const d = new Date(y, m - 1 + by, 1);
    setMonth(`${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`);
  };

  return (
    <div className={x.planner}>
      <div>
        <div className={s.spread}>
          <button type="button" className={s.btn} onClick={() => shift(-1)} aria-label="الشهر السابق">
            <Icon name="chevR" />
          </button>
          <h2 aria-live="polite">{gDate(`${month}-01`, { month: 'long', year: 'numeric' })}</h2>
          <button type="button" className={s.btn} onClick={() => shift(1)} aria-label="الشهر التالي">
            <Icon name="chevL" />
          </button>
        </div>
        <div className={x.week} aria-hidden="true">
          {weekdays.map((d) => (
            <span key={d}>{d.replace('ال', '')}</span>
          ))}
        </div>
        <div className={x.month}>
          {Array.from({ length: lead }, (_, i) => (
            <span key={`e${i}`} />
          ))}
          {Array.from({ length }, (_, i) => {
            const iso = `${month}-${String(i + 1).padStart(2, '0')}`;
            const here = list.filter((p) => p.date === iso);
            return (
              <Link key={iso} to={n.href('planner', iso)} go={() => n.go('planner', iso)} className={`${x.cell} ${iso === selected ? x.cellOn : ''} ${iso === todayIso() ? x.cellToday : ''}`}>
                <span className={s.num}>{i + 1}</span>
                <span className={x.srOnly}>
                  {gDate(iso)}، عدد المنشورات {here.length}
                  {iso === selected ? '، اليوم المحدد' : ''}
                </span>
                {here.length > 0 && (
                  <span className={x.dots} aria-hidden="true">
                    {here.slice(0, 3).map((p) => (
                      <i key={p.id} style={{ background: channels[p.channels[0]].color }} className={p.stats ? '' : x.hollow} />
                    ))}
                    {here.length > 3 && '+'}
                  </span>
                )}
              </Link>
            );
          })}
        </div>
        <p className={s.small}>النقطة الممتلئة منشور نُشر، والمفرغة منشور مجدول.</p>

        <h3 className={x.sub}>{gDate(selected, { weekday: 'long', day: 'numeric', month: 'long' })}</h3>
        {dayPosts.length === 0 ? (
          <p className={x.quiet}>لا منشورات في هذا اليوم. اكتب منشورك في المحرر وسيظهر هنا.</p>
        ) : (
          <ul className={x.agenda}>
            {dayPosts.map((p) => (
              <li key={p.id}>
                <Link to={n.href('content', p.id)} go={() => n.go('content', p.id)}>
                  <span className={s.num}>{timeLabel(p.time)}</span>
                  <strong>{p.title}</strong>
                  <ChannelMarks list={p.channels} />
                  <Tag t={p.stats ? 'ok' : 'warn'}>{p.stats ? 'منشور' : 'مجدول'}</Tag>
                </Link>
              </li>
            ))}
          </ul>
        )}
      </div>
      <Composer date={selected} presetTime={presetTime} on={on} nav={n} onSchedule={onSchedule} />
    </div>
  );
}

const toClock = (min: number) => `${String(Math.floor(min / 60)).padStart(2, '0')}:${String(min % 60).padStart(2, '0')}`;

function Composer({ date, presetTime, on, nav: n, onSchedule }: { date: string; presetTime: number; on: Channel[]; nav: Nav; onSchedule: (p: Post) => void }) {
  const [text, setText] = useState('');
  const [picked, setPicked] = useState<Channel[]>(on);
  const [time, setTime] = useState(toClock(presetTime));
  const [preview, setPreview] = useState<Channel>(on[0]);
  const [tried, setTried] = useState(false);
  const [done, setDone] = useState<{ id: string; date: string } | null>(null);
  const [pending, run] = usePending();
  const errId = useId();

  const current = picked.includes(preview) ? preview : picked[0];
  const limit = picked.length ? Math.min(...picked.map((c) => channels[c].limit)) : channels.photo.limit;
  const [h, min] = time.split(':').map(Number);
  const past = !!time && new Date(`${date}T${time}:00`).getTime() <= Date.now();
  const errors = {
    channels: picked.length ? '' : 'اختر قناة واحدة على الأقل.',
    text: !text.trim() ? 'اكتب نص المنشور.' : text.length > limit ? `النص أطول من حد القناة بمقدار ${text.length - limit} حرفاً. اختصره أو ألغِ القناة.` : '',
    time: !time ? 'حدد وقت النشر.' : past ? 'هذا الموعد مضى. اختر يوماً أو وقتاً لاحقاً من الآن.' : '',
  };

  const submit = () => {
    setTried(true);
    if (errors.channels || errors.text || errors.time) return;
    run(() => {
      const id = `n${uid()}`;
      const first = text.trim().split('\n')[0];
      onSchedule({ id, title: first.length > 32 ? `${first.slice(0, 32)}…` : first, text: text.trim(), date, time: h * 60 + min, channels: channelIds.filter((c) => picked.includes(c)) });
      setDone({ id, date });
      setText('');
      setTried(false);
    });
  };

  return (
    <form
      className={x.composer}
      noValidate
      onSubmit={(e) => {
        e.preventDefault();
        submit();
      }}
    >
      <h2>منشور جديد</h2>
      <fieldset>
        <legend>ينشر على</legend>
        <div className={x.toggles}>
          {channelIds.map((c) => (
            <button
              key={c}
              type="button"
              className={x.toggle}
              style={{ '--c': channels[c].color } as CSSProperties}
              aria-pressed={picked.includes(c)}
              onClick={() => setPicked(picked.includes(c) ? picked.filter((p) => p !== c) : [...picked, c])}
            >
              <Icon name={picked.includes(c) ? 'check' : channels[c].icon} size={16} />
              {channels[c].name}
            </button>
          ))}
        </div>
        {tried && errors.channels && <p className={x.err}>{errors.channels}</p>}
      </fieldset>
      <label className={s.field}>
        <span>نص المنشور</span>
        <textarea className={s.input} rows={4} value={text} onChange={(e) => setText(e.target.value)} aria-invalid={tried && !!errors.text} aria-describedby={errId} placeholder="ماذا تريد أن تقول لجمهورك؟" />
      </label>
      <div id={errId}>
        <p className={`${x.counter} ${text.length > limit ? x.over : ''}`}>
          <span className={s.num}>
            {text.length} / {limit}
          </span>{' '}
          حرفاً، حسب أقصر حد بين القنوات المختارة
        </p>
        {(tried || text.length > limit) && errors.text && <p className={x.err}>{errors.text}</p>}
      </div>
      <label className={s.field}>
        <span>وقت النشر يوم {gDate(date)}</span>
        <input className={s.input} type="time" value={time} onChange={(e) => setTime(e.target.value)} aria-invalid={tried && !!errors.time} />
      </label>
      {tried && errors.time && <p className={x.err}>{errors.time}</p>}

      {current && (
        <div>
          <div className={`${s.segmented} ${x.seg}`} role="group" aria-label="معاينة حسب القناة">
            {picked.map((c) => (
              <button key={c} type="button" aria-pressed={current === c} onClick={() => setPreview(c)}>
                {channels[c].name}
              </button>
            ))}
          </div>
          <div className={`${x.preview} ${x[current]}`}>
            <div className={x.previewHead}>
              <span aria-hidden="true">م</span>
              <strong>مقهى المزن</strong>
              <small>{time ? timeLabel(h * 60 + min) : ''}</small>
            </div>
            {current !== 'text' && (
              <div className={x.previewMedia} aria-hidden="true">
                <Icon name={channels[current].icon} size={34} />
              </div>
            )}
            <p>
              {text ? text.slice(0, channels[current].limit) : <span className={s.muted}>يظهر نص المنشور هنا</span>}
              {text.length > channels[current].limit && <mark>{text.slice(channels[current].limit)}</mark>}
            </p>
          </div>
        </div>
      )}
      <button type="submit" className={s.btnPrimary} disabled={pending}>
        <Icon name="send" size={16} />
        {pending ? 'جارٍ الجدولة…' : 'جدولة المنشور'}
      </button>
      {done && (
        <p className={x.done} role="status">
          أضيف المنشور إلى {gDate(done.date)}.{' '}
          <Link to={n.href('content', done.id)} go={() => n.go('content', done.id)}>
            عرضه في المحتوى
          </Link>
        </p>
      )}
    </form>
  );
}

/* ───────── الجمهور ───────── */
const ages = ['18 إلى 24', '25 إلى 34', '35 إلى 44', '45 فأكثر'];
const ageMix: Record<Channel, number[]> = { photo: [29, 41, 20, 10], video: [46, 33, 14, 7], text: [15, 37, 31, 17] };
const womenShare: Record<Channel, number> = { photo: 58, video: 49, text: 37 };
const cities = ['الرياض', 'جدة', 'الدمام', 'المدينة المنورة', 'أبها'];
const cityMix: Record<Channel, number[]> = { photo: [38, 27, 16, 11, 8], video: [34, 30, 15, 9, 12], text: [47, 22, 18, 8, 5] };
const followers: Record<Channel, number> = { photo: 48200, video: 31500, text: 19800 };

function Audience({ on, onPick }: { on: Channel[]; onPick: (day: number, hour: number) => void }) {
  const [cell, setCell] = useState<[number, number]>([4, 10]);
  const grid = useRef<HTMLDivElement>(null);
  const total = on.reduce((a, c) => a + followers[c], 0);
  const mix = (get: (c: Channel) => number) => on.reduce((a, c) => a + get(c) * followers[c], 0) / total;
  const women = mix((c) => womenShare[c]);
  const [day, slot] = cell;

  const key = (e: KeyboardEvent) => {
    const step = { ArrowLeft: [0, 1], ArrowRight: [0, -1], ArrowUp: [-1, 0], ArrowDown: [1, 0] }[e.key];
    if (!step) return;
    e.preventDefault();
    const d = Math.max(0, Math.min(6, day + step[0]));
    const h = Math.max(0, Math.min(11, slot + step[1]));
    setCell([d, h]);
    grid.current?.querySelector<HTMLElement>(`[data-cell="${d}-${h}"]`)?.focus();
  };

  return (
    <>
      <section className={x.section} aria-labelledby="rasd-heat">
        <h2 id="rasd-heat">أفضل وقت للنشر</h2>
        <p className={s.muted}>المؤشر من 100، وكلما ارتفع زاد حضور جمهورك. اختر خانة أو تنقّل بالأسهم.</p>
        <div className={x.heatWrap}>
          <div className={x.heat} ref={grid} onKeyDown={key}>
            <span />
            {slots.map((h) => (
              <span key={h} className={x.hourHead}>
                {timeLabel(h * 60).replace(':00', '')}
              </span>
            ))}
            {weekdays.map((name, d) => (
              <div key={name} className={x.heatRow}>
                <span className={x.dayHead}>{name}</span>
                {slots.map((h, i) => {
                  const v = heat(d, h, on);
                  const active = d === day && i === slot;
                  return (
                    <button
                      key={h}
                      type="button"
                      data-cell={`${d}-${i}`}
                      tabIndex={active ? 0 : -1}
                      aria-pressed={active}
                      aria-label={`${name} ${timeLabel(h * 60)}، المؤشر ${v}`}
                      className={x.heatCell}
                      style={{ '--v': `${v}%` } as CSSProperties}
                      onClick={() => setCell([d, i])}
                    >
                      {v}
                    </button>
                  );
                })}
              </div>
            ))}
          </div>
        </div>
        <div className={x.pick} role="status">
          <span>
            {weekdays[day]}، {timeLabel(slots[slot] * 60)}: المؤشر <b className={s.num}>{heat(day, slots[slot], on)}</b>
          </span>
          <button type="button" className={s.btnPrimary} onClick={() => onPick(day, slots[slot])}>
            جدولة منشور في هذا الوقت
          </button>
        </div>
        <ul className={x.best} aria-label="أقوى ثلاثة أوقات">
          {bestSlots(on).map((b) => (
            <li key={`${b.day}-${b.hour}`}>
              <button type="button" onClick={() => onPick(b.day, b.hour)}>
                <strong>{weekdays[b.day]}</strong>
                <span>{timeLabel(b.hour * 60)}</span>
                <span>
                  مؤشر <b className={s.num}>{b.v}</b>
                </span>
              </button>
            </li>
          ))}
        </ul>
      </section>

      <section className={x.demo} aria-label="تركيبة الجمهور">
        <div>
          <h2>الأعمار</h2>
          <p className={s.muted}>
            من <span className={s.num}>{fmt(total)}</span> متابعاً على القنوات المفعّلة
          </p>
          <Bars rows={ages.map((a, i) => [a, mix((c) => ageMix[c][i])])} />
        </div>
        <div>
          <h2>النساء والرجال</h2>
          <div className={x.donutBox}>
            <svg viewBox="0 0 42 42" role="img" aria-label={`النساء ${Math.round(women)} بالمئة، الرجال ${100 - Math.round(women)} بالمئة`}>
              <circle cx="21" cy="21" r="15.9" fill="none" stroke="#29d3e8" strokeWidth="6" />
              <circle cx="21" cy="21" r="15.9" fill="none" stroke="#ff3d81" strokeWidth="6" pathLength="100" strokeDasharray={`${women} ${100 - women}`} transform="rotate(-90 21 21)" />
            </svg>
            <ul className={x.legend}>
              <li>
                <i style={{ backgroundColor: '#ff3d81' }} />
                نساء <b className={s.num}>{Math.round(women)}%</b>
              </li>
              <li>
                <i style={{ backgroundColor: '#29d3e8' }} />
                رجال <b className={s.num}>{100 - Math.round(women)}%</b>
              </li>
            </ul>
          </div>
        </div>
        <div>
          <h2>المدن</h2>
          <Bars rows={cities.map((city, i) => [city, mix((c) => cityMix[c][i])])} />
        </div>
      </section>
    </>
  );
}

function Bars({ rows }: { rows: [string, number][] }) {
  return (
    <ul className={x.bars}>
      {rows.map(([label, v]) => (
        <li key={label}>
          <span>{label}</span>
          <span className={x.meter} aria-hidden="true">
            <i style={{ inlineSize: `${v}%` }} />
          </span>
          <b className={s.num}>{Math.round(v)}%</b>
        </li>
      ))}
    </ul>
  );
}

/* ───────── التقرير ───────── */
const blockNames = { summary: 'الخلاصة', river: 'نهر المشاعر', channels: 'القنوات', top: 'أفضل المنشورات', time: 'أوقات النشر' };
type Block = keyof typeof blockNames;
interface ReportState {
  order: Block[];
  hidden: Block[];
}

function Report({ posts, on, nav: n, print }: { posts: Post[]; on: Channel[]; nav: Nav; print: boolean }) {
  const [state, setState] = usePersisted<ReportState>('rasd:report', { order: Object.keys(blockNames) as Block[], hidden: [] });
  const data = sumDays(on).slice(-7);
  const total = data.reduce((a, d) => a + d.pos + d.neu + d.neg, 0);
  const pos = data.reduce((a, d) => a + d.pos, 0);
  const done = visible(posts, on).filter((p) => p.stats);
  const reach = done.reduce((a, p) => a + totals(p, on).reach, 0);
  const shown = state.order.filter((b) => !state.hidden.includes(b));

  const move = (i: number, by: number) => {
    const order = [...state.order];
    [order[i], order[i + by]] = [order[i + by], order[i]];
    setState({ ...state, order });
  };

  const content: Record<Block, ReactNode> = {
    summary: (
      <p>
        ذُكرت العلامة <b className={s.num}>{fmt(total)}</b> مرة خلال آخر 7 أيام، منها <b className={s.num}>{fmt((pos / total) * 100)}%</b> بنبرة إيجابية. بلغ وصول المنشورات المنشورة <b className={s.num}>{fmt(reach)}</b>، ويوجد في الجدول منشورات
        قادمة عددها <b className={s.num}>{visible(posts, on).length - done.length}</b>.
      </p>
    ),
    river: (
      <>
        <svg className={x.reportRiver} viewBox={`0 0 ${W} ${H}`} preserveAspectRatio="none" role="img" aria-label="توزع المشاعر خلال آخر 14 يوماً">
          <River data={sumDays(on)} />
        </svg>
        <Axis />
        <Legend />
      </>
    ),
    channels: <Bars rows={on.map((c) => [channels[c].name, (sumDays([c]).slice(-7).reduce((a, d) => a + d.pos + d.neu + d.neg, 0) / total) * 100])} />,
    top: done.length ? (
      <ol className={x.topList}>
        {[...done]
          .sort((a, b) => totals(b, on).reach - totals(a, on).reach)
          .slice(0, 3)
          .map((p) => (
            <li key={p.id}>
              <span>{p.title}</span>
              <b className={s.num}>{fmt(totals(p, on).reach)}</b>
            </li>
          ))}
      </ol>
    ) : (
      <p>لا منشورات منشورة على القنوات المفعّلة.</p>
    ),
    time: (
      <ul className={x.topList}>
        {bestSlots(on).map((b) => (
          <li key={b.day}>
            <span>
              {weekdays[b.day]}، {timeLabel(b.hour * 60)}
            </span>
            <b className={s.num}>{b.v}</b>
          </li>
        ))}
      </ul>
    ),
  };

  const sheet = (
    <article className={print ? x.paper : x.draft}>
      <header>
        <h2>تقرير مقهى المزن</h2>
        <p>
          من {gDate(addDays(todayIso(), -6))} إلى {gDate(todayIso())}، يشمل {on.map((c) => channels[c].name).join('، ')}
        </p>
      </header>
      {shown.length === 0 ? (
        <p>كل الأقسام مخفية. أظهر قسماً واحداً على الأقل.</p>
      ) : (
        shown.map((b) => (
          <section key={b}>
            <h3>{blockNames[b]}</h3>
            {content[b]}
          </section>
        ))
      )}
    </article>
  );

  if (print)
    return (
      <>
        <Link to={n.href('report')} go={() => n.go('report')} className={s.btn}>
          <Icon name="arrowR" size={16} />
          العودة إلى الترتيب
        </Link>
        {sheet}
      </>
    );

  return (
    <div className={x.report}>
      <aside className={x.arrange} aria-label="ترتيب أقسام التقرير">
        <h2>ترتيب الأقسام</h2>
        <ul>
          {state.order.map((b, i) => {
            const hidden = state.hidden.includes(b);
            return (
              <li key={b} className={hidden ? x.off : ''}>
                <span>{blockNames[b]}</span>
                <button type="button" className={x.icon} disabled={i === 0} onClick={() => move(i, -1)} aria-label={`رفع قسم ${blockNames[b]}`}>
                  <Icon name="chevD" style={{ transform: 'rotate(180deg)' }} />
                </button>
                <button type="button" className={x.icon} disabled={i === state.order.length - 1} onClick={() => move(i, 1)} aria-label={`خفض قسم ${blockNames[b]}`}>
                  <Icon name="chevD" />
                </button>
                <button type="button" className={x.icon} aria-pressed={!hidden} aria-label={`إظهار قسم ${blockNames[b]}`} onClick={() => setState({ ...state, hidden: hidden ? state.hidden.filter((h) => h !== b) : [...state.hidden, b] })}>
                  <Icon name={hidden ? 'x' : 'eye'} />
                </button>
              </li>
            );
          })}
        </ul>
        <Link to={n.href('report', 'print')} go={() => n.go('report', 'print')} className={s.btnPrimary}>
          <Icon name="printer" size={16} />
          معاينة الطباعة
        </Link>
      </aside>
      {sheet}
    </div>
  );
}
