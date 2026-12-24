import '@fontsource/tajawal/400.css';
import '@fontsource/tajawal/500.css';
import '@fontsource/tajawal/700.css';
import '@fontsource/tajawal/800.css';
import '@fontsource/noto-naskh-arabic/600.css';
import { Fragment, useEffect, useRef, useState, type FormEvent } from 'react';
import x from './lisan.module.css';
import { PhoneStage, Sheet, arCount, gDate, usePending } from '../gulf';
import { Icon, type IconName } from '../icons';
import { addDays, fmt, usePersisted, useRoute, useStartBlank, useTitle, useToast } from '../kit';
import { Link, Toast } from '../ui';

const PAGES = ['path', 'lesson', 'review', 'league', 'me'] as const;
type Page = (typeof PAGES)[number];

const MAX_HEARTS = 5;
const XP_PER_EXERCISE = 3;
const REVIEW_ID = 'review';
const GOALS = [15, 30, 50];

/** calendar date in the visitor's time zone, so the day does not roll at 03:00 in Riyadh */
function todayIso() {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}
const points = (n: number) => (n === 0 ? '0 نقطة' : arCount(n, 'نقطة واحدة', 'نقطتان', 'نقاط', 'نقطة'));
const heartsText = (n: number) => (n === 0 ? 'لا قلوب' : arCount(n, 'قلب واحد', 'قلبان', 'قلوب', 'قلباً'));
const streakText = (n: number) => (n === 0 ? '0 يوم متتالي' : arCount(n, 'يوم واحد', 'يومان متتاليان', 'أيام متتالية', 'يوماً متتالياً'));

/* ───────── pronunciation ───────── */
const canSpeak = typeof window !== 'undefined' && 'speechSynthesis' in window && 'SpeechSynthesisUtterance' in window;
function say(text: string, rate: number) {
  window.speechSynthesis.cancel();
  const u = new SpeechSynthesisUtterance(text);
  u.lang = 'en-US';
  u.rate = rate;
  window.speechSynthesis.speak(u);
}
function Speak({ text, slow }: { text: string; slow?: boolean }) {
  if (!canSpeak) return null;
  return (
    <span className={x.sound} dir="rtl">
      <button type="button" className={x.speak} aria-label={`استمع: ${text}`} onClick={() => say(text, 0.9)}>
        <svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
          <path d="M4 9v6h4l5 4V5L8 9zM16 9a4 4 0 0 1 0 6M19 6a8 8 0 0 1 0 12" />
        </svg>
      </button>
      {slow && (
        <button type="button" className={x.slow} aria-label={`استمع ببطء: ${text}`} onClick={() => say(text, 0.6)}>أبطأ</button>
      )}
    </span>
  );
}

/* ───────── exercises ───────── */
type Exercise =
  | { id: string; kind: 'choice'; ask: string; ar: string; en?: string; options: string[]; answer: string; tip: string }
  | { id: string; kind: 'arrange'; ar: string; words: string[]; extra: string[]; tip: string }
  | { id: string; kind: 'match'; pairs: [string, string][] };

