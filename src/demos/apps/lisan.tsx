import '@fontsource/rubik/400.css';
import '@fontsource/rubik/500.css';
import '@fontsource/rubik/700.css';
import '@fontsource/lalezar/400.css';
import { useEffect, useState, type FormEvent } from 'react';
import x from './lisan.module.css';
import { Empty, PhoneStage, Sheet, TabBar, arCount, gDate, usePending } from '../gulf';
import { Icon } from '../icons';
import { addDays, fmt, todayIso, usePersisted, useRoute, useTitle, useToast } from '../kit';
import { Dialog, Link, Toast, s } from '../ui';

const PAGES = ['path', 'lesson', 'review', 'league', 'me'] as const;
type Page = (typeof PAGES)[number];

const MAX_HEARTS = 5;
const LESSON_XP = 10;
const PERFECT_BONUS = 5;
const REVIEW_ID = 'review';
const GOALS = [15, 30, 50];

/* ───────── exercises ───────── */
type Exercise =
  | { id: string; kind: 'choice'; ask: string; en?: string; options: string[]; answer: string; tip: string }
  | { id: string; kind: 'arrange'; ar: string; words: string[]; extra: string[]; tip: string }
  | { id: string; kind: 'match'; pairs: [string, string][] };

const EXERCISES: Exercise[] = [
  { id: 'g1', kind: 'choice', ask: 'ما معنى هذه الكلمة؟', en: 'Hello', options: ['مرحباً', 'وداعاً', 'شكراً'], answer: 'مرحباً', tip: 'Hello تحية تصلح في أي وقت من اليوم.' },
  { id: 'g2', kind: 'match', pairs: [['Morning', 'صباح'], ['Night', 'ليل'], ['Thank you', 'شكراً'], ['Please', 'من فضلك']] },
  { id: 'g3', kind: 'arrange', ar: 'صباح الخير يا نورة', words: ['Good', 'morning', 'Noura'], extra: ['night', 'bye'], tip: 'في الإنجليزية لا توجد أداة نداء قبل الاسم.' },
  { id: 'g4', kind: 'choice', ask: 'كيف تقول «تصبح على خير»؟', options: ['Good night', 'Good morning', 'Good luck'], answer: 'Good night', tip: 'Good night تقال عند الوداع ليلاً.' },
  { id: 'i1', kind: 'arrange', ar: 'اسمي فهد', words: ['My', 'name', 'is', 'Fahad'], extra: ['am', 'your'], tip: 'بعد name نستخدم is.' },
  { id: 'i2', kind: 'choice', ask: 'أكمل الجملة', en: 'I ___ from Jeddah.', options: ['am', 'is', 'are'], answer: 'am', tip: 'مع الضمير I نستخدم am دائماً.' },
  { id: 'i3', kind: 'match', pairs: [['I', 'أنا'], ['You', 'أنت'], ['She', 'هي'], ['We', 'نحن']] },
  { id: 'i4', kind: 'arrange', ar: 'أنا طالبة في الرياض', words: ['I', 'am', 'a', 'student', 'in', 'Riyadh'], extra: ['is', 'the'], tip: 'المهنة المفردة تسبقها a.' },
  { id: 'f1', kind: 'match', pairs: [['Mother', 'أم'], ['Father', 'أب'], ['Sister', 'أخت'], ['Brother', 'أخ']] },
  { id: 'f2', kind: 'choice', ask: 'أكمل الجملة', en: 'She ___ two brothers.', options: ['has', 'have', 'is'], answer: 'has', tip: 'مع he و she نقول has.' },
  { id: 'f3', kind: 'arrange', ar: 'هذا بيت جدي', words: ['This', 'is', 'my', 'grandfather’s', 'house'], extra: ['are', 'home’s'], tip: 'إضافة ’s تدل على الملكية.' },
  { id: 'f4', kind: 'choice', ask: 'ما معنى هذه الكلمة؟', en: 'Daughter', options: ['ابنة', 'خالة', 'حفيدة'], answer: 'ابنة', tip: 'Daughter ابنة و Son ابن.' },
  { id: 'c1', kind: 'arrange', ar: 'أريد قهوة من فضلك', words: ['I', 'want', 'coffee', 'please'], extra: ['wants', 'tea'], tip: 'تأتي please غالباً في آخر الطلب.' },
  { id: 'c2', kind: 'match', pairs: [['Water', 'ماء'], ['Bread', 'خبز'], ['Dates', 'تمر'], ['Milk', 'حليب']] },
  { id: 'c3', kind: 'choice', ask: 'كيف تسأل عن السعر؟', options: ['How much is it?', 'How old is it?', 'How are you?'], answer: 'How much is it?', tip: 'How much للسعر والكمية.' },
  { id: 'c4', kind: 'choice', ask: 'أكمل الجملة', en: 'Can I have ___ apple?', options: ['an', 'a', 'two'], answer: 'an', tip: 'قبل صوت العلة نستخدم an.' },
  { id: 't1', kind: 'arrange', ar: 'أين المطار؟', words: ['Where', 'is', 'the', 'airport'], extra: ['are', 'when'], tip: 'Where للسؤال عن المكان.' },
  { id: 't2', kind: 'match', pairs: [['Left', 'يسار'], ['Right', 'يمين'], ['Near', 'قريب'], ['Far', 'بعيد']] },
  { id: 't3', kind: 'choice', ask: 'ما معنى هذه الكلمة؟', en: 'Ticket', options: ['تذكرة', 'حقيبة', 'بوابة'], answer: 'تذكرة', tip: 'Ticket تذكرة و Gate بوابة.' },
  { id: 't4', kind: 'arrange', ar: 'رحلتي الساعة السابعة', words: ['My', 'flight', 'is', 'at', 'seven'], extra: ['in', 'on'], tip: 'مع الساعة نستخدم at.' },
];
const exById = new Map(EXERCISES.map((e) => [e.id, e]));

