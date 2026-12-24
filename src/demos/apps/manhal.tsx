import '@fontsource/tajawal/400.css';
import '@fontsource/tajawal/500.css';
import '@fontsource/tajawal/700.css';
import '@fontsource/tajawal/800.css';
import { useEffect, useRef, useState, type CSSProperties, type ReactNode } from 'react';
import { Icon } from '../icons';
import { arCount } from '../gulf';
import { addDays, monthName, shortDate, todayIso, uid, usePersisted, useRoute, useStartBlank, useTitle, useToast } from '../kit';
import { Link, Toast } from '../ui';
import m from './manhal.module.css';

/* ───────── المحتوى ───────── */
type Exercise =
  | { kind: 'choice'; prompt: string; code: string; options: string[]; answer: number; why: string; review: number }
  | { kind: 'fill'; prompt: string; before: string; after: string; accept: string[]; why: string; review: number };
interface Lesson {
  id: string;
  title: string;
  duration: number;
  slides: { at: number; title: string; body: string; code?: string }[];
  exercise: Exercise;
}
interface Unit {
  title: string;
  lessons: Lesson[];
}

const jsUnits: Unit[] = [
  {
    title: 'الوحدة 1 · المتغيرات والأنواع',
    lessons: [
      {
        id: 'l1',
        title: 'let و const',
        duration: 243,
        slides: [
          { at: 0, title: 'لماذا نحتاج المتغيرات؟', body: 'المتغير اسم نحفظ تحته قيمة لنستخدمها لاحقاً.' },
          { at: 60, title: 'const للقيم الثابتة', body: 'استخدم const افتراضياً: لا يمكن إعادة الإسناد إليه.', code: "const city = 'دمشق';" },
          { at: 130, title: 'let للقيم المتغيرة', body: 'عندما تتغير القيمة لاحقاً نستخدم let.', code: 'let count = 0;\ncount = count + 1;' },
          { at: 200, title: 'الخلاصة', body: 'ابدأ بـconst، وانتقل إلى let فقط عند الحاجة. تجنّب var.' },
        ],
        exercise: { kind: 'choice', prompt: 'ماذا يحدث عند تنفيذ هذا الكود؟', code: 'const x = 5;\nx = 6;\nconsole.log(x);', options: ['يطبع 6', 'يطبع 5', 'خطأ TypeError', 'يطبع undefined'], answer: 2, why: 'لا يمكن إعادة الإسناد إلى متغير const، فيرمي المحرك TypeError.', review: 60 },
      },
      {
        id: 'l2',
        title: 'الأنواع الأساسية',
        duration: 307,
        slides: [
          { at: 0, title: 'سبعة أنواع أولية', body: 'string, number, boolean, null, undefined, bigint, symbol.' },
          { at: 90, title: 'typeof', body: 'يخبرك typeof بنوع القيمة.', code: "typeof 'مرحبا'  // 'string'\ntypeof 42       // 'number'" },
          { at: 190, title: 'مفاجأة null', body: "typeof null يعيد 'object'. خطأ تاريخي في اللغة بقي للتوافق." },
        ],
        exercise: { kind: 'fill', prompt: 'أكمل الكود ليطبع نوع المتغير age:', before: 'const age = 30;\nconsole.log(', after: ' age);', accept: ['typeof'], why: 'typeof معامل يسبق القيمة ويعيد نوعها كنص.', review: 90 },
      },
    ],
  },
  {
    title: 'الوحدة 2 · الدوال',
    lessons: [
      {
        id: 'l3',
        title: 'تعريف الدوال',
        duration: 278,
        slides: [
          { at: 0, title: 'الدالة وصفة قابلة لإعادة الاستخدام', body: 'نكتب الخطوات مرة ونستدعيها متى شئنا.' },
          { at: 80, title: 'التصريح', body: '', code: 'function greet(name) {\n  return `أهلاً ${name}`;\n}' },
          { at: 170, title: 'الدوال السهمية', body: 'صيغة مختصرة شائعة في الكود الحديث.', code: 'const square = (n) => n * n;' },
        ],
        exercise: { kind: 'fill', prompt: 'أكمل الدالة لتعيد مجموع العددين:', before: 'const add = (a, b) => ', after: ';', accept: ['a+b', 'b+a'], why: 'الدالة السهمية بتعبير واحد تعيد قيمته مباشرة دون return.', review: 170 },
      },
      {
        id: 'l4',
        title: 'النطاق والإغلاق',
        duration: 334,
        slides: [
          { at: 0, title: 'النطاق', body: 'المتغير المعرّف داخل كتلة لا يُرى خارجها.' },
          { at: 110, title: 'الإغلاق (Closure)', body: 'الدالة تتذكر المتغيرات المحيطة بها حتى بعد انتهاء تنفيذ الدالة الخارجية.', code: 'function counter() {\n  let n = 0;\n  return () => ++n;\n}' },
          { at: 240, title: 'استخدام عملي', body: 'الإغلاق أساس العدادات، الذاكرة المؤقتة، وكثير من أنماط React.' },
        ],
        exercise: { kind: 'choice', prompt: 'ماذا يطبع هذا الكود؟', code: 'function counter() {\n  let n = 0;\n  return () => ++n;\n}\nconst next = counter();\nnext(); next();\nconsole.log(next());', options: ['1', '2', '3', '0'], answer: 2, why: 'كل استدعاء يزيد n المحفوظ في الإغلاق: 1 ثم 2 ثم 3.', review: 110 },
      },
    ],
  },
  {
    title: 'الوحدة 3 · المصفوفات',
    lessons: [
      {
        id: 'l5',
        title: 'map و filter',
        duration: 311,
        slides: [
          { at: 0, title: 'تحويل كل عنصر', body: 'map تعيد مصفوفة جديدة بنفس الطول.', code: '[1, 2, 3].map((n) => n * 2) // [2, 4, 6]' },
          { at: 120, title: 'تصفية العناصر', body: 'filter تبقي العناصر التي يعيد الشرط لها true.', code: '[1, 2, 3, 4].filter((n) => n % 2 === 0) // [2, 4]' },
          { at: 230, title: 'الربط بينهما', body: 'يمكن سلسلة الدوال: صفِّ ثم حوّل.' },
        ],
        exercise: { kind: 'fill', prompt: 'أكمل لتحصل على الأعداد الأكبر من 10 فقط:', before: 'const big = nums.', after: '((n) => n > 10);', accept: ['filter'], why: 'filter تبقي العناصر التي يتحقق فيها الشرط.', review: 120 },
      },
    ],
  },
];
const lessons = jsUnits.flatMap((u) => u.lessons);
const totalSeconds = lessons.reduce((sum, l) => sum + l.duration, 0);