const EXERCISES: Exercise[] = [
  { id: 'g1', kind: 'choice', ar: 'مرحباً', ask: 'ما معنى هذه الكلمة؟', en: 'Hello', options: ['مرحباً', 'وداعاً', 'شكراً'], answer: 'مرحباً', tip: 'Hello تصلح لأي وقت: Hello, Sara.' },
  { id: 'g2', kind: 'match', pairs: [['Morning', 'صباح'], ['Night', 'ليل'], ['Thank you', 'شكراً'], ['Please', 'من فضلك']] },
  { id: 'g3', kind: 'arrange', ar: 'صباح الخير يا نورة', words: ['Good', 'morning', 'Noura'], extra: ['night', 'bye'], tip: 'لا أداة نداء: Good morning, Noura.' },
  { id: 'g4', kind: 'choice', ar: 'تصبح على خير', ask: 'كيف تقول «تصبح على خير»؟', options: ['Good night', 'Good morning', 'Good luck'], answer: 'Good night', tip: 'للوداع ليلاً: Good night, Dad.' },
  { id: 'g5', kind: 'choice', ar: 'مساء الخير', ask: 'ما معنى هذه العبارة؟', en: 'Good evening', options: ['مساء الخير', 'صباح الخير', 'تصبح على خير'], answer: 'مساء الخير', tip: 'بعد الغروب: Good evening, Ali.' },
  { id: 'g6', kind: 'choice', ar: 'أراك غداً', ask: 'كيف تقول «أراك غداً»؟', options: ['See you tomorrow', 'See you tonight', 'See you Sunday'], answer: 'See you tomorrow', tip: 'للوداع See you: See you soon.' },
  { id: 'g7', kind: 'arrange', ar: 'كيف حالك اليوم؟', words: ['How', 'are', 'you', 'today'], extra: ['is', 'am'], tip: 'مع you نستخدم are: You are kind.' },
  { id: 'i1', kind: 'arrange', ar: 'اسمي فهد', words: ['My', 'name', 'is', 'Fahad'], extra: ['am', 'your'], tip: 'بعد name نضع is: name is Fahad.' },
  { id: 'i2', kind: 'choice', ar: 'أنا من جدة', ask: 'أكمل الجملة', en: 'I ___ from Jeddah.', options: ['am', 'is', 'are'], answer: 'am', tip: 'مع I نستخدم am: I am here.' },
  { id: 'i3', kind: 'match', pairs: [['I', 'أنا'], ['You', 'أنت'], ['She', 'هي'], ['We', 'نحن']] },
  { id: 'i4', kind: 'arrange', ar: 'أنا طالبة في الرياض', words: ['I', 'am', 'a', 'student', 'in', 'Riyadh'], extra: ['is', 'the'], tip: 'قبل المهنة a: a student.' },
  { id: 'f1', kind: 'match', pairs: [['Mother', 'أم'], ['Father', 'أب'], ['Sister', 'أخت'], ['Brother', 'أخ']] },
  { id: 'f2', kind: 'choice', ar: 'عندها أخوان', ask: 'أكمل الجملة', en: 'She ___ two brothers.', options: ['has', 'have', 'is'], answer: 'has', tip: 'مع she و he نقول has.' },
  { id: 'f3', kind: 'arrange', ar: 'هذا بيت جدي', words: ['This', 'is', 'my', 'grandfather’s', 'house'], extra: ['are', 'houses'], tip: '’s للملكية: Ali’s car.' },
  { id: 'f4', kind: 'choice', ar: 'ابنة', ask: 'ما معنى هذه الكلمة؟', en: 'Daughter', options: ['ابنة', 'خالة', 'حفيدة'], answer: 'ابنة', tip: 'الابنة daughter والابن son.' },
  { id: 'c1', kind: 'arrange', ar: 'أريد قهوة من فضلك', words: ['I', 'want', 'coffee', 'please'], extra: ['wants', 'tea'], tip: 'ضع please آخر الطلب: Tea, please.' },
  { id: 'c2', kind: 'match', pairs: [['Water', 'ماء'], ['Bread', 'خبز'], ['Dates', 'تمر'], ['Milk', 'حليب']] },
  { id: 'c3', kind: 'choice', ar: 'بكم هذا؟', ask: 'كيف تسأل عن السعر؟', options: ['How much is it?', 'How old is it?', 'How are you?'], answer: 'How much is it?', tip: 'للسعر How much: How much is it?' },
  { id: 'c4', kind: 'choice', ar: 'هل أحصل على تفاحة؟', ask: 'أكمل الجملة', en: 'Can I have ___ apple?', options: ['an', 'a', 'two'], answer: 'an', tip: 'قبل صوت العلة an: an egg.' },
  { id: 't1', kind: 'arrange', ar: 'أين المطار؟', words: ['Where', 'is', 'the', 'airport'], extra: ['are', 'when'], tip: 'Where للمكان: Where is Gate 4?' },
  { id: 't2', kind: 'match', pairs: [['Left', 'يسار'], ['Right', 'يمين'], ['Near', 'قريب'], ['Far', 'بعيد']] },
  { id: 't3', kind: 'choice', ar: 'تذكرة', ask: 'ما معنى هذه الكلمة؟', en: 'Ticket', options: ['تذكرة', 'حقيبة', 'بوابة'], answer: 'تذكرة', tip: 'التذكرة ticket والبوابة gate.' },
  { id: 't4', kind: 'arrange', ar: 'رحلتي الساعة السابعة', words: ['My', 'flight', 'is', 'at', 'seven'], extra: ['in', 'on'], tip: 'مع الساعة at: at seven.' },
];
const exById = new Map(EXERCISES.map((e) => [e.id, e]));