interface Lesson {
  id: string;
  title: string;
  icon: 'message' | 'user' | 'users' | 'cart' | 'plane' | 'star';
  ex: string[];
}
interface Unit {
  id: string;
  title: string;
  goal: string;
  lessons: Lesson[];
}

const UNITS: Unit[] = [
  {
    id: 'u1',
    title: 'أول لقاء',
    goal: 'تحيّي الناس وتعرّف بنفسك',
    lessons: [
      { id: 'greet-1', title: 'التحيات', icon: 'message', ex: ['g1', 'g2', 'g3'] },
      { id: 'greet-2', title: 'صباح ومساء', icon: 'message', ex: ['g4', 'g3', 'g2'] },
      { id: 'intro-1', title: 'عرّف بنفسك', icon: 'user', ex: ['i1', 'i2', 'i3', 'i4'] },
      { id: 'intro-2', title: 'اختبار الوحدة', icon: 'star', ex: ['g4', 'i2', 'i4', 'g2'] },
    ],
  },
  {
    id: 'u2',
    title: 'البيت والسوق',
    goal: 'تتحدث عن عائلتك وتطلب ما تريد',
    lessons: [
      { id: 'family-1', title: 'أفراد العائلة', icon: 'users', ex: ['f1', 'f4', 'f2'] },
      { id: 'family-2', title: 'بيت العائلة', icon: 'users', ex: ['f3', 'f2', 'f1', 'f4'] },
      { id: 'cafe-1', title: 'في المقهى', icon: 'cart', ex: ['c1', 'c2', 'c3', 'c4'] },
    ],
  },
  {
    id: 'u3',
    title: 'على الطريق',
    goal: 'تسأل عن الاتجاهات ومواعيد الرحلات',
    lessons: [
      { id: 'travel-1', title: 'الاتجاهات', icon: 'plane', ex: ['t1', 't2', 't3'] },
      { id: 'travel-2', title: 'في المطار', icon: 'plane', ex: ['t4', 't3', 't1', 't2'] },
    ],
  },
];
const LESSONS = UNITS.flatMap((u) => u.lessons);

const RIVALS = [
  { id: 'r1', name: 'ريم الدوسري', city: 'الدمام', xp: 168 },
  { id: 'r2', name: 'تركي العمري', city: 'أبها', xp: 142 },
  { id: 'r3', name: 'لمى الشهري', city: 'الرياض', xp: 131 },
  { id: 'r4', name: 'سلطان المالكي', city: 'الطائف', xp: 117 },
  { id: 'r5', name: 'دانة القحطاني', city: 'الخبر', xp: 103 },
  { id: 'r6', name: 'ماجد الحربي', city: 'المدينة', xp: 92 },
  { id: 'r7', name: 'هيفاء الزهراني', city: 'جدة', xp: 78 },
  { id: 'r8', name: 'نايف العنزي', city: 'تبوك', xp: 64 },
  { id: 'r9', name: 'العنود السبيعي', city: 'بريدة', xp: 41 },
  { id: 'r10', name: 'بدر الغامدي', city: 'الباحة', xp: 25 },
  { id: 'r11', name: 'جود اليامي', city: 'نجران', xp: 12 },
];

type XpLog = { date: string; amount: number }[];
const seedXp = (): XpLog => [
  { date: addDays(todayIso(), -6), amount: 15 },
  { date: addDays(todayIso(), -5), amount: 30 },
  { date: addDays(todayIso(), -4), amount: 10 },
  { date: addDays(todayIso(), -3), amount: 25 },
  { date: addDays(todayIso(), -2), amount: 15 },
  { date: addDays(todayIso(), -1), amount: 20 },
];

function streakOf(log: XpLog) {
  const days = new Set(log.map((l) => l.date));
  let cursor = days.has(todayIso()) ? todayIso() : addDays(todayIso(), -1);
  let n = 0;
  while (days.has(cursor)) {
    n++;
    cursor = addDays(cursor, -1);
  }
  return n;
}
const xpOn = (log: XpLog, date: string) => log.filter((l) => l.date === date).reduce((a, l) => a + l.amount, 0);
const weekXp = (log: XpLog) => log.filter((l) => l.date > addDays(todayIso(), -7)).reduce((a, l) => a + l.amount, 0);
const days = (n: number) => (n === 0 ? '0 يوم' : arCount(n, 'يوم واحد', 'يومان', 'أيام', 'يوماً'));

