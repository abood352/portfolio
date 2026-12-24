import '@fontsource/tajawal/400.css';
import '@fontsource/tajawal/500.css';
import '@fontsource/tajawal/700.css';
import '@fontsource/noto-naskh-arabic/400.css';
import '@fontsource/noto-naskh-arabic/700.css';
import { Fragment, useEffect, useId, useMemo, useRef, useState, type CSSProperties, type KeyboardEvent, type ReactNode } from 'react';
import { gDate, timeLabel, usePending } from '../gulf';
import { Icon, type IconName } from '../icons';
import { addDays, fmt, todayIso, uid, usePersisted, useRoute, useTitle, useToast } from '../kit';
import { Dialog, Link, Toast } from '../ui';
import x from './rasd.module.css';

/* ───────── القنوات ───────── */
type Channel = 'photo' | 'video' | 'text';
type Mood = 'pos' | 'neu' | 'neg';

const channelIds: Channel[] = ['photo', 'video', 'text'];
const channels: Record<Channel, { name: string; icon: IconName; color: string; limit: number; share: number }> = {
  photo: { name: 'منصة الصور', icon: 'image', color: '#23272b', limit: 2200, share: 1 },
  video: { name: 'منصة الفيديو', icon: 'play', color: '#59616a', limit: 150, share: 0.74 },
  text: { name: 'المنصة النصية', icon: 'message', color: '#878f98', limit: 280, share: 0.56 },
};
const moods: Record<Mood, { name: string; color: string }> = {
  pos: { name: 'إيجابي', color: 'var(--ok)' },
  neu: { name: 'محايد', color: '#a9b0b7' },
  neg: { name: 'سلبي', color: 'var(--bad)' },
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
  /** Missing until the numbers are entered */
  stats?: Partial<Record<Channel, Stats>>;
  /** Day offset of an untouched sample post: its date follows today. Removed on edit. */
  seed?: number;
}

// title, text, day offset, time, channels, total reach
const published: [string, string, number, number, Channel[], number][] = [
  ['V60 إثيوبي قوجي 19 ر.س، فرع العليا', 'V60 إثيوبي قوجي بسعر 19 ر.س في فرع العليا. حجم واحد 250 مل.', -1, 467, ['photo', 'video', 'text'], 23870],
  ['تحميص دفعة كولومبيا، كيس 250 غ بـ 58 ر.س', 'حمّصنا دفعة كولومبيا هويلا يوم الأحد. الكيس 250 غ بـ 58 ر.س في العليا والكورنيش.', -2, 798, ['video'], 84310],
  ['سحب على 5 بطاقات بقيمة 50 ر.س', 'صوّر كوبك من أي فرع وانشره مع اسم الفرع. السحب يوم السبت.', -4, 1268, ['photo', 'text'], 11460],
  ['تعديل دوام فرع الكورنيش', 'فرع الكورنيش في الدمام من 6:00 صباحاً إلى 1:00 بعد منتصف الليل.', -5, 467, ['text'], 612],
  ['V60 في البيت: 15 غ بن و250 مل ماء', '15 غ بن، 250 مل ماء بحرارة 93، ومدة الصب دقيقتان ونصف.', -7, 798, ['video', 'photo'], 18240],
  ['نفدت كيكة التمر، ترجع الأحد', 'كيكة التمر نفدت في كل الفروع. ترجع الأحد بسعر 18 ر.س.', -9, 1268, ['photo'], 6935],
  ['كوب ثاني بنصف السعر، الأحد–الأربعاء', 'الكوب الثاني بنصف السعر قبل 10:00 صباحاً، من الأحد إلى الأربعاء، في كل الفروع.', -11, 467, ['photo', 'video', 'text'], 31520],
  ['لاتيه بالهيل: صغير 17 ر.س، كبير 21 ر.س', 'لاتيه بالهيل في فروع الرياض وجدة. صغير 17 ر.س وكبير 21 ر.س.', -13, 798, ['text'], 2148],
  ['كيكة التمر 18 ر.س، فرع العليا وبريدة', 'كيكة التمر بصوص الكراميل 18 ر.س في العليا وبريدة.', -15, 1268, ['photo'], 9073],
];
const planned: [string, string, number, number, Channel[]][] = [
  ['قائمة الشتاء: سحلب 16 ر.س', 'سحلب 16 ر.س وشوكولاتة ساخنة 19 ر.س في كل الفروع ابتداءً من الخميس.', 2, 1268, ['photo', 'video']],
  ['حفظ البن: علبة محكمة بعيداً عن الضوء', 'احفظ البن في علبة محكمة بعيداً عن الضوء، واطحنه قبل التحضير مباشرة.', 4, 798, ['text']],
  ['جلسات خارجية في فرع أبها', 'فتحنا 8 طاولات خارجية في فرع أبها، من 4:00 عصراً.', 7, 467, ['video', 'photo']],
];

function seedPosts(): Post[] {
  return [
    ...published.map(([title, text, off, time, on, total], i): Post => {
      const weight = on.reduce((a, c) => a + channels[c].share, 0);
      const split = on.map((c) => Math.round((total * channels[c].share) / weight));
      split[0] += total - split.reduce((a, v) => a + v, 0);
      return {
        id: `p${i + 1}`,
        title,
        text,
        date: addDays(todayIso(), off),
        time,
        channels: on,
        seed: off,
        stats: Object.fromEntries(
          on.map((c, k) => {
            const reach = split[k];
            return [c, { reach, likes: Math.round(reach * (0.03 + seeded(i + k * 9) * 0.07)), comments: i === 3 ? 0 : Math.round(reach * (0.004 + seeded(i * 2 + k) * 0.009)), shares: Math.round(reach * (0.003 + seeded(i * 5 + k) * 0.012)) }];
          }),
        ),
      };
    }),
    ...planned.map(([title, text, off, time, on], i): Post => ({ id: `s${i + 1}`, title, text, date: addDays(todayIso(), off), time, channels: on, seed: off })),
  ];
}

const toClock = (min: number) => `${String(Math.floor(min / 60)).padStart(2, '0')}:${String(min % 60).padStart(2, '0')}`;
const isPast = (date: string, time: number) => new Date(`${date}T${toClock(time)}:00`).getTime() <= Date.now();
/** A post is live once its time passes, with or without numbers */
const isLive = (p: Post) => !!p.stats || isPast(p.date, p.time);
const statusName = (p: Post) => (p.stats ? 'منشور' : isLive(p) ? 'بلا أرقام' : 'مجدول');
const statusTone = (p: Post) => (p.stats ? x.ok : isLive(p) ? x.info : x.warn);
const titleFrom = (text: string) => {
  const first = text.trim().split('\n')[0];
  return first.length > 32 ? `${first.slice(0, 32)}…` : first;
};