interface Lesson {
  id: string;
  title: string;
  ex: string[];
}
interface Unit {
  id: string;
  title: string;
  lessons: Lesson[];
}

const UNITS: Unit[] = [
  {
    id: 'u1',
    title: 'أول لقاء',
    lessons: [
      { id: 'greet-1', title: 'التحيات', ex: ['g1', 'g2', 'g3'] },
      { id: 'greet-2', title: 'صباح ومساء', ex: ['g5', 'g6', 'g7', 'g4'] },
      { id: 'intro-1', title: 'عرّف بنفسك', ex: ['i1', 'i2', 'i3', 'i4'] },
      { id: 'intro-2', title: 'اختبار الوحدة', ex: ['g4', 'i2', 'i4', 'g2'] },
    ],
  },
  {
    id: 'u2',
    title: 'البيت والسوق',
    lessons: [
      { id: 'family-1', title: 'أفراد العائلة', ex: ['f1', 'f4', 'f2'] },
      { id: 'family-2', title: 'بيت العائلة', ex: ['f3', 'f2', 'f1', 'f4'] },
      { id: 'cafe-1', title: 'في المقهى', ex: ['c1', 'c2', 'c3', 'c4'] },
      { id: 'family-3', title: 'اختبار الوحدة', ex: ['f1', 'f2', 'f3', 'c1'] },
    ],
  },
  {
    id: 'u3',
    title: 'على الطريق',
    lessons: [
      { id: 'travel-1', title: 'الاتجاهات', ex: ['t1', 't2', 't3'] },
      { id: 'travel-2', title: 'في المطار', ex: ['t4', 't3', 't1', 't2'] },
      { id: 'travel-3', title: 'اختبار الوحدة', ex: ['t1', 't4', 't2', 't3'] },
    ],
  },
];
const LESSONS = UNITS.flatMap((u) => u.lessons);

const RIVALS = [
  { id: 'r1', name: 'ريم', xp: 187 },
  { id: 'r2', name: 'Turki_91', xp: 164 },
  { id: 'r3', name: 'أبو سلطان', xp: 163 },
  { id: 'r4', name: 'لمى الشهري', xp: 121 },
  { id: 'r5', name: 'm7md', xp: 96 },
  { id: 'r6', name: 'هيا بنت عبدالعزيز المطيري', xp: 95 },
  { id: 'r7', name: 'دانة', xp: 70 },
  { id: 'r8', name: 'nouf.a', xp: 35 },
  { id: 'r9', name: 'ماجد الحربي', xp: 15 },
  { id: 'r10', name: 'Bdr', xp: 15 },
  { id: 'r11', name: 'جود', xp: 0 },
];

