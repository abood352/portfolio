import '@fontsource/tajawal/400.css';
import '@fontsource/tajawal/500.css';
import '@fontsource/tajawal/700.css';
import '@fontsource/noto-naskh-arabic/600.css';
import '@fontsource/noto-naskh-arabic/700.css';
import { useState, type FormEvent } from 'react';
import x from './mutqin.module.css';
import { Empty, PhoneStage, Sheet, TabBar, arCount, gDate, hijri, usePending } from '../gulf';
import { Icon } from '../icons';
import { addDays, daysBetween, todayIso, uid, usePersisted, useRoute, useTitle, useToast } from '../kit';
import { Dialog, Link, Toast, s } from '../ui';

const PAGES = ['today', 'map', 'juz', 'record', 'circle'] as const;
type Page = (typeof PAGES)[number];
type Go = (p: Page, param?: string) => void;
type Href = (p: Page, param?: string) => string;
interface Nav {
  go: Go;
  href: Href;
}

/* ───────── surah and juz reference (names and ayah numbers only) ───────── */
const SURAHS: [string, number][] = (
  'الفاتحة:7 البقرة:286 آل_عمران:200 النساء:176 المائدة:120 الأنعام:165 الأعراف:206 الأنفال:75 التوبة:129 يونس:109 ' +
  'هود:123 يوسف:111 الرعد:43 إبراهيم:52 الحجر:99 النحل:128 الإسراء:111 الكهف:110 مريم:98 طه:135 ' +
  'الأنبياء:112 الحج:78 المؤمنون:118 النور:64 الفرقان:77 الشعراء:227 النمل:93 القصص:88 العنكبوت:69 الروم:60 ' +
  'لقمان:34 السجدة:30 الأحزاب:73 سبأ:54 فاطر:45 يس:83 الصافات:182 ص:88 الزمر:75 غافر:85 ' +
  'فصلت:54 الشورى:53 الزخرف:89 الدخان:59 الجاثية:37 الأحقاف:35 محمد:38 الفتح:29 الحجرات:18 ق:45 ' +
  'الذاريات:60 الطور:49 النجم:62 القمر:55 الرحمن:78 الواقعة:96 الحديد:29 المجادلة:22 الحشر:24 الممتحنة:13 ' +
  'الصف:14 الجمعة:11 المنافقون:11 التغابن:18 الطلاق:12 التحريم:12 الملك:30 القلم:52 الحاقة:52 المعارج:44 ' +
  'نوح:28 الجن:28 المزمل:20 المدثر:56 القيامة:40 الإنسان:31 المرسلات:50 النبأ:40 النازعات:46 عبس:42 ' +
  'التكوير:29 الانفطار:19 المطففين:36 الانشقاق:25 البروج:22 الطارق:17 الأعلى:19 الغاشية:26 الفجر:30 البلد:20 ' +
  'الشمس:15 الليل:21 الضحى:11 الشرح:8 التين:8 العلق:19 القدر:5 البينة:8 الزلزلة:8 العاديات:11 ' +
  'القارعة:11 التكاثر:8 العصر:3 الهمزة:9 الفيل:5 قريش:4 الماعون:7 الكوثر:3 الكافرون:6 النصر:3 ' +
  'المسد:5 الإخلاص:4 الفلق:5 الناس:6'
)
  .split(' ')
  .map((part) => {
    const [name, count] = part.split(':');
    return [name.replace('_', ' '), Number(count)];
  });

/* first (surah, ayah) of each of the 30 parts */
const STARTS: [number, number][] = [
  [1, 1], [2, 142], [2, 253], [3, 93], [4, 24], [4, 148], [5, 82], [6, 111], [7, 88], [8, 41],
  [9, 93], [11, 6], [12, 53], [15, 1], [17, 1], [18, 75], [21, 1], [23, 1], [25, 21], [27, 56],
  [29, 46], [33, 31], [36, 28], [39, 32], [41, 47], [46, 1], [51, 31], [58, 1], [67, 1], [78, 1],
];

interface Segment {
  surah: number;
  from: number;
  to: number;
}

const JUZ: Segment[][] = STARTS.map(([surah, ayah], i) => {
  const [endSurah, endAyah] = STARTS[i + 1] ?? [115, 1];
  const list: Segment[] = [];
  for (let n = surah; n <= Math.min(endSurah, 114); n++) {
    const from = n === surah ? ayah : 1;
    const to = n === endSurah ? endAyah - 1 : SURAHS[n - 1][1];
    if (to >= from) list.push({ surah: n, from, to });
  }
  return list;
});

const surahName = (n: number) => SURAHS[n - 1][0];
const NUMBERS = Array.from({ length: 30 }, (_, i) => i + 1);

/* ───────── progress model ───────── */
interface JuzState {
  pct: number;
  strength: number;
  last: string;
}
type Progress = Record<number, JuzState>;
type Kind = 'new' | 'review';

interface Session {
  id: string;
  who: string;
  date: string;
  kind: Kind;
  surah: number;
  from: number;
  to: number;
  juz: number;
  forgot: number;
  hesitate: number;
  tajweed: number;
}