interface Course {
  id: string;
  title: string;
  topic: 'برمجة' | 'تصميم' | 'بيانات';
  level: 'مبتدئ' | 'متوسط';
  teacher: string;
  /** days until the expected opening, null when not decided */
  startIn: number | null;
  hours: string;
  about: string;
  outline: string[];
  live: boolean;
}
const catalog: Course[] = [
  { id: 'js', title: 'أساسيات JavaScript', topic: 'برمجة', level: 'مبتدئ', teacher: 'م. وسيم العطار', startIn: 0, hours: '25 دقيقة', about: 'ابدأ البرمجة بلغة الويب الأولى: المتغيرات، الأنواع، الدوال والإغلاق، والمصفوفات. كل درس قصير يتبعه تمرين يُصحَّح فوراً، وتنتهي الدورة بشهادة إتمام PDF.', outline: jsUnits.map((u) => u.title), live: true },
  { id: 'figma', title: 'تصميم واجهات المستخدم بـFigma', topic: 'تصميم', level: 'مبتدئ', teacher: 'م. ريما النجار', startIn: 12, hours: '6 ساعات', about: 'من الإطارات والتخطيط التلقائي إلى المكونات وأنظمة التصميم، مع مشروع تطبيق كامل بنهاية الدورة.', outline: ['أساسيات Figma', 'التخطيط التلقائي', 'المكونات والمتغيرات', 'مشروع: تطبيق حجوزات'], live: false },
  { id: 'python', title: 'Python لتحليل البيانات', topic: 'بيانات', level: 'متوسط', teacher: 'د. أنس الحموي', startIn: 26, hours: '9 ساعات', about: 'Pandas وNumPy والرسوم البيانية، مع تحليل بيانات حقيقية من السوق المحلية خطوة بخطوة.', outline: ['أساسيات Python', 'Pandas', 'التنظيف والتحويل', 'التصوير البياني'], live: false },
  { id: 'react', title: 'React من الصفر', topic: 'برمجة', level: 'متوسط', teacher: 'م. وسيم العطار', startIn: 40, hours: '11 ساعة', about: 'المكونات والحالة والتأثيرات، ثم التوجيه وجلب البيانات وبناء تطبيق متكامل ونشره.', outline: ['المكونات وJSX', 'الحالة والأحداث', 'التأثيرات وجلب البيانات', 'مشروع: لوحة مهام'], live: false },
  { id: 'sql', title: 'قواعد البيانات وSQL', topic: 'بيانات', level: 'مبتدئ', teacher: 'د. لمى شيخ الأرض', startIn: 54, hours: '5 ساعات', about: 'تصميم الجداول والعلاقات، الاستعلامات والربط والتجميع، والفهارس.', outline: ['النموذج العلائقي', 'SELECT والتصفية', 'JOIN والتجميع', 'التصميم والتطبيع'], live: false },
  { id: 'git', title: 'Git وGitHub للمبتدئين', topic: 'برمجة', level: 'مبتدئ', teacher: 'م. كنان مرعي', startIn: null, hours: '3 ساعات', about: 'تتبّع التغييرات، الفروع والدمج، والعمل الجماعي عبر طلبات الدمج.', outline: ['المستودع والإيداع', 'الفروع', 'GitHub والتعاون', 'حل التعارضات'], live: false },
];

