import '@fontsource/ibm-plex-sans-arabic/400.css';
import '@fontsource/ibm-plex-sans-arabic/500.css';
import '@fontsource/ibm-plex-sans-arabic/600.css';
import '@fontsource/noto-kufi-arabic/600.css';
import { useEffect, useRef, useState, type FormEvent, type ReactNode } from 'react';
import x from './mutqin.module.css';
import { arCount, gDate, hijri, usePending } from '../gulf';
import { Icon } from '../icons';
import { addDays, daysBetween, uid, usePersisted, useRoute, useStartBlank, useTitle, useToast } from '../kit';
import { Dialog, Link, Toast } from '../ui';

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

/* local calendar date: toISOString() is UTC and lags Riyadh between 00:00 and 03:00 */
const todayIso = () => {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
};

interface Pos {
  surah: number;
  ayah: number;
}
const juzOf = (surah: number, ayah: number) => {
  let n = 1;
  STARTS.forEach(([s0, a0], i) => {
    if (surah > s0 || (surah === s0 && ayah >= a0)) n = i + 1;
  });
  return n;
};
const after = (surah: number, ayah: number): Pos | null => (ayah < SURAHS[surah - 1][1] ? { surah, ayah: ayah + 1 } : surah < 114 ? { surah: surah + 1, ayah: 1 } : null);
/* moves a position past parts that are already fully memorized */
function skipDone(pos: Pos | null, progress: Progress) {
  let p = pos;
  while (p && progress[juzOf(p.surah, p.ayah)]?.pct === 100) {
    const start = STARTS[juzOf(p.surah, p.ayah)];
    p = start ? { surah: start[0], ayah: start[1] } : null;
  }
  return p;
}
const juzTotal = (n: number) => JUZ[n - 1].reduce((a, g) => a + g.to - g.from + 1, 0);
/* ayat of part n that come before the position */
const beforePos = (n: number, p: Pos) =>
  JUZ[n - 1].reduce((a, g) => a + (g.surah < p.surah ? g.to - g.from + 1 : g.surah === p.surah ? Math.max(0, Math.min(g.to + 1, p.ayah) - g.from) : 0), 0);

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
  /* the whole part was recited, not one surah range */
  whole?: boolean;
  /* state before saving, for undo */
  prev?: { juz?: JuzState | null; pos?: Pos | null; student?: Pick<Student, 'surah' | 'ayah' | 'parts'> };
}

interface Student {
  id: string;
  name: string;
  grade: string;
  mobile: string;
  parts: number;
  surah: number;
  ayah: number;
}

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
    26: at(100, 41, 10),
    27: at(100, 55, 4),
    28: at(100, 72, 12),
    29: at(100, 83, 2),
    30: at(100, 94, 5),
  };
}

type Row = [string, number, Kind, number, number, number, number, number, number];

/* who, days ago, kind, surah, from, to, forgot, hesitate, tajweed */
const SEED: Row[] = [
  ['me', 1, 'new', 2, 176, 182, 0, 1, 1],
  ['me', 2, 'new', 2, 168, 175, 1, 1, 0],
  ['me', 2, 'review', 67, 1, 14, 0, 1, 0],
  ['me', 3, 'new', 2, 160, 167, 0, 2, 1],
  ['me', 4, 'new', 2, 154, 159, 0, 0, 1],
  ['me', 4, 'review', 58, 1, 11, 1, 2, 1],
  ['me', 5, 'review', 78, 1, 40, 0, 0, 0],
  ['me', 7, 'review', 2, 1, 40, 1, 1, 1],
  ['me', 8, 'new', 2, 148, 153, 1, 0, 0],
  ['me', 10, 'review', 46, 1, 20, 3, 3, 2],
  ['me', 11, 'new', 2, 142, 147, 0, 1, 0],
  ['me', 12, 'review', 51, 31, 60, 0, 2, 0],
  ['me', 13, 'review', 55, 1, 45, 1, 0, 1],
  ['s1', 1, 'new', 67, 6, 11, 0, 1, 0],
  ['s1', 4, 'new', 67, 1, 5, 0, 0, 1],
  ['s1', 11, 'review', 68, 1, 33, 1, 2, 0],
  ['s2', 2, 'review', 77, 1, 50, 5, 2, 1],
  ['s2', 6, 'review', 76, 1, 31, 0, 1, 0],
  ['s3', 1, 'new', 18, 32, 45, 0, 1, 1],
  ['s3', 3, 'new', 18, 23, 31, 1, 0, 0],
  ['s3', 8, 'new', 18, 17, 22, 0, 0, 0],
  ['s3', 12, 'review', 17, 1, 30, 1, 3, 1],
  ['s3', 17, 'review', 16, 1, 40, 0, 2, 2],
  ['s4', 1, 'new', 86, 1, 17, 0, 0, 1],
  ['s4', 5, 'new', 85, 1, 22, 1, 1, 0],
  ['s5', 2, 'new', 36, 13, 27, 0, 1, 0],
  ['s5', 5, 'new', 36, 1, 12, 0, 0, 0],
  ['s5', 15, 'review', 35, 1, 14, 1, 1, 1],
  ['s6', 9, 'new', 54, 28, 55, 0, 2, 0],
  ['s6', 13, 'new', 54, 1, 27, 1, 1, 1],
  ['s6', 16, 'review', 53, 1, 30, 2, 1, 0],
  ['s7', 3, 'new', 2, 49, 61, 0, 1, 0],
  ['s7', 10, 'new', 2, 38, 48, 1, 0, 1],
  ['s8', 4, 'new', 81, 1, 29, 1, 2, 0],
  ['s8', 7, 'new', 82, 1, 19, 0, 1, 1],
];

function seedSessions(): Session[] {
  const t = todayIso();
  return [...SEED]
    .sort((a, b) => a[1] - b[1])
    .map(([who, ago, kind, surah, from, to, forgot, hesitate, tajweed], i) => ({
      id: `seed-${i}`,
      who,
      date: addDays(t, -ago),
      kind,
      surah,
      from,
      to,
      juz: juzOf(surah, from),
      forgot,
      hesitate,
      tajweed,
    }));
}

const SEED_NAME = 'عمر السبيعي';