function answerOf(e: Exercise) {
  if (e.kind === 'choice') return e.answer;
  if (e.kind === 'arrange') return e.words.join(' ');
  return e.pairs.map(([en, ar]) => `${en} = ${ar}`).join('، ');
}
function promptOf(e: Exercise) {
  // isolate the English sentence so its punctuation keeps its side inside Arabic text
  if (e.kind === 'choice') return e.en ? `${e.ask} (\u2066${e.en}\u2069)` : e.ask;
  if (e.kind === 'arrange') return `رتّب: ${e.ar}`;
  return 'طابق الكلمات بمعانيها';
}
/** deterministic shuffle so tiles keep their place between renders */
function mix<T>(items: T[], seed: string): T[] {
  const hash = (i: number) => [...`${seed}-${i}`].reduce((a, c) => (a * 31 + c.charCodeAt(0)) % 9973, 7);
  return items.map((v, i) => [hash(i * 13), v] as const).sort((a, b) => a[0] - b[0]).map((p) => p[1]);
}

/* ───────── small art ───────── */
function Flame() {
  return (
    <svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true">
      <path d="M12 2c1 4-5 7-5 12a5.5 5.5 0 0 0 11 0c0-2-1-4-2-5 0 1.500-1 2.500-2 2.500C15 8 14 4 12 2z" fill="#f4791f" />
      <path d="M12 13c-1 1.500-2.500 2.500-2.500 4.500a2.500 2.500 0 0 0 5 0c0-1.500-1.500-3-2.500-4.500z" fill="#ffeb3b" />
    </svg>
  );
}

function Parrot({ mood }: { mood: 'happy' | 'sad' }) {
  return (
    <svg className={x.parrot} viewBox="0 0 96 96" aria-hidden="true">
      <ellipse cx="48" cy="56" rx="30" ry="34" fill="#43a047" />
      <ellipse cx="48" cy="66" rx="18" ry="21" fill="#ffeb3b" />
      <circle cx="37" cy="40" r="10" fill="#fff" />
      <circle cx="59" cy="40" r="10" fill="#fff" />
      <circle cx="38" cy={mood === 'happy' ? 40 : 43} r="4.500" fill="#16331a" />
      <circle cx="58" cy={mood === 'happy' ? 40 : 43} r="4.500" fill="#16331a" />
      <path d="M40 50h16l-8 13z" fill="#f4791f" />
      <path d="M42 24c-2-9 3-16 10-18-2 6 0 8 4 7-2 6-7 10-14 11z" fill="#2e7d32" />
    </svg>
  );
}

/* ───────── lesson path ───────── */
const SWAY = [50, 76, 62, 26, 38, 72];
const ROW = 108;

function UnitPath({ unit, done, current, onPick }: { unit: Unit; done: Record<string, number>; current: string; onPick: (l: Lesson) => void }) {
  const pts = unit.lessons.map((_, i) => ({ x: SWAY[i % SWAY.length], y: i * ROW + 54 }));
  const height = unit.lessons.length * ROW;
  const curve = (list: { x: number; y: number }[]) =>
    list.reduce((d, p, i) => {
      if (i === 0) return `M ${p.x} ${p.y}`;
      const q = list[i - 1];
      return `${d} C ${q.x} ${q.y + ROW / 2}, ${p.x} ${p.y - ROW / 2}, ${p.x} ${p.y}`;
    }, '');
  let walked = 0;
  unit.lessons.forEach((l, i) => {
    if (l.id in done || l.id === current) walked = i + 1;
  });
  return (
    <div className={x.trail} style={{ height }}>
      <svg className={x.road} viewBox={`0 0 100 ${height}`} preserveAspectRatio="none" aria-hidden="true">
        <path className={x.roadBase} d={curve(pts)} vectorEffect="non-scaling-stroke" />
        {walked > 1 && <path className={x.roadWalked} d={curve(pts.slice(0, walked))} vectorEffect="non-scaling-stroke" />}
        <path className={x.roadDash} d={curve(pts)} vectorEffect="non-scaling-stroke" />
      </svg>
      <ol>
        {unit.lessons.map((l, i) => {
          const isDone = l.id in done;
          const isNow = l.id === current;
          const state = isDone ? 'مكتمل' : isNow ? 'الدرس الحالي' : 'مقفل';
          const labelSide = pts[i].x > 50 ? x.labelAfter : x.labelBefore;
          return (
            <li key={l.id} className={x.stop} style={{ insetInlineStart: `${pts[i].x}%`, insetBlockStart: pts[i].y }}>
              <button type="button" className={`${x.stone} ${isDone ? x.stoneDone : isNow ? x.stoneNow : x.stoneLocked}`} onClick={() => onPick(l)} aria-label={`${l.title}، ${state}`}>
                <Icon name={isDone ? 'check' : isNow ? l.icon : 'lock'} size={28} />
              </button>
              <span className={`${x.stopLabel} ${labelSide}`} dir="rtl" aria-hidden="true">
                {isNow && <b>ابدأ هنا</b>}
                {l.title}
              </span>
            </li>
          );
        })}
      </ol>
    </div>
  );
}

