import { useEffect, useMemo, useRef, useState } from 'react';
import { shortDate, todayIso, uid, usePersisted, useToast } from '../kit';
import { AppLayout, Avatar, Bar, PageHead, s, Stat, Tag, Toast } from '../ui';

/* ───────── المحتوى التجريبي: دورة واحدة كاملة ───────── */
type Exercise =
  | { kind: 'choice'; prompt: string; code: string; options: string[]; answer: number; why: string }
  | { kind: 'fill'; prompt: string; before: string; after: string; accept: string[]; why: string };

interface Lesson {
  id: string;
  title: string;
  /** المدة بالثواني */
  duration: number;
  slides: { at: number; title: string; body: string; code?: string }[];
  exercise: Exercise;
}
interface Unit {
  title: string;
  lessons: Lesson[];
}

const course: { title: string; units: Unit[] } = {
  title: 'أساسيات JavaScript',
  units: [
    {
      title: 'الوحدة 1 · المتغيرات والأنواع',
      lessons: [
        {
          id: 'l1',
          title: 'let و const',
          duration: 240,
          slides: [
            { at: 0, title: 'لماذا نحتاج المتغيرات؟', body: 'المتغير اسم نحفظ تحته قيمة لنستخدمها لاحقاً.' },
            { at: 60, title: 'const للقيم الثابتة', body: 'استخدم const افتراضياً: لا يمكن إعادة الإسناد إليه.', code: "const city = 'دمشق';" },
            { at: 130, title: 'let للقيم المتغيرة', body: 'عندما تتغير القيمة لاحقاً نستخدم let.', code: 'let count = 0;\ncount = count + 1;' },
            { at: 200, title: 'الخلاصة', body: 'ابدأ بـconst، وانتقل إلى let فقط عند الحاجة. تجنّب var.' },
          ],
          exercise: { kind: 'choice', prompt: 'ماذا يحدث عند تنفيذ هذا الكود؟', code: 'const x = 5;\nx = 6;\nconsole.log(x);', options: ['يطبع 6', 'يطبع 5', 'خطأ TypeError', 'يطبع undefined'], answer: 2, why: 'لا يمكن إعادة الإسناد إلى متغير const، فيرمي المحرك TypeError.' },
        },
        {
          id: 'l2',
          title: 'الأنواع الأساسية',
          duration: 300,
          slides: [
            { at: 0, title: 'سبعة أنواع أولية', body: 'string, number, boolean, null, undefined, bigint, symbol.' },
            { at: 90, title: 'typeof', body: 'يخبرك typeof بنوع القيمة.', code: "typeof 'مرحبا'  // 'string'\ntypeof 42       // 'number'" },
            { at: 190, title: 'مفاجأة null', body: "typeof null يعيد 'object' — خطأ تاريخي في اللغة بقي للتوافق." },
          ],
          exercise: { kind: 'fill', prompt: 'أكمل الكود ليطبع نوع المتغير age:', before: 'const age = 30;\nconsole.log(', after: ' age);', accept: ['typeof'], why: 'typeof معامل يسبق القيمة ويعيد نوعها كنص.' },
        },
      ],
    },
    {
      title: 'الوحدة 2 · الدوال',
      lessons: [
        {
          id: 'l3',
          title: 'تعريف الدوال',
          duration: 280,
          slides: [
            { at: 0, title: 'الدالة وصفة قابلة لإعادة الاستخدام', body: 'نكتب الخطوات مرة ونستدعيها متى شئنا.' },
            { at: 80, title: 'التصريح', body: '', code: 'function greet(name) {\n  return `أهلاً ${name}`;\n}' },
            { at: 170, title: 'الدوال السهمية', body: 'صيغة مختصرة شائعة في الكود الحديث.', code: 'const square = (n) => n * n;' },
          ],
          exercise: { kind: 'fill', prompt: 'أكمل الدالة لتعيد مجموع العددين:', before: 'const add = (a, b) => ', after: ';', accept: ['a+b', 'b+a'], why: 'الدالة السهمية بتعبير واحد تعيد قيمته مباشرة دون return.' },
        },
        {
          id: 'l4',
          title: 'النطاق والإغلاق',
          duration: 330,
          slides: [
            { at: 0, title: 'النطاق', body: 'المتغير المعرّف داخل كتلة لا يُرى خارجها.' },
            { at: 110, title: 'الإغلاق (Closure)', body: 'الدالة تتذكر المتغيرات المحيطة بها حتى بعد انتهاء تنفيذ الدالة الخارجية.', code: 'function counter() {\n  let n = 0;\n  return () => ++n;\n}' },
            { at: 240, title: 'استخدام عملي', body: 'الإغلاق أساس العدادات، الذاكرة المؤقتة، وكثير من أنماط React.' },
          ],
          exercise: { kind: 'choice', prompt: 'ماذا يطبع هذا الكود؟', code: 'function counter() {\n  let n = 0;\n  return () => ++n;\n}\nconst next = counter();\nnext(); next();\nconsole.log(next());', options: ['1', '2', '3', '0'], answer: 2, why: 'كل استدعاء يزيد n المحفوظ في الإغلاق: 1 ثم 2 ثم 3.' },
        },
      ],
    },
    {
      title: 'الوحدة 3 · المصفوفات',
      lessons: [
        {
          id: 'l5',
          title: 'map و filter',
          duration: 310,
          slides: [
            { at: 0, title: 'تحويل كل عنصر', body: 'map تعيد مصفوفة جديدة بنفس الطول.', code: '[1, 2, 3].map((n) => n * 2) // [2, 4, 6]' },
            { at: 120, title: 'تصفية العناصر', body: 'filter تبقي العناصر التي يعيد الشرط لها true.', code: '[1, 2, 3, 4].filter((n) => n % 2 === 0) // [2, 4]' },
            { at: 230, title: 'الربط بينهما', body: 'يمكن سلسلة الدوال: صفِّ ثم حوّل.' },
          ],
          exercise: { kind: 'fill', prompt: 'أكمل لتحصل على الأعداد الأكبر من 10 فقط:', before: 'const big = nums.', after: '((n) => n > 10);', accept: ['filter'], why: 'filter تبقي العناصر التي يتحقق فيها الشرط.' },
        },
      ],
    },
  ],
};
const lessons = course.units.flatMap((u) => u.lessons);