const STUDENTS: Student[] = [
  { id: 's1', name: 'سلمان العتيبي', grade: 'خامس ابتدائي', mobile: '0551204833', parts: 5, surah: 67, ayah: 12 },
  { id: 's2', name: 'ريان الحربي', grade: 'سادس ابتدائي', mobile: '0506672190', parts: 2, surah: 78, ayah: 1 },
  { id: 's3', name: 'عبدالعزيز الشهري', grade: 'ثاني متوسط', mobile: '0533018476', parts: 11, surah: 18, ayah: 46 },
  { id: 's4', name: 'فيصل الدوسري', grade: 'رابع ابتدائي', mobile: '0549931052', parts: 1, surah: 87, ayah: 1 },
  { id: 's5', name: 'ناصر القحطاني', grade: 'أول متوسط', mobile: '0562287419', parts: 8, surah: 36, ayah: 28 },
  { id: 's6', name: 'تركي الزهراني', grade: 'ثاني متوسط', mobile: '0557746208', parts: 3, surah: 55, ayah: 1 },
  { id: 's7', name: 'عبدالرحمن بن محمد آل عبداللطيف', grade: 'ثالث متوسط', mobile: '0508863315', parts: 1, surah: 2, ayah: 62 },
  { id: 's8', name: 'يزن', grade: 'ثالث ابتدائي', mobile: '', parts: 1, surah: 80, ayah: 1 },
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
/* the dual is genitive after "متأخر" and "بعد", nominative on its own */
const days = (n: number, two = 'يومين') => arCount(n, 'يوم واحد', two, 'أيام', 'يوماً');
const range = (p: { from: number; to: number }) => (p.from === p.to ? `${p.from}` : `${p.from}-${p.to}`);
const portion = (v: { surah: number; from: number; to: number; juz?: number; whole?: boolean }) => (v.whole ? `الجزء ${v.juz} كاملاً` : `${surahName(v.surah)} ${range(v)}`);
const nextPortion = (p: Pos, size: number) => portion({ surah: p.surah, from: p.ayah, to: Math.min(SURAHS[p.surah - 1][1], p.ayah + size - 1) });

/* true once the reviews since the last count cover everything memorized in the part */
function uncovered(n: number, j: JuzState, sessions: Session[]) {
  const list = sessions.filter((v) => v.who === 'me' && v.kind === 'review' && v.juz === n && v.date > j.last);
  if (list.some((v) => v.whole)) return null;
  let need = Math.round((j.pct / 100) * juzTotal(n));
  for (const g of JUZ[n - 1]) {
    const to = Math.min(g.to, g.from + need - 1);
    need -= Math.max(0, to - g.from + 1);
    for (let a = g.from; a <= to; a++) {
      if (!list.some((v) => v.surah === g.surah && v.from <= a && v.to >= a)) return { surah: g.surah, from: a, to };
    }
  }
  return null;
}

function reportOf(st: Student, v: Session, size: number) {
  return [
    `الطالب: ${st.name}`,
    `التاريخ: ${hijri(v.date)}`,
    `${v.kind === 'new' ? 'الحفظ الجديد' : 'المراجعة'}: ${portion(v)}`,
    `نسيان ${v.forgot}، تردد ${v.hesitate}، تجويد ${v.tajweed}`,
    `التقدير: ${gradeOf(scoreOf(v)).label}`,
    `الورد القادم: ${nextPortion(st, size)}`,
  ].join('\n');
}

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
/* hijri day and month, without the year */
const shortDate = (iso: string) => hijri(iso).replace(/ \d{4}.*$/, '');

/* teacher's tally: one stroke per mistake, every fifth crosses the previous four */
function Tally({ n }: { n: number }) {
  return (
    <span className={x.tally}>
      <b>{n}</b>
      <span className={x.strokes} aria-hidden="true">
        {Array.from({ length: Math.ceil(n / 5) }, (_, g) => {
          const size = Math.min(5, n - g * 5);
          return (
            <span key={g} className={`${x.group} ${size === 5 ? x.crossed : ''}`}>
              {Array.from({ length: Math.min(4, size) }, (_, i) => (
                <i key={i} />
              ))}
            </span>
          );
        })}
      </span>
    </span>
  );
}

function SheetHead({ title, fields }: { title: string; fields?: [string, ReactNode][] }) {
  return (
    <header className={x.head}>
      <h1>{title}</h1>
      {fields && (
        <dl className={x.fields}>
          {fields.map(([label, value]) => (
            <div key={label}>
              <dt>{label}</dt>
              <dd>{value}</dd>
            </div>
          ))}
        </dl>
      )}
    </header>
  );
}

function SessionRow({ v, onUndo }: { v: Session; onUndo: (v: Session) => void }) {
  const g = gradeOf(scoreOf(v));
  return (
    <tr>
      <td>{v.date === todayIso() ? 'اليوم' : shortDate(v.date)}</td>
      <td>{v.kind === 'new' ? 'حفظ' : 'مراجعة'}</td>
      <td className={x.main}>{v.whole ? `الجزء ${v.juz}` : surahName(v.surah)}</td>
      <td className={x.num}>{v.whole ? 'كاملاً' : range(v)}</td>
      {MISTAKES.map((row) => (
        <td key={row.key} data-label={row.label} className={x.mark}>
          <Tally n={v[row.key]} />
        </td>
      ))}
      <td className={`${x.gradeCell} ${g.tone}`}>{g.label}</td>
      <td className={x.end}>
        <button type="button" className={x.textBtn} onClick={() => onUndo(v)} aria-label={`تراجع عن تسميع ${portion(v)}`}>
          تراجع
        </button>
      </td>
    </tr>
  );
}

function SessionTable({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className={x.wrap}>
      <table className={`${x.table} ${x.log}`} aria-label={label}>
        <thead>
          <tr>
            <th>التاريخ</th>
            <th>النوع</th>
            <th>السورة</th>
            <th>الآيات</th>
            {MISTAKES.map((row) => (
              <th key={row.key}>{row.label}</th>
            ))}
            <th>التقدير</th>
            <th>
              <span className={x.hidden}>تراجع</span>
            </th>
          </tr>
        </thead>
        <tbody>{children}</tbody>
      </table>
    </div>
  );
}

function EmptyRow({ span, text, children }: { span: number; text: string; children?: ReactNode }) {
  return (
    <tr className={x.emptyRow}>
      <td colSpan={span}>
        {text} {children}
      </td>
    </tr>
  );
}

/* ───────── today ───────── */
function Today({
  name,
  setName,
  progress,
  sessions,
  pos,
  size,
  setSize,
  reviewDraft,
  onUndo,
  nav,
}: {
  name: string;
  setName: (v: string) => void;
  progress: Progress;
  sessions: Session[];
  pos: Pos | null;
  size: number;
  setSize: (n: number) => void;
  reviewDraft: (juz: number) => Draft | null;
  onUndo: (v: Session) => void;
  nav: Nav;
}) {
  const today = todayIso();
  const mine = sessions.filter((v) => v.who === 'me');
  const { n: streak, set } = streakOf(sessions);
  const newDone = mine.find((v) => v.date === today && v.kind === 'new' && passed(v));
  const reviewDone = mine.find((v) => v.date === today && v.kind === 'review');
  const due = NUMBERS.filter((n) => isDue(progress[n])).sort((a, b) => dueIn(progress[a]) - dueIn(progress[b]));
  const next = due.length ? reviewDraft(due[0]) : null;
  const past = mine.filter((v) => v !== newDone && v !== reviewDone).slice(0, 8);
  const recent = Array.from({ length: 14 }, (_, i) => addDays(today, -i)).filter((d) => set.has(d)).length;
  const record = (param: string, label: string, className: string) => (
    <Link to={nav.href('record', param)} go={() => nav.go('record', param)} className={className}>
      {label}
    </Link>
  );
  const blanks = MISTAKES.map((row) => <td key={row.key} className={x.blank} />);

  return (
    <>
      <aside className={x.side}>
        <div className={x.buttons}>
          {!newDone && pos && record('new', 'سمّع الورد', x.primary)}
          {due.length > 0 && record(String(due[0]), 'سمّع المراجعة', newDone || !pos ? x.primary : x.btn)}
        </div>
        {pos && (
          <div className={x.toggles} role="group" aria-label="مقدار الحفظ اليومي">
            <span>الورد اليومي</span>
            {[5, 7, 10].map((n) => (
              <button key={n} type="button" aria-pressed={size === n} onClick={() => setSize(n)}>
                {ayat(n)}
              </button>
            ))}
          </div>
        )}
        <section>
          <h2>أجزاء حان موعدها</h2>
          {reviewDone && due.length > 0 && <p className={x.muted}>بعد مراجعة اليوم بقي {arCount(due.length, 'جزء واحد', 'جزآن', 'أجزاء', 'جزءاً')}.</p>}
          {due.length ? (
            <ul className={x.due}>
              {due.map((n) => (
                <li key={n}>
                  <Link to={nav.href('juz', String(n))} go={() => nav.go('juz', String(n))}>
                    <span>الجزء {n}</span>
                    <span className={x.bad}>{dueIn(progress[n]) === 0 ? 'اليوم' : `متأخر ${days(-dueIn(progress[n]))}`}</span>
                  </Link>
                </li>
              ))}
            </ul>
          ) : (
            <p className={x.muted}>كل المحفوظ ضمن موعده.</p>
          )}
        </section>
        <button type="button" className={x.btn} onClick={() => window.print()}>
          اطبع الورقة
        </button>
      </aside>

      <div className={x.sheet}>
        <SheetHead
          title="دفتر متابعة الحفظ"
          fields={[
            ['الاسم', <input key="name" className={x.line} aria-label="الاسم" value={name} placeholder="اكتب اسمك" onChange={(e) => setName(e.target.value)} />],
            ['الحلقة', 'حلقة الفجر'],
            ['التاريخ', hijri(today)],
          ]}
        />
        <SessionTable label="ورد اليوم والجلسات السابقة">
          {newDone ? (
            <SessionRow v={newDone} onUndo={onUndo} />
          ) : (
            <tr className={x.today}>
              <td>اليوم</td>
              <td>حفظ</td>
              <td className={x.main}>{pos ? surahName(pos.surah) : 'اكتمل الحفظ'}</td>
              <td className={x.num}>{pos ? range({ from: pos.ayah, to: Math.min(SURAHS[pos.surah - 1][1], pos.ayah + size - 1) }) : ''}</td>
              {blanks}
              <td className={x.gradeCell}>{pos ? 'لم يُسمَّع' : ''}</td>
              <td className={x.blank} />
            </tr>
          )}
          {reviewDone ? (
            <SessionRow v={reviewDone} onUndo={onUndo} />
          ) : (
            <tr className={x.today}>
              <td>اليوم</td>
              <td>مراجعة</td>
              <td className={x.main}>{next ? (next.whole ? `الجزء ${next.juz}` : surahName(next.surah)) : 'لا شيء مستحق'}</td>
              <td className={x.num}>{next ? (next.whole ? 'كاملاً' : range(next)) : ''}</td>
              {blanks}
              <td className={x.gradeCell}>{next ? 'لم يُسمَّع' : ''}</td>
              <td className={x.blank} />
            </tr>
          )}
          {past.map((v) => (
            <SessionRow key={v.id} v={v} onUndo={onUndo} />
          ))}
          {!mine.length && <EmptyRow span={9} text="لا توجد جلسات سابقة." />}
        </SessionTable>
        <p className={x.foot}>
          المواظبة المتصلة: {streak ? days(streak, 'يومان') : 'لا يوجد'}. سُجّل تسميع في {recent} من آخر 14 يوماً.
        </p>
      </div>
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
      <aside className={x.side}>
        <div className={x.toggles} role="group" aria-label="تصفية الأجزاء">
          {FILTERS.map((f) => (
            <button key={f.id} type="button" aria-pressed={filter === f.id} onClick={() => setFilter(f.id)}>
              {f.label}
            </button>
          ))}
        </div>
        <button type="button" className={x.btn} onClick={() => window.print()}>
          اطبع السجل
        </button>
      </aside>
      <div className={x.sheet}>
        <SheetHead title="سجل الأجزاء" />
        <div className={x.wrap}>
          <table className={`${x.table} ${x.register}`} aria-label="الأجزاء الثلاثون">
            <thead>
              <tr>
                <th>الجزء</th>
                <th>المحفوظ</th>
                <th>القوة</th>
                <th>آخر مراجعة</th>
                <th>الموعد</th>
              </tr>
            </thead>
            <tbody>
              {shown.map((n) => {
                const j = progress[n];
                const started = !!j && j.pct > 0;
                return (
                  <tr key={n}>
                    <td>
                      <Link to={nav.href('juz', String(n))} go={() => nav.go('juz', String(n))} className={x.rowLink}>
                        الجزء {n}
                      </Link>
                    </td>
                    <td className={x.num}>{Math.round(j?.pct ?? 0)}%</td>
                    <td>{LEVELS[levelOf(j)]}</td>
                    <td>{started ? shortDate(j.last) : ''}</td>
                    <td className={isDue(j) ? x.bad : ''}>{!started ? '' : dueIn(j) < 0 ? `متأخر ${days(-dueIn(j))}` : dueIn(j) === 0 ? 'اليوم' : `بعد ${days(dueIn(j))}`}</td>
                  </tr>
                );
              })}
              {!shown.length && (
                <EmptyRow span={5} text="لا أجزاء ضمن هذا التصنيف.">
                  <button type="button" className={x.textBtn} onClick={() => setFilter('all')}>
                    عرض كل الأجزاء
                  </button>
                </EmptyRow>
              )}
            </tbody>
          </table>
        </div>
        <p className={x.foot}>مجموع المحفوظ {total.toFixed(1)} من 30 جزءاً.</p>
      </div>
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
  onUndo,
  nav,
}: {
  n: number;
  progress: Progress;
  sessions: Session[];
  onMark: () => void;
  onClear: () => void;
  onUndo: (v: Session) => void;
  nav: Nav;
}) {
  const j = progress[n];
  const list = sessions.filter((v) => v.who === 'me' && v.juz === n);
  const left = j && j.pct > 0 ? dueIn(j) : null;

  return (
    <>
      <aside className={x.side}>
        <Link to={nav.href('map')} go={() => nav.go('map')} className={x.back}>
          العودة إلى سجل الأجزاء
        </Link>
        <div className={x.buttons}>
          <Link to={nav.href('record', String(n))} go={() => nav.go('record', String(n))} className={x.primary}>
            سمّع من هذا الجزء
          </Link>
          {!j || j.pct === 0 ? (
            <button type="button" className={x.btn} onClick={onMark}>
              محفوظ سابقاً
            </button>
          ) : (
            <button type="button" className={x.danger} onClick={onClear}>
              إزالة من المحفوظ
            </button>
          )}
        </div>
      </aside>
      <div className={x.sheet}>
        <SheetHead
          title={`الجزء ${n}`}
          fields={[
            ['المحفوظ', `${Math.round(j?.pct ?? 0)}%`],
            ['قوة الحفظ', LEVELS[levelOf(j)]],
            ['آخر مراجعة', j && j.pct > 0 ? gDate(j.last) : 'لا يوجد'],
            ['المراجعة القادمة', left === null ? 'بعد بدء الحفظ' : left <= 0 ? 'حان وقتها' : `بعد ${days(left)}`],
          ]}
        />
        <div className={x.wrap}>
          <table className={x.table}>
            <thead>
              <tr>
                <th>السورة</th>
                <th>الآيات</th>
                <th>العدد</th>
              </tr>
            </thead>
            <tbody>
              {JUZ[n - 1].map((seg) => (
                <tr key={seg.surah}>
                  <td>{surahName(seg.surah)}</td>
                  <td className={x.num}>{range(seg)}</td>
                  <td>{ayat(seg.to - seg.from + 1)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <h2>جلسات هذا الجزء</h2>
        <SessionTable label="جلسات هذا الجزء">
          {list.slice(0, 6).map((v) => (
            <SessionRow key={v.id} v={v} onUndo={onUndo} />
          ))}
          {!list.length && <EmptyRow span={9} text="لا توجد جلسات في هذا الجزء." />}
        </SessionTable>
      </div>
    </>
  );
}

/* ───────── record a recitation ───────── */
type Mistakes = Pick<Session, 'forgot' | 'hesitate' | 'tajweed'>;
const MISTAKES: { key: keyof Mistakes; label: string; hint: string }[] = [
  { key: 'forgot', label: 'نسيان', hint: 'لُقّن' },
  { key: 'hesitate', label: 'تردد', hint: 'تنبيه' },
  { key: 'tajweed', label: 'تجويد', hint: 'لحن جلي أو خفي' },
];

interface Draft {
  juz: number;
  surah: number;
  from: number;
  to: number;
  kind: Kind;
  who: string;
  whole?: boolean;
}

/** starting values for a route param: 'new', a part number, or 's-<studentId>' */
function draftFor(param: string, pos: Pos | null, size: number, students: Student[], progress: Progress, sessions: Session[]): Draft | null {
  const at = (p: Pos, who: string): Draft => ({ juz: juzOf(p.surah, p.ayah), surah: p.surah, from: p.ayah, to: Math.min(SURAHS[p.surah - 1][1], p.ayah + size - 1), kind: 'new', who });
  const reviewOf = (juz: number): Draft => {
    const j = progress[juz];
    const seg = JUZ[juz - 1][0];
    const left = j && j.pct > 0 && j.pct < 100 ? uncovered(juz, j, sessions) : null;
    return { juz, ...(left ?? seg), kind: 'review', who: 'me', whole: j?.pct === 100 };
  };
  if (param === '' || param === 'new') return pos ? at(pos, 'me') : reviewOf(1);
  if (param.startsWith('s-')) {
    const st = students.find((v) => v.id === param.slice(2));
    return st ? at(st, st.id) : null;
  }
  const juz = Number(param);
  return NUMBERS.includes(juz) ? reviewOf(juz) : null;
}

function Record({
  initial,
  students,
  draftOf,
  onSave,
  nav,
}: {
  initial: Draft;
  students: Student[];
  draftOf: (who: string) => Draft | null;
  onSave: (v: Session) => void;
  nav: Nav;
}) {
  const [whole, setWhole] = useState(!!initial.whole);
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
    setTo(String(g.to));
    setError('');
  };

  const submit = (e: FormEvent) => {
    e.preventDefault();
    const all = whole && kind === 'review';
    const a = all ? seg.from : Number(from);
    const b = all ? seg.to : Number(to);
    if (!Number.isInteger(a) || !Number.isInteger(b) || a < seg.from || b > seg.to)
      return setError(`أدخل أرقاماً بين ${seg.from} و${seg.to} حسب هذا الجزء.`);
    if (a > b) return setError('آية البداية يجب ألا تتجاوز آية النهاية.');
    setError('');
    run(() => onSave({ id: uid(), who, date: todayIso(), kind, surah: seg.surah, from: a, to: b, juz, whole: all, ...m }));
  };

  return (
    <>
      <aside className={x.side}>
        <Link to={nav.href('today')} go={() => nav.go('today')} className={x.back}>
          العودة إلى الدفتر
        </Link>
      </aside>
      <div className={x.sheet}>
      <SheetHead title="تسجيل تسميع" />
      <form className={x.form} onSubmit={submit} noValidate>
        <label className={x.field}>
          <span>المسمِّع</span>
          <select className={x.input} value={who} onChange={(e) => {
              const d = draftOf(e.target.value);
              setWho(e.target.value);
              if (!d) return;
              setJuz(d.juz);
              setSurah(d.surah);
              setFrom(String(d.from));
              setTo(String(d.to));
              setKind(d.kind);
              setWhole(!!d.whole);
              setError('');
            }}>
            <option value="me">أنا</option>
            {students.map((st) => (
              <option key={st.id} value={st.id}>
                {st.name}
              </option>
            ))}
          </select>
        </label>

        <div className={x.toggles} role="group" aria-label="نوع التسميع">
          {(['new', 'review'] as const).map((k) => (
            <button key={k} type="button" aria-pressed={kind === k} onClick={() => setKind(k)}>
              {k === 'new' ? 'حفظ جديد' : 'مراجعة'}
            </button>
          ))}
        </div>

        {kind === 'review' && (
          <label className={x.check}>
            <input type="checkbox" checked={whole} onChange={(e) => setWhole(e.target.checked)} />
            الجزء كاملاً
          </label>
        )}

        <div className={x.pair}>
          <label className={x.field}>
            <span>الجزء</span>
            <select
              className={x.input}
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
          <label className={x.field}>
            <span>السورة</span>
            <select className={x.input} value={seg.surah} disabled={whole && kind === 'review'} onChange={(e) => pickSegment(JUZ[juz - 1].find((g) => g.surah === Number(e.target.value)) ?? seg)}>
              {JUZ[juz - 1].map((g) => (
                <option key={g.surah} value={g.surah}>
                  {surahName(g.surah)}
                </option>
              ))}
            </select>
          </label>
          <label className={x.field}>
            <span>من الآية</span>
            <input className={x.input} inputMode="numeric" value={from} disabled={whole && kind === 'review'} aria-invalid={!!error} onChange={(e) => setFrom(e.target.value)} />
          </label>
          <label className={x.field}>
            <span>إلى الآية</span>
            <input className={x.input} inputMode="numeric" value={to} disabled={whole && kind === 'review'} aria-invalid={!!error} onChange={(e) => setTo(e.target.value)} />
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
              <div className={x.grow}>
                <strong>{row.label}</strong>
                <small>{row.hint}</small>
              </div>
              <button type="button" aria-label={`إنقاص ${row.label}`} disabled={m[row.key] === 0} onClick={() => setM({ ...m, [row.key]: m[row.key] - 1 })}>
                <Icon name="minus" />
              </button>
              <output aria-label={`عدد أخطاء ${row.label}`}>
                <Tally n={m[row.key]} />
              </output>
              <button type="button" className={x.plus} aria-label={`إضافة ${row.label}`} onClick={() => setM({ ...m, [row.key]: m[row.key] + 1 })}>
                <Icon name="plus" />
              </button>
            </div>
          ))}
        </fieldset>

        <p className={x.verdict} role="status">
          التقدير: <strong className={grade.tone}>{grade.label}</strong>، <span className={x.num}>{score}</span> من 100
        </p>

        <button type="submit" className={`${x.primary} ${x.save}`} disabled={pending}>
          {pending ? 'جارٍ الحفظ' : 'احفظ الجلسة'}
        </button>
      </form>
      </div>
    </>
  );
}

/* ───────── teacher circle ───────── */
function Circle({
  students,
  sessions,
  present,
  togglePresent,
  onOpen,
  onAdd,
  onReport,
}: {
  students: Student[];
  onAdd: () => void;
  onReport: () => void;
  sessions: Session[];
  present: string[];
  togglePresent: (id: string) => void;
  onOpen: (id: string) => void;
}) {
  const [query, setQuery] = useState('');
  const list = students.filter((st) => st.name.includes(query.trim()));
  const heard = new Set(sessions.filter((v) => v.date === todayIso()).map((v) => v.who));

  return (
    <>
      <aside className={x.side}>
        <div className={x.buttons}>
          <button type="button" className={x.primary} onClick={onAdd}>
            أضف طالباً
          </button>
          {students.length > 0 && (
            <button type="button" className={x.btn} onClick={onReport}>
              انسخ تقرير الحلقة
            </button>
          )}
        </div>
        <label className={x.field}>
          <span>ابحث عن طالب</span>
          <input className={x.input} type="search" value={query} onChange={(e) => setQuery(e.target.value)} />
        </label>
      </aside>
      <div className={x.sheet}>
        <SheetHead
          title="كشف حلقة الفجر"
          fields={[
            ['التاريخ', hijri(todayIso())],
            ['الحضور', `${present.length} من ${students.length}`],
            ['سمّع اليوم', students.filter((st) => heard.has(st.id)).length],
          ]}
        />
        <div className={x.wrap}>
          <table className={`${x.table} ${x.roll}`} aria-label="كشف الحضور">
            <thead>
              <tr>
                <th>م</th>
                <th>الطالب</th>
                <th>الموضع</th>
                <th>سمّع اليوم</th>
                <th>حاضر</th>
              </tr>
            </thead>
            <tbody>
              {list.map((st) => (
                <tr key={st.id}>
                  <td className={x.num}>{students.indexOf(st) + 1}</td>
                  <td>
                    <button type="button" className={x.nameBtn} onClick={() => onOpen(st.id)}>
                      {st.name}
                    </button>
                  </td>
                  <td>
                    {surahName(st.surah)} {st.ayah}
                  </td>
                  <td className={heard.has(st.id) ? x.g4 : x.muted}>{heard.has(st.id) ? 'نعم' : 'لا'}</td>
                  <td>
                    <label className={x.tick}>
                      <input type="checkbox" checked={present.includes(st.id)} onChange={() => togglePresent(st.id)} aria-label={`حضور ${st.name}`} />
                    </label>
                  </td>
                </tr>
              ))}
              {!list.length && (
                <EmptyRow span={5} text={students.length ? 'لا يوجد طالب بهذا الاسم.' : 'لا يوجد طلاب في الحلقة بعد.'}>
                  {students.length > 0 && (
                    <button type="button" className={x.textBtn} onClick={() => setQuery('')}>
                      مسح البحث
                    </button>
                  )}
                </EmptyRow>
              )}
            </tbody>
          </table>
        </div>
      </div>
    </>
  );
}

function PositionFields({ value, onChange }: { value: Pos; onChange: (p: Pos) => void }) {
  return (
    <div className={x.pair}>
      <label className={x.field}>
        <span>السورة</span>
        <select className={x.input} value={value.surah} onChange={(e) => onChange({ surah: Number(e.target.value), ayah: 1 })}>
          {SURAHS.map(([name], i) => (
            <option key={name} value={i + 1}>
              {name}
            </option>
          ))}
        </select>
      </label>
      <label className={x.field}>
        <span>الآية</span>
        <input className={x.input} type="number" min={1} max={SURAHS[value.surah - 1][1]} value={value.ayah || ''} onChange={(e) => onChange({ ...value, ayah: Number(e.target.value) })} />
      </label>
    </div>
  );
}
const validAyah = (p: Pos) => Number.isInteger(p.ayah) && p.ayah >= 1 && p.ayah <= SURAHS[p.surah - 1][1];

function StudentForm({ initial, onSubmit }: { initial?: Student; onSubmit: (v: Student) => void }) {
  const [name, setName] = useState(initial?.name ?? '');
  const [grade, setGrade] = useState(initial?.grade ?? '');
  const [mobile, setMobile] = useState(initial?.mobile ?? '');
  const [pos, setPos] = useState<Pos>({ surah: initial?.surah ?? 78, ayah: initial?.ayah ?? 1 });
  const [error, setError] = useState('');
  const submit = (e: FormEvent) => {
    e.preventDefault();
    if (!name.trim()) return setError('اكتب اسم الطالب.');
    if (mobile && !/^05\d{8}$/.test(mobile)) return setError('رقم الجوال 10 أرقام ويبدأ بـ 05.');
    if (!validAyah(pos)) return setError(`آيات ${surahName(pos.surah)} من 1 إلى ${SURAHS[pos.surah - 1][1]}.`);
    onSubmit({ id: initial?.id ?? uid(), parts: initial?.parts ?? 0, name: name.trim(), grade: grade.trim(), mobile, surah: pos.surah, ayah: pos.ayah });
  };
  return (
    <form className={x.form} onSubmit={submit} noValidate>
      <label className={x.field}>
        <span>اسم الطالب</span>
        <input className={x.input} value={name} onChange={(e) => setName(e.target.value)} />
      </label>
      <label className={x.field}>
        <span>الصف (اختياري)</span>
        <input className={x.input} value={grade} onChange={(e) => setGrade(e.target.value)} />
      </label>
      <label className={x.field}>
        <span>جوال ولي الأمر (اختياري)</span>
        <input className={x.input} type="tel" inputMode="numeric" dir="ltr" value={mobile} onChange={(e) => setMobile(e.target.value.trim())} />
      </label>
      <PositionFields value={pos} onChange={setPos} />
      {error && (
        <p className={x.error} role="alert">
          {error}
        </p>
      )}
      <button type="submit" className={`${x.primary} ${x.save}`}>
        {initial ? 'احفظ التعديل' : 'أضف الطالب'}
      </button>
    </form>
  );
}

function SetupForm({ onSubmit }: { onSubmit: (parts: number[], pos: Pos) => void }) {
  const [parts, setParts] = useState<number[]>([]);
  const [juz, setJuz] = useState(30);
  const [pos, setPos] = useState<Pos>({ surah: 78, ayah: 1 });
  const [error, setError] = useState('');
  const submit = (e: FormEvent) => {
    e.preventDefault();
    if (!validAyah(pos) || juzOf(pos.surah, pos.ayah) !== juz) return setError('الآية خارج الجزء المختار.');
    onSubmit(parts, pos);
  };
  return (
    <form className={x.form} onSubmit={submit} noValidate>
      <fieldset className={x.parts}>
        <legend>محفوظي</legend>
        {NUMBERS.map((n) => (
          <button key={n} type="button" aria-label={`الجزء ${n}`} aria-pressed={parts.includes(n)} onClick={() => setParts(parts.includes(n) ? parts.filter((v) => v !== n) : [...parts, n])}>
            {n}
          </button>
        ))}
      </fieldset>
      <label className={x.field}>
        <span>موضعي: الجزء</span>
        <select
          className={x.input}
          value={juz}
          onChange={(e) => {
            const n = Number(e.target.value);
            setJuz(n);
            setPos({ surah: STARTS[n - 1][0], ayah: STARTS[n - 1][1] });
          }}
        >
          {NUMBERS.map((n) => (
            <option key={n} value={n}>
              {n}
            </option>
          ))}
        </select>
      </label>
      <PositionFields value={pos} onChange={setPos} />
      {error && (
        <p className={x.error} role="alert">
          {error}
        </p>
      )}
      <button type="submit" className={`${x.primary} ${x.save}`}>
        ابدأ
      </button>
    </form>
  );
}

function NotFound({ nav }: { nav: Nav }) {
  return (
    <div className={x.sheet}>
      <SheetHead title="الصفحة غير موجودة" />
      <p>لا يوجد ما يطابق هذا الرابط.</p>
      <Link to={nav.href('map')} go={() => nav.go('map')} className={x.back}>
        العودة إلى سجل الأجزاء
      </Link>
    </div>
  );
}

const TITLES: Record<Page, string> = { today: 'ورد اليوم', map: 'سجل الأجزاء', juz: 'تفاصيل الجزء', record: 'تسجيل تسميع', circle: 'الحلقة' };

export default function Mutqin() {
  const { page, param, go, href } = useRoute('mutqin', PAGES, PAGES[0]);
  const nav: Nav = { go, href };
  useTitle(`${TITLES[page]} | مُتقن`);

  const [progress, setProgress] = usePersisted<Progress>('mutqin:juz:v2', seedProgress);
  const [sessions, setSessions] = usePersisted<Session[]>('mutqin:sessions:v2', seedSessions);
  const [students, setStudents] = usePersisted<Student[]>('mutqin:students:v2', STUDENTS);
  const [pos, setPos] = usePersisted<Pos | null>('mutqin:pos:v2', { surah: 2, ayah: 183 });
  const [size, setSize] = usePersisted('mutqin:size:v2', 7);
  const [attendance, setAttendance] = usePersisted('mutqin:attendance:v2', () => ({ date: todayIso(), ids: ['s1', 's3'] }));
  const [open, setOpen] = useState<string | null>(null);
  const [form, setForm] = useState<'setup' | 'add' | 'edit' | null>(null);
  const [confirm, setConfirm] = useState<{ title: string; body: string; ok: string; danger?: boolean; run: () => void } | null>(null);
  const [toast, show] = useToast();
  const [name, setName] = usePersisted('mutqin:name', SEED_NAME);
  const desk = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (desk.current) desk.current.scrollTop = 0;
  }, [page, param]);

  const present = (attendance.date === todayIso() ? attendance.ids : []).filter((id) => students.some((st) => st.id === id));
  const togglePresent = (id: string) =>
    setAttendance({ date: todayIso(), ids: present.includes(id) ? present.filter((v) => v !== id) : [...present, id] });

  const copy = (text: string) => {
    const failed = () => show('تعذر النسخ من هذا المتصفح', 'err');
    if (!navigator.clipboard) return failed();
    navigator.clipboard.writeText(text).then(() => show('نُسخ النص'), failed);
  };
  const circleReport = () => {
    const names = (here: boolean) =>
      students
        .filter((st) => present.includes(st.id) === here)
        .map((st) => st.name)
        .join('، ') || 'لا أحد';
    copy([`تقرير حلقة الفجر، ${hijri(todayIso())}`, `حاضر: ${names(true)}`, `غائب: ${names(false)}`].join('\n'));
  };

  const save = (v: Session) => {
    const score = scoreOf(v);
    const label = gradeOf(score).label;
    const moves = (p: Pos) => v.kind === 'new' && passed(v) && v.surah === p.surah && v.from <= p.ayah && v.to >= p.ayah;
    const done = () => show(passed(v) ? `حُفظت الجلسة بتقدير ${label}` : 'حُفظت الجلسة، ويُعاد المقطع', passed(v) ? 'ok' : 'err');
    const st = students.find((item) => item.id === v.who);
    if (v.who !== 'me') {
      let prev: Session['prev'];
      if (st && moves(st)) {
        const to = after(v.surah, v.to) ?? { surah: st.surah, ayah: st.ayah };
        const parts = Math.min(30, st.parts + (juzOf(to.surah, to.ayah) !== juzOf(st.surah, st.ayah) ? 1 : 0));
        prev = { student: { surah: st.surah, ayah: st.ayah, parts: st.parts } };
        setStudents((list) => list.map((item) => (item.id === st.id ? { ...item, ...to, parts } : item)));
      }
      setSessions((list) => [{ ...v, prev }, ...list]);
      if (!present.includes(v.who)) togglePresent(v.who);
      done();
      go('circle');
      return;
    }
    const old = progress[v.juz];
    const blended = old && old.pct > 0 ? Math.round(old.strength * 0.4 + score * 0.6) : score;
    let state: JuzState | undefined;
    let prev: Session['prev'];
    if (pos && moves(pos)) {
      const to = after(v.surah, v.to);
      const left = !to || juzOf(to.surah, to.ayah) !== v.juz;
      const pct = left ? 100 : Math.max(old?.pct ?? 0, Math.round((beforePos(v.juz, to) / juzTotal(v.juz)) * 100));
      state = { pct, strength: blended, last: v.date };
      prev = { juz: old ?? null, pos };
      setPos(skipDone(to, { ...progress, [v.juz]: state }));
    } else if (v.kind === 'review' && old && old.pct > 0 && !uncovered(v.juz, old, [v, ...sessions])) {
      state = { ...old, strength: blended, last: v.date };
      prev = { juz: old };
    }
    if (state) {
      const value = state;
      setProgress((p) => ({ ...p, [v.juz]: value }));
    }
    setSessions((list) => [{ ...v, prev }, ...list]);
    done();
    go('today');
  };

  /* restores the earlier state only when no later session has changed it since */
  const undo = (v: Session) => {
    const later = sessions.slice(0, sessions.findIndex((item) => item.id === v.id)).filter((item) => item.who === v.who);
    const prev = v.prev;
    if (prev?.juz !== undefined && !later.some((item) => item.prev?.juz !== undefined && item.juz === v.juz)) {
      const old = prev.juz;
      setProgress((p) => {
        const next = { ...p };
        if (old) next[v.juz] = old;
        else delete next[v.juz];
        return next;
      });
    }
    if (prev?.pos !== undefined && !later.some((item) => item.prev?.pos !== undefined)) setPos(prev.pos);
    if (prev?.student && !later.some((item) => item.prev?.student)) {
      const back = prev.student;
      setStudents((list) => list.map((item) => (item.id === v.who ? { ...item, ...back } : item)));
    }
    setSessions((list) => list.filter((item) => item.id !== v.id));
    show('حُذفت الجلسة');
  };
  const askUndo = (v: Session) => {
    setOpen(null);
    setConfirm({ title: 'التراجع عن الجلسة', body: `ستُحذف جلسة ${portion(v)} من السجل.`, ok: 'احذف الجلسة', danger: true, run: () => undo(v) });
  };

  const markJuz = (n: number) =>
    setConfirm({
      title: `إضافة الجزء ${n}`,
      body: 'سيُضاف كاملاً بقوة مقبولة، وتظهر مراجعته في موعدها.',
      ok: 'أضف',
      run: () => {
        const next: Progress = { ...progress, [n]: { pct: 100, strength: 55, last: todayIso() } };
        setProgress(next);
        setPos(skipDone(pos, next));
        show(`أُضيف الجزء ${n} إلى محفوظك`);
      },
    });
  const clearJuz = (n: number) =>
    setConfirm({
      title: `إزالة الجزء ${n}`,
      body: 'سيُمسح تقدم هذا الجزء من الخريطة. تبقى جلسات التسميع في السجل.',
      ok: 'أزل',
      danger: true,
      run: () => {
        const next = { ...progress };
        delete next[n];
        setProgress(next);
        if (!pos || juzOf(pos.surah, pos.ayah) === n) setPos({ surah: STARTS[n - 1][0], ayah: STARTS[n - 1][1] });
        show(`أُزيل الجزء ${n} من محفوظك`);
      },
    });
  const startOwn = (parts: number[], at: Pos) => {
    const next: Progress = {};
    parts.forEach((n) => (next[n] = { pct: 100, strength: 55, last: todayIso() }));
    const n = juzOf(at.surah, at.ayah);
    const pct = Math.round((beforePos(n, at) / juzTotal(n)) * 100);
    if (pct > 0 && !next[n]) next[n] = { pct, strength: 55, last: todayIso() };
    setProgress(next);
    setPos(skipDone(at, next));
    setForm(null);
    go('today');
  };

  // clears the seeded records, keeps what the visitor added, then opens the memorisation setup
  useStartBlank(() => {
    const own = students.filter((st) => !STUDENTS.some((seeded) => seeded.id === st.id));
    setStudents(own);
    setSessions((list) =>
      list
        .filter((v) => !v.id.startsWith('seed-') && (v.who === 'me' || own.some((st) => st.id === v.who)))
        // the stored undo snapshot points at progress that no longer exists
        .map((v) => ({ ...v, prev: undefined })),
    );
    setProgress({});
    setPos({ surah: 78, ayah: 1 });
    setName((current) => (current === SEED_NAME ? '' : current));
    setAttendance({ date: todayIso(), ids: [] });
    setOpen(null);
    setConfirm(null);
    setForm('setup');
    go('today');
  });

  const juzNumber = Number(param || (pos ? juzOf(pos.surah, pos.ayah) : 1));
  const draftOf = (p: string) => draftFor(p, pos, size, students, progress, sessions);
  const draft = page === 'record' ? draftOf(param) : null;
  const student = students.find((st) => st.id === open);
  const studentLog = student ? sessions.filter((v) => v.who === student.id) : [];

  const tab: Page = page === 'juz' ? 'map' : page;

  return (
    <div className={x.theme} ref={desk} data-demo-scroll>
      <nav className={x.nav} aria-label="أقسام التطبيق">
        <strong>مُتقن</strong>
        {(
          [
            ['today', 'اليوم'],
            ['map', 'الأجزاء'],
            ['record', 'تسميع'],
            ['circle', 'الحلقة'],
          ] as const
        ).map(([id, label]) => (
          <Link key={id} to={href(id)} go={() => go(id)} current={tab === id}>
            {label}
          </Link>
        ))}
      </nav>
      <main className={x.desk}>
        {page === 'today' && (
          <Today
            name={name}
            setName={setName}
            progress={progress}
            sessions={sessions}
            pos={pos}
            size={size}
            setSize={setSize}
            reviewDraft={(n) => draftOf(String(n))}
            onUndo={askUndo}
            nav={nav}
          />
        )}
        {page === 'map' && <JuzMap progress={progress} nav={nav} />}
        {page === 'juz' &&
          (NUMBERS.includes(juzNumber) ? (
            <JuzPage
              n={juzNumber}
              progress={progress}
              sessions={sessions}
              onMark={() => markJuz(juzNumber)}
              onClear={() => clearJuz(juzNumber)}
              onUndo={askUndo}
              nav={nav}
            />
          ) : (
            <NotFound nav={nav} />
          ))}
        {page === 'record' && (draft ? <Record key={param} initial={draft} students={students} draftOf={(who) => draftOf(who === 'me' ? 'new' : `s-${who}`)} onSave={save} nav={nav} /> : <NotFound nav={nav} />)}
        {page === 'circle' && <Circle students={students} sessions={sessions} present={present} togglePresent={togglePresent} onOpen={setOpen} onAdd={() => setForm('add')} onReport={circleReport} />}
      </main>
      <div className={x.overlay}>
          {student && !form && (
            <Dialog title={student.name} onClose={() => setOpen(null)}>
              <div className={x.dialogBody}>
                <p>
                  {student.grade && `${student.grade}، `}
                  {student.mobile ? (
                    <a className={x.tel} href={`tel:${student.mobile}`} dir="ltr">
                      {student.mobile}
                    </a>
                  ) : (
                    'غير مسجل'
                  )}
                </p>
                <p>
                  محفوظه {student.parts ? arCount(student.parts, 'جزء واحد', 'جزآن', 'أجزاء', 'جزءاً') : 'أقل من جزء'}، وموضعه {surahName(student.surah)} {student.ayah}.
                </p>
                <SessionTable label="آخر جلسات الطالب">
                  {studentLog.slice(0, 3).map((v) => (
                    <SessionRow key={v.id} v={v} onUndo={askUndo} />
                  ))}
                  {!studentLog.length && <EmptyRow span={9} text="لا توجد جلسات مسجلة له." />}
                </SessionTable>
                <button
                  type="button"
                  className={x.primary}
                  onClick={() => {
                    setOpen(null);
                    go('record', `s-${student.id}`);
                  }}
                >
                  سمّع
                </button>
                <div className={x.actions}>
                  <button type="button" className={x.btn} disabled={!studentLog.length} onClick={() => copy(reportOf(student, studentLog[0], size))}>
                    انسخ لولي الأمر
                  </button>
                  <button type="button" className={x.btn} onClick={() => setForm('edit')}>
                    عدّل
                  </button>
                  <button
                    type="button"
                    className={x.danger}
                    onClick={() => {
                      const id = student.id;
                      setOpen(null);
                      setConfirm({
                        title: 'حذف الطالب',
                        body: `سيُحذف ${student.name} وجلساته.`,
                        ok: 'احذف',
                        danger: true,
                        run: () => {
                          setStudents((list) => list.filter((item) => item.id !== id));
                          setSessions((list) => list.filter((item) => item.who !== id));
                        },
                      });
                    }}
                  >
                    احذف
                  </button>
                  <button type="button" className={x.btn} onClick={() => setOpen(null)}>
                    إغلاق
                  </button>
                </div>
              </div>
            </Dialog>
          )}
          {(form === 'add' || (form === 'edit' && student)) && (
            <Dialog title={form === 'add' ? 'إضافة طالب' : 'تعديل الطالب'} onClose={() => setForm(null)}>
              <StudentForm
                initial={form === 'edit' ? student : undefined}
                onSubmit={(v) => {
                  setStudents((list) => (form === 'edit' ? list.map((item) => (item.id === v.id ? v : item)) : [...list, v]));
                  setForm(null);
                }}
              />
              <button type="button" className={x.textBtn} onClick={() => setForm(null)}>
                إغلاق
              </button>
            </Dialog>
          )}
          {form === 'setup' && (
            <Dialog title="بياناتي" onClose={() => setForm(null)}>
              <SetupForm onSubmit={startOwn} />
              <button type="button" className={x.textBtn} onClick={() => setForm(null)}>
                إغلاق
              </button>
            </Dialog>
          )}
          {confirm && (
            <Dialog title={confirm.title} onClose={() => setConfirm(null)}>
              <p>{confirm.body}</p>
              <div className={x.actions}>
                <button
                  type="button"
                  className={confirm.danger ? x.danger : x.primary}
                  onClick={() => {
                    setConfirm(null);
                    confirm.run();
                  }}
                >
                  {confirm.ok}
                </button>
                <button type="button" className={x.btn} onClick={() => setConfirm(null)}>
                  إلغاء
                </button>
              </div>
            </Dialog>
          )}
      </div>
      <div className={x.toastHost}>
        <Toast toast={toast} />
      </div>
    </div>
  );
}