interface Progress {
  position: number;
  watched: boolean;
  passed: boolean;
  heard?: number[];
  doneAt?: string;
}
interface Note {
  id: string;
  lesson: string;
  at: number;
  text: string;
}
interface Comment {
  id: string;
  lesson: string;
  author: string;
  text: string;
  at: string;
  teacher?: boolean;
  pending?: boolean;
}
const daysAgo = (n: number) => addDays(todayIso(), -n);
const seedComments: Comment[] = [
  { id: 'c1', lesson: 'l1', author: 'مها', text: 'هل يمكن تعديل خصائص كائن معرّف بـconst؟', at: daysAgo(11) },
  { id: 'c2', lesson: 'l1', author: 'م. وسيم العطار', text: 'نعم، const يمنع إعادة الإسناد فقط وليس تعديل محتوى الكائن.', at: daysAgo(10), teacher: true },
  { id: 'c3', lesson: 'l4', author: 'كريم', text: 'الإغلاق صار واضحاً بعد مثال العداد، شكراً.', at: daysAgo(3) },
  { id: 'c4', lesson: 'l3', author: 'عبد الرحمن الحاج حسين', text: 'بالتمرين كتبت a + b; مع الفاصلة المنقوطة، هل تُحسب غلط؟', at: daysAgo(2), pending: true },
];
const updatedLine = () => `حُدّثت ${shortDate(daysAgo(19))}`;
const expected = (c: Course) => {
  if (c.startIn === null) return 'لم يُحدد';
  return monthName(new Date(addDays(todayIso(), c.startIn)).getMonth());
};
const topicFill: Record<Course['topic'], string> = { برمجة: m.catCode, تصميم: m.catDesign, بيانات: m.catData };
const longDate = (iso: string) => `${shortDate(iso)} ${iso.slice(0, 4)}`;
const WEEK = [
  { short: 'س', name: 'السبت', ics: 'SA' },
  { short: 'ح', name: 'الأحد', ics: 'SU' },
  { short: 'ن', name: 'الاثنين', ics: 'MO' },
  { short: 'ث', name: 'الثلاثاء', ics: 'TU' },
  { short: 'ر', name: 'الأربعاء', ics: 'WE' },
  { short: 'خ', name: 'الخميس', ics: 'TH' },
  { short: 'ج', name: 'الجمعة', ics: 'FR' },
];
// Saturday-first index of a date-only string
const weekIndex = (iso: string) => (new Date(`${iso}T00:00:00`).getDay() + 1) % 7;
function streakOf(dates: string[]) {
  let day = dates.includes(todayIso()) ? todayIso() : daysAgo(1);
  let n = 0;
  while (dates.includes(day)) {
    n++;
    day = addDays(day, -1);
  }
  return n;
}
const streakText = (n: number) => arCount(n, 'يوم متتالٍ', 'يومان متتاليان', 'أيام متتالية', 'يوماً متتالياً');
function downloadReminder(title: string, time: string, days: number[]) {
  // first occurrence: nearest selected weekday from today
  let start = todayIso();
  while (!days.includes(weekIndex(start))) start = addDays(start, 1);
  const stamp = `${start.replace(/-/g, '')}T${time.replace(':', '')}00`;
  const ics = ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//manhal//reminder//AR', 'BEGIN:VEVENT', `UID:${uid()}@manhal`, `DTSTAMP:${stamp}`, `DTSTART:${stamp}`, 'DURATION:PT15M', `RRULE:FREQ=WEEKLY;BYDAY=${days.map((d) => WEEK[d].ics).join(',')}`, `SUMMARY:${title}`, 'END:VEVENT', 'END:VCALENDAR'].join('\r\n');
  const url = URL.createObjectURL(new Blob([ics], { type: 'text/calendar' }));
  const a = document.createElement('a');
  a.href = url;
  a.download = 'manhal-reminder.ics';
  a.click();
  URL.revokeObjectURL(url);
}

const pages = ['explore', 'course', 'learn', 'my', 'certificate'] as const;
type Page = (typeof pages)[number];
const mmss = (t: number) => `${Math.floor(t / 60)}:${String(Math.floor(t % 60)).padStart(2, '0')}`;
const normalize = (v: string) => v.replace(/\s+/g, '').replace(/;$/, '');
function certCode(name: string, date: string) {
  let h = 2166136261;
  for (const c of `${name}|${date}|manhal-js`) h = Math.imul(h ^ c.charCodeAt(0), 16777619) >>> 0;
  return `MNH-${h.toString(36).toUpperCase().padStart(7, '0').slice(0, 7)}`;
}