interface Student {
  id: string;
  name: string;
  city: string;
  mobile: string;
  parts: number;
  surah: number;
  ayah: number;
}

/* the new portion being memorized sits in this part */
const LEARNING = 2;
const LEARN_FROM = 142;
const LEARN_TO = 252;

const LEVELS = ['لم يبدأ', 'يحتاج تثبيتاً', 'مقبول', 'جيد', 'متقن'] as const;
const INTERVAL = [0, 3, 5, 10, 14];

const levelOf = (j?: JuzState) => (!j || j.pct === 0 ? 0 : j.strength >= 85 ? 4 : j.strength >= 68 ? 3 : j.strength >= 50 ? 2 : 1);
const dueIn = (j: JuzState) => INTERVAL[levelOf(j)] - daysBetween(j.last, todayIso());
const isDue = (j?: JuzState) => !!j && j.pct > 0 && dueIn(j) <= 0;

function seedProgress(): Progress {
  const t = todayIso();
  const at = (pct: number, strength: number, ago: number): JuzState => ({ pct, strength, last: addDays(t, -ago) });
  return {
    1: at(100, 74, 6),
    2: at(37, 58, 1),
    26: at(100, 41, 9),
    27: at(100, 55, 4),
    28: at(100, 72, 12),
    29: at(100, 83, 3),
    30: at(100, 94, 5),
  };
}

function seedSessions(): Session[] {
  const t = todayIso();
  const rows: [number, Kind, number, number, number, number, number, number, number][] = [
    [1, 'new', 2, 176, 182, 2, 0, 1, 1],
    [2, 'review', 67, 1, 30, 29, 0, 1, 0],
    [3, 'new', 2, 168, 175, 2, 1, 1, 0],
    [4, 'review', 58, 1, 22, 28, 1, 2, 1],
    [5, 'review', 78, 1, 40, 30, 0, 0, 0],
    [6, 'review', 2, 1, 40, 1, 1, 1, 1],
    [7, 'new', 2, 160, 167, 2, 0, 2, 1],
    [8, 'new', 2, 154, 159, 2, 0, 0, 1],
    [9, 'review', 46, 1, 20, 26, 3, 3, 2],
    [10, 'new', 2, 148, 153, 2, 1, 0, 0],
    [11, 'new', 2, 142, 147, 2, 0, 1, 0],
  ];
  return rows.map(([ago, kind, surah, from, to, juz, forgot, hesitate, tajweed]) => ({
    id: `seed-${ago}`,
    who: 'me',
    date: addDays(t, -ago),
    kind,
    surah,
    from,
    to,
    juz,
    forgot,
    hesitate,
    tajweed,
  }));
}

const STUDENTS: Student[] = [
  { id: 's1', name: 'سلمان العتيبي', city: 'الرياض', mobile: '0551204833', parts: 5, surah: 67, ayah: 12 },
  { id: 's2', name: 'ريان الحربي', city: 'المدينة المنورة', mobile: '0506672190', parts: 2, surah: 78, ayah: 1 },
  { id: 's3', name: 'عبدالعزيز الشهري', city: 'أبها', mobile: '0533018476', parts: 11, surah: 18, ayah: 46 },
  { id: 's4', name: 'فيصل الدوسري', city: 'الدمام', mobile: '0549931052', parts: 1, surah: 87, ayah: 1 },
  { id: 's5', name: 'ناصر القحطاني', city: 'الرياض', mobile: '0562287419', parts: 8, surah: 36, ayah: 28 },
  { id: 's6', name: 'تركي الزهراني', city: 'جدة', mobile: '0557746208', parts: 3, surah: 55, ayah: 1 },
];

const scoreOf = (m: { forgot: number; hesitate: number; tajweed: number }) =>
  Math.max(0, 100 - m.forgot * 8 - m.hesitate * 3 - m.tajweed * 4);
const gradeOf = (score: number) =>
  score >= 92
    ? { label: 'ممتاز', tone: x.g4 }
    : score >= 80
      ? { label: 'جيد جداً', tone: x.g3 }
      : score >= 65
        ? { label: 'جيد', tone: x.g2 }
        : { label: 'يعاد', tone: x.g1 };
const passed = (m: Session) => scoreOf(m) >= 65;

const ayat = (n: number) => arCount(n, 'آية واحدة', 'آيتان', 'آيات', 'آية');
const days = (n: number) => arCount(n, 'يوم', 'يومان', 'أيام', 'يوماً');
const range = (p: { from: number; to: number }) => (p.from === p.to ? `الآية ${p.from}` : `الآيات ${p.from} إلى ${p.to}`);

function streakOf(sessions: Session[]) {
  const set = new Set(sessions.filter((v) => v.who === 'me').map((v) => v.date));
  let day = set.has(todayIso()) ? todayIso() : addDays(todayIso(), -1);
  let n = 0;
  while (set.has(day)) {
    n++;
    day = addDays(day, -1);
  }
  return { n, set };
}