type XpLog = { date: string; amount: number }[];
const seedXp = (): XpLog =>
  [
    [-6, 11],
    [-5, 27],
    [-3, 12],
    [-2, 31],
    [-1, 14],
  ].map(([offset, amount]) => ({ date: addDays(todayIso(), offset), amount }));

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
function englishOf(e: Exercise) {
  if (e.kind === 'arrange') return e.words.join(' ');
  if (e.kind === 'match') return e.pairs.map(([en]) => en).join(', ');
  if (e.en) return e.en.includes('___') ? e.en.replace('___', e.answer) : e.en;
  return e.answer;
}
/** one vocabulary line per English item, for the copied list */
function wordLines(e: Exercise, misses: number) {
  const pairs = e.kind === 'match' ? e.pairs : [[englishOf(e), e.ar]];
  return pairs.map(([en, ar]) => `${en} = ${ar} (خطأ ×${misses})`);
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

/* ───────── lesson index ───────── */
function UnitList({ unit, done, current, onPick }: { unit: Unit; done: Record<string, number>; current: string; onPick: (l: Lesson) => void }) {
  const first = LESSONS.indexOf(unit.lessons[0]);
  return (
    <ol className={x.index}>
      {unit.lessons.map((l, i) => {
        const isDone = l.id in done;
        const isNow = l.id === current;
        const state = isDone ? 'مكتمل' : isNow ? 'الدرس الحالي' : 'مقفل';
        return (
          <li key={l.id}>
            <button type="button" className={`${x.line} ${isNow ? x.lineNow : !isDone ? x.lineLocked : ''}`} onClick={() => onPick(l)} aria-label={`${l.title}، ${state}`}>
              <span className={x.margin}><bdi className={x.num}>{first + i + 1}</bdi></span>
              <span className={x.lineTitle}>{l.title}</span>
              <span className={x.leader} />
              <span className={x.mark}>{isDone ? <bdi className={x.num}>{done[l.id]}%</bdi> : isNow ? 'ابدأ' : 'مقفل'}</span>
            </button>
          </li>
        );
      })}
    </ol>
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
      setMiss('غير متطابقين، أعد المحاولة.');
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
        <div className={x.matchCol}>
          {ens.map(([en]) => (
            <div key={en} className={x.tileRow}>
              {tile('en', en, en)}
              <Speak text={en} />
            </div>
          ))}
        </div>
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
  onFinish: (lesson: string, total: number, firstTry: number, accuracy: number) => number;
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

  /* browser back mid-lesson: an extra history entry absorbs it and opens the quit dialog */
  const dirty = !result && (at > 0 || !!verdict || wrongs.length > 0);
  const guarded = useRef(false);
  useEffect(() => {
    if (!dirty) return;
    const hold = () => history.pushState({ lisanGuard: true }, '', location.hash);
    if (!guarded.current) {
      hold();
      guarded.current = true;
    }
    const back = () => {
      if (location.hash !== href('lesson', lesson) || history.state?.lisanGuard) return;
      hold();
      onQuit();
    };
    window.addEventListener('popstate', back);
    return () => window.removeEventListener('popstate', back);
  }, [dirty, lesson, href, onQuit]);

  if (result) {
    return (
      <div className={x.finish}>
        <h1>{practice ? 'راجعت أخطاءك' : 'أنهيت الدرس'}</h1>
        <p className={x.prompt}>{title}</p>
        <p>
          كسبت {points(result.xp)} بدقة <bdi className={x.num}>{result.accuracy}%</bdi>، ورصيدك الآن {heartsText(hearts)}.
        </p>
        <Link className={x.bigBtn} to={href('path')} go={() => go('path')}>تابع المسار</Link>
        <Link className={x.textLink} to={href('league')} go={() => go('league')}>اعرض ترتيبك</Link>
      </div>
    );
  }

  if (!practice && hearts === 0 && !verdict) {
    return (
      <div className={x.finish}>
        <h1>انتهت قلوبك</h1>
        <p>راجع أخطاءك لتستعيد قلباً، أو عد غداً بقلوب كاملة.</p>
        <Link className={x.bigBtn} to={href('lesson', REVIEW_ID)} go={() => go('lesson', REVIEW_ID)}>ابدأ المراجعة</Link>
        <Link className={x.textLink} to={href('path')} go={() => go('path')}>ارجع إلى المسار</Link>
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
      setResult({ xp: onFinish(lesson, total, total - wrongs.length, accuracy), accuracy });
      return;
    }
    setAt(at + 1);
    setChoice('');
    setPlaced([]);
    setVerdict(null);
  };

  const answered = at + (verdict ? 1 : 0);
  const progress = Math.round((answered / queue.length) * 100);

  return (
    <div className={x.run}>
      <header className={x.runHead}>
        <button type="button" className={x.iconBtn} onClick={onQuit} aria-label="الخروج من الدرس">
          <Icon name="x" />
        </button>
        <div className={x.meter} role="progressbar" aria-label="تقدم الدرس" aria-valuenow={progress} aria-valuemin={0} aria-valuemax={100}>
          <span>تمرين <bdi className={x.num}>{at + 1}</bdi> من <bdi className={x.num}>{queue.length}</bdi></span>
          <span className={x.squares} aria-hidden="true">
            {queue.map((_, i) => (
              <i key={i} className={i < answered ? x.squareDone : i === at ? x.squareNow : ''} />
            ))}
          </span>
        </div>
        <span className={x.hearts}>
          <Icon name="heart" size={18} />
          {practice ? <span>تدريب</span> : <span className={x.num} aria-label={heartsText(hearts)}>{hearts}</span>}
        </span>
      </header>

      <div key={`${ex.id}-${at}`} className={x.question}>
        <h1>{ex.kind === 'choice' ? ex.ask : ex.kind === 'arrange' ? 'رتّب الكلمات لتكوّن الجملة' : 'طابق الكلمات بمعانيها'}</h1>

        {ex.kind === 'choice' && (
          <>
            {ex.en && (
              <div className={x.heard}>
                <p className={x.bubble} lang="en" dir="ltr">{ex.en}</p>
                <Speak text={ex.en.replace('___', verdict ? ex.answer : '...')} slow />
              </div>
            )}
            <div className={x.options}>
              {ex.options.map((o) => (
                <button key={o} type="button" className={`${x.option} ${choice === o ? x.optionOn : ''}`} aria-pressed={choice === o} disabled={!!verdict} onClick={() => setChoice(o)} dir="auto">
                  <span className={x.radio} aria-hidden="true" />
                  <span>{o}</span>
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
            {ex.kind !== 'match' && <Speak text={englishOf(ex)} slow />}
            {ex.kind !== 'match' && <p>{ex.tip}</p>}
          </div>
        )}
        {verdict ? (
          <button type="button" className={x.bigBtn} onClick={next}>تابع</button>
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
  const [done, setDone] = usePersisted<Record<string, number>>('lisan:done', { 'greet-1': 100, 'greet-2': 67, 'intro-1': 75 });
  const [life, setLife] = usePersisted('lisan:hearts', () => ({ n: 4, day: todayIso() }));
  const [log, setLog] = usePersisted<XpLog>('lisan:xp2', seedXp);
  const [mistakes, setMistakes] = usePersisted<Record<string, number>>('lisan:mistakes', { g4: 2, i2: 1 });
  const [goal, setGoal] = usePersisted('lisan:goal', 30);
  const [name, setName] = usePersisted('lisan:name', 'سارة العتيبي');
  const [cheer, setCheer] = usePersisted('lisan:cheer', { day: '', id: '' });
  const [picked, setPicked] = useState<Lesson | null>(null);
  const [quitting, setQuitting] = useState(false);
  const [undo, setUndo] = useState<{ id: string; n: number } | null>(null);
  const [draft, setDraft] = useState<string | null>(null);
  const [nameError, setNameError] = useState('');
  const [saving, runSave] = usePending();
  const [toast, showToast] = useToast();
  /* a new session key per visit to the lesson page */
  const [session, setSession] = useState(0);

  const titles: Record<Page, string> = { path: 'المسار', lesson: 'الدرس', review: 'المراجعة', league: 'الدوري', me: 'حسابي' };
  useTitle(`${titles[page]} | لسان`);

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
  /* nothing finished yet: practise the first lesson to win a heart back */
  if (!practiceQueue.length && hearts < MAX_HEARTS) practiceQueue.push(...LESSONS[0].ex);
  const totalXp = log.reduce((a, l) => a + l.amount, 0);
  const goalState = today >= goal ? 'تم هدف اليوم' : `باقي ${points(goal - today)} لهدف اليوم`;

  useStartBlank(() => {
    setDone({});
    setLog([]);
    setMistakes({});
    setCheer({ day: '', id: '' });
    setLife({ n: MAX_HEARTS, day: todayIso() });
    // a name the learner typed stays, the seeded one does not
    setName((v) => (v === 'سارة العتيبي' ? 'متعلم جديد' : v));
    setUndo(null);
    setDraft(null);
    setPicked(null);
    setQuitting(false);
    go('path');
  });

  const copyWords = () => {
    const lines = mistakeIds.flatMap((id) => wordLines(exById.get(id)!, mistakes[id]));
    const text = [`كلماتي في لسان، ${gDate(todayIso())}`, ...lines].join('\n');
    const failed = () => showToast('تعذّر النسخ', 'err');
    if (!navigator.clipboard) return failed();
    navigator.clipboard.writeText(text).then(() => showToast(`نُسخت ${lines.length}`), failed);
  };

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
  const onFinish = (lesson: string, total: number, firstTry: number, accuracy: number) => {
    const practice = lesson === REVIEW_ID;
    const xp = total * XP_PER_EXERCISE + firstTry;
    setLog((l) => [...l, { date: todayIso(), amount: xp }]);
    if (practice) setLife({ n: Math.min(MAX_HEARTS, hearts + 1), day: todayIso() });
    else setDone((d) => ({ ...d, [lesson]: Math.max(accuracy, d[lesson] ?? 0) }));
    return xp;
  };

  const tab: Page = page === 'lesson' ? 'path' : page;

  const nowUnit = UNITS.find((u) => u.lessons.some((l) => l.id === current)) ?? UNITS[UNITS.length - 1];
  const tabs: { id: Page; label: string; icon: IconName; count?: number }[] = [
    { id: 'path', label: 'المسار', icon: 'map' },
    { id: 'review', label: 'المراجعة', icon: 'refresh', count: mistakeIds.length },
    { id: 'league', label: 'الدوري', icon: 'award' },
    { id: 'me', label: 'حسابي', icon: 'user' },
  ];

  let body;
  if (page === 'path') {
    body = (
      <>
        <header className={x.top}>
          <h1 className={x.brand}>لسان</h1>
          <p>
            {streakText(streak)}، {heartsText(hearts)}، <bdi className={x.num}>{today}</bdi> من <bdi className={x.num}>{goal}</bdi> نقطة
          </p>
        </header>
        <div className={x.pad}>
          <p className={x.muted}>{goalState}</p>
          {UNITS.map((u) => (
            <section key={u.id} aria-labelledby={`unit-${u.id}`}>
              <div className={x.unitHead}>
                <h2 id={`unit-${u.id}`}>{u.title}</h2>
                <span className={x.muted}>
                  <bdi className={x.num}>{u.lessons.filter((l) => l.id in done).length}</bdi> من <bdi className={x.num}>{u.lessons.length}</bdi>
                </span>
              </div>
              <UnitList unit={u} done={done} current={current} onPick={setPicked} />
            </section>
          ))}
          {!current && <p>أنهيت كل الدروس. راجع أخطاءك.</p>}
        </div>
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
          <div className={x.blank}>
            <strong>{locked ? 'أكمل الدروس التي قبله أولاً' : 'لم نجد درساً بهذا العنوان'}</strong>
            <Link className={x.btn} to={href('path')} go={() => go('path')}>ارجع إلى المسار</Link>
          </div>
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
        {mistakeIds.length > 0 && (
          <button type="button" className={`${x.btn} ${x.copyBtn}`} onClick={copyWords}>انسخ كلماتي</button>
        )}
        <p className={x.muted}>الصحيح يُشطب. الجلسة = قلب.</p>
        {practiceQueue.length > 0 && (
          <Link className={x.bigBtn} to={href('lesson', REVIEW_ID)} go={() => go('lesson', REVIEW_ID)}>
            {mistakeIds.length ? 'ابدأ المراجعة' : 'تدرّب واستعد قلباً'}
          </Link>
        )}
        {undo && (
          <div className={x.undo} role="status">
            <span>حُذف من القائمة.</span>
            <button type="button" className={x.btn} onClick={() => { setMistakes((m) => ({ ...m, [undo.id]: undo.n })); setUndo(null); }}>تراجع</button>
          </div>
        )}
        {mistakeIds.length === 0 ? (
          <div className={x.blank}>
            <strong>لا أخطاء الآن</strong>
            <p>أخطاء الدروس تظهر هنا.</p>
            <Link className={x.btn} to={href('path')} go={() => go('path')}>إلى المسار</Link>
          </div>
        ) : (
          <ul className={x.mistakes}>
            {mistakeIds.map((id) => {
              const e = exById.get(id)!;
              return (
                <li key={id}>
                  <span className={`${x.margin} ${x.misses}`} aria-label={`أخطأت فيه ${arCount(mistakes[id], 'مرة واحدة', 'مرتين', 'مرات', 'مرة')}`} role="img">
                    <bdi className={x.num}>×{mistakes[id]}</bdi>
                  </span>
                  <div className={x.who}>
                    <h2>{promptOf(e)}</h2>
                    <p className={x.correct}><bdi>{answerOf(e)}</bdi></p>
                    {e.kind !== 'match' && <Speak text={englishOf(e)} slow />}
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
    const table = [...RIVALS, { id: 'me', name: `${name} (أنت)`, xp: weekXp(log) }].sort((a, b) => b.xp - a.xp);
    const myRank = table.findIndex((r) => r.id === 'me') + 1;
    /* the league closes at the end of Saturday */
    const left = 6 - new Date().getDay();
    const cheeredId = cheer.day === todayIso() ? cheer.id : '';
    body = (
      <div className={x.pad}>
        <h1 className={x.title}>ترتيب آخر 7 أيام</h1>
        <p className={x.muted}>دوري الزمرد، {left === 0 ? 'ينتهي اليوم' : `ينتهي السبت، باقي ${days(left)}`}</p>
        <p>
          ترتيبك <b className={x.num}>{myRank}</b> من <span className={x.num}>{table.length}</span>.
          {myRank > 3 ? ` ينقصك ${points(table[2].xp - weekXp(log) + 1)} للصعود.` : ' أنت في منطقة الصعود.'} أول 3 يصعدون وآخر 3 يهبطون.
        </p>
        <div className={x.tableWrap}>
          <table className={x.board}>
            <thead>
              <tr>
                <th scope="col" className={x.marginCell}>#</th>
                <th scope="col">الاسم</th>
                <th scope="col">النقاط</th>
                <th scope="col"><span className={x.srOnly}>تشجيع</span></th>
              </tr>
            </thead>
            <tbody>
              {table.map((r, i) => {
                const rank = i + 1;
                const cheered = cheeredId === r.id;
                return (
                  <Fragment key={r.id}>
                    {rank === table.length - 2 && (
                      <tr className={x.zone}>
                        <td colSpan={4}><span>منطقة الهبوط</span></td>
                      </tr>
                    )}
                    <tr className={r.id === 'me' ? x.mine : undefined}>
                      <td className={x.marginCell}><bdi className={x.num}>{rank}</bdi></td>
                      <td className={x.name}>
                        <bdi>{r.name}</bdi>
                        {cheered && <small>تم التشجيع اليوم</small>}
                      </td>
                      <td className={x.points}>{points(r.xp)}</td>
                      <td className={x.act}>
                        {r.id !== 'me' && (
                          <button
                            type="button"
                            className={`${x.iconBtn} ${cheered ? x.cheered : ''}`}
                            disabled={!!cheeredId}
                            aria-label={cheeredId ? 'تشجيع واحد في اليوم' : `شجّع ${r.name}`}
                            onClick={() => {
                              setCheer({ day: todayIso(), id: r.id });
                              showToast(`شجّعت ${r.name}`);
                            }}
                          >
                            <Icon name="thumb" size={18} />
                          </button>
                        )}
                      </td>
                    </tr>
                    {rank === 3 && (
                      <tr className={x.zone}>
                        <td colSpan={4}><span>منطقة الصعود</span></td>
                      </tr>
                    )}
                  </Fragment>
                );
              })}
            </tbody>
          </table>
        </div>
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
        <p className={x.muted}>
          {totalXp === 0 ? 'لا نقاط بعد. ابدأ أول درس.' : `سلسلتك ${days(streak)}، وأتممت ${Object.keys(done).length} من ${arCount(LESSONS.length, 'درس', 'درسين', 'دروس', 'درساً')}، ومجموع نقاطك ${fmt(totalXp)}.`}
        </p>

        <section className={x.section}>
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
                  <rect x={left + 8} y={110 - h} width="24" height={h} className={v >= goal ? x.barMet : x.barPart} />
                  <text x={left + 20} y={104 - h} className={x.chartNum}>{v}</text>
                  <text x={left + 20} y="126" className={x.chartDay}>{gDate(d, { weekday: 'narrow' })}</text>
                </g>
              );
            })}
          </svg>
          <p className={x.legend}>
            الخط المتقطع هدفك <bdi className={x.num}>{goal}</bdi>. العمود الأخضر يوم بلغت فيه الهدف، والأصفر يوم دونه.
          </p>
        </section>

        <section className={x.section}>
          <h2>الهدف اليومي</h2>
          <p className={x.legend}>{goalState}</p>
          <div className={x.goals}>
            {GOALS.map((g) => (
              <button key={g} type="button" className={`${x.option} ${goal === g ? x.optionOn : ''}`} aria-pressed={goal === g} onClick={() => setGoal(g)}>
                <span className={x.radio} aria-hidden="true" />
                <span>{points(g)}</span>
              </button>
            ))}
          </div>
        </section>

        <form className={x.section} onSubmit={save} noValidate>
          <label className={x.field}>
            اسمك في الدوري
            <input className={x.input} value={draft ?? name} maxLength={30} aria-invalid={!!nameError} onChange={(e) => { setDraft(e.target.value); setNameError(''); }} />
          </label>
          {nameError && <p className={x.error} role="alert">{nameError}</p>}
          <button type="submit" className={`${x.btn} ${x.primary}`} disabled={saving || draft === null || draft === name}>{saving ? 'جارٍ الحفظ' : 'احفظ الاسم'}</button>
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
        <dl className={x.aside}>
          <div><dt>الاسم</dt><dd>{name}</dd></div>
          <div><dt>المادة</dt><dd>اللغة الإنجليزية</dd></div>
          <div><dt>الوحدة</dt><dd>{nowUnit.title}</dd></div>
        </dl>
      }
      tabs={
        page === 'lesson' ? null : (
          <nav className={x.nav} aria-label="أقسام التطبيق">
            {tabs.map((item) => (
              <Link key={item.id} to={href(item.id)} go={() => go(item.id)} current={tab === item.id} className={x.navItem}>
                <Icon name={item.icon} size={20} />
                <span>
                  {item.label}
                  {!!item.count && <bdi className={x.num}> ({item.count})</bdi>}
                </span>
              </Link>
            ))}
          </nav>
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
                      {arCount(picked.ex.length, 'تمرين واحد', 'تمرينان', 'تمارين', 'تمريناً')}، {points(XP_PER_EXERCISE)} لكل تمرين ونقطة زيادة لكل إجابة صحيحة من أول محاولة.
                      {pickedDone && <> أفضل دقة لك <bdi className={x.num}>{done[picked.id]}%</bdi>.</>}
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
            <Sheet title="تخرج من الدرس؟" onClose={() => setQuitting(false)}>
              <p>لن يُحسب تقدمك في هذا الدرس.</p>
              <div className={x.actions}>
                <button type="button" className={`${x.btn} ${x.primary}`} onClick={() => setQuitting(false)}>أكمل الدرس</button>
                <button type="button" className={`${x.btn} ${x.danger}`} onClick={() => go('path')}>اخرج</button>
              </div>
            </Sheet>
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
        <div className={x.blank}>
          <strong>قلوبك كاملة ولا أخطاء لديك</strong>
          <Link className={`${x.btn} ${x.primary}`} to={rest.href('path')} go={() => rest.go('path')}>ارجع إلى المسار</Link>
        </div>
      </div>
    );
  }
  return <LessonRun {...rest} queue={frozen} />;
}