interface Progress {
  position: number;
  watched: boolean;
  passed: boolean;
}
interface Comment {
  id: string;
  lesson: string;
  author: string;
  text: string;
  at: string;
  teacher?: boolean;
}
const seedComments: Comment[] = [
  { id: 'c1', lesson: 'l1', author: 'مها', text: 'هل يمكن تعديل خصائص كائن معرّف بـconst؟', at: todayIso() },
  { id: 'c2', lesson: 'l1', author: 'أ. وسيم (المدرّس)', text: 'نعم، const يمنع إعادة الإسناد فقط وليس تعديل محتوى الكائن.', at: todayIso(), teacher: true },
  { id: 'c3', lesson: 'l4', author: 'كريم', text: 'الإغلاق صار واضحاً بعد مثال العداد، شكراً!', at: todayIso() },
];

type Tab = 'course' | 'lesson' | 'certificate';
const mmss = (t: number) => `${Math.floor(t / 60)}:${String(Math.floor(t % 60)).padStart(2, '0')}`;
const normalize = (v: string) => v.replace(/\s+/g, '').replace(/;$/, '');

/** رمز تحقق ثابت من الاسم وتاريخ الإتمام */
function certCode(name: string, date: string) {
  let h = 2166136261;
  for (const c of `${name}|${date}|manhal-js`) h = Math.imul(h ^ c.charCodeAt(0), 16777619) >>> 0;
  return `MNH-${h.toString(36).toUpperCase().padStart(7, '0').slice(0, 7)}`;
}