/* ───────── shared pieces ───────── */
function Head({ title, sub, back, nav }: { title: string; sub?: string; back?: Page; nav: Nav }) {
  return (
    <header className={x.head}>
      {back && (
        <Link to={nav.href(back)} go={() => nav.go(back)} className={x.back}>
          <Icon name="chevR" />
          <span className={x.hidden}>رجوع</span>
        </Link>
      )}
      <div>
        <h1>{title}</h1>
        {sub && <p>{sub}</p>}
      </div>
    </header>
  );
}

function Strength({ level }: { level: number }) {
  return (
    <span className={x.ticks} aria-hidden="true">
      {[1, 2, 3, 4].map((i) => (
        <i key={i} className={i <= level ? x.tickOn : ''} />
      ))}
    </span>
  );
}

function History({ list, names }: { list: Session[]; names?: boolean }) {
  return (
    <ul className={x.list}>
      {list.map((v) => {
        const g = gradeOf(scoreOf(v));
        return (
          <li key={v.id} className={x.item}>
            <div className={s.grow}>
              <strong>سورة {surahName(v.surah)}</strong>
              <small>
                {range(v)}
                {names ? '' : `، ${v.kind === 'new' ? 'حفظ جديد' : 'مراجعة'}`}
              </small>
              <small>{v.date === todayIso() ? 'اليوم' : gDate(v.date)}</small>
            </div>
            <span className={`${x.grade} ${g.tone}`}>{g.label}</span>
          </li>
        );
      })}
    </ul>
  );
}

/* ───────── today ───────── */
function Today({
  progress,
  sessions,
  next,
  size,
  setSize,
  nav,
}: {
  progress: Progress;
  sessions: Session[];
  next: number;
  size: number;
  setSize: (n: number) => void;
  nav: Nav;
}) {
  const today = todayIso();
  const mine = sessions.filter((v) => v.who === 'me');
  const { n: streak, set } = streakOf(sessions);
  const newDone = mine.find((v) => v.date === today && v.kind === 'new' && passed(v));
  const reviewDone = mine.find((v) => v.date === today && v.kind === 'review');
  const due = NUMBERS.filter((n) => isDue(progress[n])).sort((a, b) => dueIn(progress[a]) - dueIn(progress[b]));
  const to = Math.min(LEARN_TO, next + size - 1);
  const finished = next > LEARN_TO;
  const week = Array.from({ length: 14 }, (_, i) => addDays(today, i - 13));
  const done = (newDone || finished ? 1 : 0) + (reviewDone || due.length === 0 ? 1 : 0);

  return (
    <>
      <Head title="ورد اليوم" sub={hijri(today)} nav={nav} />

      <section className={x.streak} aria-label="أيام المواظبة">
        <p className={x.streakNum}>
          <span className={s.num}>{streak}</span>
          <small>{streak === 1 ? 'يوم متصل' : streak === 2 ? 'يومان متصلان' : streak >= 3 && streak <= 10 ? 'أيام متصلة' : 'يوماً متصلاً'}</small>
        </p>
        <ol className={x.beads} aria-label="آخر 14 يوماً">
          {week.map((d) => (
            <li key={d} className={`${set.has(d) ? x.beadOn : ''} ${d === today ? x.beadToday : ''}`}>
              <span className={x.hidden}>
                {gDate(d)}: {set.has(d) ? 'سُجّل تسميع' : 'بلا تسميع'}
              </span>
            </li>
          ))}
        </ol>
        <p className={x.streakNote}>{set.has(today) ? 'أتممت تسميع اليوم.' : 'سمّع اليوم حتى لا ينقطع التتابع.'}</p>
      </section>

      <section className={x.block}>
        <div className={s.spread}>
          <h2>خطة اليوم</h2>
          <span className={x.muted}>
            أُنجز <span className={s.num}>{done}</span> من <span className={s.num}>2</span>
          </span>
        </div>

        <article className={`${x.task} ${newDone ? x.taskDone : ''}`}>
          <span className={x.taskIcon}>
            <Icon name={newDone ? 'check' : 'book'} />
          </span>
          <div className={s.grow}>
            <h3>الحفظ الجديد</h3>
            {newDone ? (
              <p>
                تم: سورة {surahName(newDone.surah)}، {range(newDone)}
              </p>
            ) : finished ? (
              <p>اكتمل حفظ الجزء {LEARNING}. ثبّته بالمراجعة.</p>
            ) : (
              <p>
                سورة {surahName(2)}، {range({ from: next, to })}
              </p>
            )}
            {!newDone && !finished && (
              <Link to={nav.href('record', 'new')} go={() => nav.go('record', 'new')} className={x.cta}>
                سمّع الورد الجديد
              </Link>
            )}
          </div>
        </article>

        {!newDone && !finished && (
          <div className={x.chips} role="group" aria-label="مقدار الحفظ اليومي">
            {[5, 7, 10].map((n) => (
              <button key={n} type="button" aria-pressed={size === n} onClick={() => setSize(n)}>
                {ayat(n)}
              </button>
            ))}
          </div>
        )}

        <article className={`${x.task} ${reviewDone ? x.taskDone : ''}`}>
          <span className={x.taskIcon}>
            <Icon name={reviewDone ? 'check' : 'refresh'} />
          </span>
          <div className={s.grow}>
            <h3>المراجعة</h3>
            {reviewDone ? (
              <p>
                تمت مراجعة سورة {surahName(reviewDone.surah)} من الجزء {reviewDone.juz}
              </p>
            ) : due.length ? (
              <>
                <p>الجزء {due[0]} هو الأقدم استحقاقاً</p>
                <Link to={nav.href('record', String(due[0]))} go={() => nav.go('record', String(due[0]))} className={x.cta}>
                  سمّع المراجعة
                </Link>
              </>
            ) : (
              <p>لا شيء مستحق اليوم.</p>
            )}
          </div>
        </article>
      </section>

      <section className={x.block}>
        <h2>أجزاء حان وقتها</h2>
        {due.length ? (
          <ul className={x.list}>
            {due.map((n) => {
              const late = -dueIn(progress[n]);
              return (
                <li key={n}>
                  <Link to={nav.href('juz', String(n))} go={() => nav.go('juz', String(n))} className={x.item}>
                    <span className={x.medal}>{n}</span>
                    <span className={s.grow}>
                      <strong>الجزء {n}</strong>
                      <small>{late === 0 ? 'يستحق اليوم' : `متأخر ${days(late)}`}</small>
                    </span>
                    <Strength level={levelOf(progress[n])} />
                    <Icon name="chevL" size={18} />
                  </Link>
                </li>
              );
            })}
          </ul>
        ) : (
          <Empty icon="check" title="لا مراجعات متأخرة" hint="كل محفوظك ضمن موعده." />
        )}
      </section>

      <section className={x.block}>
        <h2>آخر التسميع</h2>
        {mine.length ? <History list={mine.slice(0, 4)} /> : <Empty icon="mic" title="لا توجد جلسات بعد" />}
      </section>
    </>
  );
}