/* ───────── exercises UI ───────── */
function MatchBoard({ ex, onWrong, onSolved }: { ex: Extract<Exercise, { kind: 'match' }>; onWrong: () => void; onSolved: () => void }) {
  const [pick, setPick] = useState<{ side: 'en' | 'ar'; key: string } | null>(null);
  const [matched, setMatched] = useState<string[]>([]);
  const [miss, setMiss] = useState('');
  const ens = mix(ex.pairs, `${ex.id}en`);
  const ars = mix(ex.pairs, `${ex.id}arabic`);

  const tap = (side: 'en' | 'ar', key: string) => {
    if (!pick || pick.side === side) {
      setPick({ side, key });
      setMiss('');
      return;
    }
    setPick(null);
    if (pick.key === key) {
      const next = [...matched, key];
      setMatched(next);
      setMiss('');
      if (next.length === ex.pairs.length) onSolved();
    } else {
      setMiss('هذان لا يتطابقان، جرّب مرة أخرى.');
      onWrong();
    }
  };
  const tile = (side: 'en' | 'ar', key: string, text: string) => {
    const solved = matched.includes(key);
    const on = pick?.side === side && pick.key === key;
    return (
      <button key={key} type="button" className={`${x.tile} ${on ? x.tileOn : ''} ${solved ? x.tileSolved : ''}`} aria-pressed={on} disabled={solved} onClick={() => tap(side, key)} lang={side === 'en' ? 'en' : 'ar'} dir="auto">
        {solved && <Icon name="check" size={16} />}
        {text}
      </button>
    );
  };
  return (
    <div>
      <div className={x.matchGrid}>
        <div className={x.matchCol}>{ars.map(([en, ar]) => tile('ar', en, ar))}</div>
        <div className={x.matchCol}>{ens.map(([en]) => tile('en', en, en))}</div>
      </div>
      <p className={x.miss} role="status">{miss}</p>
    </div>
  );
}

interface RunProps {
  lesson: string;
  title: string;
  queue: string[];
  hearts: number;
  practice: boolean;
  onWrong: (exId: string) => void;
  onRight: (exId: string) => void;
  onFinish: (lesson: string, accuracy: number) => number;
  onQuit: () => void;
  href: (p: Page, param?: string) => string;
  go: (p: Page, param?: string) => void;
}