export default function Manhal() {
  const [tab, setTab] = useState<Tab>('course');
  const [current, setCurrent] = usePersisted('manhal:current', 'l1');
  const [progress, setProgress] = usePersisted<Record<string, Progress>>('manhal:progress', { l1: { position: 0, watched: false, passed: false } });
  const [comments, setComments] = usePersisted('manhal:comments', seedComments);
  const [cert, setCert] = usePersisted<{ name: string; date: string } | null>('manhal:cert', null);
  const [toast, show] = useToast();

  const p = (id: string): Progress => progress[id] ?? { position: 0, watched: false, passed: false };
  const done = (id: string) => p(id).watched && p(id).passed;
  const doneCount = lessons.filter((l) => done(l.id)).length;
  const pct = (doneCount / lessons.length) * 100;
  const update = (id: string, patch: Partial<Progress>) => setProgress((all) => ({ ...all, [id]: { ...(all[id] ?? { position: 0, watched: false, passed: false }), ...patch } }));
  const lesson = lessons.find((l) => l.id === current)!;
  const index = lessons.indexOf(lesson);

  const open = (id: string) => {
    setCurrent(id);
    setTab('lesson');
  };

  return (
    <>
      <AppLayout<Tab>
        current={tab}
        onNav={setTab}
        nav={[
          { id: 'course', label: 'الدورة' },
          { id: 'lesson', label: 'الدرس الحالي' },
          { id: 'certificate', label: 'الشهادة' },
        ]}
        note={
          <>
            تقدّمك: {doneCount}/{lessons.length} دروس
            <span style={{ display: 'block', marginTop: 6 }}>
              <Bar value={pct} />
            </span>
          </>
        }
      >
        {tab === 'course' && (
          <>
            <PageHead title={course.title} sub="دروس قصيرة لا تتجاوز ست دقائق، يتبع كل درس تمرين يُصحَّح فوراً." />
            <div className={s.stats}>
              <Stat label="التقدّم" value={`${Math.round(pct)}%`} />
              <Stat label="دروس مكتملة" value={`${doneCount}/${lessons.length}`} />
              <Stat label="مدة الدورة" value={mmss(lessons.reduce((a, l) => a + l.duration, 0))} note="دقيقة" />
            </div>
            {course.units.map((u) => (
              <div key={u.title} className={s.card}>
                <h3>{u.title}</h3>
                <ul className={s.list}>
                  {u.lessons.map((l) => {
                    const st = p(l.id);
                    return (
                      <li key={l.id}>
                        <span className={s.avatar} style={{ background: done(l.id) ? 'var(--forest-light)' : 'var(--charcoal)' }}>
                          {done(l.id) ? '✓' : lessons.indexOf(l) + 1}
                        </span>
                        <div className={s.grow}>
                          <b>{l.title}</b>
                          <div className={`${s.small} ${s.muted}`}>
                            <span className={s.num}>{mmss(l.duration)}</span>
                            {st.position > 0 && !st.watched && ` · توقفت عند ${mmss(st.position)}`}
                          </div>
                        </div>
                        <div className={s.row}>
                          {st.watched && <Tag t="ok">مُشاهد</Tag>}
                          {st.passed && <Tag t="ok">التمرين ✓</Tag>}
                          <button className={`${s.btn} ${s.sm}`} onClick={() => open(l.id)}>
                            {st.position > 0 && !done(l.id) ? 'متابعة' : done(l.id) ? 'مراجعة' : 'ابدأ'}
                          </button>
                        </div>
                      </li>
                    );
                  })}
                </ul>
              </div>
            ))}
          </>
        )}

        {tab === 'lesson' && (
          <>
            <PageHead title={`${index + 1}. ${lesson.title}`} sub={course.units.find((u) => u.lessons.includes(lesson))!.title}>
              <button className={s.btn} disabled={index === 0} onClick={() => setCurrent(lessons[index - 1].id)}>
                → السابق
              </button>
              <button className={s.btn} disabled={index === lessons.length - 1} onClick={() => setCurrent(lessons[index + 1].id)}>
                التالي ←
              </button>
            </PageHead>
            <Player
              key={lesson.id}
              lesson={lesson}
              start={p(lesson.id).position}
              onProgress={(position) => update(lesson.id, { position })}
              onWatched={() => {
                if (!p(lesson.id).watched) {
                  update(lesson.id, { watched: true });
                  show('أنهيت مشاهدة الدرس — حلّ التمرين لإكماله');
                }
              }}
            />
            <ExerciseCard
              key={`ex-${lesson.id}`}
              exercise={lesson.exercise}
              passed={p(lesson.id).passed}
              onPass={() => {
                update(lesson.id, { passed: true });
                show(p(lesson.id).watched ? 'أحسنت! اكتمل الدرس' : 'إجابة صحيحة — أكمل المشاهدة لإنهاء الدرس');
              }}
            />
            <Discussion
              comments={comments.filter((c) => c.lesson === lesson.id)}
              onAdd={(text) => setComments((all) => [...all, { id: uid(), lesson: lesson.id, author: 'أنت', text, at: todayIso() }])}
            />
          </>
        )}

        {tab === 'certificate' && <Certificate complete={doneCount === lessons.length} remaining={lessons.length - doneCount} cert={cert} onIssue={(name) => setCert({ name, date: todayIso() })} />}
      </AppLayout>
      <Toast toast={toast} />
    </>
  );
}