/* ───────── map ───────── */
type Filter = 'all' | 'due' | 'learning' | 'none';
const FILTERS: { id: Filter; label: string }[] = [
  { id: 'all', label: 'الكل' },
  { id: 'due', label: 'للمراجعة' },
  { id: 'learning', label: 'قيد الحفظ' },
  { id: 'none', label: 'لم يبدأ' },
];

function matches(j: JuzState | undefined, f: Filter) {
  if (f === 'due') return isDue(j);
  if (f === 'learning') return !!j && j.pct > 0 && j.pct < 100;
  if (f === 'none') return !j || j.pct === 0;
  return true;
}

function JuzMap({ progress, nav }: { progress: Progress; nav: Nav }) {
  const [filter, setFilter] = useState<Filter>('all');
  const total = NUMBERS.reduce((a, n) => a + (progress[n]?.pct ?? 0), 0) / 100;
  const shown = NUMBERS.filter((n) => matches(progress[n], filter));

  return (
    <>
      <Head title="خريطة الحفظ" sub={`محفوظك ${total.toFixed(1)} من 30 جزءاً`} nav={nav} />
      <div className={x.chips} role="group" aria-label="تصفية الأجزاء">
        {FILTERS.map((f) => (
          <button key={f.id} type="button" aria-pressed={filter === f.id} onClick={() => setFilter(f.id)}>
            {f.label}
          </button>
        ))}
      </div>

      {shown.length ? (
        <ul className={x.map}>
          {shown.map((n) => {
            const j = progress[n];
            const level = levelOf(j);
            const pct = Math.round(j?.pct ?? 0);
            const due = isDue(j);
            return (
              <li key={n}>
                <Link to={nav.href('juz', String(n))} go={() => nav.go('juz', String(n))} className={`${x.cell} ${x[`l${level}`]} ${pct > 0 && pct < 100 ? x.partial : ''}`}>
                  <span className={x.fill} style={{ height: `${pct}%` }} />
                  <span className={x.cellNum}>{n}</span>
                  <Strength level={level} />
                  {due && <span className={x.flag}>!</span>}
                  <span className={x.hidden}>
                    الجزء {n}، المحفوظ {pct}%، {LEVELS[level]}
                    {due ? '، حان وقت مراجعته' : ''}
                  </span>
                </Link>
              </li>
            );
          })}
        </ul>
      ) : (
        <Empty
          icon="search"
          title="لا أجزاء ضمن هذا التصنيف"
          action={
            <button type="button" className={s.btn} onClick={() => setFilter('all')}>
              عرض كل الأجزاء
            </button>
          }
        />
      )}

      <section className={x.legend} aria-label="دليل الألوان">
        {LEVELS.map((label, i) => (
          <span key={label}>
            <i className={x[`l${i}`]} />
            {label}
            {i > 0 && <Strength level={i} />}
          </span>
        ))}
        <span>
          <b className={x.flagInline}>!</b>
          حان وقت المراجعة
        </span>
      </section>
    </>
  );
}