function LessonRun({ lesson, title, queue: initial, hearts, practice, onWrong, onRight, onFinish, onQuit, href, go }: RunProps) {
  const [queue, setQueue] = useState(initial);
  const [at, setAt] = useState(0);
  const [choice, setChoice] = useState('');
  const [placed, setPlaced] = useState<number[]>([]);
  const [verdict, setVerdict] = useState<'right' | 'wrong' | null>(null);
  const [wrongs, setWrongs] = useState<string[]>([]);
  const [result, setResult] = useState<{ xp: number; accuracy: number } | null>(null);

  const ex = exById.get(queue[at]);

  if (result) {
    return (
      <div className={`${x.finish} ${s.enter}`}>
        <Parrot mood="happy" />
        <h1>{practice ? 'راجعت أخطاءك' : 'أنهيت الدرس'}</h1>
        <p>{title}</p>
        <dl className={x.score}>
          <div><dt>نقاط الخبرة</dt><dd className={s.num}>+{result.xp}</dd></div>
          <div><dt>الدقة</dt><dd className={s.num}>{result.accuracy}%</dd></div>
          <div><dt>القلوب</dt><dd className={s.num}>{hearts}</dd></div>
        </dl>
        <Link className={x.bigBtn} to={href('path')} go={() => go('path')}>تابع على المسار</Link>
        <Link className={x.textLink} to={href('league')} go={() => go('league')}>شاهد ترتيبك في الدوري</Link>
      </div>
    );
  }

  if (!practice && hearts === 0 && !verdict) {
    return (
      <div className={x.finish}>
        <Parrot mood="sad" />
        <h1>انتهت قلوبك</h1>
        <p>راجع أخطاءك لتستعيد قلباً، أو عد غداً بقلوب كاملة.</p>
        <Link className={x.bigBtn} to={href('lesson', REVIEW_ID)} go={() => go('lesson', REVIEW_ID)}>ابدأ المراجعة</Link>
        <Link className={x.textLink} to={href('path')} go={() => go('path')}>العودة إلى المسار</Link>
      </div>
    );
  }

  if (!ex) return null;

  const words = ex.kind === 'arrange' ? mix([...ex.words, ...ex.extra], ex.id) : [];
  const ready = ex.kind === 'choice' ? choice !== '' : placed.length > 0;

  const fail = () => {
    setWrongs((w) => (w.includes(ex.id) ? w : [...w, ex.id]));
    onWrong(ex.id);
  };
  const check = () => {
    const ok = ex.kind === 'choice' ? choice === ex.answer : ex.kind === 'arrange' && placed.map((i) => words[i]).join(' ') === answerOf(ex);
    if (ok) {
      onRight(ex.id);
      setVerdict('right');
    } else {
      fail();
      /* a missed exercise comes back once at the end */
      if (queue.indexOf(ex.id) === at) setQueue((q) => [...q, ex.id]);
      setVerdict('wrong');
    }
  };
  const solvedMatch = () => {
    if (!wrongs.includes(ex.id)) onRight(ex.id);
    setVerdict('right');
  };
  const next = () => {
    if (at + 1 >= queue.length) {
      const total = new Set(initial).size;
      const accuracy = Math.round(((total - wrongs.length) / total) * 100);
      setResult({ xp: onFinish(lesson, accuracy), accuracy });
      return;
    }
    setAt(at + 1);
    setChoice('');
    setPlaced([]);
    setVerdict(null);
  };

  const progress = Math.round(((at + (verdict ? 1 : 0)) / queue.length) * 100);

  return (
    <div className={x.run}>
      <header className={x.runHead}>
        <button type="button" className={x.iconBtn} onClick={onQuit} aria-label="الخروج من الدرس">
          <Icon name="x" />
        </button>
        <div className={x.meter} role="progressbar" aria-label="تقدم الدرس" aria-valuenow={progress} aria-valuemin={0} aria-valuemax={100}>
          <i style={{ transform: `scaleX(${progress / 100})` }} />
        </div>
        <span className={x.hearts}>
          <Icon name="heart" size={20} />
          {practice ? <span>تدريب</span> : <span className={s.num}>{hearts}</span>}
        </span>
      </header>

      <div key={`${ex.id}-${at}`} className={`${x.question} ${s.enter}`}>
        <h1>{ex.kind === 'choice' ? ex.ask : ex.kind === 'arrange' ? 'رتّب الكلمات لتكوّن الجملة' : 'طابق الكلمات بمعانيها'}</h1>

        {ex.kind === 'choice' && (
          <>
            {ex.en && <p className={x.bubble} lang="en" dir="ltr">{ex.en}</p>}
            <div className={x.options}>
              {ex.options.map((o) => (
                <button key={o} type="button" className={`${x.option} ${choice === o ? x.tileOn : ''}`} aria-pressed={choice === o} disabled={!!verdict} onClick={() => setChoice(o)} dir="auto">
                  <span>{o}</span>
                  {choice === o && <Icon name="check" size={18} />}
                </button>
              ))}
            </div>
          </>
        )}

        {ex.kind === 'arrange' && (
          <>
            <p className={x.bubble}>{ex.ar}</p>
            <div className={x.answerLine} dir="ltr" lang="en">
              {placed.length === 0 && <span className={x.hint} dir="rtl">المس الكلمات بالترتيب</span>}
              {placed.map((i) => (
                <button key={i} type="button" className={x.word} disabled={!!verdict} onClick={() => setPlaced((p) => p.filter((n) => n !== i))} aria-label={`إزالة ${words[i]}`}>
                  {words[i]}
                </button>
              ))}
            </div>
            <div className={x.bank} dir="ltr" lang="en">
              {words.map((w, i) => (
                <button key={i} type="button" className={`${x.word} ${placed.includes(i) ? x.wordUsed : ''}`} disabled={!!verdict || placed.includes(i)} onClick={() => setPlaced((p) => [...p, i])}>
                  {w}
                </button>
              ))}
            </div>
          </>
        )}

        {ex.kind === 'match' && <MatchBoard ex={ex} onWrong={fail} onSolved={solvedMatch} />}
      </div>

      <footer className={`${x.dock} ${verdict === 'right' ? x.dockRight : verdict === 'wrong' ? x.dockWrong : ''}`}>
        {verdict && (
          <div className={x.feedback} role="status">
            <strong>
              <Icon name={verdict === 'right' ? 'check' : 'alert'} size={20} />
              {verdict === 'right' ? 'إجابة صحيحة' : 'ليست هذه'}
            </strong>
            {verdict === 'wrong' && <p>الصواب: <bdi>{answerOf(ex)}</bdi></p>}
            {ex.kind !== 'match' && <p>{ex.tip}</p>}
          </div>
        )}
        {verdict ? (
          <button type="button" className={x.bigBtn} onClick={next}>متابعة</button>
        ) : ex.kind === 'match' ? (
          <p className={x.dockNote}>اختر كلمة ثم ما يقابلها</p>
        ) : (
          <button type="button" className={x.bigBtn} disabled={!ready} onClick={check}>تحقق</button>
        )}
      </footer>
    </div>
  );
}