/** مشغّل الدرس: شرائح مؤقتة بمدة الفيديو، يحفظ موضع التوقف. */
function Player({ lesson, start, onProgress, onWatched }: { lesson: Lesson; start: number; onProgress: (t: number) => void; onWatched: () => void }) {
  const [time, setTime] = useState(start >= lesson.duration ? 0 : start);
  const [playing, setPlaying] = useState(false);
  const [speed, setSpeed] = useState(4);

  useEffect(() => {
    if (!playing) return;
    const timer = setInterval(() => setTime((t) => Math.min(lesson.duration, t + speed / 4)), 250);
    return () => clearInterval(timer);
  }, [playing, speed, lesson.duration]);

  useEffect(() => {
    if (Math.floor(time) % 5 === 0 || time >= lesson.duration) onProgress(Math.floor(time));
    if (time >= lesson.duration * 0.9) onWatched();
    if (time >= lesson.duration) setPlaying(false);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [Math.floor(time)]);

  // حفظ الموضع عند مغادرة الدرس
  const latest = useRef(time);
  latest.current = time;
  useEffect(() => () => onProgress(Math.floor(latest.current)), []); // eslint-disable-line react-hooks/exhaustive-deps

  const slide = [...lesson.slides].reverse().find((x) => x.at <= time) ?? lesson.slides[0];
  return (
    <div className={s.card} style={{ padding: 0, overflow: 'hidden' }}>
      <div
        style={{ minHeight: 'clamp(220px, 34vh, 340px)', display: 'grid', alignContent: 'center', gap: 12, padding: '1.5rem 2rem', background: 'linear-gradient(135deg, #260f14, #4a151e 50%, #988561)', color: '#edebe0', cursor: 'pointer' }}
        onClick={() => setPlaying(!playing)}
      >
        <small style={{ color: '#b9a779', letterSpacing: 1 }} dir="ltr">
          {lesson.slides.indexOf(slide) + 1} / {lesson.slides.length}
        </small>
        <h3 style={{ fontSize: 'clamp(1.2rem, 3vw, 1.8rem)', fontWeight: 800, color: '#fff' }}>{slide.title}</h3>
        {slide.body && <p style={{ opacity: 0.85, maxWidth: 560 }}>{slide.body}</p>}
        {slide.code && (
          <pre dir="ltr" style={{ margin: 0, padding: '10px 14px', borderRadius: 10, background: 'rgb(0 0 0 / .35)', fontSize: '0.9rem', textAlign: 'left', overflowX: 'auto' }}>
            {slide.code}
          </pre>
        )}
      </div>
      <div className={s.row} style={{ padding: '10px 14px', flexWrap: 'nowrap' }}>
        <button className={`${s.btnPrimary} ${s.sm}`} onClick={() => setPlaying(!playing)} aria-label={playing ? 'إيقاف مؤقت' : 'تشغيل'} style={{ minWidth: 64 }}>
          {playing ? '❚❚' : time >= lesson.duration ? '↺' : '▶'}
        </button>
        <input
          type="range"
          min={0}
          max={lesson.duration}
          value={time}
          onChange={(e) => setTime(Number(e.target.value))}
          aria-label="موضع الدرس"
          style={{ flex: 1, accentColor: 'var(--accent)', direction: 'ltr' }}
        />
        <span className={`${s.num} ${s.small}`}>
          {mmss(time)} / {mmss(lesson.duration)}
        </span>
        <select className={s.input} style={{ width: 'auto', padding: '0.2rem 0.4rem' }} value={speed} onChange={(e) => setSpeed(Number(e.target.value))} aria-label="سرعة التشغيل">
          <option value={4}>1×</option>
          <option value={8}>2×</option>
          <option value={40}>10×</option>
        </select>
      </div>
    </div>
  );
}

function ExerciseCard({ exercise, passed, onPass }: { exercise: Exercise; passed: boolean; onPass: () => void }) {
  const [choice, setChoice] = useState<number | null>(null);
  const [text, setText] = useState('');
  const [result, setResult] = useState<null | boolean>(passed ? true : null);

  const check = () => {
    const ok = exercise.kind === 'choice' ? choice === exercise.answer : exercise.accept.some((a) => normalize(a) === normalize(text));
    setResult(ok);
    if (ok && !passed) onPass();
  };

  return (
    <div className={s.card}>
      <div className={s.cardHead}>
        <h3>تمرين</h3>
        {passed && <Tag t="ok">محلول</Tag>}
      </div>
      <p style={{ marginBottom: 10 }}>{exercise.prompt}</p>
      {exercise.kind === 'choice' ? (
        <>
          <pre dir="ltr" style={codeStyle}>
            {exercise.code}
          </pre>
          <div className={s.grid} style={{ gridTemplateColumns: 'repeat(auto-fit, minmax(140px, 1fr))', gap: 8, marginTop: 10 }}>
            {exercise.options.map((o, i) => (
              <button key={o} className={choice === i ? s.btnPrimary : s.btn} onClick={() => (setChoice(i), setResult(null))}>
                {o}
              </button>
            ))}
          </div>
        </>
      ) : (
        <pre dir="ltr" style={{ ...codeStyle, display: 'flex', flexWrap: 'wrap', alignItems: 'center', whiteSpace: 'pre' }}>
          <span>{exercise.before}</span>
          <input
            aria-label="الجزء الناقص"
            value={text}
            onChange={(e) => (setText(e.target.value), setResult(null))}
            onKeyDown={(e) => e.key === 'Enter' && check()}
            style={{ width: 110, font: 'inherit', background: 'rgb(255 255 255 / .1)', color: 'inherit', border: '1px dashed currentColor', borderRadius: 6, padding: '0 6px', margin: '0 4px' }}
          />
          <span>{exercise.after}</span>
        </pre>
      )}
      <div className={s.row} style={{ marginTop: 12 }}>
        <button className={s.btnPrimary} onClick={check} disabled={exercise.kind === 'choice' ? choice === null : !text.trim()}>
          تحقّق
        </button>
        {result === true && <Tag t="ok">صحيح ✓</Tag>}
        {result === false && <Tag t="bad">ليست الإجابة الصحيحة، حاول مجدداً</Tag>}
      </div>
      {result === true && <p className={`${s.muted} ${s.small}`} style={{ marginTop: 8 }}>{exercise.why}</p>}
    </div>
  );
}

const codeStyle = { margin: 0, padding: '12px 16px', borderRadius: 10, background: '#161616', color: '#edebe0', fontSize: '0.9rem', textAlign: 'left' as const, overflowX: 'auto' as const };

function Discussion({ comments, onAdd }: { comments: Comment[]; onAdd: (text: string) => void }) {
  const [text, setText] = useState('');
  return (
    <div className={s.card}>
      <h3>النقاش ({comments.length})</h3>
      <ul className={s.list}>
        {comments.map((c) => (
          <li key={c.id} style={{ alignItems: 'flex-start' }}>
            <Avatar name={c.author} />
            <div className={s.grow}>
              <b>{c.author}</b> {c.teacher && <Tag t="info">مدرّس</Tag>} <span className={`${s.small} ${s.muted}`}>{shortDate(c.at)}</span>
              <p>{c.text}</p>
            </div>
          </li>
        ))}
        {comments.length === 0 && <li className={s.muted}>لا أسئلة بعد. كن أول من يسأل.</li>}
      </ul>
      <form
        className={s.row}
        style={{ marginTop: 10, flexWrap: 'nowrap' }}
        onSubmit={(e) => {
          e.preventDefault();
          if (!text.trim()) return;
          onAdd(text.trim());
          setText('');
        }}
      >
        <input className={s.input} placeholder="اكتب سؤالك أو تعليقك…" value={text} onChange={(e) => setText(e.target.value)} />
        <button className={s.btnPrimary} disabled={!text.trim()}>
          نشر
        </button>
      </form>
    </div>
  );
}

function Certificate({ complete, remaining, cert, onIssue }: { complete: boolean; remaining: number; cert: { name: string; date: string } | null; onIssue: (name: string) => void }) {
  const [name, setName] = useState('');
  const [verify, setVerify] = useState('');
  const code = useMemo(() => (cert ? certCode(cert.name, cert.date) : ''), [cert]);
  const verified = verify.trim() ? verify.trim().toUpperCase() === code : null;

  return (
    <>
      <PageHead title="شهادة الإتمام" sub="تصدر عند إكمال كل الدروس والتمارين، ولها رمز يمكن لأي جهة التحقق منه." />
      {!complete ? (
        <div className={s.empty}>
          بقي {remaining} {remaining === 1 ? 'درس' : 'دروس'} لتحصل على الشهادة.
        </div>
      ) : !cert ? (
        <form
          className={`${s.card} ${s.stack}`}
          onSubmit={(e) => {
            e.preventDefault();
            if (name.trim().length > 2) onIssue(name.trim());
          }}
        >
          <p>أكملت الدورة! اكتب اسمك كما تريده على الشهادة:</p>
          <input className={s.input} value={name} onChange={(e) => setName(e.target.value)} />
          <button className={s.btnPrimary} disabled={name.trim().length < 3}>
            إصدار الشهادة
          </button>
        </form>
      ) : (
        <div
          style={{ position: 'relative', padding: 'clamp(1.5rem, 5vw, 3rem)', borderRadius: 18, background: '#edebe0', color: '#002623', border: '10px double #988561', textAlign: 'center', display: 'grid', gap: 10 }}
        >
          <small style={{ letterSpacing: 2, color: '#988561' }}>منصة منهل</small>
          <h3 style={{ fontSize: 'clamp(1.4rem, 4vw, 2.2rem)', fontWeight: 800 }}>شهادة إتمام</h3>
          <p>تشهد منصة منهل بأن</p>
          <strong style={{ fontSize: 'clamp(1.3rem, 4vw, 2rem)', color: '#6b1f2a' }}>{cert.name}</strong>
          <p>
            أتمّ دورة «{course.title}» بنجاح بتاريخ <span dir="ltr">{cert.date}</span>
          </p>
          <p style={{ fontSize: '0.85rem', opacity: 0.75 }}>
            رمز التحقق: <b dir="ltr">{code}</b>
          </p>
        </div>
      )}
      <div className={s.card}>
        <h3>التحقق من شهادة</h3>
        <div className={s.row} style={{ flexWrap: 'nowrap' }}>
          <input className={s.input} dir="ltr" placeholder="MNH-XXXXXXX" value={verify} onChange={(e) => setVerify(e.target.value)} />
        </div>
        {verified === true && cert && (
          <p style={{ marginTop: 8 }}>
            <Tag t="ok">شهادة صالحة</Tag> باسم {cert.name} · {cert.date}
          </p>
        )}
        {verified === false && (
          <p style={{ marginTop: 8 }}>
            <Tag t="bad">لا توجد شهادة بهذا الرمز</Tag>
          </p>
        )}
      </div>
    </>
  );
}