/* ───────── juz detail ───────── */
function JuzPage({
  n,
  progress,
  sessions,
  onMark,
  onClear,
  nav,
}: {
  n: number;
  progress: Progress;
  sessions: Session[];
  onMark: () => void;
  onClear: () => void;
  nav: Nav;
}) {
  const j = progress[n];
  const level = levelOf(j);
  const list = sessions.filter((v) => v.who === 'me' && v.juz === n);
  const left = j && j.pct > 0 ? dueIn(j) : null;

  return (
    <>
      <Head title={`الجزء ${n}`} sub={[...new Set([JUZ[n - 1][0].surah, JUZ[n - 1][JUZ[n - 1].length - 1].surah])].map(surahName).join(' إلى ')} back="map" nav={nav} />

      <section className={x.summary}>
        <div className={`${x.arch} ${x[`l${level}`]}`}>
          <span className={x.fill} style={{ height: `${j?.pct ?? 0}%` }} />
          <b className={x.cellNum}>{Math.round(j?.pct ?? 0)}%</b>
        </div>
        <dl>
          <div>
            <dt>قوة الحفظ</dt>
            <dd>
              {LEVELS[level]} <Strength level={level} />
            </dd>
          </div>
          <div>
            <dt>آخر مراجعة</dt>
            <dd>{j && j.pct > 0 ? gDate(j.last) : 'لا يوجد'}</dd>
          </div>
          <div>
            <dt>المراجعة القادمة</dt>
            <dd>{left === null ? 'بعد بدء الحفظ' : left <= 0 ? 'حان وقتها' : `بعد ${days(left)}`}</dd>
          </div>
        </dl>
      </section>

      <div className={x.actions}>
        <Link to={nav.href('record', String(n))} go={() => nav.go('record', String(n))} className={x.cta}>
          سجّل تسميعاً من هذا الجزء
        </Link>
        {!j || j.pct === 0 ? (
          <button type="button" className={s.btn} onClick={onMark}>
            أحفظه من قبل
          </button>
        ) : (
          <button type="button" className={s.btnDanger} onClick={onClear}>
            إزالة من المحفوظ
          </button>
        )}
      </div>

      <section className={x.block}>
        <h2>سور الجزء</h2>
        <ul className={x.list}>
          {JUZ[n - 1].map((seg) => (
            <li key={seg.surah} className={x.item}>
              <span className={x.medal}>{seg.surah}</span>
              <div className={s.grow}>
                <strong>سورة {surahName(seg.surah)}</strong>
                <small>{range(seg)}</small>
              </div>
              <span className={x.muted}>{ayat(seg.to - seg.from + 1)}</span>
            </li>
          ))}
        </ul>
      </section>

      <section className={x.block}>
        <h2>سجل هذا الجزء</h2>
        {list.length ? <History list={list.slice(0, 6)} /> : <Empty icon="clock" title="لا جلسات في هذا الجزء" />}
      </section>
    </>
  );
}

/* ───────── record a recitation ───────── */
type Mistakes = Pick<Session, 'forgot' | 'hesitate' | 'tajweed'>;
const MISTAKES: { key: keyof Mistakes; label: string; hint: string }[] = [
  { key: 'forgot', label: 'نسيان', hint: 'احتاج إلى التلقين' },
  { key: 'hesitate', label: 'تردد', hint: 'توقف ثم صحّح بنفسه' },
  { key: 'tajweed', label: 'تجويد', hint: 'ملاحظة في الأداء' },
];

interface Draft {
  juz: number;
  surah: number;
  from: number;
  to: number;
  kind: Kind;
  who: string;
}

/** starting values for a route param: 'new', a part number, or 's-<studentId>' */
function draftFor(param: string, next: number, size: number): Draft | null {
  if (param === '' || param === 'new') {
    if (next > LEARN_TO) return { juz: LEARNING, surah: 2, from: LEARN_FROM, to: LEARN_FROM + size - 1, kind: 'review', who: 'me' };
    return { juz: LEARNING, surah: 2, from: next, to: Math.min(LEARN_TO, next + size - 1), kind: 'new', who: 'me' };
  }
  if (param.startsWith('s-')) {
    const st = STUDENTS.find((v) => v.id === param.slice(2));
    if (!st) return null;
    const juz = NUMBERS.find((n) => JUZ[n - 1].some((g) => g.surah === st.surah && st.ayah >= g.from && st.ayah <= g.to)) ?? 30;
    return { juz, surah: st.surah, from: st.ayah, to: Math.min(SURAHS[st.surah - 1][1], st.ayah + 9), kind: 'new', who: st.id };
  }
  const juz = Number(param);
  if (!NUMBERS.includes(juz)) return null;
  const seg = JUZ[juz - 1][0];
  return { juz, surah: seg.surah, from: seg.from, to: Math.min(seg.to, seg.from + 19), kind: 'review', who: 'me' };
}