function exportCsv(list: Post[], on: Channel[]) {
  const cell = (v: string | number) => {
    const t = String(v);
    // leading formula characters are escaped so spreadsheets read them as text
    return `"${(/^[=+\-@]/.test(t) ? `'${t}` : t).replace(/"/g, '""')}"`;
  };
  const head = ['التاريخ', 'الوقت', 'العنوان', 'القنوات', 'الحالة', 'وصول', 'إعجابات', 'تعليقات', 'مشاركات', 'نسبة التفاعل %'];
  const rows = list.map((p) => {
    const t = totals(p, on);
    const nums = p.stats ? [t.reach, t.likes, t.comments, t.shares, t.rate.toFixed(1)] : ['', '', '', '', ''];
    return [p.date, toClock(p.time), p.title, p.channels.filter((c) => on.includes(c)).map((c) => channels[c].name).join('، '), statusName(p), ...nums];
  });
  const csv = [head, ...rows].map((r) => r.map(cell).join(',')).join('\r\n');
  const url = URL.createObjectURL(new Blob(['\ufeff', csv], { type: 'text/csv;charset=utf-8' }));
  const a = document.createElement('a');
  a.href = url;
  a.download = `rasd-posts-${todayIso()}.csv`;
  a.click();
  URL.revokeObjectURL(url);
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

/* ───────── الوارد ───────── */
interface Mention {
  id: number;
  who: string;
  handle: string;
  city?: string;
  channel: Channel;
  mood: Mood;
  text: string;
  /** minutes before now */
  ago: number;
  order?: number;
  replied?: boolean;
}
const sinceYesterday = (clock: number) => new Date().getHours() * 60 + new Date().getMinutes() + 1440 - clock;
function inbox(): Mention[] {
  const rows: Omit<Mention, 'id'>[] = [
    { who: 'نورة العتيبي', handle: '@noura_otb', city: 'الرياض', channel: 'photo', mood: 'pos', ago: 14, text: 'خلطة الهيل في اللاتيه صارت طلبي كل صباح' },
    { who: 'ابو سعد', handle: '@abusaad77', channel: 'text', mood: 'neg', ago: 38, text: 'الفرع مقفل؟؟' },
    { who: 'ريم الزهراني', handle: '@reem.z', city: 'جدة', channel: 'video', mood: 'pos', ago: 95, text: 'فيديو التحميص حلو، نبي واحد عن الإسبريسو' },
    { who: 'عبدالله القرني', handle: '@a_qarni', city: 'أبها', channel: 'text', mood: 'neu', ago: 170, text: 'فرع أبها يفتح بعد 12 ولا لا؟' },
    { who: 'هند المطيري', handle: '@hindm', city: 'الرياض', channel: 'text', mood: 'neg', ago: 260, order: 48213, text: 'كود الخصم ما انقبل بالتطبيق مرتين ودفعت السعر كامل' },
    { who: 'خالد الرشيدي', handle: '@khalid_rsh', city: 'بريدة', channel: 'video', mood: 'pos', ago: 420, replied: true, text: 'محمد في فرع بريدة بدّل لي الطلب بدون نقاش' },
    { who: 'فهد الشمري', handle: '@f_shammari', city: 'الرياض', channel: 'text', mood: 'neg', ago: sinceYesterday(540), order: 48102, replied: true, text: 'طلبت من فرع العليا 8:10 واستلمت 8:37' },
    { who: 'لمى الدوسري', handle: '@lama.d', city: 'الدمام', channel: 'photo', mood: 'pos', ago: 1500, replied: true, text: 'جلسة الكورنيش وقت المغرب مرة رايقة' },
    { who: 'تركي الحربي', handle: '@turki_hb', city: 'المدينة المنورة', channel: 'video', mood: 'neu', ago: 1710, replied: true, text: 'متى تفتحون فرع ثاني بالمدينة؟' },
    { who: 'أسماء البقمي', handle: '@asma_bq', city: 'مكة المكرمة', channel: 'photo', mood: 'neg', ago: 2980, order: 47955, text: 'طلبت توصيل لاتيه كبير وكيكتين الساعة 4، وصل بعد 50 دقيقة والقهوة باردة وكيكة وحدة بس. كلمت الرقم ثلاث مرات وما أحد رد، وللحين ما رجع لي المبلغ' },
    { who: 'سلطان الغامدي', handle: '@sultan_gh', city: 'الطائف', channel: 'photo', mood: 'pos', ago: 3200, replied: true, text: 'كيكة التمر مع القهوة السعودية ممتازة' },
    { who: 'جود السبيعي', handle: '@joud_s', city: 'الخبر', channel: 'video', mood: 'pos', ago: 3900, replied: true, text: 'جربت طريقة التقطير وضبطت من أول مرة' },
    { who: 'ماجد العنزي', handle: '@majed_az', city: 'تبوك', channel: 'text', mood: 'neu', ago: 4600, replied: true, text: 'القائمة الشتوية متى تنزل؟' },
    { who: 'm.', handle: '@m_2201', channel: 'text', mood: 'neg', ago: 5300, replied: true, text: 'غالي' },
    { who: 'دانة', handle: '@dana.coffee', channel: 'photo', mood: 'pos', ago: 6100, replied: true, text: 'القوجي هالمرة مضبوط' },
    { who: 'بدر العمري', handle: '@badr_omr', city: 'جدة', channel: 'text', mood: 'neu', ago: 7400, order: 47610, replied: true, text: 'أبي فاتورة ضريبية للطلب لو سمحتوا' },
    { who: 'شهد', handle: '@shahad_x', city: 'الرياض', channel: 'video', mood: 'neu', ago: 8300, replied: true, text: 'عندكم حليب شوفان؟' },
    { who: 'مشعل الدخيل', handle: '@mishal_d', city: 'بريدة', channel: 'photo', mood: 'neg', ago: 9100, order: 47388, replied: true, text: 'المواقف زحمة والطلب من السيارة طوّل' },
  ];
  return rows.map((m, i) => ({ ...m, id: i + 1 }));
}
const fresh: Mention[] = [
  { id: 101, who: 'وليد السهلي', handle: '@waleed_s', city: 'الرياض', channel: 'text', mood: 'neu', ago: 7, text: 'خلطة الهيل تنباع كيس ولا بس بالكوب؟' },
  { id: 102, who: 'رغد', handle: '@raghad.k', channel: 'photo', mood: 'pos', ago: 4, text: 'رجعت كيكة التمر وأخذت ثنتين' },
  { id: 103, who: 'يزيد الأحمري', handle: '@yazeed_a', city: 'أبها', channel: 'video', mood: 'neg', ago: 2, text: 'فرع أبها ما فيه مواقف وقت المغرب' },
];

/** Tracked terms: each hit inside a mention gets the press-clipping underline */
const terms = ['خلطة الهيل', 'كيكة التمر', 'القائمة الشتوية', 'فرع أبها'];
const termSplit = new RegExp(`(${terms.join('|')})`);
function Clipped({ text }: { text: string }) {
  return (
    <>
      {text.split(termSplit).map((part, i) =>
        i % 2 ? (
          <span key={i} className={x.clip}>
            {part}
          </span>
        ) : (
          <Fragment key={i}>{part}</Fragment>
        ),
      )}
    </>
  );
}

function Nothing({ title, hint, action }: { title: string; hint?: string; action?: ReactNode }) {
  return (
    <div className={x.empty}>
      <strong>{title}</strong>
      {hint && <p>{hint}</p>}
      {action}
    </div>
  );
}

const stamp = (ago: number) => {
  const d = new Date(Date.now() - ago * 60000);
  const iso = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  return `${shortDay(iso)}، ${timeLabel(d.getHours() * 60 + d.getMinutes())}`;
};
const lateBy = (days: number) => (days === 1 ? 'يوم' : days === 2 ? 'يومين' : days <= 10 ? `${days} أيام` : `${days} يوماً`);

/* ───────── أفضل وقت للنشر ───────── */
const weekdays = ['الأحد', 'الاثنين', 'الثلاثاء', 'الأربعاء', 'الخميس', 'الجمعة', 'السبت'];
const slots = Array.from({ length: 12 }, (_, i) => i * 2);
const peakHour: Record<Channel, number> = { photo: 20, video: 22, text: 12 };
function heat(day: number, hour: number, on: Channel[]) {
  const sum = on.reduce((a, c) => {
    const near = Math.exp(-((hour - peakHour[c]) ** 2) / 18);
    const weekend = day === 5 || day === 6 ? (c === 'text' ? 0.9 : 1.18) : 1;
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
  pulse: { label: 'المتابعة', title: 'المتابعة', icon: 'activity' },
  content: { label: 'المحتوى', title: 'أداء المحتوى', icon: 'grid' },
  planner: { label: 'المخطط', title: 'مخطط النشر', icon: 'calendar' },
  audience: { label: 'الجمهور', title: 'الجمهور', icon: 'users' },
  report: { label: 'التقرير', title: 'التقرير الأسبوعي', icon: 'doc' },
};

interface Nav {
  go: (p: Page, param?: string) => void;
  href: (p: Page, param?: string) => string;
}

export default function Rasd() {
  const { page, param, go, href } = useRoute('rasd', pages, 'pulse');
  const [on, setOn] = usePersisted<Channel[]>('rasd:channels', channelIds);
  const [stored, setPosts] = usePersisted<Post[]>('rasd:posts2', seedPosts);
  const posts = useMemo(() => stored.map((p) => (p.seed === undefined ? p : { ...p, date: addDays(todayIso(), p.seed) })), [stored]);
  const [removed, setRemoved] = useState<Post | null>(null);
  useEffect(() => {
    if (!removed) return;
    const t = setTimeout(() => setRemoved(null), 8000);
    return () => clearTimeout(t);
  }, [removed]);
  const [presetTime, setPresetTime] = useState(21 * 60);
  const [toast, show] = useToast();
  const post = page === 'content' && param ? posts.find((p) => p.id === param) : undefined;
  useTitle(`${post?.title ?? nav[page].title} | رصد`);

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
      <header className={x.head}>
        <span className={x.brand}>رصد</span>
        <h1>{nav[page].title}</h1>
        <div className={x.toggles} role="group" aria-label="القنوات المعروضة">
          {channelIds.map((c) => (
            <label key={c} className={x.check}>
              <input type="checkbox" checked={on.includes(c)} onChange={() => toggle(c)} />
              <Icon name={channels[c].icon} size={14} />
              {channels[c].name}
            </label>
          ))}
        </div>
      </header>
      <main className={x.main}>
        <div key={`${page}/${post?.id ?? ''}`} className={x.body}>
          {badParam ? (
            <Nothing
              title="لم نجد هذه الصفحة"
              hint="ربما حُذف المنشور أو أن الرابط غير صحيح."
              action={
                <Link to={href(page)} go={() => go(page)} className={x.btnPrimary}>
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
                onSave={(next, message) => {
                  setPosts((list) => list.map((p) => (p.id === next.id ? next : p)));
                  show(message);
                }}
                onDelete={() => {
                  setRemoved(post);
                  setPosts((list) => list.filter((p) => p.id !== post.id));
                  go('content');
                }}
              />
            ) : (
              <Content posts={posts} on={on} nav={route} onSave={(next) => {
                setPosts((list) => list.map((p) => (p.id === next.id ? next : p)));
                show('حُفظ التعديل');
              }} />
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
            <Report posts={posts} on={on} nav={route} print={param === 'print'} notify={show} />
          )}
        </div>
      </main>
      {removed && (
        <div className={x.undo} role="status">
          <span>حُذف «{removed.title}»</span>
          <button
            type="button"
            className={x.btn}
            onClick={() => {
              setPosts((list) => [...list, removed]);
              setRemoved(null);
            }}
          >
            تراجع
          </button>
        </div>
      )}
      <nav className={x.sheets} aria-label="أقسام رصد">
        {pages.map((p) => (
          <Link key={p} to={href(p)} go={() => go(p)} current={p === page} className={x.sheet}>
            {nav[p].label}
          </Link>
        ))}
      </nav>
      <div className={x.toastHost}>
        <Toast toast={toast} />
      </div>
    </div>
  );
}

/* ───────── صفحة النبض ───────── */
const dayTotal = (d: DayMood) => d.pos + d.neu + d.neg;

function Legend() {
  return (
    <ul className={x.legend}>
      {(Object.keys(moods) as Mood[]).map((m) => (
        <li key={m}>
          <i style={{ background: moods[m].color }} />
          {moods[m].name}
        </li>
      ))}
    </ul>
  );
}

/** Daily counts sheet: one column per day, oldest first (rightmost in RTL) */
function CountGrid({ on }: { on: Channel[] }) {
  const [sel, setSel] = useState({ r: 0, c: DAYS - 1 });
  const wrap = useRef<HTMLDivElement>(null);
  useEffect(() => {
    // open the sheet on the latest day when it does not fit
    if (wrap.current) wrap.current.scrollLeft = -wrap.current.scrollWidth;
  }, []);
  const data = sumDays(on);
  const rows = [
    ...on.map((c) => ({ key: c as string, name: channels[c].name, values: daily[c].map(dayTotal) })),
    ...(Object.keys(moods) as Mood[]).map((m) => ({ key: m as string, name: moods[m].name, values: data.map((d) => d[m]) })),
  ];
  const totalsRow = data.map(dayTotal);
  const top = Math.max(...totalsRow);
  const r = Math.min(sel.r, rows.length - 1);
  const { c } = sel;
  const value = rows[r].values[c];
  const sum = (list: number[]) => list.reduce((a, v) => a + v, 0);
  const week = sum(totalsRow.slice(-7));
  const before = sum(totalsRow.slice(-14, -7));
  const share = (from: number, to: number | undefined, m: Mood) => (sum(data.slice(from, to).map((d) => d[m])) / sum(data.slice(from, to).map(dayTotal))) * 100;
  const change = (v: number, unit: string) => (
    <span className={x.change}>
      (<bdi dir="ltr">{`${v >= 0 ? '+' : ''}${fmt(v, 1)}${unit === '%' ? unit : ''}`}</bdi>
      {unit === '%' ? '' : unit})
    </span>
  );

  const key = (e: KeyboardEvent) => {
    const step = { ArrowLeft: [0, 1], ArrowRight: [0, -1], ArrowUp: [-1, 0], ArrowDown: [1, 0] }[e.key];
    if (!step) return;
    e.preventDefault();
    const next = { r: Math.max(0, Math.min(rows.length - 1, r + step[0])), c: Math.max(0, Math.min(DAYS - 1, c + step[1])) };
    setSel(next);
    wrap.current?.querySelector<HTMLElement>(`[data-cell="${next.r}-${next.c}"]`)?.focus();
  };

  return (
    <section className={x.block} aria-labelledby="rasd-daily">
      <div className={x.bar}>
        <h2 id="rasd-daily">الإشارات يومياً</h2>
        <Legend />
      </div>
      <p className={x.formula} aria-live="polite">
        <span>
          {rows[r].name}، {gDate(dayIso(c), { weekday: 'long', day: 'numeric', month: 'long' })}
        </span>
        <b className={x.num}>{fmt(value)}</b>
        {c > 0 && (
          <span className={x.muted}>
            اليوم السابق <span className={x.num}>{fmt(rows[r].values[c - 1])}</span>
          </span>
        )}
      </p>
      <div className={x.scroll} ref={wrap}>
        <table className={x.grid} onKeyDown={key}>
          <thead>
            <tr>
              <th scope="col">البند</th>
              {totalsRow.map((_, i) => (
                <th key={i} scope="col">
                  {shortDay(dayIso(i))}
                </th>
              ))}
              <th scope="col">المجموع</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((row, i) => (
              <tr key={row.key} className={i === on.length ? x.split : undefined}>
                <th scope="row">{row.name}</th>
                {row.values.map((v, d) => (
                  <td key={d}>
                    <button type="button" data-cell={`${i}-${d}`} tabIndex={i === r && d === c ? 0 : -1} aria-pressed={i === r && d === c} onClick={() => setSel({ r: i, c: d })}>
                      {fmt(v)}
                    </button>
                  </td>
                ))}
                <td className={x.total}>{fmt(sum(row.values))}</td>
              </tr>
            ))}
          </tbody>
          <tfoot>
            <tr>
              <th scope="row">المجموع</th>
              {totalsRow.map((v, i) => (
                <td key={i}>{fmt(v)}</td>
              ))}
              <td>{fmt(sum(totalsRow))}</td>
            </tr>
            <tr className={x.volume} aria-hidden="true">
              <th>الحجم</th>
              {totalsRow.map((v, i) => (
                <td key={i}>
                  <i style={{ blockSize: `${(v / top) * 100}%` }} />
                </td>
              ))}
              <td />
            </tr>
          </tfoot>
        </table>
      </div>
      <p className={x.summary}>
        الإشارات في آخر 7 أيام: <b className={x.num}>{fmt(week)}</b> {change((week / before - 1) * 100, '%')}، إيجابي <b className={x.num}>{fmt(share(-7, undefined, 'pos'), 1)}%</b> {change(share(-7, undefined, 'pos') - share(-14, -7, 'pos'), ' نقطة')}، سلبي{' '}
        <b className={x.num}>{fmt(share(-7, undefined, 'neg'), 1)}%</b> {change(share(-7, undefined, 'neg') - share(-14, -7, 'neg'), ' نقطة')}. التغير مقارنة بالأيام السبعة السابقة.
      </p>
    </section>
  );
}

function Pulse({ on }: { on: Channel[] }) {
  const [base] = useState(inbox);
  const [fetched, setFetched] = usePersisted<number>('rasd:fetched', 0);
  const [answered, setAnswered] = usePersisted<number[]>('rasd:replied', []);
  const [edited, setEdited] = usePersisted<Record<number, Mood>>('rasd:moods', {});
  const [mood, setMood] = useState<Mood | 'all'>('all');
  const [term, setTerm] = useState('');
  const [query, setQuery] = useState('');
  const [note, setNote] = useState('');
  const [pending, run] = usePending();

  const feed = [...fresh.slice(0, fetched).reverse(), ...base].map((m) => ({ ...m, mood: edited[m.id] ?? m.mood }));
  const inScope = feed.filter((m) => on.includes(m.channel));
  const shown = inScope.filter((m) => (mood === 'all' || m.mood === mood) && m.text.includes(term) && `${m.who} ${m.handle} ${m.text} ${m.city ?? ''} ${m.order ?? ''}`.includes(query.trim()));

  const fetchNew = () =>
    run(() => {
      if (fetched >= fresh.length) return setNote('لا إشارات جديدة');
      setFetched(fetched + 1);
      setNote('وصلت إشارة واحدة');
    });

  return (
    <>
      <CountGrid on={on} />

      <section className={x.block} aria-labelledby="rasd-feed">
        <div className={x.bar}>
          <h2 id="rasd-feed">الوارد</h2>
          <span className={x.muted} role="status">
            {note}
          </span>
          <button type="button" className={x.btn} onClick={fetchNew} disabled={pending}>
            {pending ? 'جارٍ الجلب…' : 'جلب الجديد'}
          </button>
        </div>
        <div className={x.terms} role="group" aria-label="كلمات الرصد">
          <span>كلمات الرصد</span>
          {terms.map((w) => (
            <button key={w} type="button" aria-pressed={term === w} onClick={() => setTerm(term === w ? '' : w)}>
              <span className={x.clip}>{w}</span> <span className={x.num}>{inScope.filter((m) => m.text.includes(w)).length}</span>
            </button>
          ))}
        </div>
        <div className={x.filters}>
          <label className={`${x.field} ${x.grow}`}>
            <span>بحث في الإشارات</span>
            <input type="search" value={query} onChange={(e) => setQuery(e.target.value)} placeholder="اسم أو مدينة أو رقم طلب" />
          </label>
          <div className={x.seg} role="group" aria-label="تصفية حسب الشعور">
            {(['all', 'pos', 'neu', 'neg'] as const).map((m) => (
              <button key={m} type="button" aria-pressed={mood === m} onClick={() => setMood(m)}>
                {m === 'all' ? 'الكل' : moods[m].name}
              </button>
            ))}
          </div>
        </div>
        {shown.length === 0 ? (
          <Nothing
            title="لا إشارات تطابق التصفية"
            action={
              <button
                type="button"
                className={x.btn}
                onClick={() => {
                  setQuery('');
                  setMood('all');
                  setTerm('');
                }}
              >
                مسح التصفية
              </button>
            }
          />
        ) : (
          <div className={x.scroll}>
            <table className={`${x.table} ${x.mentions}`}>
              <thead>
                <tr>
                  <th>الوقت</th>
                  <th>النص</th>
                  <th>الاسم</th>
                  <th>المدينة</th>
                  <th>القناة</th>
                  <th>الشعور</th>
                  <th>الرد</th>
                </tr>
              </thead>
              <tbody>
                {shown.map((m) => {
                  const replied = m.replied || answered.includes(m.id);
                  const days = Math.floor(m.ago / 1440);
                  return (
                    <tr key={m.id}>
                      <td className={x.nowrap}>{stamp(m.ago)}</td>
                      <td className={x.quote}>
                        <Clipped text={m.text} />
                        {m.order && <small>طلب #{m.order}</small>}
                      </td>
                      <td>
                        {m.who}
                        <small>
                          <bdi dir="ltr">{m.handle}</bdi>
                        </small>
                      </td>
                      <td>{m.city}</td>
                      <td className={x.nowrap}>
                        <Icon name={channels[m.channel].icon} size={14} /> {channels[m.channel].name}
                      </td>
                      <td>
                        <select className={x[m.mood]} value={m.mood} aria-label={`شعور إشارة ${m.who}`} onChange={(e) => setEdited({ ...edited, [m.id]: e.target.value as Mood })}>
                          {(Object.keys(moods) as Mood[]).map((k) => (
                            <option key={k} value={k}>
                              {moods[k].name}
                            </option>
                          ))}
                        </select>
                      </td>
                      <td className={x.nowrap}>
                        <span className={x.reply}>
                          <span className={replied ? x.ok : days ? x.neg : x.info}>{replied ? 'تم الرد' : days ? `متأخر ${lateBy(days)}` : 'جديد'}</span>
                          {!replied && (
                            <button type="button" className={x.btn} onClick={() => setAnswered([...answered, m.id])}>
                              تعليم: تم الرد
                            </button>
                          )}
                        </span>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </>
  );
}

/* ───────── المحتوى ───────── */
function ChannelMarks({ list }: { list: Channel[] }) {
  return (
    <span className={x.marks}>
      {list.map((c) => (
        <span key={c} style={{ color: channels[c].color }} title={channels[c].name} role="img" aria-label={channels[c].name}>
          <Icon name={channels[c].icon} size={14} />
        </span>
      ))}
    </span>
  );
}

/** Scheduled posts are edited in their row; a past date or time is rejected */
function PostRow({ post, on, nav: n, onSave }: { post: Post; on: Channel[]; nav: Nav; onSave: (p: Post) => void }) {
  const [title, setTitle] = useState(post.title);
  const [date, setDate] = useState(post.date);
  const [time, setTime] = useState(toClock(post.time));
  const [error, setError] = useState('');
  const live = isLive(post);
  const t = totals(post, on);

  const commit = () => {
    const [h, min] = time.split(':').map(Number);
    if (!title.trim()) return setError('اكتب عنواناً');
    if (!date || !time || isPast(date, h * 60 + min)) return setError('الموعد مضى، لم يُحفظ');
    setError('');
    if (title.trim() === post.title && date === post.date && h * 60 + min === post.time) return;
    onSave({ ...post, title: title.trim(), date, time: h * 60 + min, seed: undefined });
  };
  const field = (value: string, set: (v: string) => void, label: string, type: string) => (
    <input type={type} value={value} aria-label={`${label}: ${post.title}`} aria-invalid={!!error} onChange={(e) => set(e.target.value)} onBlur={commit} onKeyDown={(e) => e.key === 'Enter' && commit()} />
  );
  const open = (
    <Link to={n.href('content', post.id)} go={() => n.go('content', post.id)} className={x.rowLink}>
      {live ? post.title : 'فتح'}
    </Link>
  );

  return (
    <tr>
      <td className={x.titleCell}>
        {live ? (
          open
        ) : (
          <span className={x.inline}>
            {field(title, setTitle, 'العنوان', 'text')}
            {open}
          </span>
        )}
        {error && (
          <small className={x.err} role="alert">
            {error}
          </small>
        )}
      </td>
      <td className={x.nowrap}>{live ? shortDay(post.date) : field(date, setDate, 'التاريخ', 'date')}</td>
      <td className={x.nowrap}>{live ? timeLabel(post.time) : field(time, setTime, 'الوقت', 'time')}</td>
      <td>
        <ChannelMarks list={post.channels.filter((c) => on.includes(c))} />
      </td>
      <td className={`${x.nowrap} ${statusTone(post)}`}>{statusName(post)}</td>
      <td className={x.num}>{post.stats ? fmt(t.reach) : ''}</td>
      <td className={x.num}>{post.stats ? `${fmt(t.rate, 1)}%` : ''}</td>
    </tr>
  );
}

const columns = [
  ['title', 'العنوان'],
  ['date', 'التاريخ'],
  ['time', 'الوقت'],
  ['', 'القنوات'],
  ['status', 'الحالة'],
  ['reach', 'الوصول'],
  ['rate', 'التفاعل'],
] as const;
type SortKey = Exclude<(typeof columns)[number][0], ''>;

function Content({ posts, on, nav: n, onSave }: { posts: Post[]; on: Channel[]; nav: Nav; onSave: (p: Post) => void }) {
  const [sort, setSort] = useState<{ key: SortKey; up: boolean }>({ key: 'reach', up: false });
  const [status, setStatus] = useState<'all' | 'published' | 'scheduled'>('all');
  const [query, setQuery] = useState('');
  const compare = (a: Post, b: Post) => {
    if (sort.key === 'title') return a.title.localeCompare(b.title, 'ar');
    if (sort.key === 'date') return a.date.localeCompare(b.date) || a.time - b.time;
    if (sort.key === 'time') return a.time - b.time;
    if (sort.key === 'status') return statusName(a).localeCompare(statusName(b), 'ar');
    return totals(a, on)[sort.key] - totals(b, on)[sort.key];
  };
  const list = visible(posts, on)
    .filter((p) => (status === 'all' || (status === 'published') === isLive(p)) && `${p.title} ${p.text}`.includes(query.trim()))
    .sort((a, b) => (sort.up ? compare(a, b) : compare(b, a)));
  const reach = list.reduce((a, p) => a + totals(p, on).reach, 0);

  return (
    <section className={x.block} aria-label="المنشورات">
      <div className={x.filters}>
        <label className={`${x.field} ${x.grow}`}>
          <span>بحث في المنشورات</span>
          <input type="search" value={query} onChange={(e) => setQuery(e.target.value)} placeholder="عنوان أو كلمة من النص" />
        </label>
        <div className={x.seg} role="group" aria-label="حالة المنشور">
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
        <button type="button" className={x.btn} disabled={!list.length} onClick={() => exportCsv(list, on)}>
          تصدير CSV
        </button>
      </div>
      {list.length === 0 ? (
        <Nothing
          title="لا منشورات تطابق البحث"
          action={
            <button
              type="button"
              className={x.btn}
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
        <div className={x.scroll}>
          <table className={x.table}>
            <thead>
              <tr>
                {columns.map(([k, label]) => (
                  <th key={label} aria-sort={k && sort.key === k ? (sort.up ? 'ascending' : 'descending') : undefined}>
                    {k ? (
                      <button type="button" onClick={() => setSort({ key: k, up: sort.key === k ? !sort.up : k === 'title' })}>
                        {label}
                        {sort.key === k && <Icon name="chevD" size={12} style={sort.up ? { transform: 'rotate(180deg)' } : undefined} />}
                      </button>
                    ) : (
                      label
                    )}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {list.map((p) => (
                <PostRow key={p.id} post={p} on={on} nav={n} onSave={onSave} />
              ))}
            </tbody>
            <tfoot>
              <tr>
                <td colSpan={5} role="status">
                  المجموع، عدد المنشورات: <span className={x.num}>{list.length}</span>
                </td>
                <td className={x.num}>{fmt(reach)}</td>
                <td />
              </tr>
            </tfoot>
          </table>
        </div>
      )}
    </section>
  );
}

const statKeys = ['reach', 'likes', 'comments', 'shares'] as const;
const statNames: Record<keyof Stats, string> = { reach: 'الوصول', likes: 'الإعجابات', comments: 'التعليقات', shares: 'المشاركات' };

function NumbersForm({ post, onSave, onClose }: { post: Post; onSave: (p: Post) => void; onClose: () => void }) {
  const [values, setValues] = useState<Record<string, string>>(() =>
    Object.fromEntries(post.channels.flatMap((c) => statKeys.map((k) => [`${c}.${k}`, String(post.stats?.[c]?.[k] ?? '')]))),
  );
  const [error, setError] = useState('');
  return (
    <form
      className={x.editor}
      noValidate
      onSubmit={(e) => {
        e.preventDefault();
        if (Object.values(values).some((v) => !/^\d+$/.test(v))) return setError('املأ كل الخانات بأرقام صحيحة، واكتب 0 لما لا يوجد.');
        const stats = Object.fromEntries(post.channels.map((c) => [c, Object.fromEntries(statKeys.map((k) => [k, Number(values[`${c}.${k}`])]))])) as Post['stats'];
        onSave({ ...post, stats, seed: undefined });
        onClose();
      }}
    >
      {post.channels.map((c) => (
        <fieldset key={c}>
          <legend>{channels[c].name}</legend>
          <div className={x.nums}>
            {statKeys.map((k) => (
              <label key={k} className={x.field}>
                <span>{statNames[k]}</span>
                <input type="number" inputMode="numeric" min="0" value={values[`${c}.${k}`]} onChange={(e) => setValues({ ...values, [`${c}.${k}`]: e.target.value })} />
              </label>
            ))}
          </div>
        </fieldset>
      ))}
      {error && (
        <p className={x.err} role="alert">
          {error}
        </p>
      )}
      <div className={x.actions}>
        <button type="submit" className={x.btnPrimary}>
          حفظ الأرقام
        </button>
        <button type="button" className={x.btn} onClick={onClose}>
          إلغاء
        </button>
      </div>
    </form>
  );
}

function EditForm({ post, onSave, onClose }: { post: Post; onSave: (p: Post) => void; onClose: () => void }) {
  const [text, setText] = useState(post.text);
  const [date, setDate] = useState(post.date);
  const [time, setTime] = useState(toClock(post.time));
  const [error, setError] = useState('');
  const limit = Math.min(...post.channels.map((c) => channels[c].limit));
  return (
    <form
      className={x.editor}
      noValidate
      onSubmit={(e) => {
        e.preventDefault();
        const [h, min] = time.split(':').map(Number);
        if (!text.trim()) return setError('اكتب نص المنشور.');
        if (text.length > limit) return setError(`النص أطول من الحد المسموح (${limit}).`);
        if (!date || !time || isPast(date, h * 60 + min)) return setError('اختر موعداً لاحقاً من الآن.');
        onSave({ ...post, title: text.trim() === post.text ? post.title : titleFrom(text), text: text.trim(), date, time: h * 60 + min, seed: undefined });
        onClose();
      }}
    >
      <label className={x.field}>
        <span>نص المنشور</span>
        <textarea rows={4} value={text} onChange={(e) => setText(e.target.value)} />
      </label>
      <div className={x.nums}>
        <label className={x.field}>
          <span>التاريخ</span>
          <input type="date" value={date} onChange={(e) => setDate(e.target.value)} />
        </label>
        <label className={x.field}>
          <span>الوقت</span>
          <input type="time" value={time} onChange={(e) => setTime(e.target.value)} />
        </label>
      </div>
      {error && (
        <p className={x.err} role="alert">
          {error}
        </p>
      )}
      <div className={x.actions}>
        <button type="submit" className={x.btnPrimary}>
          حفظ التعديل
        </button>
        <button type="button" className={x.btn} onClick={onClose}>
          إلغاء
        </button>
      </div>
    </form>
  );
}

function PostView({ post, on, nav: n, onSave, onDelete }: { post: Post; on: Channel[]; nav: Nav; onSave: (p: Post, message: string) => void; onDelete: () => void }) {
  const [confirm, setConfirm] = useState(false);
  const [editing, setEditing] = useState(false);
  const live = isLive(post);
  const shown = post.channels.filter((c) => on.includes(c));
  const t = totals(post, on);
  return (
    <>
      <Link to={n.href('content')} go={() => n.go('content')} className={`${x.btn} ${x.back}`}>
        <Icon name="arrowR" size={16} />
        كل المحتوى
      </Link>
      <article className={x.detail}>
        <h2>{post.title}</h2>
          <p className={x.postText}>{post.text}</p>
          <p className={x.muted}>
            <span className={statusTone(post)}>{statusName(post)}</span>، {live ? 'نُشر' : 'موعد النشر'} {gDate(post.date, { weekday: 'long', day: 'numeric', month: 'long' })}، {timeLabel(post.time)}
          </p>
          {!editing && (
            <div className={x.actions}>
              <button type="button" className={live ? x.btnPrimary : x.btn} onClick={() => setEditing(true)}>
                {live ? 'إدخال الأرقام' : 'تعديل'}
              </button>
              {!live && (
                <button type="button" className={x.btnDanger} onClick={() => setConfirm(true)}>
                  <Icon name="trash" size={16} />
                  حذف من الجدول
                </button>
              )}
            </div>
          )}
      </article>
      {editing &&
        (live ? (
          <NumbersForm post={post} onSave={(p) => onSave(p, 'حُفظت الأرقام')} onClose={() => setEditing(false)} />
        ) : (
          <EditForm post={post} onSave={(p) => onSave(p, 'حُفظ التعديل')} onClose={() => setEditing(false)} />
        ))}
      {shown.length === 0 ? (
        <Nothing title="هذا المنشور خارج القنوات المفعّلة" hint="فعّل إحدى قنواته من أعلى الصفحة." />
      ) : (
        <div className={x.scroll}>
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
                      <td key={k} className={x.num}>
                        {v ? fmt(v[k]) : live ? 'بلا أرقام' : 'لم يُنشر'}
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
                  <td className={x.num}>{fmt(t.reach)}</td>
                  <td className={x.num}>{fmt(t.likes)}</td>
                  <td className={x.num}>{fmt(t.comments)}</td>
                  <td className={x.num}>{fmt(t.shares)}</td>
                </tr>
              </tfoot>
            )}
          </table>
        </div>
      )}
      {confirm && (
        <Dialog title="حذف المنشور المجدول" onClose={() => setConfirm(false)}>
          <p>سيُزال «{post.title}» من المخطط.</p>
          <div className={x.dialogActions}>
            <button type="button" className={x.btn} onClick={() => setConfirm(false)}>
              إبقاء المنشور
            </button>
            <button type="button" className={x.btnDanger} onClick={onDelete}>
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
        <div className={x.bar}>
          <button type="button" className={x.btn} onClick={() => shift(-1)} aria-label="الشهر السابق">
            <Icon name="chevR" />
          </button>
          <h2 aria-live="polite">{gDate(`${month}-01`, { month: 'long', year: 'numeric' })}</h2>
          <button type="button" className={x.btn} onClick={() => shift(1)} aria-label="الشهر التالي">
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
                <span className={x.num}>{i + 1}</span>
                <span className={x.srOnly}>
                  {gDate(iso)}، عدد المنشورات {here.length}
                  {iso === selected ? '، اليوم المحدد' : ''}
                </span>
                {here.slice(0, 2).map((p) => (
                  <span key={p.id} className={`${x.entry} ${isLive(p) ? '' : x.planned}`} aria-hidden="true">
                    {p.title}
                  </span>
                ))}
                {here.length > 2 && <span className={x.more} aria-hidden="true">+{here.length - 2}</span>}
              </Link>
            );
          })}
        </div>
        <p className={x.muted}>العنوان المحاط بإطار متقطع منشور مجدول. على الهاتف: المربع الممتلئ نُشر والمفرغ مجدول.</p>

        <h3 className={x.sub}>{gDate(selected, { weekday: 'long', day: 'numeric', month: 'long' })}</h3>
        {dayPosts.length === 0 ? (
          <p className={x.quiet}>ما فيه منشورات</p>
        ) : (
          <ul className={x.agenda}>
            {dayPosts.map((p) => (
              <li key={p.id}>
                <Link to={n.href('content', p.id)} go={() => n.go('content', p.id)}>
                  <span className={x.num}>{timeLabel(p.time)}</span>
                  <strong>{p.title}</strong>
                  <ChannelMarks list={p.channels} />
                  <span className={statusTone(p)}>{statusName(p)}</span>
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

function Composer({ date, presetTime, on, nav: n, onSchedule }: { date: string; presetTime: number; on: Channel[]; nav: Nav; onSchedule: (p: Post) => void }) {
  const [text, setText] = useState('');
  const [picked, setPicked] = useState<Channel[]>(on);
  const [time, setTime] = useState(toClock(presetTime));
  const [preview, setPreview] = useState<Channel>(on[0]);
  const [tried, setTried] = useState(false);
  const [done, setDone] = useState<{ id: string; date: string } | null>(null);
  const [pending, run] = usePending();
  const errId = useId();
  // header channel toggles reset the composer selection
  useEffect(() => setPicked(on), [on]);

  const current = picked.includes(preview) ? preview : picked[0];
  const limit = picked.length ? Math.min(...picked.map((c) => channels[c].limit)) : channels.photo.limit;
  const [h, min] = time.split(':').map(Number);
  const past = !!time && new Date(`${date}T${time}:00`).getTime() <= Date.now();
  const errors = {
    channels: picked.length ? '' : 'اختر قناة واحدة على الأقل.',
    text: !text.trim() ? 'اكتب نص المنشور.' : text.length > limit ? `النص أطول من حد القناة. الأحرف الزائدة: ${text.length - limit}. اختصره أو ألغِ القناة.` : '',
    time: !time ? 'حدد وقت النشر.' : past ? 'هذا الموعد مضى. اختر يوماً أو وقتاً لاحقاً من الآن.' : '',
  };

  const submit = () => {
    setTried(true);
    if (errors.channels || errors.text || errors.time) return;
    run(() => {
      const id = `n${uid()}`;
      onSchedule({ id, title: titleFrom(text), text: text.trim(), date, time: h * 60 + min, channels: channelIds.filter((c) => picked.includes(c)) });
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
            <label key={c} className={x.check}>
              <input type="checkbox" checked={picked.includes(c)} onChange={() => setPicked(picked.includes(c) ? picked.filter((p) => p !== c) : [...picked, c])} />
              <Icon name={channels[c].icon} size={14} />
              {channels[c].name}
            </label>
          ))}
        </div>
        {tried && errors.channels && <p className={x.err} role="alert">{errors.channels}</p>}
      </fieldset>
      <label className={x.field}>
        <span>نص المنشور</span>
        <textarea rows={4} value={text} onChange={(e) => setText(e.target.value)} aria-invalid={tried && !!errors.text} aria-describedby={errId} placeholder="نص المنشور" />
      </label>
      <div id={errId}>
        <p className={`${x.counter} ${text.length > limit ? x.over : ''}`}>
          الأحرف:{' '}
          <span className={x.num}>
            {text.length} / {limit}
          </span>
        </p>
        {(tried || text.length > limit) && errors.text && <p className={x.err}>{errors.text}</p>}
      </div>
      <label className={x.field}>
        <span>وقت النشر يوم {gDate(date)}</span>
        <input type="time" value={time} onChange={(e) => setTime(e.target.value)} aria-invalid={tried && !!errors.time} />
      </label>
      {tried && errors.time && <p className={x.err} role="alert">{errors.time}</p>}

      {current && (
        <div>
          <div className={x.seg} role="group" aria-label="معاينة حسب القناة">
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
              {text ? text.slice(0, channels[current].limit) : <span className={x.muted}>يظهر نص المنشور هنا</span>}
              {text.length > channels[current].limit && <mark>{text.slice(channels[current].limit)}</mark>}
            </p>
          </div>
        </div>
      )}
      <button type="submit" className={x.btnPrimary} disabled={pending}>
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
const cities = ['الرياض', 'جدة', 'الدمام', 'المدينة المنورة', 'أبها', 'أخرى'];
const cityMix: Record<Channel, number[]> = { photo: [31, 22, 13, 9, 7, 18], video: [28, 25, 12, 8, 10, 17], text: [39, 18, 15, 7, 4, 17] };
const followers: Record<Channel, number> = { photo: 48317, video: 31462, text: 19847 };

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
      <section className={x.block} aria-labelledby="rasd-heat">
        <h2 id="rasd-heat">أوقات النشر</h2>
        <div className={x.scroll}>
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
            {weekdays[day]}، {timeLabel(slots[slot] * 60)}: المؤشر <b className={x.num}>{heat(day, slots[slot], on)}</b>
          </span>
          <button type="button" className={x.btnPrimary} onClick={() => onPick(day, slots[slot])}>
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
                  مؤشر <b className={x.num}>{b.v}</b>
                </span>
              </button>
            </li>
          ))}
        </ul>
      </section>

      <section className={x.block} aria-labelledby="rasd-demo">
        <h2 id="rasd-demo">تركيبة الجمهور</h2>
        <p className={x.muted}>
          عدد المتابعين على القنوات المفعّلة: <span className={x.num}>{fmt(total)}</span>
        </p>
        <table className={`${x.table} ${x.demo}`}>
          {(
            [
              ['العمر', ages.map((a, i) => [a, mix((c) => ageMix[c][i])])],
              ['النساء والرجال', [['نساء', Math.round(women)], ['رجال', 100 - Math.round(women)]]],
              ['المدينة', cities.map((city, i) => [city, mix((c) => cityMix[c][i])])],
            ] as [string, [string, number][]][]
          ).map(([group, rows]) => (
            <tbody key={group}>
              <tr>
                <th colSpan={3} scope="colgroup">
                  {group}
                </th>
              </tr>
              <Shares rows={rows} />
            </tbody>
          ))}
        </table>
      </section>
    </>
  );
}

function Shares({ rows }: { rows: [string, number][] }) {
  return (
    <>
      {rows.map(([label, v]) => (
        <tr key={label}>
          <td>{label}</td>
          <td className={x.meter} aria-hidden="true">
            <i style={{ inlineSize: `${v}%` }} />
          </td>
          <td className={x.num}>{Math.round(v)}%</td>
        </tr>
      ))}
    </>
  );
}

/* ───────── التقرير ───────── */
const blockNames = { summary: 'الخلاصة', river: 'الإشارات يومياً', channels: 'القنوات', top: 'أفضل المنشورات', time: 'أوقات النشر' };
type Block = keyof typeof blockNames;
interface ReportState {
  order: Block[];
  hidden: Block[];
}

function Report({ posts, on, nav: n, print, notify }: { posts: Post[]; on: Channel[]; nav: Nav; print: boolean; notify: (text: string, tone?: 'ok' | 'err') => void }) {
  const [state, setState] = usePersisted<ReportState>('rasd:report', { order: Object.keys(blockNames) as Block[], hidden: [] });
  const data = sumDays(on).slice(-7);
  const total = data.reduce((a, d) => a + d.pos + d.neu + d.neg, 0);
  const pos = data.reduce((a, d) => a + d.pos, 0);
  const done = visible(posts, on).filter((p) => p.stats);
  const reach = done.reduce((a, p) => a + totals(p, on).reach, 0);
  const shown = state.order.filter((b) => !state.hidden.includes(b));
  const best = [...done].sort((a, b) => totals(b, on).reach - totals(a, on).reach).slice(0, 3);
  const upcoming = visible(posts, on)
    .filter((p) => !isLive(p))
    .sort((a, b) => a.date.localeCompare(b.date) || a.time - b.time);
  const period = `من ${gDate(addDays(todayIso(), -6))} إلى ${gDate(todayIso())}`;
  const copy = () => {
    const lines = [
      `تقرير مقهى المزن، ${period}`,
      `إشارات: ${fmt(total)}`,
      `إيجابي: ${fmt((pos / total) * 100)}%`,
      '',
      'أعلى المنشورات:',
      ...best.map((p, i) => `${i + 1}. ${p.title}: ${fmt(totals(p, on).reach)} وصول`),
      '',
      'المنشورات القادمة:',
      ...(upcoming.length ? upcoming.map((p) => `- ${shortDay(p.date)} ${timeLabel(p.time)}: ${p.title}`) : ['ما فيه منشورات']),
    ];
    const failed = () => notify('تعذر النسخ من هذا المتصفح', 'err');
    if (!navigator.clipboard) return failed();
    navigator.clipboard.writeText(lines.join('\n')).then(() => notify('نُسخ التقرير'), failed);
  };

  const move = (i: number, by: number) => {
    const order = [...state.order];
    [order[i], order[i + by]] = [order[i + by], order[i]];
    setState({ ...state, order });
  };

  const content: Record<Block, ReactNode> = {
    summary: (
      <p>
        الإشارات خلال آخر 7 أيام: <b className={x.num}>{fmt(total)}</b>، والإيجابية منها <b className={x.num}>{fmt((pos / total) * 100)}%</b>. وصول المنشورات <b className={x.num}>{fmt(reach)}</b>، والمنشورات المجدولة <b className={x.num}>{upcoming.length}</b>.
      </p>
    ),
    river: (
      <>
        <ul className={x.days} aria-label="الإشارات اليومية خلال آخر 7 أيام">
          {data.map((d, i) => (
            <li key={i}>
              <b className={x.num}>{fmt(dayTotal(d))}</b>
              <span className={x.stack} aria-hidden="true">
                {(['neg', 'neu', 'pos'] as Mood[]).map((m) => (
                  <i key={m} style={{ blockSize: `${(d[m] / Math.max(...data.map(dayTotal))) * 100}%`, background: moods[m].color }} />
                ))}
              </span>
              <small>{shortDay(dayIso(DAYS - 7 + i))}</small>
            </li>
          ))}
        </ul>
        <Legend />
      </>
    ),
    channels: (
      <table className={`${x.table} ${x.demo}`}>
        <tbody>
          <Shares rows={on.map((c) => [channels[c].name, (sumDays([c]).slice(-7).reduce((a, d) => a + dayTotal(d), 0) / total) * 100])} />
        </tbody>
      </table>
    ),
    top: done.length ? (
      <ol className={x.topList}>
        {best.map((p) => (
            <li key={p.id}>
              <span>{p.title}</span>
              <b className={x.num}>{fmt(totals(p, on).reach)}</b>
            </li>
          ))}
      </ol>
    ) : (
      <p>ما فيه منشورات</p>
    ),
    time: (
      <ul className={x.topList}>
        {bestSlots(on).map((b) => (
          <li key={b.day}>
            <span>
              {weekdays[b.day]}، {timeLabel(b.hour * 60)}
            </span>
            <b className={x.num}>{b.v}</b>
          </li>
        ))}
      </ul>
    ),
  };

  const sheet = (
    <article className={`${x.paper} ${print ? x.printing : ''}`}>
      <header>
        <h2>تقرير مقهى المزن</h2>
        <p>
          {period}، يشمل {on.map((c) => channels[c].name).join('، ')}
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
        <div className={`${x.actions} ${x.noPrint}`}>
          <Link to={n.href('report')} go={() => n.go('report')} className={x.btn}>
            <Icon name="arrowR" size={16} />
            العودة إلى الترتيب
          </Link>
          <button type="button" className={x.btnPrimary} onClick={() => window.print()}>
            <Icon name="printer" size={16} />
            طباعة
          </button>
        </div>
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
        <Link to={n.href('report', 'print')} go={() => n.go('report', 'print')} className={x.btnPrimary}>
          <Icon name="printer" size={16} />
          معاينة الطباعة
        </Link>
        <button type="button" className={x.btn} onClick={copy}>
          نسخ للواتساب
        </button>
      </aside>
      {sheet}
    </div>
  );
}