export default function Manhal() {
  const { page, param, go, href } = useRoute('manhal', pages, 'explore');
  const [enrolled, setEnrolled] = usePersisted('manhal:enrolled', false);
  const [waitlist, setWaitlist] = usePersisted<string[]>('manhal:waitlist', []);
  const [progress, setProgress] = usePersisted<Record<string, Progress>>('manhal:progress', {});
  const [comments, setComments] = usePersisted('manhal:thread', seedComments);
  const [cert, setCert] = usePersisted<{ name: string; date: string } | null>('manhal:cert', null);
  const [dates, setDates] = usePersisted<string[]>('manhal:dates', []);
  const [notes, setNotes] = usePersisted<Note[]>('manhal:notes', []);
  const [removedWait, setRemovedWait] = useState('');
  const [toast, show] = useToast();
  // the seeded thread is the only sample data; the visitor's own questions stay
  useStartBlank(() => setComments((all) => all.filter((c) => c.author === 'أنت')));

  const p = (id: string): Progress => progress[id] ?? { position: 0, watched: false, passed: false };
  const done = (id: string) => p(id).watched && p(id).passed;
  const doneCount = lessons.filter((l) => done(l.id)).length;
  const update = (id: string, patch: Partial<Progress>) => setProgress((all) => ({ ...all, [id]: { ...(all[id] ?? { position: 0, watched: false, passed: false }), ...patch } }));
  const nextLesson = lessons.find((l) => !done(l.id)) ?? lessons[0];
  const course = param ? catalog.find((c) => c.id === param) : catalog[0];
  const lesson = lessons.find((l) => l.id === param) ?? nextLesson;
  useTitle(`${page === 'course' && course ? course.title : page === 'learn' ? lesson.title : page === 'my' ? 'تعلّمي' : page === 'certificate' ? 'الشهادات' : 'استكشف الدورات'} | منهل`);

  const streak = streakOf(dates);
  const completeLesson = () => {
    if (!dates.includes(todayIso())) setDates([...dates, todayIso()]);
    show(`اكتمل الدرس ${Math.min(lessons.length, doneCount + 1)} من ${lessons.length}`);
  };
  const copy = (text: string) => {
    if (!navigator.clipboard) return show('تعذّر النسخ من هذا المتصفح', 'err');
    navigator.clipboard.writeText(text).then(
      () => show('نُسخ النص'),
      () => show('تعذّر النسخ. اسمح للمتصفح بالوصول إلى الحافظة', 'err'),
    );
  };
  const notesText = () =>
    lessons
      .map((l) => {
        const mine = notes.filter((n) => n.lesson === l.id).sort((a, b) => a.at - b.at);
        return mine.length ? [l.title, ...mine.map((n) => `${mmss(n.at)} ${n.text}`)].join('\n') : '';
      })
      .filter(Boolean)
      .join('\n\n');
  useEffect(() => {
    if (page === 'learn' && !enrolled) setEnrolled(true);
  }, [page, enrolled, setEnrolled]);

  const L = ({ to, p: prm, children, className, current, style }: { to: Page; p?: string; children: ReactNode; className?: string; current?: boolean; style?: CSSProperties }) => (
    <Link to={href(to, prm)} go={() => go(to, prm)} className={className} style={style} current={current ?? (page === to && (!prm || prm === param))}>
      {children}
    </Link>
  );

  return (
    <div className={m.theme}>
      <header className={m.nav}>
        <div className={m.navIn}>
          <L to="explore" className={m.logo} current={false}>
            منهل
          </L>
          <nav className={m.links} aria-label="القائمة">
            <L to="explore" current={page === 'explore' || page === 'course'}>
              استكشف
            </L>
            <L to="my" current={page === 'my' || page === 'learn'}>
              تعلّمي
            </L>
            <L to="certificate">الشهادات</L>
          </nav>
          {streak > 0 && (
            <span className={m.streak} title="أيام التعلّم المتتالية">
              {streakText(streak)}
            </span>
          )}
        </div>
      </header>

      <main className={m.wrap} key={page + param}>
        {page === 'explore' && (
          <Explore
            courseLink={(c, children, className) => (
              <L key={c.id} to="course" p={c.id} className={className} current={false}>
                {children}
              </L>
            )}
            next={nextLesson}
            number={lessons.indexOf(nextLesson) + 1}
            action={doneCount === lessons.length ? 'راجع الدروس' : Object.keys(progress).length === 0 ? 'ابدأ الدرس' : 'تابع الدرس'}
            onStart={() => go('learn', nextLesson.id)}
          />
        )}

        {page === 'course' &&
          (course ? (
            <>
              <nav className={m.crumbs} aria-label="مسار التنقل">
                <L to="explore">الدورات</L> / {course.topic}
              </nav>
              <header className={m.courseHead}>
                <h1 className={m.h1}>{course.title}</h1>
                <p className={m.facts}>
                  {course.teacher} · {course.level} · {course.hours} · مجانية · {course.live ? updatedLine() : `الافتتاح المتوقع: ${expected(course)}`}
                </p>
                <p className={m.about}>{course.about}</p>
                <div className={m.actions}>
                  {course.live ? (
                    <button
                      type="button"
                      className={m.primary}
                      onClick={() => {
                        if (!enrolled) {
                          setEnrolled(true);
                          show('سُجّلت في الدورة');
                        }
                        go('learn', nextLesson.id);
                      }}
                    >
                      {enrolled ? (doneCount ? 'تابع الدورة' : 'ابدأ الدرس 1') : 'سجّل وابدأ'}
                    </button>
                  ) : waitlist.includes(course.id) ? (
                    <Status t="ok">طلبك مسجّل. الإلغاء من صفحة «تعلّمي»</Status>
                  ) : (
                    <button type="button" className={m.button} onClick={() => (setWaitlist([...waitlist, course.id]), show('سُجّل طلبك'))}>
                      أعلمني عند فتح التسجيل
                    </button>
                  )}
                  {enrolled && course.live && (
                    <span className={m.progress}>
                      <Marks done={lessons.map((l) => done(l.id))} />
                      أنجزت {doneCount} من {lessons.length} دروس
                    </span>
                  )}
                </div>
              </header>
              <section>
                <h2 className={m.h2}>محتوى الدورة</h2>
                {course.live ? (
                  <>
                    {jsUnits.map((u) => (
                      <div key={u.title}>
                        <h3 className={m.unit}>{u.title}</h3>
                        <ol className={m.sheet}>
                          {u.lessons.map((l) => (
                            <li key={l.id}>
                              <Margin n={lessons.indexOf(l) + 1} done={done(l.id)} at={p(l.id).doneAt} />
                              <L to="learn" p={l.id} className={m.sheetRow} current={false}>
                                <span>{l.title}</span>
                                <span className={m.num}>{mmss(l.duration)}</span>
                              </L>
                            </li>
                          ))}
                        </ol>
                      </div>
                    ))}
                    <p className={m.total}>
                      المجموع: {lessons.length} دروس، <span className={m.num}>{mmss(totalSeconds)}</span>. المتطلبات: متصفح فقط، ولا خبرة سابقة.
                    </p>
                  </>
                ) : (
                  <ol className={`${m.sheet} ${m.planned}`}>
                    {course.outline.map((o, i) => (
                      <li key={o}>
                        <Margin n={i + 1} />
                        <span className={m.sheetRow}>{o}</span>
                      </li>
                    ))}
                  </ol>
                )}
              </section>
            </>
          ) : (
            <div className={m.empty}>
              <p>لا توجد دورة بهذا الرابط.</p>
              <L to="explore" className={m.button}>
                كل الدورات
              </L>
            </div>
          ))}

        {page === 'learn' && (
          <div className={m.learn}>
            <div className={m.column}>
              <header className={m.lessonHead}>
                <div>
                  <p className={m.meta}>{jsUnits.find((u) => u.lessons.includes(lesson))!.title}</p>
                  <h1 className={m.h1}>{lesson.title}</h1>
                </div>
                <div className={m.actions}>
                  {lessons.indexOf(lesson) > 0 && (
                    <L to="learn" p={lessons[lessons.indexOf(lesson) - 1].id} className={m.button}>
                      → السابق
                    </L>
                  )}
                  {lessons.indexOf(lesson) < lessons.length - 1 && (
                    <L to="learn" p={lessons[lessons.indexOf(lesson) + 1].id} className={m.button}>
                      التالي ←
                    </L>
                  )}
                </div>
              </header>
              <Player
                key={lesson.id}
                lesson={lesson}
                start={p(lesson.id).position}
                heard={p(lesson.id).heard ?? []}
                notes={notes.filter((n) => n.lesson === lesson.id)}
                onAddNote={(at, text) => setNotes((all) => [...all, { id: uid(), lesson: lesson.id, at, text }])}
                onRemoveNote={(id) => setNotes((all) => all.filter((n) => n.id !== id))}
                onRestoreNote={(note) => setNotes((all) => [...all, note])}
                onCopyNotes={() => copy(notesText())}
                onProgress={(position, heard) => update(lesson.id, { position, heard })}
                onWatched={() => {
                  if (p(lesson.id).watched) return;
                  update(lesson.id, { watched: true, ...(p(lesson.id).passed && { doneAt: todayIso() }) });
                  if (p(lesson.id).passed) completeLesson();
                  else show('أنهيت المشاهدة. حلّ التمرين لإكمال الدرس');
                }}
              />
              <ExerciseCard
                key={`ex-${lesson.id}`}
                exercise={lesson.exercise}
                number={lessons.indexOf(lesson) + 1}
                passed={p(lesson.id).passed}
                doneAt={p(lesson.id).doneAt}
                onPass={() => {
                  update(lesson.id, { passed: true, ...(p(lesson.id).watched && { doneAt: todayIso() }) });
                  if (p(lesson.id).watched) completeLesson();
                  else show('إجابة صحيحة. أكمل المشاهدة لإنهاء الدرس');
                }}
              />
              <Discussion comments={comments.filter((c) => c.lesson === lesson.id)} onAdd={(text) => setComments((all) => [...all, { id: uid(), lesson: lesson.id, author: 'أنت', text, at: todayIso(), pending: true }])} />
            </div>
            <aside className={m.index}>
              <h2 className={m.h2}>أساسيات JavaScript</h2>
              <span className={m.progress}>
                <Marks done={lessons.map((l) => done(l.id))} />
                {doneCount} من {lessons.length}
              </span>
              {jsUnits.map((u) => (
                <div key={u.title}>
                  <p className={m.unit}>{u.title}</p>
                  {u.lessons.map((l) => (
                    <L key={l.id} to="learn" p={l.id} className={m.indexRow} current={l.id === lesson.id}>
                      <span className={done(l.id) ? m.tick : m.num}>{done(l.id) ? '✓' : lessons.indexOf(l) + 1}</span>
                      <span>{l.title}</span>
                      <span className={m.num}>{mmss(l.duration)}</span>
                    </L>
                  ))}
                </div>
              ))}
              {doneCount === lessons.length && (
                <L to="certificate" className={m.primary}>
                  احصل على شهادتك
                </L>
              )}
            </aside>
          </div>
        )}

        {page === 'my' && (
          <>
            <header className={m.lessonHead}>
              <div>
                <h1 className={m.h1}>تعلّمي</h1>
                <p className={m.meta}>أساسيات JavaScript · {Object.keys(progress).length === 0 ? 'لم تبدأ بعد' : `أنجزت ${doneCount} من ${lessons.length} دروس`}</p>
              </div>
              {enrolled ? (
                <L to="learn" p={nextLesson.id} className={m.primary} current={false}>
                  {doneCount === lessons.length ? 'راجع الدروس' : `تابع: ${nextLesson.title}`}
                </L>
              ) : (
                <L to="course" p="js" className={m.primary} current={false}>
                  سجّل في الدورة
                </L>
              )}
            </header>
            <div className={m.tableWrap}>
              <table className={m.table}>
                <thead>
                  <tr>
                    <th scope="col" className={m.marginCell}>
                      رقم
                    </th>
                    <th scope="col">الدرس</th>
                    <th scope="col">المشاهدة</th>
                    <th scope="col">التمرين</th>
                    <th scope="col">تاريخ الإكمال</th>
                  </tr>
                </thead>
                <tbody>
                  {lessons.map((l, i) => {
                    const r = p(l.id);
                    return (
                      <tr key={l.id}>
                        <td className={m.marginCell}>
                          <Margin n={i + 1} done={done(l.id)} />
                        </td>
                        <td>
                          <L to="learn" p={l.id} current={false}>
                            {l.title}
                          </L>
                        </td>
                        <td>{r.watched ? 'تمت' : r.position > 0 ? <span className={m.num}>{mmss(r.position)}</span> : <span className={m.blank} />}</td>
                        <td>{r.passed ? 'محلول' : <span className={m.blank} />}</td>
                        <td>{r.doneAt ? shortDate(r.doneAt) : <span className={m.blank} />}</td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
            <section>
              <h2 className={m.h2}>آخر سبعة أيام</h2>
              <ol className={m.days}>
                {[6, 5, 4, 3, 2, 1, 0].map((n) => {
                  const day = daysAgo(n);
                  const active = dates.includes(day);
                  const d = WEEK[weekIndex(day)];
                  return (
                    <li key={day} className={active ? m.dayOn : m.dayOff} aria-label={`${d.name} ${shortDate(day)}: ${active ? 'أكملت درساً' : 'لا درس'}`}>
                      <span>{d.short}</span>
                      <span className={m.num}>{Number(day.slice(8))}</span>
                      <b aria-hidden="true">{active ? '✓' : ''}</b>
                    </li>
                  );
                })}
              </ol>
              <p className={m.meta}>{streak > 0 ? `السلسلة الحالية: ${arCount(streak, 'يوم واحد', 'يومان', 'أيام', 'يوماً')}` : 'يُعلَّم اليوم عند إكمال درس.'}</p>
            </section>
            <Reminder onDownload={(time, days) => (downloadReminder(`منهل: ${nextLesson.title}`, time, days), show('نُزّل ملف التقويم'))} />
            {removedWait && (
              <p className={m.undo} role="status">
                أُلغي الطلب.
                <button type="button" className={m.textBtn} onClick={() => (setWaitlist([...waitlist.filter((x) => x !== removedWait), removedWait]), setRemovedWait(''))}>
                  تراجع
                </button>
              </p>
            )}
            {waitlist.length > 0 && (
              <section>
                <h2 className={m.h2}>قائمة الانتظار</h2>
                <ul className={m.rows}>
                  {waitlist.map((id) => {
                    const c = catalog.find((x) => x.id === id);
                    if (!c) return null;
                    return (
                      <li key={id}>
                        <L to="course" p={id} className={m.grow} current={false}>
                          {c.title}
                        </L>
                        <Status t="warn">قيد التسجيل</Status>
                        <button type="button" className={m.textBtn} onClick={() => (setWaitlist(waitlist.filter((x) => x !== id)), setRemovedWait(id))}>
                          إلغاء
                        </button>
                      </li>
                    );
                  })}
                </ul>
              </section>
            )}
          </>
        )}

        {page === 'certificate' && (
          <Certificate
            remaining={lessons
              .filter((l) => !done(l.id))
              .map((l) => (
                <L key={l.id} to="learn" p={l.id} className={m.sheetRow} current={false}>
                  <span>{l.title}</span>
                  <span className={m.num}>{mmss(l.duration)}</span>
                </L>
              ))}
            cert={cert}
            onCopy={copy}
            onIssue={(name) => setCert({ name, date: todayIso() })}
          />
        )}
      </main>
      <footer className={m.footer}>منهل · دمشق · الأسئلة تحت كل درس</footer>
      <div className={m.toast}>
        <Toast toast={toast} />
      </div>
    </div>
  );
}

function Status({ t, children }: { t: 'ok' | 'warn' | 'bad' | 'info'; children: ReactNode }) {
  return <span className={`${m.status} ${m[t]}`}>{children}</span>;
}

/** One square per lesson, filled when the lesson is complete. */
function Marks({ done }: { done: boolean[] }) {
  return (
    <span className={m.marks} role="img" aria-label={`اكتمل ${done.filter(Boolean).length} من ${done.length}`}>
      {done.map((d, i) => (
        <i key={i} className={d ? m.markOn : undefined} />
      ))}
    </span>
  );
}

/** Correction margin of an exercise book: number, then the tick and date once done. */
function Margin({ n, done, at }: { n: number; done?: boolean; at?: string }) {
  return (
    <span className={m.margin}>
      <span className={m.num}>{n}</span>
      {done && (
        <span className={m.tick} role="img" aria-label="مكتمل">
          ✓
        </span>
      )}
      {done && at && (
        <small className={m.num}>
          {Number(at.slice(8))}/{Number(at.slice(5, 7))}
        </small>
      )}
    </span>
  );
}

function Explore({ courseLink, next, number, action, onStart }: { courseLink: (c: Course, children: ReactNode, className: string) => ReactNode; next: Lesson; number: number; action: string; onStart: () => void }) {
  const [topic, setTopic] = useState<'الكل' | Course['topic']>('الكل');
  const [q, setQ] = useState('');
  const query = q.trim().toLowerCase();
  const list = catalog.filter((c) => (topic === 'الكل' || c.topic === topic) && (!query || c.title.toLowerCase().includes(query) || c.teacher.toLowerCase().includes(query)));
  return (
    <>
      <h1 className={m.h1}>الدورات</h1>
      <section className={m.resume}>
        <span>
          الدرس {number}: <b>{next.title}</b> · <span className={m.num}>{mmss(next.duration)}</span>
        </span>
        <button type="button" className={m.primary} onClick={onStart}>
          {action}
        </button>
      </section>
      <div className={m.toolbar}>
        <div className={m.filters} role="group" aria-label="الموضوع">
          {(['الكل', 'برمجة', 'تصميم', 'بيانات'] as const).map((t) => (
            <button type="button" key={t} aria-pressed={topic === t} onClick={() => setTopic(t)}>
              {t}
            </button>
          ))}
        </div>
        <input className={`${m.input} ${m.search}`} type="search" aria-label="بحث بالدورة أو المدرّس" placeholder="بحث بالدورة أو المدرّس" value={q} onChange={(e) => setQ(e.target.value)} />
      </div>
      {list.length === 0 ? (
        <div className={m.empty}>
          <p>لا دورات مطابقة.</p>
          <button type="button" className={m.button} onClick={() => (setQ(''), setTopic('الكل'))}>
            مسح البحث
          </button>
        </div>
      ) : (
        <div className={m.timetable}>
          <div className={m.timeHead} aria-hidden="true">
            <span>الموضوع</span>
            <span>الدورة</span>
            <span>المدرّس</span>
            <span>المستوى</span>
            <span>المدة</span>
            <span>الحالة</span>
          </div>
          {list.map((c) =>
            courseLink(
              c,
              <>
                <span className={`${m.topic} ${topicFill[c.topic]}`}>{c.topic}</span>
                <b className={m.cTitle}>{c.title}</b>
                <span className={m.cTeacher}>{c.teacher}</span>
                <span className={m.cLevel}>{c.level}</span>
                <span className={m.cTime}>{c.hours}</span>
                <span className={m.cStatus}>{c.live ? <Status t="ok">متاحة</Status> : <Status t="warn">الافتتاح: {expected(c)}</Status>}</span>
              </>,
              m.timeRow,
            ),
          )}
        </div>
      )}
    </>
  );
}

function Reminder({ onDownload }: { onDownload: (time: string, days: number[]) => void }) {
  const [time, setTime] = useState('19:00');
  const [days, setDays] = useState<number[]>([1, 3]);
  return (
    <form
      className={m.reminder}
      onSubmit={(e) => {
        e.preventDefault();
        if (time && days.length) onDownload(time, days);
      }}
    >
      <h2 className={m.h2}>موعد الدراسة</h2>
      <label className={m.timeField}>
        الوقت <input type="time" className={m.input} value={time} onChange={(e) => setTime(e.target.value)} />
      </label>
      <div className={m.weekPick} role="group" aria-label="أيام التذكير">
        {WEEK.map((d, i) => (
          <button type="button" key={d.ics} aria-pressed={days.includes(i)} onClick={() => setDays(days.includes(i) ? days.filter((x) => x !== i) : [...days, i])}>
            {d.name}
          </button>
        ))}
      </div>
      {!days.length && <p className={m.meta}>اختر يوماً واحداً على الأقل.</p>}
      <button className={m.button} disabled={!time || !days.length}>
        إضافة للتقويم
      </button>
    </form>
  );
}

interface PlayerProps {
  lesson: Lesson;
  start: number;
  heard: number[];
  notes: Note[];
  onProgress: (t: number, heard: number[]) => void;
  onWatched: () => void;
  onAddNote: (at: number, text: string) => void;
  onRemoveNote: (id: string) => void;
  onRestoreNote: (note: Note) => void;
  onCopyNotes: () => void;
}

function Player({ lesson, start, heard, notes, onProgress, onWatched, onAddNote, onRemoveNote, onRestoreNote, onCopyNotes }: PlayerProps) {
  const [time, setTime] = useState(start >= lesson.duration ? 0 : start);
  const [playing, setPlaying] = useState(false);
  const [speed, setSpeed] = useState(1);
  const [note, setNote] = useState('');
  const [removed, setRemoved] = useState<Note | null>(null);
  // seconds actually played; seeking adds nothing
  const played = useRef(new Set(heard));
  const latest = useRef(time);
  latest.current = time;
  useEffect(() => {
    if (!playing) return;
    const timer = setInterval(() => {
      const from = latest.current;
      const to = Math.min(lesson.duration, from + speed / 4);
      for (let x = Math.floor(from) + 1; x <= Math.floor(to); x++) played.current.add(x);
      latest.current = to;
      setTime(to);
    }, 250);
    return () => clearInterval(timer);
  }, [playing, speed, lesson.duration]);
  const sec = Math.floor(time);
  useEffect(() => {
    if (!playing) return;
    if (sec % 5 === 0 || sec >= lesson.duration) onProgress(sec, [...played.current]);
    if (played.current.size >= lesson.duration * 0.9) onWatched();
    if (sec >= lesson.duration) setPlaying(false);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [sec]);
  useEffect(() => () => onProgress(Math.floor(latest.current), [...played.current]), []); // eslint-disable-line react-hooks/exhaustive-deps

  const toggle = () => {
    if (!playing && time >= lesson.duration) setTime(0);
    setPlaying(!playing);
  };

  const slide = [...lesson.slides].reverse().find((x) => x.at <= time) ?? lesson.slides[0];
  return (
    <>
      <div className={m.player}>
        <div className={m.stage} onClick={toggle}>
          <small className={m.num}>
            {lesson.slides.indexOf(slide) + 1} / {lesson.slides.length}
          </small>
          <h2 className={m.h2}>{slide.title}</h2>
          {slide.body && <p>{slide.body}</p>}
          {slide.code && <pre className={m.code}>{slide.code}</pre>}
        </div>
        <div className={m.controls}>
          <button type="button" className={m.playBtn} onClick={toggle} aria-label={playing ? 'إيقاف مؤقت' : 'تشغيل'}>
            <Icon name={playing ? 'pause' : 'play'} />
          </button>
          <input type="range" min={0} max={lesson.duration} value={time} onChange={(e) => setTime(Number(e.target.value))} aria-label="موضع الدرس" className={m.seek} />
          <span className={m.num}>
            {mmss(time)} / {mmss(lesson.duration)}
          </span>
          <select className={m.speed} value={speed} onChange={(e) => setSpeed(Number(e.target.value))} aria-label="سرعة التشغيل">
            {[1, 1.25, 1.5, 2].map((v) => (
              <option key={v} value={v}>
                {v}×
              </option>
            ))}
          </select>
        </div>
      </div>
      <section className={m.notes}>
        <h2 className={m.h2}>ملاحظاتي</h2>
        <form
          className={m.noteForm}
          onSubmit={(e) => {
            e.preventDefault();
            if (!note.trim()) return;
            onAddNote(sec, note.trim());
            setNote('');
          }}
        >
          <input className={m.input} aria-label={`ملاحظة عند ${mmss(sec)}`} placeholder={`ملاحظة عند ${mmss(sec)}`} value={note} onChange={(e) => setNote(e.target.value)} />
          <button className={m.button} disabled={!note.trim()}>
            احفظ
          </button>
        </form>
        <ul className={m.rows}>
          {[...notes]
            .sort((a, b) => a.at - b.at)
            .map((n) => (
              <li key={n.id}>
                <button type="button" className={m.textBtn} onClick={() => setTime(n.at)} aria-label={`انتقل إلى ${mmss(n.at)}`}>
                  {mmss(n.at)}
                </button>
                <span className={m.grow}>{n.text}</span>
                <button type="button" className={m.textBtn} onClick={() => (onRemoveNote(n.id), setRemoved(n))}>
                  حذف
                </button>
              </li>
            ))}
        </ul>
        {removed && (
          <p className={m.undo} role="status">
            حُذفت الملاحظة.
            <button type="button" className={m.textBtn} onClick={() => (onRestoreNote(removed), setRemoved(null))}>
              تراجع
            </button>
          </p>
        )}
        {notes.length > 0 && (
          <button type="button" className={m.textBtn} onClick={onCopyNotes}>
            نسخ الكل
          </button>
        )}
      </section>
    </>
  );
}

const letters = ['أ', 'ب', 'ج', 'د'];

function ExerciseCard({ exercise, number, passed, doneAt, onPass }: { exercise: Exercise; number: number; passed: boolean; doneAt?: string; onPass: () => void }) {
  const [choice, setChoice] = useState<number | null>(passed && exercise.kind === 'choice' ? exercise.answer : null);
  const [text, setText] = useState(passed && exercise.kind === 'fill' ? exercise.accept[0] : '');
  const [result, setResult] = useState<null | boolean>(passed ? true : null);
  const check = () => {
    const ok = exercise.kind === 'choice' ? choice === exercise.answer : exercise.accept.some((a) => normalize(a) === normalize(text));
    setResult(ok);
    if (ok && !passed) onPass();
  };
  const mark = result === null ? null : <span className={result ? m.tick : m.cross} aria-hidden="true">{result ? '✓' : '✗'}</span>;
  return (
    <section className={m.exercise}>
      <Margin n={number} done={passed} at={doneAt} />
      <div className={m.answer}>
        <h2 className={m.h2}>تمرين</h2>
        <p>{exercise.prompt}</p>
        {exercise.kind === 'choice' ? (
          <>
            <pre className={m.code}>{exercise.code}</pre>
            <fieldset className={m.options}>
              <legend className={m.srOnly}>اختر إجابة</legend>
              {exercise.options.map((o, i) => (
                <label key={o}>
                  <input type="radio" name="answer" checked={choice === i} onChange={() => (setChoice(i), setResult(null))} />
                  <b>{letters[i]}</b>
                  <span>{o}</span>
                  {choice === i && mark}
                </label>
              ))}
            </fieldset>
          </>
        ) : (
          <div className={m.fill}>
            <pre className={m.code}>
              {exercise.before}
              <input aria-label="الجزء الناقص" value={text} onChange={(e) => (setText(e.target.value), setResult(null))} onKeyDown={(e) => e.key === 'Enter' && check()} />
              {exercise.after}
            </pre>
            {mark}
          </div>
        )}
        <div className={m.actions}>
          <button type="button" className={m.primary} onClick={check} disabled={exercise.kind === 'choice' ? choice === null : !text.trim()}>
            تحقّق
          </button>
          <span role="status">
            {result === true && <Status t="ok">صحيح</Status>}
            {result === false && <Status t="bad">الإجابة غير صحيحة. راجع الدقيقة {mmss(exercise.review)}</Status>}
          </span>
        </div>
        {result === true && <p className={m.meta}>{exercise.why}</p>}
      </div>
    </section>
  );
}

function Discussion({ comments, onAdd }: { comments: Comment[]; onAdd: (text: string) => void }) {
  const [text, setText] = useState('');
  return (
    <section className={m.discussion}>
      <h2 className={m.h2}>النقاش ({comments.length})</h2>
      <ul className={m.rows}>
        {comments.map((c) => (
          <li key={c.id}>
            <div className={m.grow}>
              <p className={m.byline}>
                <b>{c.author}</b>
                {c.teacher && <Status t="info">المدرّس</Status>}
                {c.pending && <Status t="warn">بانتظار الرد</Status>}
                <span className={m.meta}>{shortDate(c.at)}</span>
              </p>
              <p>{c.text}</p>
            </div>
          </li>
        ))}
        {comments.length === 0 && <li className={m.meta}>لا أسئلة على هذا الدرس بعد.</li>}
      </ul>
      <form
        className={m.ask}
        onSubmit={(e) => {
          e.preventDefault();
          if (!text.trim()) return;
          onAdd(text.trim());
          setText('');
        }}
      >
        <textarea className={m.ruled} rows={3} aria-label="سؤالك عن هذا الدرس" placeholder="سؤالك عن هذا الدرس" value={text} onChange={(e) => setText(e.target.value)} />
        <button className={m.button} disabled={!text.trim()}>
          نشر
        </button>
      </form>
    </section>
  );
}

function Certificate({ remaining, cert, onIssue, onCopy }: { remaining: ReactNode[]; cert: { name: string; date: string } | null; onCopy: (text: string) => void; onIssue: (name: string) => void }) {
  const [name, setName] = useState('');
  const code = cert ? certCode(cert.name, cert.date) : '';
  const length = `${Math.round(totalSeconds / 60)} دقيقة`;
  return (
    <>
      <h1 className={m.h1}>الشهادات</h1>
      {remaining.length > 0 ? (
        <section>
          <p>بقي {arCount(remaining.length, 'درس واحد', 'درسان', 'دروس', 'درساً')} لتحصل على شهادة «أساسيات JavaScript».</p>
          <div className={m.remaining}>{remaining}</div>
        </section>
      ) : !cert ? (
        <form
          className={m.issue}
          onSubmit={(e) => {
            e.preventDefault();
            if (name.trim().length > 2) onIssue(name.trim());
          }}
        >
          <label htmlFor="cert-name">أكملت الدورة. اكتب اسمك كما تريده على الشهادة</label>
          <div>
            <input id="cert-name" className={m.input} value={name} onChange={(e) => setName(e.target.value)} />
            <button className={m.primary} disabled={name.trim().length < 3}>
              إصدار الشهادة
            </button>
          </div>
        </form>
      ) : (
        <>
          <div className={m.cert}>
            <b className={m.certBrand}>منهل</b>
            <h2>شهادة إتمام</h2>
            <p>تشهد منصة منهل بأن</p>
            <strong className={m.certName}>{cert.name}</strong>
            <p>
              أتمّ دورة «أساسيات JavaScript» ({length}) بتاريخ {longDate(cert.date)}
            </p>
            <p className={m.certCode}>
              رمز التحقق: <b dir="ltr">{code}</b>
            </p>
          </div>
          <div className={m.actions}>
            <button type="button" className={m.primary} onClick={() => window.print()}>
              طباعة / حفظ PDF
            </button>
            <button type="button" className={m.textBtn} onClick={() => onCopy(`شهادة إتمام من منهل\nالاسم: ${cert.name}\nالدورة: أساسيات JavaScript\nالتاريخ: ${longDate(cert.date)}\nالمدة: ${length}\nالرمز: ${code}`)}>
              نسخ للواتساب
            </button>
          </div>
        </>
      )}
    </>
  );
}