function Record({ initial, onSave, nav }: { initial: Draft; onSave: (v: Session) => void; nav: Nav }) {
  const [juz, setJuz] = useState(initial.juz);
  const [surah, setSurah] = useState(initial.surah);
  const [from, setFrom] = useState(String(initial.from));
  const [to, setTo] = useState(String(initial.to));
  const [kind, setKind] = useState<Kind>(initial.kind);
  const [who, setWho] = useState(initial.who);
  const [m, setM] = useState<Mistakes>({ forgot: 0, hesitate: 0, tajweed: 0 });
  const [error, setError] = useState('');
  const [pending, run] = usePending();

  const seg = JUZ[juz - 1].find((g) => g.surah === surah) ?? JUZ[juz - 1][0];
  const score = scoreOf(m);
  const grade = gradeOf(score);

  const pickSegment = (g: Segment) => {
    setSurah(g.surah);
    setFrom(String(g.from));
    setTo(String(Math.min(g.to, g.from + 19)));
    setError('');
  };

  const submit = (e: FormEvent) => {
    e.preventDefault();
    const a = Number(from);
    const b = Number(to);
    if (!Number.isInteger(a) || !Number.isInteger(b) || a < seg.from || b > seg.to)
      return setError(`أدخل أرقاماً بين ${seg.from} و${seg.to} حسب هذا الجزء.`);
    if (a > b) return setError('آية البداية يجب ألا تتجاوز آية النهاية.');
    setError('');
    run(() => onSave({ id: uid(), who, date: todayIso(), kind, surah: seg.surah, from: a, to: b, juz, ...m }));
  };

  return (
    <>
      <Head title="تسجيل تسميع" sub="عُدّ الأخطاء أثناء القراءة" back="today" nav={nav} />
      <form className={x.form} onSubmit={submit} noValidate>
        <label className={s.field}>
          <span>المسمِّع</span>
          <select className={s.input} value={who} onChange={(e) => setWho(e.target.value)}>
            <option value="me">أنا</option>
            {STUDENTS.map((st) => (
              <option key={st.id} value={st.id}>
                {st.name}
              </option>
            ))}
          </select>
        </label>

        <div className={x.chips} role="group" aria-label="نوع التسميع">
          {(['new', 'review'] as const).map((k) => (
            <button key={k} type="button" aria-pressed={kind === k} onClick={() => setKind(k)}>
              {k === 'new' ? 'حفظ جديد' : 'مراجعة'}
            </button>
          ))}
        </div>

        <div className={x.pair}>
          <label className={s.field}>
            <span>الجزء</span>
            <select
              className={s.input}
              value={juz}
              onChange={(e) => {
                const n = Number(e.target.value);
                setJuz(n);
                pickSegment(JUZ[n - 1][0]);
              }}
            >
              {NUMBERS.map((n) => (
                <option key={n} value={n}>
                  {n}
                </option>
              ))}
            </select>
          </label>
          <label className={s.field}>
            <span>السورة</span>
            <select className={s.input} value={seg.surah} onChange={(e) => pickSegment(JUZ[juz - 1].find((g) => g.surah === Number(e.target.value)) ?? seg)}>
              {JUZ[juz - 1].map((g) => (
                <option key={g.surah} value={g.surah}>
                  {surahName(g.surah)}
                </option>
              ))}
            </select>
          </label>
          <label className={s.field}>
            <span>من الآية</span>
            <input className={s.input} inputMode="numeric" value={from} aria-invalid={!!error} onChange={(e) => setFrom(e.target.value)} />
          </label>
          <label className={s.field}>
            <span>إلى الآية</span>
            <input className={s.input} inputMode="numeric" value={to} aria-invalid={!!error} onChange={(e) => setTo(e.target.value)} />
          </label>
        </div>
        {error && (
          <p className={x.error} role="alert">
            {error}
          </p>
        )}

        <fieldset className={x.counters}>
          <legend>الأخطاء</legend>
          {MISTAKES.map((row) => (
            <div key={row.key} className={x.counter}>
              <div className={s.grow}>
                <strong>{row.label}</strong>
                <small>{row.hint}</small>
              </div>
              <button type="button" aria-label={`إنقاص ${row.label}`} disabled={m[row.key] === 0} onClick={() => setM({ ...m, [row.key]: m[row.key] - 1 })}>
                <Icon name="minus" />
              </button>
              <output aria-label={`عدد أخطاء ${row.label}`}>{m[row.key]}</output>
              <button type="button" className={x.plus} aria-label={`إضافة ${row.label}`} onClick={() => setM({ ...m, [row.key]: m[row.key] + 1 })}>
                <Icon name="plus" />
              </button>
            </div>
          ))}
        </fieldset>

        <div className={`${x.verdict} ${grade.tone}`} role="status">
          <span>التقدير</span>
          <strong>{grade.label}</strong>
          <span>
            <span className={s.num}>{score}</span> من <span className={s.num}>100</span>
          </span>
        </div>

        <button type="submit" className={`${s.btnPrimary} ${x.save}`} disabled={pending}>
          {pending ? 'جارٍ الحفظ' : 'حفظ الجلسة'}
        </button>
      </form>
    </>
  );
}