/* ───────── app ───────── */
export default function Lisan() {
  const { page, param, go, href } = useRoute<Page>('lisan', PAGES, 'path');
  const [done, setDone] = usePersisted<Record<string, number>>('lisan:done', { 'greet-1': 100, 'greet-2': 67 });
  const [life, setLife] = usePersisted('lisan:hearts', () => ({ n: 4, day: todayIso() }));
  const [log, setLog] = usePersisted<XpLog>('lisan:xp', seedXp);
  const [mistakes, setMistakes] = usePersisted<Record<string, number>>('lisan:mistakes', { g4: 2, i2: 1 });
  const [goal, setGoal] = usePersisted('lisan:goal', 30);
  const [name, setName] = usePersisted('lisan:name', 'سارة العتيبي');
  const [cheers, setCheers] = usePersisted<string[]>('lisan:cheers', []);
  const [picked, setPicked] = useState<Lesson | null>(null);
  const [quitting, setQuitting] = useState(false);
  const [query, setQuery] = useState('');
  const [undo, setUndo] = useState<{ id: string; n: number } | null>(null);
  const [draft, setDraft] = useState<string | null>(null);
  const [nameError, setNameError] = useState('');
  const [saving, runSave] = usePending();
  const [toast, showToast] = useToast();
  /* a new session key per visit to the lesson page */
  const [session, setSession] = useState(0);

  const titles: Record<Page, string> = { path: 'المسار', lesson: 'الدرس', review: 'المراجعة', league: 'الدوري', me: 'حسابي' };
  useTitle(`${titles[page]} — لسان`);

  useEffect(() => {
    setPicked(null);
    setQuitting(false);
    setSession((n) => n + 1);
  }, [page, param]);

  const hearts = life.day === todayIso() ? life.n : MAX_HEARTS;
  const current = LESSONS.find((l) => !(l.id in done))?.id ?? '';
  const streak = streakOf(log);
  const today = xpOn(log, todayIso());
  const mistakeIds = Object.keys(mistakes).filter((id) => exById.has(id));
  const practiceQueue = mistakeIds.length
    ? mistakeIds.slice(0, 5)
    : hearts < MAX_HEARTS
      ? mix(LESSONS.filter((l) => l.id in done).flatMap((l) => l.ex), todayIso()).filter((v, i, a) => a.indexOf(v) === i).slice(0, 3)
      : [];

  const onWrong = (exId: string) => {
    setMistakes((m) => ({ ...m, [exId]: (m[exId] ?? 0) + 1 }));
    if (param !== REVIEW_ID) setLife({ n: Math.max(0, hearts - 1), day: todayIso() });
  };
  const onRight = (exId: string) => {
    if (param !== REVIEW_ID) return;
    setMistakes((m) => {
      const next = { ...m };
      delete next[exId];
      return next;
    });
  };
  const onFinish = (lesson: string, accuracy: number) => {
    const practice = lesson === REVIEW_ID;
    const xp = practice ? LESSON_XP : LESSON_XP + (accuracy === 100 ? PERFECT_BONUS : 0);
    setLog((l) => [...l, { date: todayIso(), amount: xp }]);
    if (practice) setLife({ n: Math.min(MAX_HEARTS, hearts + 1), day: todayIso() });
    else setDone((d) => ({ ...d, [lesson]: Math.max(accuracy, d[lesson] ?? 0) }));
    return xp;
  };

  const tab: Page = page === 'lesson' ? 'path' : page;

  const stats = (
    <div className={x.stats}>
      <span aria-label={`سلسلة ${days(streak)}`}><Flame /><b className={s.num}>{streak}</b></span>
      <span aria-label={`القلوب ${hearts} من ${MAX_HEARTS}`} className={x.hearts}><Icon name="heart" size={20} /><b className={s.num}>{hearts}</b></span>
      <span aria-label={`نقاط اليوم ${today} من ${goal}`}><Icon name="zap" size={20} /><b className={s.num}>{today}/{goal}</b></span>
    </div>
  );

  let body;
  if (page === 'path') {
    body = (
      <>
        <header className={x.top}>
          <h1 className={x.brand}>لسان</h1>
          {stats}
        </header>
        {UNITS.map((u, i) => {
          const finished = u.lessons.filter((l) => l.id in done).length;
          return (
            <section key={u.id} className={x.unit} aria-labelledby={`unit-${u.id}`}>
              <div className={`${x.sign} ${i === 1 ? x.signSun : i === 2 ? x.signDeep : ''}`}>
                <h2 id={`unit-${u.id}`}>{u.title}</h2>
                <p>{u.goal}</p>
                <span className={s.num}>{finished}/{u.lessons.length}</span>
              </div>
              <UnitPath unit={u} done={done} current={current} onPick={setPicked} />
            </section>
          );
        })}
        {!current && <p className={x.allDone}>أنهيت كل الدروس. حافظ على سلسلتك بمراجعة الأخطاء.</p>}
      </>
    );
  } else if (page === 'lesson') {
    const isReview = param === REVIEW_ID;
    const lesson = LESSONS.find((l) => l.id === param);
    const locked = lesson && !(lesson.id in done) && lesson.id !== current;
    if (!isReview && (!lesson || locked)) {
      body = (
        <div className={x.pad}>
          <h1 className={x.title}>{locked ? 'هذا الدرس مقفل' : 'الدرس غير موجود'}</h1>
          <Empty
            icon={locked ? 'lock' : 'search'}
            title={locked ? 'أكمل الدروس التي قبله أولاً' : 'لم نجد درساً بهذا العنوان'}
            action={<Link className={`${s.btn} ${s.btnPrimary}`} to={href('path')} go={() => go('path')}>العودة إلى المسار</Link>}
          />
        </div>
      );
    } else {
      body = (
        <RunSession
          key={`${param}-${session}`}
          lesson={param}
          title={lesson?.title ?? 'مراجعة الأخطاء'}
          queue={lesson?.ex ?? practiceQueue}
          hearts={hearts}
          practice={isReview}
          onWrong={onWrong}
          onRight={onRight}
          onFinish={onFinish}
          onQuit={() => setQuitting(true)}
          href={href}
          go={go}
        />
      );
    }
  } else if (page === 'review') {
    body = (
      <div className={x.pad}>
        <h1 className={x.title}>مراجعة الأخطاء</h1>
        <p className={x.lead}>كل إجابة صحيحة هنا تخرج من القائمة، وإنهاء الجلسة يعيد لك قلباً.</p>
        {practiceQueue.length > 0 && (
          <Link className={x.bigBtn} to={href('lesson', REVIEW_ID)} go={() => go('lesson', REVIEW_ID)}>
            {mistakeIds.length ? 'ابدأ المراجعة' : 'تدرّب لاستعادة قلب'}
          </Link>
        )}
        {undo && (
          <div className={x.undo} role="status">
            <span>حُذف من القائمة.</span>
            <button type="button" className={`${s.btn} ${s.sm}`} onClick={() => { setMistakes((m) => ({ ...m, [undo.id]: undo.n })); setUndo(null); }}>تراجع</button>
          </div>
        )}
        {mistakeIds.length === 0 ? (
          <Empty icon="check" title="لا أخطاء تنتظرك" hint="ما تخطئ فيه أثناء الدروس يظهر هنا." action={<Link className={s.btn} to={href('path')} go={() => go('path')}>إلى المسار</Link>} />
        ) : (
          <ul className={x.mistakes}>
            {mistakeIds.map((id) => {
              const e = exById.get(id)!;
              return (
                <li key={id}>
                  <div>
                    <h2>{promptOf(e)}</h2>
                    <p><bdi>{answerOf(e)}</bdi></p>
                    <small>أخطأت فيه {arCount(mistakes[id], 'مرة واحدة', 'مرتين', 'مرات', 'مرة')}</small>
                  </div>
                  <button
                    type="button"
                    className={x.iconBtn}
                    aria-label={`حذف من المراجعة: ${promptOf(e)}`}
                    onClick={() => {
                      setUndo({ id, n: mistakes[id] });
                      setMistakes((m) => {
                        const next = { ...m };
                        delete next[id];
                        return next;
                      });
                    }}
                  >
                    <Icon name="trash" size={20} />
                  </button>
                </li>
              );
            })}
          </ul>
        )}
      </div>
    );
  } else if (page === 'league') {
    const table = [...RIVALS, { id: 'me', name, city: 'أنت', xp: weekXp(log) }].sort((a, b) => b.xp - a.xp);
    const myRank = table.findIndex((r) => r.id === 'me') + 1;
    const shown = table.map((r, i) => ({ ...r, rank: i + 1 })).filter((r) => r.name.includes(query.trim()));
    body = (
      <div className={x.pad}>
        <h1 className={x.title}>دوري الزمرد</h1>
        <p className={x.lead}>
          ترتيبك <b className={s.num}>{myRank}</b> من <span className={s.num}>{table.length}</span> بنقاط آخر 7 أيام.
          {myRank > 3 ? <> ينقصك <b className={s.num}>{table[2].xp - weekXp(log) + 1}</b> نقطة لمنطقة الصعود.</> : ' أنت في منطقة الصعود.'}
        </p>
        <label className={s.field}>
          ابحث عن متعلم
          <input className={s.input} value={query} onChange={(e) => setQuery(e.target.value)} />
        </label>
        {shown.length === 0 ? (
          <Empty icon="search" title="لا يوجد متعلم بهذا الاسم" action={<button type="button" className={s.btn} onClick={() => setQuery('')}>مسح البحث</button>} />
        ) : (
          <ol className={x.board}>
            {shown.map((r) => {
              const zone = r.rank <= 3 ? 'صعود' : r.rank > table.length - 3 ? 'هبوط' : '';
              const cheered = cheers.includes(r.id);
              return (
                <li key={r.id} className={`${r.id === 'me' ? x.mine : ''} ${r.rank <= 3 ? x.up : r.rank > table.length - 3 ? x.downZone : ''}`}>
                  <span className={`${x.rank} ${s.num}`}>{r.rank}</span>
                  <div className={x.who}>
                    <strong>{r.name}</strong>
                    <small>{r.city}{zone && `، منطقة ال${zone}`}</small>
                  </div>
                  <span className={x.points}><b className={s.num}>{r.xp}</b> نقطة</span>
                  {r.id !== 'me' ? (
                    <button
                      type="button"
                      className={`${x.iconBtn} ${cheered ? x.cheered : ''}`}
                      aria-pressed={cheered}
                      aria-label={`تشجيع ${r.name}`}
                      onClick={() => {
                        setCheers((c) => (cheered ? c.filter((v) => v !== r.id) : [...c, r.id]));
                        showToast(cheered ? 'ألغيت التشجيع' : `شجّعت ${r.name}`);
                      }}
                    >
                      <Icon name="thumb" size={18} />
                    </button>
                  ) : <span className={x.iconGap} />}
                </li>
              );
            })}
          </ol>
        )}
      </div>
    );
  } else {
    const week = Array.from({ length: 7 }, (_, i) => addDays(todayIso(), i - 6));
    const peak = Math.max(goal, ...week.map((d) => xpOn(log, d)));
    const save = (e: FormEvent) => {
      e.preventDefault();
      const value = (draft ?? name).trim();
      if (value.length < 3) {
        setNameError('اكتب اسماً من 3 أحرف على الأقل.');
        return;
      }
      setNameError('');
      runSave(() => {
        setName(value);
        setDraft(null);
        showToast('حُفظ الاسم');
      });
    };
    body = (
      <div className={x.pad}>
        <h1 className={x.title}>{name}</h1>
        <p className={x.lead}>
          سلسلتك {days(streak)}، وأتممت <span className={s.num}>{Object.keys(done).length}</span> من <span className={s.num}>{LESSONS.length}</span> دروس، ومجموع نقاطك <span className={s.num}>{fmt(log.reduce((a, l) => a + l.amount, 0))}</span>.
        </p>

        <section className={x.panel}>
          <h2>نقاط آخر 7 أيام</h2>
          <svg className={x.chart} viewBox="0 0 280 130" role="img" aria-label={`نقاط آخر 7 أيام: ${week.map((d) => xpOn(log, d)).join('، ')}. هدفك اليومي ${goal}`}>
            <line x1="0" x2="280" y1={110 - (goal / peak) * 90} y2={110 - (goal / peak) * 90} className={x.goalLine} />
            {week.map((d, i) => {
              const v = xpOn(log, d);
              const h = (v / peak) * 90;
              // Arabic reading order: the oldest day sits on the right
              const left = (6 - i) * 40;
              return (
                <g key={d}>
                  <rect x={left + 8} y={110 - h} width="24" height={h} rx="6" className={v >= goal ? x.barMet : x.barPart} />
                  <text x={left + 20} y={104 - h} className={x.chartNum}>{v}</text>
                  <text x={left + 20} y="126" className={x.chartDay}>{gDate(d, { weekday: 'narrow' })}</text>
                </g>
              );
            })}
          </svg>
          <p className={x.legend}>الخط المتقطع هو هدفك اليومي. العمود الأخضر بلغ الهدف.</p>
        </section>

        <section className={x.panel}>
          <h2>الهدف اليومي</h2>
          <div className={x.goals}>
            {GOALS.map((g) => (
              <button key={g} type="button" className={`${x.option} ${goal === g ? x.tileOn : ''}`} aria-pressed={goal === g} onClick={() => setGoal(g)}>
                <span><b className={s.num}>{g}</b> نقطة</span>
                {goal === g && <Icon name="check" size={16} />}
              </button>
            ))}
          </div>
        </section>

        <form className={x.panel} onSubmit={save} noValidate>
          <label className={s.field}>
            اسمك في الدوري
            <input className={s.input} value={draft ?? name} maxLength={30} aria-invalid={!!nameError} onChange={(e) => { setDraft(e.target.value); setNameError(''); }} />
          </label>
          {nameError && <p className={x.error} role="alert">{nameError}</p>}
          <button type="submit" className={`${s.btn} ${s.btnPrimary}`} disabled={saving || draft === null || draft === name}>{saving ? 'جارٍ الحفظ' : 'حفظ الاسم'}</button>
        </form>
      </div>
    );
  }

  const pickedDone = picked ? picked.id in done : false;
  const pickedOpen = picked ? pickedDone || picked.id === current : false;

  return (
    <PhoneStage
      className={x.theme}
      scrollKey={`${page}/${param}`}
      aside={
        <div className={x.aside}>
          <Parrot mood="happy" />
          <h2>لسان</h2>
          <p>الإنجليزية على طريق واحد: درس قصير كل يوم، وأخطاؤك تعود إليك حتى تتقنها.</p>
        </div>
      }
      tabs={
        page === 'lesson' ? null : (
          <TabBar<Page>
            current={tab}
            href={(p) => href(p)}
            go={(p) => go(p)}
            items={[
              { id: 'path', label: 'المسار', icon: 'map' },
              { id: 'review', label: 'المراجعة', icon: 'refresh', count: mistakeIds.length },
              { id: 'league', label: 'الدوري', icon: 'award' },
              { id: 'me', label: 'حسابي', icon: 'user' },
            ]}
          />
        )
      }
      overlay={
        <>
          {picked && (
            <Sheet title={picked.title} onClose={() => setPicked(null)}>
              <div className={x.sheet}>
                {pickedOpen ? (
                  <>
                    <p>
                      {arCount(picked.ex.length, 'تمرين واحد', 'تمرينان', 'تمارين', 'تمريناً')}، و<span className={s.num}>{LESSON_XP}</span> نقاط على الأقل.
                      {pickedDone && <> أفضل دقة لك <span className={s.num}>{done[picked.id]}%</span>.</>}
                    </p>
                    <Link className={x.bigBtn} to={href('lesson', picked.id)} go={() => go('lesson', picked.id)}>
                      {pickedDone ? 'أعد الدرس' : 'ابدأ الدرس'}
                    </Link>
                  </>
                ) : (
                  <p>هذا الدرس يفتح بعد أن تكمل الدروس التي قبله على المسار.</p>
                )}
              </div>
            </Sheet>
          )}
          {quitting && (
            <Dialog title="تخرج من الدرس؟" onClose={() => setQuitting(false)}>
              <p>لن يُحسب تقدمك في هذا الدرس.</p>
              <div className={s.row}>
                <button type="button" className={`${s.btn} ${s.btnPrimary}`} onClick={() => setQuitting(false)}>أكمل الدرس</button>
                <button type="button" className={`${s.btn} ${s.btnDanger}`} onClick={() => go('path')}>اخرج</button>
              </div>
            </Dialog>
          )}
          <Toast toast={toast} />
        </>
      }
    >
      {body}
    </PhoneStage>
  );
}

/** freezes the queue for the session: review removes mistakes while it runs */
function RunSession({ queue, ...rest }: RunProps) {
  const [frozen] = useState(queue);
  if (frozen.length === 0) {
    return (
      <div className={x.pad}>
        <h1 className={x.title}>لا شيء للمراجعة</h1>
        <Empty
          icon="check"
          title="قلوبك كاملة ولا أخطاء لديك"
          action={<Link className={`${s.btn} ${s.btnPrimary}`} to={rest.href('path')} go={() => rest.go('path')}>العودة إلى المسار</Link>}
        />
      </div>
    );
  }
  return <LessonRun {...rest} queue={frozen} />;
}