/* ───────── teacher circle ───────── */
function Circle({
  sessions,
  present,
  togglePresent,
  onOpen,
  nav,
}: {
  sessions: Session[];
  present: string[];
  togglePresent: (id: string) => void;
  onOpen: (id: string) => void;
  nav: Nav;
}) {
  const [query, setQuery] = useState('');
  const list = STUDENTS.filter((st) => st.name.includes(query.trim()));
  const heard = new Set(sessions.filter((v) => v.date === todayIso()).map((v) => v.who));

  return (
    <>
      <Head title="حلقة الفجر" sub={`حضر ${present.length} من ${STUDENTS.length}، وسمّع ${STUDENTS.filter((st) => heard.has(st.id)).length}`} nav={nav} />
      <label className={x.search}>
        <Icon name="search" size={18} />
        <span className={x.hidden}>ابحث عن طالب</span>
        <input type="search" placeholder="ابحث باسم الطالب" value={query} onChange={(e) => setQuery(e.target.value)} />
      </label>
      {list.length ? (
        <ul className={x.list}>
          {list.map((st) => (
            <li key={st.id} className={x.item}>
              <button type="button" className={x.student} onClick={() => onOpen(st.id)}>
                <span className={x.medal}>{st.name[0]}</span>
                <span className={s.grow}>
                  <strong>{st.name}</strong>
                  <small>
                    {surahName(st.surah)}، الآية {st.ayah}
                  </small>
                  <small>{heard.has(st.id) ? 'سمّع اليوم' : 'لم يسمّع بعد'}</small>
                </span>
              </button>
              <button type="button" className={x.attend} aria-pressed={present.includes(st.id)} onClick={() => togglePresent(st.id)}>
                {present.includes(st.id) && <Icon name="check" size={16} />}
                {present.includes(st.id) ? 'حاضر' : 'تحضير'}
              </button>
            </li>
          ))}
        </ul>
      ) : (
        <Empty
          icon="users"
          title="لا يوجد طالب بهذا الاسم"
          action={
            <button type="button" className={s.btn} onClick={() => setQuery('')}>
              مسح البحث
            </button>
          }
        />
      )}
    </>
  );
}

function NotFound({ nav }: { nav: Nav }) {
  return (
    <>
      <Head title="الصفحة غير موجودة" back="map" nav={nav} />
      <Empty
        icon="alert"
        title="لا يوجد ما يطابق هذا الرابط"
        action={
          <Link to={nav.href('map')} go={() => nav.go('map')} className={x.cta}>
            العودة إلى الخريطة
          </Link>
        }
      />
    </>
  );
}

const TITLES: Record<Page, string> = { today: 'ورد اليوم', map: 'خريطة الحفظ', juz: 'تفاصيل الجزء', record: 'تسجيل تسميع', circle: 'الحلقة' };

export default function Mutqin() {
  const { page, param, go, href } = useRoute('mutqin', PAGES, PAGES[0]);
  const nav: Nav = { go, href };
  useTitle(`${TITLES[page]} — مُتقن`);

  const [progress, setProgress] = usePersisted<Progress>('mutqin:juz', seedProgress);
  const [sessions, setSessions] = usePersisted<Session[]>('mutqin:sessions', seedSessions);
  const [next, setNext] = usePersisted('mutqin:next', 183);
  const [size, setSize] = usePersisted('mutqin:size', 7);
  const [attendance, setAttendance] = usePersisted('mutqin:attendance', () => ({ date: todayIso(), ids: ['s1', 's3'] }));
  const [open, setOpen] = useState<string | null>(null);
  const [confirm, setConfirm] = useState<{ type: 'mark' | 'clear'; juz: number } | null>(null);
  const [toast, show] = useToast();

  const present = attendance.date === todayIso() ? attendance.ids : [];
  const togglePresent = (id: string) =>
    setAttendance({ date: todayIso(), ids: present.includes(id) ? present.filter((v) => v !== id) : [...present, id] });

  const save = (v: Session) => {
    setSessions((list) => [v, ...list]);
    const label = gradeOf(scoreOf(v)).label;
    if (v.who !== 'me') {
      if (!present.includes(v.who)) togglePresent(v.who);
      show(`سُجّلت جلسة الطالب بتقدير ${label}`);
      go('circle');
      return;
    }
    const advances = v.kind === 'new' && v.juz === LEARNING && v.surah === 2 && v.from <= next && v.to >= next && passed(v);
    const newNext = advances ? v.to + 1 : next;
    if (advances) setNext(newNext);
    setProgress((p) => {
      const old = p[v.juz];
      const score = scoreOf(v);
      const pct =
        v.juz === LEARNING && advances
          ? Math.max(old?.pct ?? 0, Math.round(((newNext - LEARN_FROM) / (LEARN_TO - LEARN_FROM + 1)) * 100))
          : old?.pct || (passed(v) ? 5 : 0);
      if (pct === 0) return p;
      const strength = old && old.pct > 0 ? Math.round(old.strength * 0.4 + score * 0.6) : score;
      return { ...p, [v.juz]: { pct, strength, last: v.date } };
    });
    show(passed(v) ? `حُفظت الجلسة بتقدير ${label}` : 'حُفظت الجلسة، ويُعاد المقطع لاحقاً', passed(v) ? 'ok' : 'err');
    go('today');
  };

  const applyConfirm = () => {
    if (!confirm) return;
    const { type, juz } = confirm;
    setProgress((p) => {
      const copy = { ...p };
      if (type === 'mark') copy[juz] = { pct: 100, strength: 55, last: todayIso() };
      else delete copy[juz];
      return copy;
    });
    if (juz === LEARNING) setNext(type === 'mark' ? LEARN_TO + 1 : LEARN_FROM);
    show(type === 'mark' ? `أُضيف الجزء ${juz} إلى محفوظك` : `أُزيل الجزء ${juz} من محفوظك`);
    setConfirm(null);
  };

  const juzNumber = Number(param || LEARNING);
  const draft = page === 'record' ? draftFor(param, next, size) : null;
  const student = STUDENTS.find((st) => st.id === open);
  const studentLog = student ? sessions.filter((v) => v.who === student.id) : [];

  const tab: Page = page === 'juz' ? 'map' : page;

  return (
    <PhoneStage
      className={x.theme}
      scrollKey={`${page}/${param}`}
      aside={
        <div className={x.brand}>
          <span className={x.brandMark} />
          <p className={x.brandName}>مُتقن</p>
          <p>خريطة لحفظك، وورد يومي يجمع الجديد والمراجعة، وسجل واضح لكل تسميع.</p>
        </div>
      }
      tabs={
        <TabBar<Page>
          current={tab}
          href={(p) => href(p)}
          go={(p) => go(p)}
          items={[
            { id: 'today', label: 'اليوم', icon: 'home' },
            { id: 'map', label: 'الخريطة', icon: 'grid' },
            { id: 'record', label: 'تسميع', icon: 'mic' },
            { id: 'circle', label: 'الحلقة', icon: 'users' },
          ]}
        />
      }
      overlay={
        <>
          {student && (
            <Sheet title={student.name} onClose={() => setOpen(null)}>
              <div className={x.sheetBody}>
                <p>
                  {student.city}، <span className={s.num}>{student.mobile}</span>
                </p>
                <p>
                  محفوظه {arCount(student.parts, 'جزء واحد', 'جزآن', 'أجزاء', 'جزءاً')}، وموضعه سورة {surahName(student.surah)} الآية {student.ayah}.
                </p>
                {studentLog.length ? <History list={studentLog.slice(0, 3)} names /> : <p className={x.muted}>لا توجد جلسات مسجلة له بعد.</p>}
                <button
                  type="button"
                  className={s.btnPrimary}
                  onClick={() => {
                    setOpen(null);
                    go('record', `s-${student.id}`);
                  }}
                >
                  سجّل تسميعه
                </button>
              </div>
            </Sheet>
          )}
          {confirm && (
            <Dialog title={confirm.type === 'mark' ? `إضافة الجزء ${confirm.juz}` : `إزالة الجزء ${confirm.juz}`} onClose={() => setConfirm(null)}>
              <p>
                {confirm.type === 'mark'
                  ? 'سيُضاف كاملاً بقوة مقبولة، وتظهر مراجعته في موعدها.'
                  : 'سيُمسح تقدم هذا الجزء من الخريطة. تبقى جلسات التسميع في السجل.'}
              </p>
              <div className={x.actions}>
                <button type="button" className={confirm.type === 'mark' ? s.btnPrimary : s.btnDanger} onClick={applyConfirm}>
                  {confirm.type === 'mark' ? 'إضافة' : 'إزالة'}
                </button>
                <button type="button" className={s.btn} onClick={() => setConfirm(null)}>
                  إلغاء
                </button>
              </div>
            </Dialog>
          )}
          <Toast toast={toast} />
        </>
      }
    >
      <div className={`${x.page} ${s.enter}`}>
        {page === 'today' && <Today progress={progress} sessions={sessions} next={next} size={size} setSize={setSize} nav={nav} />}
        {page === 'map' && <JuzMap progress={progress} nav={nav} />}
        {page === 'juz' &&
          (NUMBERS.includes(juzNumber) ? (
            <JuzPage
              n={juzNumber}
              progress={progress}
              sessions={sessions}
              onMark={() => setConfirm({ type: 'mark', juz: juzNumber })}
              onClear={() => setConfirm({ type: 'clear', juz: juzNumber })}
              nav={nav}
            />
          ) : (
            <NotFound nav={nav} />
          ))}
        {page === 'record' && (draft ? <Record key={param} initial={draft} onSave={save} nav={nav} /> : <NotFound nav={nav} />)}
        {page === 'circle' && <Circle sessions={sessions} present={present} togglePresent={togglePresent} onOpen={setOpen} nav={nav} />}
      </div>
    </PhoneStage>
  );
}
