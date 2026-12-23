import '@fontsource/cairo/400.css';
import '@fontsource/cairo/600.css';
import '@fontsource/cairo/700.css';
import '@fontsource/cairo/900.css';
import '@fontsource/lalezar/400.css';
import { useCallback, useEffect, useRef, useState, type CSSProperties, type FormEvent, type ReactNode } from 'react';
import { arCount, Empty, usePending } from '../gulf';
import { Icon } from '../icons';
import { uid, usePersisted, useRoute, useTitle, useToast } from '../kit';
import { Dialog, Link, s, Toast } from '../ui';
import x from './mashhad.module.css';

const PAGES = ['profiles', 'browse', 'title', 'watch', 'list'] as const;
type Page = (typeof PAGES)[number];
type Go = (p: Page, param?: string) => void;
type Href = (p: Page, param?: string) => string;
type Nav = { go: Go; href: Href };

/* ───────── البيانات (كلها متخيلة) ───────── */
type Scene = 'moon' | 'dunes' | 'sea' | 'city' | 'peaks' | 'orbit';

interface Show {
  id: string;
  name: string;
  kind: 'series' | 'film';
  genre: string;
  year: number;
  age: 'all' | '13' | '16';
  match: number;
  scene: Scene;
  hue: number;
  tagline: string;
  plot: string;
  cast: string[];
  seasons: string[][];
  minutes: number;
}

const SHOWS: Show[] = [
  {
    id: 'lighthouse', name: 'منارة الشمال', kind: 'series', genre: 'غموض', year: 2026, age: '13', match: 97, scene: 'sea', hue: 196,
    tagline: 'الضوء ينطفئ كل ليلة في الساعة نفسها.',
    plot: 'تعود مهندسة اتصالات إلى بلدة ساحلية لتصلح منارة مهجورة، فتكتشف أن انطفاءها المتكرر رسالة من شخص اختفى قبل عشرين عاماً.',
    cast: ['لجين العتيبي', 'فراس الدوسري', 'مها الشمري'],
    seasons: [
      ['العودة', 'إشارة ثالثة', 'دفتر الحارس', 'المدّ العالي', 'غرفة المولّد', 'آخر وميض'],
      ['رسالة من البحر', 'خريطة ناقصة', 'القارب الأبيض', 'ضباب', 'الشاهد', 'فنار جديد'],
    ],
    minutes: 44,
  },
  {
    id: 'caravan', name: 'قافلة الرمل', kind: 'series', genre: 'مغامرة', year: 2025, age: '13', match: 94, scene: 'dunes', hue: 28,
    tagline: 'أربعون يوماً، وبئر واحدة لا يعرفها أحد.',
    plot: 'دليلة شابة تقود قافلة عبر صحراء متحولة، وكل محطة تكشف أن أحد المسافرين لا يريد للقافلة أن تصل.',
    cast: ['نواف القحطاني', 'ريم الحربي', 'سلطان المطيري'],
    seasons: [['أول الطريق', 'النجم المرشد', 'العاصفة', 'بئر مردومة', 'الغريب', 'الوصول', 'ما بعد الكثيب']],
    minutes: 48,
  },
  {
    id: 'orbit', name: 'مدار 9', kind: 'film', genre: 'خيال علمي', year: 2026, age: '13', match: 91, scene: 'orbit', hue: 262,
    tagline: 'محطة واحدة، وقرار لا يمكن التراجع عنه.',
    plot: 'رائدة فضاء وحيدة على متن محطة متقاعدة تتلقى نداءً من مركبة لم تُطلق بعد.',
    cast: ['هيا السبيعي', 'تركي العنزي'],
    seasons: [['الفيلم']],
    minutes: 112,
  },
  {
    id: 'roofs', name: 'سطوح الحارة', kind: 'series', genre: 'كوميديا', year: 2024, age: 'all', match: 89, scene: 'city', hue: 338,
    tagline: 'كل الأسرار تُنشر مع الغسيل.',
    plot: 'جيران في عمارة قديمة يقررون تحويل السطح إلى مقهى، فيبدأ خلاف على الكراسي ولا ينتهي.',
    cast: ['أم فهد: نورة الزهراني', 'عادل الغامدي', 'جود البقمي'],
    seasons: [['الفكرة', 'الكرسي الأزرق', 'ليلة الافتتاح', 'شكوى الجيران', 'المنيو']],
    minutes: 28,
  },
  {
    id: 'falcon', name: 'جناح فوق الجبل', kind: 'film', genre: 'وثائقي', year: 2025, age: 'all', match: 86, scene: 'peaks', hue: 158,
    tagline: 'موسم كامل مع صقر يتعلم الطيران.',
    plot: 'رحلة هادئة بين قمم الجنوب تتابع فرخ صقر من أول محاولة للطيران إلى أول صيد.',
    cast: ['الراوي: ماجد الشهري'],
    seasons: [['الفيلم']],
    minutes: 76,
  },
  {
    id: 'nightshift', name: 'وردية الليل', kind: 'series', genre: 'إثارة', year: 2026, age: '16', match: 92, scene: 'moon', hue: 220,
    tagline: 'من يتصل بالطوارئ من رقم لا وجود له؟',
    plot: 'موظف استقبال نداءات في وردية ليلية يربط بين بلاغات متباعدة تقوده إلى جاره.',
    cast: ['بدر الرشيدي', 'أمل الجهني', 'يزيد الفيفي'],
    seasons: [['النداء الأول', 'العنوان', 'الخط المقطوع', 'ساعة الفجر', 'التسجيل']],
    minutes: 41,
  },
  {
    id: 'stars', name: 'دانة وحارس النجوم', kind: 'series', genre: 'رسوم متحركة', year: 2025, age: 'all', match: 95, scene: 'orbit', hue: 44,
    tagline: 'نجمة ضائعة تحتاج إلى من يعيدها.',
    plot: 'دانة وقطّها يسافران كل ليلة بطائرة ورقية لإعادة النجوم إلى أماكنها.',
    cast: ['بصوت لين العمري', 'بصوت سامي الحازمي'],
    seasons: [['النجمة الصغيرة', 'طائرة الورق', 'القمر الزعلان', 'سباق المذنبات', 'ليلة بلا غيوم', 'العودة إلى البيت']],
    minutes: 14,
  },
  {
    id: 'reef', name: 'أصدقاء الشعاب', kind: 'series', genre: 'رسوم متحركة', year: 2024, age: 'all', match: 88, scene: 'sea', hue: 172,
    tagline: 'سلحفاة وأخطبوط وكثير من الفضول.',
    plot: 'مغامرات قصيرة تحت الماء يتعلم فيها الأصدقاء كيف يحمون بيتهم المرجاني.',
    cast: ['بصوت غلا الأحمدي', 'بصوت ريان الصاعدي'],
    seasons: [['الصدفة المفقودة', 'تيار سريع', 'حفلة المرجان', 'الزائر الكبير']],
    minutes: 12,
  },
  {
    id: 'horse', name: 'مهرة', kind: 'film', genre: 'عائلي', year: 2023, age: 'all', match: 90, scene: 'dunes', hue: 8,
    tagline: 'سباق واحد يغيّر بيتاً كاملاً.',
    plot: 'طفلة ترث مهرة مشاكسة وتقرر تدريبها لسباق القرية رغم اعتراض والدها.',
    cast: ['تالا الخالدي', 'منصور السهلي'],
    seasons: [['الفيلم']],
    minutes: 94,
  },
];

const byId = (id: string) => SHOWS.find((t) => t.id === id);
const ageLabel = { all: 'للجميع', '13': '+13', '16': '+16' } as const;

interface Profile {
  id: string;
  name: string;
  kids: boolean;
  hue: number;
}
const SEED_PROFILES: Profile[] = [
  { id: 'p1', name: 'عبدالله', kids: false, hue: 262 },
  { id: 'p2', name: 'سارة', kids: false, hue: 330 },
  { id: 'kids', name: 'الصغار', kids: true, hue: 40 },
];

/** الحرف الأول من الاسم دون «ال» التعريف، حتى لا يظهر الألف وحده */
const initial = (name: string) => name.replace(/^ال(?=.{3})/, '')[0];

/** مفتاح الحلقة: `<show>.<season>.<episode>` */
interface Watch {
  pos: number;
  at: number;
}
type Progress = Record<string, Record<string, Watch>>;
const SEED_PROGRESS: Progress = {
  p1: { 'lighthouse.1.3': { pos: 1420, at: 3 }, 'orbit.1.1': { pos: 2650, at: 2 }, 'caravan.1.1': { pos: 2880, at: 1 } },
  p2: { 'roofs.1.2': { pos: 610, at: 1 } },
  kids: { 'stars.1.2': { pos: 300, at: 1 } },
};
const SEED_LIST: Record<string, string[]> = { p1: ['caravan', 'falcon'], p2: ['horse'], kids: ['reef'] };

const epDuration = (t: Show, season: number, ep: number) => (t.minutes + (t.kind === 'film' ? 0 : ((season * 3 + ep * 5) % 7) - 3)) * 60;
const epKey = (id: string, season: number, ep: number) => `${id}.${season}.${ep}`;

function parseKey(key: string) {
  const [id, season, ep] = key.split('.');
  const show = byId(id);
  const sn = Number(season);
  const en = Number(ep);
  const name = show?.seasons[sn - 1]?.[en - 1];
  if (!show || !name) return null;
  return { show, season: sn, ep: en, name, duration: epDuration(show, sn, en) };
}
type Episode = NonNullable<ReturnType<typeof parseKey>>;

function nextKey(e: Episode) {
  if (e.ep < e.show.seasons[e.season - 1].length) return epKey(e.show.id, e.season, e.ep + 1);
  if (e.season < e.show.seasons.length) return epKey(e.show.id, e.season + 1, 1);
  return null;
}

const clock = (sec: number) => {
  const h = Math.floor(sec / 3600);
  const m = Math.floor((sec % 3600) / 60);
  const ss = String(Math.floor(sec % 60)).padStart(2, '0');
  return h ? `${h}:${String(m).padStart(2, '0')}:${ss}` : `${m}:${ss}`;
};
const minsLeft = (sec: number) => arCount(Math.max(1, Math.round(sec / 60)), 'دقيقة واحدة', 'دقيقتان', 'دقائق', 'دقيقة');
const epLabel = (e: Episode) => (e.show.kind === 'film' ? 'فيلم' : `الموسم ${e.season}، الحلقة ${e.ep}: ${e.name}`);
const lengthLabel = (t: Show) =>
  t.kind === 'film' ? `${t.minutes} دقيقة` : arCount(t.seasons.length, 'موسم واحد', 'موسمان', 'مواسم', 'موسماً');

/* ───────── الفن: ملصقات مرسومة بـ CSS ───────── */
function Art({ show, className }: { show: Show; className?: string }) {
  return (
    <span className={`${x.art} ${x[show.scene]} ${className ?? ''}`} style={{ '--h': show.hue } as CSSProperties} aria-hidden="true">
      <i className={x.orb} />
      <i className={x.far} />
      <i className={x.near} />
    </span>
  );
}

function Poster({ show, nav, rank }: { show: Show; nav: Nav; rank?: number }) {
  return (
    <Link to={nav.href('title', show.id)} go={() => nav.go('title', show.id)} className={x.poster}>
      <Art show={show} />
      {rank !== undefined && <b className={x.rank}>{rank}</b>}
      <span className={x.posterName}>{show.name}</span>
      <span className={x.posterMeta}>
        {show.genre}، {ageLabel[show.age]}
      </span>
    </Link>
  );
}

function Row({ title, children }: { title: string; children: ReactNode }) {
  const track = useRef<HTMLDivElement>(null);
  const slide = (dir: number) => track.current?.scrollBy({ left: dir * track.current.clientWidth * 0.8, behavior: 'smooth' });
  return (
    <section className={x.row}>
      <div className={x.rowHead}>
        <h2>{title}</h2>
        <div className={x.rowArrows}>
          <button type="button" className={x.iconBtn} onClick={() => slide(1)} aria-label={`السابق في ${title}`}>
            <Icon name="chevR" />
          </button>
          <button type="button" className={x.iconBtn} onClick={() => slide(-1)} aria-label={`التالي في ${title}`}>
            <Icon name="chevL" />
          </button>
        </div>
      </div>
      <div className={x.track} ref={track}>
        {children}
      </div>
    </section>
  );
}

function Missing({ title, hint, nav }: { title: string; hint: string; nav: Nav }) {
  return (
    <main className={x.missing}>
      <h1>{title}</h1>
      <p>{hint}</p>
      <Link to={nav.href('browse')} go={() => nav.go('browse')} className={s.btnPrimary}>
        العودة إلى التصفح
      </Link>
    </main>
  );
}

/* ───────── شاشة الملفات ───────── */
function Profiles({
  profiles,
  onPick,
  onAdd,
  onDelete,
}: {
  profiles: Profile[];
  onPick: (p: Profile) => void;
  onAdd: (p: Profile) => void;
  onDelete: (p: Profile) => void;
}) {
  const [adding, setAdding] = useState(false);
  const [managing, setManaging] = useState(false);
  const [victim, setVictim] = useState<Profile | null>(null);
  const [name, setName] = useState('');
  const [kids, setKids] = useState(false);
  const [error, setError] = useState('');
  const [pending, run] = usePending();
  const close = () => {
    setAdding(false);
    setName('');
    setKids(false);
    setError('');
  };
  const submit = (e: FormEvent) => {
    e.preventDefault();
    const v = name.trim();
    if (v.length < 2) return setError('اكتب اسماً من حرفين على الأقل.');
    if (profiles.some((p) => p.name === v)) return setError('هذا الاسم مستخدم في ملف آخر.');
    run(() => {
      onAdd({ id: uid(), name: v, kids, hue: (profiles.length * 77 + 120) % 360 });
      close();
    });
  };
  return (
    <main className={x.gate}>
      <p className={x.logoBig}>مشهد</p>
      <h1>من يشاهد الآن؟</h1>
      <ul className={x.faces}>
        {profiles.map((p) => (
          <li key={p.id}>
            <button type="button" className={x.face} onClick={() => onPick(p)} style={{ '--h': p.hue } as CSSProperties}>
              <span className={x.avatarBig} aria-hidden="true">
                {initial(p.name)}
              </span>
              <strong>{p.name}</strong>
              <small>{p.kids ? 'محتوى للأطفال فقط' : 'كل المحتوى'}</small>
            </button>
            {managing && !['p1', 'kids'].includes(p.id) && (
              <button type="button" className={`${s.btnDanger} ${x.del}`} onClick={() => setVictim(p)}>
                حذف {p.name}
              </button>
            )}
          </li>
        ))}
        {profiles.length < 5 && (
          <li>
            <button type="button" className={`${x.face} ${x.faceAdd}`} onClick={() => setAdding(true)}>
              <span className={x.avatarBig}>
                <Icon name="plus" size={40} />
              </span>
              <strong>ملف جديد</strong>
            </button>
          </li>
        )}
      </ul>
      <button type="button" className={s.btn} aria-pressed={managing} onClick={() => setManaging((m) => !m)}>
        {managing ? 'إنهاء الإدارة' : 'إدارة الملفات'}
      </button>
      {managing && <p className={x.hint}>الملف الرئيسي وملف الصغار ثابتان ولا يُحذفان.</p>}
      {adding && (
        <Dialog title="ملف مشاهدة جديد" onClose={close}>
          <form onSubmit={submit} noValidate className={x.form}>
            <label className={s.field}>
              <span>الاسم</span>
              <input
                className={s.input}
                value={name}
                maxLength={14}
                aria-invalid={!!error}
                onChange={(e) => {
                  setName(e.target.value);
                  setError('');
                }}
              />
              {error && (
                <em className={x.error} role="alert">
                  {error}
                </em>
              )}
            </label>
            <label className={x.check}>
              <input type="checkbox" checked={kids} onChange={(e) => setKids(e.target.checked)} />
              ملف أطفال: يعرض المحتوى المصنف للجميع فقط
            </label>
            <div className={s.row}>
              <button type="submit" className={s.btnPrimary} disabled={pending}>
                {pending ? 'جارٍ الإنشاء…' : 'إنشاء الملف'}
              </button>
              <button type="button" className={s.btn} onClick={close}>
                إلغاء
              </button>
            </div>
          </form>
        </Dialog>
      )}
      {victim && (
        <Dialog title={`حذف ملف ${victim.name}؟`} onClose={() => setVictim(null)}>
          <p className={x.hint}>تُحذف قائمته وسجل مشاهدته ولا يمكن استرجاعهما.</p>
          <div className={s.row}>
            <button
              type="button"
              className={s.btnDanger}
              onClick={() => {
                onDelete(victim);
                setVictim(null);
              }}
            >
              حذف الملف
            </button>
            <button type="button" className={s.btn} onClick={() => setVictim(null)}>
              إلغاء
            </button>
          </div>
        </Dialog>
      )}
    </main>
  );
}

/* ───────── البطل السينمائي ───────── */
function Hero({ shows, nav, list, toggle, resume }: { shows: Show[]; nav: Nav; list: string[]; toggle: (id: string) => void; resume: (t: Show) => string }) {
  const [index, setIndex] = useState(0);
  const [paused, setPaused] = useState(() => matchMedia('(prefers-reduced-motion: reduce)').matches);
  const [hover, setHover] = useState(false);
  const i = index % shows.length;
  const show = shows[i];
  useEffect(() => {
    if (paused || hover) return;
    const t = setTimeout(() => setIndex((n) => n + 1), 7000);
    return () => clearTimeout(t);
  }, [index, paused, hover]);
  const saved = list.includes(show.id);
  return (
    <section className={x.hero} aria-label="أعمال مختارة" onMouseEnter={() => setHover(true)} onMouseLeave={() => setHover(false)} onFocus={() => setHover(true)} onBlur={() => setHover(false)}>
      <div key={show.id} className={x.heroScene}>
        <Art show={show} />
      </div>
      <div key={`c-${show.id}`} className={x.heroCopy}>
        <h1>{show.name}</h1>
        <p className={x.tagline}>{show.tagline}</p>
        <p className={x.facts}>
          <span className={x.match}>يوافق ذوقك {show.match}%</span>
          <span className={s.num}>{show.year}</span>
          <span className={x.age}>{ageLabel[show.age]}</span>
          <span>{lengthLabel(show)}</span>
        </p>
        <div className={x.heroActions}>
          <Link to={nav.href('watch', resume(show))} go={() => nav.go('watch', resume(show))} className={x.playBtn}>
            <Icon name="play" /> شاهد الآن
          </Link>
          <Link to={nav.href('title', show.id)} go={() => nav.go('title', show.id)} className={x.ghostBtn}>
            التفاصيل
          </Link>
          <button type="button" className={x.ghostBtn} aria-pressed={saved} onClick={() => toggle(show.id)}>
            <Icon name={saved ? 'check' : 'plus'} /> {saved ? 'في قائمتي' : 'قائمتي'}
          </button>
        </div>
      </div>
      <div className={x.reel}>
        {shows.map((t, n) => (
          <button key={t.id} type="button" className={x.frame} aria-pressed={n === i} aria-label={`اعرض ${t.name}`} onClick={() => setIndex(n)}>
            <Art show={t} />
            {n === i && <span className={`${x.frameTimer} ${paused || hover ? x.frozen : ''}`} />}
          </button>
        ))}
        <button type="button" className={x.iconBtn} onClick={() => setPaused((p) => !p)} aria-label={paused ? 'تشغيل التقليب التلقائي' : 'إيقاف التقليب التلقائي'}>
          <Icon name={paused ? 'play' : 'pause'} />
        </button>
      </div>
    </section>
  );
}

/* ───────── صفحة العمل ───────── */
function TitlePage({
  show,
  nav,
  watched,
  saved,
  toggle,
  resume,
  similar,
}: {
  show: Show;
  nav: Nav;
  watched: Record<string, Watch>;
  saved: boolean;
  toggle: () => void;
  resume: string;
  similar: Show[];
}) {
  const current = parseKey(resume);
  const [season, setSeason] = useState(current?.season ?? 1);
  const started = !!watched[resume];
  return (
    <main className={x.titlePage}>
      <section className={x.titleHero}>
        <div className={x.heroScene}>
          <Art show={show} />
        </div>
        <div className={x.heroCopy}>
          <h1>{show.name}</h1>
          <p className={x.tagline}>{show.tagline}</p>
          <div className={x.heroActions}>
            <Link to={nav.href('watch', resume)} go={() => nav.go('watch', resume)} className={x.playBtn}>
              <Icon name="play" /> {started ? 'أكمل المشاهدة' : 'ابدأ المشاهدة'}
              {current && show.kind === 'series' && <span>م{current.season} ح{current.ep}</span>}
            </Link>
            <button type="button" className={x.ghostBtn} aria-pressed={saved} onClick={toggle}>
              <Icon name={saved ? 'check' : 'plus'} /> {saved ? 'في قائمتي' : 'أضف إلى قائمتي'}
            </button>
          </div>
        </div>
      </section>
      <section className={x.about}>
        <div>
          <p className={x.facts}>
            <span className={x.match}>يوافق ذوقك {show.match}%</span>
            <span className={s.num}>{show.year}</span>
            <span className={x.age}>{ageLabel[show.age]}</span>
            <span>{lengthLabel(show)}</span>
          </p>
          <p className={x.plot}>{show.plot}</p>
        </div>
        <dl className={x.credits}>
          <dt>بطولة</dt>
          <dd>{show.cast.join('، ')}</dd>
          <dt>النوع</dt>
          <dd>{show.genre}</dd>
        </dl>
      </section>
      {show.kind === 'series' && (
        <section className={x.episodes}>
          <div className={x.rowHead}>
            <h2>الحلقات</h2>
            <label className={x.seasonPick}>
              <span>الموسم</span>
              <select className={s.input} value={season} onChange={(e) => setSeason(Number(e.target.value))}>
                {show.seasons.map((eps, n) => (
                  <option key={n} value={n + 1}>
                    الموسم {n + 1} ({arCount(eps.length, 'حلقة واحدة', 'حلقتان', 'حلقات', 'حلقة')})
                  </option>
                ))}
              </select>
            </label>
          </div>
          <ol className={x.epList}>
            {show.seasons[season - 1].map((name, n) => {
              const key = epKey(show.id, season, n + 1);
              const dur = epDuration(show, season, n + 1);
              const pos = watched[key]?.pos ?? 0;
              const done = pos >= dur * 0.95;
              return (
                <li key={key}>
                  <Link to={nav.href('watch', key)} go={() => nav.go('watch', key)} className={x.ep}>
                    <span className={x.epNum}>{n + 1}</span>
                    <span className={x.epThumb}>
                      <Art show={show} />
                      <Icon name="play" size={22} />
                      {pos > 0 && <span className={x.meter} style={{ '--p': Math.min(1, pos / dur) } as CSSProperties} />}
                    </span>
                    <span className={x.epText}>
                      <strong>{name}</strong>
                      <small>
                        {Math.round(dur / 60)} دقيقة{done ? '، شوهدت' : pos > 0 ? `، بقي ${minsLeft(dur - pos)}` : ''}
                      </small>
                    </span>
                  </Link>
                </li>
              );
            })}
          </ol>
        </section>
      )}
      {similar.length > 0 && (
        <Row title="أعمال قد تعجبك">
          {similar.map((t) => (
            <Poster key={t.id} show={t} nav={nav} />
          ))}
        </Row>
      )}
    </main>
  );
}

/* ───────── المشغّل ───────── */
const LINES = [
  'لم أتوقع أن أجدك هنا.',
  'الوقت ليس في صالحنا.',
  'هل سمعت ذلك الصوت؟',
  'أعطني دقيقة واحدة فقط.',
  'الطريق من هنا أقصر.',
  'كنت أعرف أنك ستعود.',
  'لا تخبر أحداً الآن.',
  'انظر إلى هناك، فوق.',
];
const INTRO_FROM = 20;
const INTRO_TO = 110;
const SPEEDS = [1, 10, 60];

function Player({ ep, start, save, nav }: { ep: Episode; start: number; save: (pos: number) => void; nav: Nav }) {
  const { duration, show } = ep;
  const [pos, setPos] = useState(() => (start >= duration * 0.97 ? 0 : start));
  const [playing, setPlaying] = useState(true);
  const [subs, setSubs] = useState(true);
  const [big, setBig] = useState(false);
  const [speed, setSpeed] = useState(1);
  const [stay, setStay] = useState(false);
  const next = nextKey(ep);
  const ended = pos >= duration;
  const running = playing && !ended;

  useEffect(() => {
    if (!running) return;
    const t = setInterval(() => setPos((p) => Math.min(duration, p + speed * 0.5)), 500);
    return () => clearInterval(t);
  }, [running, speed, duration]);

  // يُحفظ الموضع كل خمس ثوانٍ من العمل، وعند الخروج
  const saver = useRef(save);
  const latest = useRef(pos);
  useEffect(() => {
    saver.current = save;
    latest.current = pos;
  });
  const bucket = Math.floor(pos / 5);
  useEffect(() => {
    saver.current(latest.current);
  }, [bucket, playing]);
  useEffect(() => () => saver.current(latest.current), []);

  const seek = useCallback((to: number) => setPos(Math.max(0, Math.min(duration, to))), [duration]);
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const el = e.target as HTMLElement;
      if (el.closest('input, select, textarea, button, a')) return;
      if (e.key === ' ') setPlaying((p) => !p);
      else if (e.key === 'ArrowRight') setPos((p) => Math.min(duration, p + 10));
      else if (e.key === 'ArrowLeft') setPos((p) => Math.max(0, p - 10));
      else return;
      e.preventDefault();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [duration]);

  const inIntro = show.kind === 'series' && pos >= INTRO_FROM && pos < INTRO_TO;
  const nearEnd = pos >= duration - 40 && !!next && !stay;
  const line = pos % 9 < 6 && !inIntro && !ended ? LINES[Math.floor(pos / 9) % LINES.length] : '';

  return (
    <main className={x.player}>
      <button type="button" className={`${x.screen} ${running ? '' : x.halted}`} onClick={() => setPlaying((p) => !p)} aria-label={running ? 'إيقاف مؤقت' : 'تشغيل'}>
        <Art show={show} className={x.film} />
        {!running && !ended && (
          <span className={x.bigPlay}>
            <Icon name="play" size={40} />
          </span>
        )}
      </button>
      <header className={x.playerTop}>
        <Link to={nav.href('title', show.id)} go={() => nav.go('title', show.id)} className={x.iconBtn}>
          <Icon name="arrowR" />
          <span className={x.srOnly}>العودة إلى صفحة العمل</span>
        </Link>
        <div>
          <h1>{show.name}</h1>
          <p>{epLabel(ep)}</p>
        </div>
      </header>
      {inIntro && <div className={x.introCard}>{show.name}</div>}
      {subs && line && <p className={`${x.subtitle} ${big ? x.subtitleBig : ''}`}>{line}</p>}
      <div className={x.floating}>
        {inIntro && (
          <button type="button" className={x.playBtn} onClick={() => seek(INTRO_TO)}>
            تخطي المقدمة
          </button>
        )}
        {nearEnd && next && (
          <div className={x.upNext}>
            <p>
              <small>الحلقة التالية</small>
              <strong>{parseKey(next)?.name}</strong>
            </p>
            <Link to={nav.href('watch', next)} go={() => nav.go('watch', next)} className={x.playBtn}>
              شغّلها
            </Link>
            <button type="button" className={x.ghostBtn} onClick={() => setStay(true)}>
              ابقَ هنا
            </button>
          </div>
        )}
        {ended && (!next || stay) && (
          <div className={x.upNext}>
            <p>
              <strong>انتهى العرض</strong>
            </p>
            <button
              type="button"
              className={x.playBtn}
              onClick={() => {
                setPos(0);
                setPlaying(true);
              }}
            >
              <Icon name="refresh" /> من البداية
            </button>
          </div>
        )}
      </div>
      <div className={x.controls}>
        <div className={x.timeline}>
          <span className={s.num}>{clock(pos)}</span>
          <input type="range" min={0} max={duration} step={1} value={Math.floor(pos)} onChange={(e) => seek(Number(e.target.value))} aria-label="موضع المشاهدة" aria-valuetext={clock(pos)} style={{ '--p': `${(pos / duration) * 100}%` } as CSSProperties} />
          <span className={s.num}>{clock(duration)}</span>
        </div>
        <div className={x.buttons}>
          <div className={x.transport} dir="ltr">
            <button type="button" className={x.iconBtn} onClick={() => seek(pos - 10)} aria-label="رجوع 10 ثوانٍ">
              <span className={s.num}>-10</span>
            </button>
            <button
              type="button"
              className={`${x.iconBtn} ${x.mainBtn}`}
              onClick={() => {
                if (ended) setPos(0);
                setPlaying(ended ? true : !playing);
              }}
              aria-label={running ? 'إيقاف مؤقت' : 'تشغيل'}
            >
              <Icon name={running ? 'pause' : 'play'} size={24} />
            </button>
            <button type="button" className={x.iconBtn} onClick={() => seek(pos + 10)} aria-label="تقديم 10 ثوانٍ">
              <span className={s.num}>+10</span>
            </button>
          </div>
          <span className={x.spacer} />
          <button type="button" className={x.chip} aria-pressed={subs} onClick={() => setSubs((v) => !v)}>
            <Icon name="message" /> {subs ? 'الترجمة تعمل' : 'الترجمة متوقفة'}
          </button>
          <button type="button" className={x.chip} aria-pressed={big} disabled={!subs} onClick={() => setBig((v) => !v)}>
            {big ? 'خط كبير' : 'خط عادي'}
          </button>
          <button type="button" className={x.chip} onClick={() => setSpeed((v) => SPEEDS[(SPEEDS.indexOf(v) + 1) % SPEEDS.length])} aria-label={`سرعة المحاكاة ${speed}، اضغط للتغيير`}>
            محاكاة <span className={s.num}>×{speed}</span>
          </button>
        </div>
      </div>
    </main>
  );
}

/* ───────── التطبيق ───────── */
export default function Mashhad() {
  const { page, param, go, href } = useRoute('mashhad', PAGES, PAGES[0]);
  const nav: Nav = { go, href };
  const [profiles, setProfiles] = usePersisted<Profile[]>('mashhad:profiles', SEED_PROFILES);
  const [activeId, setActiveId] = usePersisted('mashhad:active', 'p1');
  const [progress, setProgress] = usePersisted<Progress>('mashhad:progress', SEED_PROGRESS);
  const [lists, setLists] = usePersisted<Record<string, string[]>>('mashhad:list', SEED_LIST);
  const [toast, showToast] = useToast();
  const [query, setQuery] = useState('');
  const [removing, setRemoving] = useState<Episode | null>(null);

  const profile = profiles.find((p) => p.id === activeId) ?? profiles[0];
  const catalog = SHOWS.filter((t) => !profile.kids || t.age === 'all');
  const watched = progress[profile.id] ?? {};
  const list = (lists[profile.id] ?? []).filter((id) => catalog.some((t) => t.id === id));
  const listShows = list.map(byId).filter((t): t is Show => !!t);

  const history = Object.entries(watched)
    .sort((a, b) => b[1].at - a[1].at)
    .flatMap(([key, w]) => {
      const ep = parseKey(key);
      return ep && catalog.includes(ep.show) ? [{ key, ep, pos: w.pos }] : [];
    });
  // آخر حلقة لكل عمل لم تكتمل بعد
  const continuing = history.filter((h, n) => h.pos > 0 && h.pos < h.ep.duration * 0.95 && history.findIndex((o) => o.ep.show === h.ep.show) === n);

  const resume = (t: Show) => {
    const last = history.find((h) => h.ep.show === t);
    if (!last) return epKey(t.id, 1, 1);
    return last.pos >= last.ep.duration * 0.95 ? (nextKey(last.ep) ?? last.key) : last.key;
  };

  const toggle = (id: string) => {
    const has = list.includes(id);
    setLists((all) => ({ ...all, [profile.id]: has ? (all[profile.id] ?? []).filter((v) => v !== id) : [id, ...(all[profile.id] ?? [])] }));
    showToast(has ? `أُزيل «${byId(id)?.name}» من قائمتك` : `أُضيف «${byId(id)?.name}» إلى قائمتك`);
  };

  const episode = page === 'watch' ? parseKey(param) : null;
  const titled = page === 'title' ? byId(param) : undefined;
  const allowed = (t: Show) => catalog.includes(t);
  const pageName = { profiles: 'الملفات', browse: 'التصفح', title: titled?.name ?? 'غير موجود', watch: episode?.show.name ?? 'غير موجود', list: 'قائمتي' }[page];
  useTitle(`${pageName} — مشهد`);

  const q = query.trim();
  const results = catalog.filter((t) => `${t.name} ${t.genre} ${t.cast.join(' ')}`.includes(q));
  const genreRow = (title: string, items: Show[]) =>
    items.length > 0 && (
      <Row title={title}>
        {items.map((t) => (
          <Poster key={t.id} show={t} nav={nav} />
        ))}
      </Row>
    );

  const save = (key: string, pos: number) =>
    setProgress((all) => {
      const mine = all[profile.id] ?? {};
      const at = Math.max(0, ...Object.values(mine).map((w) => w.at)) + 1;
      return { ...all, [profile.id]: { ...mine, [key]: { pos: Math.floor(pos), at } } };
    });

  let body: ReactNode;
  if (page === 'profiles') {
    body = (
      <Profiles
        profiles={profiles}
        onPick={(p) => {
          setActiveId(p.id);
          setQuery('');
          go('browse');
        }}
        onAdd={(p) => {
          setProfiles((all) => [...all, p]);
          showToast(`أُنشئ ملف ${p.name}`);
        }}
        onDelete={(p) => {
          setProfiles((all) => all.filter((v) => v.id !== p.id));
          setProgress((all) => ({ ...all, [p.id]: {} }));
          setLists((all) => ({ ...all, [p.id]: [] }));
          showToast(`حُذف ملف ${p.name}`);
        }}
      />
    );
  } else if (page === 'watch') {
    body =
      episode && allowed(episode.show) ? (
        <Player key={param} ep={episode} start={watched[param]?.pos ?? 0} save={(pos) => save(param, pos)} nav={nav} />
      ) : (
        <Missing nav={nav} title="لا يمكن تشغيل هذا العرض" hint="الحلقة غير موجودة أو غير مناسبة لهذا الملف." />
      );
  } else if (page === 'title') {
    body =
      titled && allowed(titled) ? (
        <TitlePage
          key={titled.id}
          show={titled}
          nav={nav}
          watched={watched}
          saved={list.includes(titled.id)}
          toggle={() => toggle(titled.id)}
          resume={resume(titled)}
          similar={catalog.filter((t) => t !== titled && (t.genre === titled.genre || t.kind === titled.kind)).slice(0, 6)}
        />
      ) : (
        <Missing nav={nav} title="العمل غير متاح" hint="الرابط غير صحيح أو أن العمل غير مناسب لهذا الملف." />
      );
  } else if (page === 'list') {
    body = (
      <main className={x.listPage}>
        <h1>قائمة {profile.name}</h1>
        {listShows.length ? (
          <ul className={x.grid}>
            {listShows.map((t) => (
              <li key={t.id}>
                <Poster show={t} nav={nav} />
                <button type="button" className={`${s.btn} ${x.remove}`} onClick={() => toggle(t.id)} aria-label={`إزالة ${t.name} من القائمة`}>
                  <Icon name="x" /> إزالة
                </button>
              </li>
            ))}
          </ul>
        ) : (
          <Empty
            icon="heart"
            title="قائمتك فارغة"
            hint="اضغط «قائمتي» على أي عمل ليظهر هنا."
            action={
              <Link to={href('browse')} go={() => go('browse')} className={s.btnPrimary}>
                تصفّح الأعمال
              </Link>
            }
          />
        )}
      </main>
    );
  } else {
    body = (
      <main className={x.browse}>
        {q ? (
          <section className={x.listPage}>
            <h1>نتائج البحث عن «{q}»</h1>
            {results.length ? (
              <ul className={x.grid}>
                {results.map((t) => (
                  <li key={t.id}>
                    <Poster show={t} nav={nav} />
                  </li>
                ))}
              </ul>
            ) : (
              <Empty
                icon="search"
                title="لا يوجد عمل بهذا الاسم"
                hint="جرّب اسم العمل أو النوع أو أحد الممثلين."
                action={
                  <button type="button" className={s.btn} onClick={() => setQuery('')}>
                    مسح البحث
                  </button>
                }
              />
            )}
          </section>
        ) : (
          <>
            <Hero key={profile.id} shows={(profile.kids ? catalog : [...catalog].sort((a, b) => b.match - a.match)).slice(0, 4)} nav={nav} list={list} toggle={toggle} resume={resume} />
            <div className={x.rows}>
              {continuing.length > 0 ? (
                <Row title={`تابع المشاهدة يا ${profile.name}`}>
                  {continuing.map((h) => (
                    <div key={h.key} className={x.cont}>
                      <Link to={href('watch', h.key)} go={() => go('watch', h.key)} className={x.contShot}>
                        <Art show={h.ep.show} />
                        <span className={x.contPlay}>
                          <Icon name="play" size={22} />
                        </span>
                        <span className={x.meter} style={{ '--p': h.pos / h.ep.duration } as CSSProperties} />
                        <span className={x.srOnly}>أكمل {h.ep.show.name}</span>
                      </Link>
                      <p>
                        <strong>{h.ep.show.name}</strong>
                        <small>
                          {h.ep.show.kind === 'series' ? `م${h.ep.season} ح${h.ep.ep}، ` : ''}بقي {minsLeft(h.ep.duration - h.pos)}
                        </small>
                      </p>
                      <button type="button" className={x.iconBtn} onClick={() => setRemoving(h.ep)} aria-label={`إزالة ${h.ep.show.name} من متابعة المشاهدة`}>
                        <Icon name="x" />
                      </button>
                    </div>
                  ))}
                </Row>
              ) : (
                <p className={x.noCont}>لا يوجد ما تتابعه بعد. ابدأ أي حلقة وستجدها هنا.</p>
              )}
              <Row title={profile.kids ? 'المفضلة عند الصغار' : 'الأكثر مشاهدة هذا الأسبوع'}>
                {[...catalog]
                  .sort((a, b) => b.match - a.match)
                  .slice(0, 5)
                  .map((t, n) => (
                    <Poster key={t.id} show={t} nav={nav} rank={n + 1} />
                  ))}
              </Row>
              {genreRow(
                'مسلسلات',
                catalog.filter((t) => t.kind === 'series'),
              )}
              {genreRow(
                'أفلام لليلة واحدة',
                catalog.filter((t) => t.kind === 'film'),
              )}
              {genreRow(
                'للعائلة كلها',
                catalog.filter((t) => t.age === 'all'),
              )}
            </div>
          </>
        )}
      </main>
    );
  }

  const bare = page === 'profiles' || page === 'watch';
  return (
    <div className={x.theme}>
      {!bare && (
        <header className={x.topbar}>
          <Link to={href('browse')} go={() => { setQuery(''); go('browse'); }} className={x.logo}>
            مشهد
          </Link>
          <nav aria-label="أقسام المنصة" className={x.navLinks}>
            <Link to={href('browse')} go={() => go('browse')} current={page === 'browse'}>
              الرئيسية
            </Link>
            <Link to={href('list')} go={() => go('list')} current={page === 'list'}>
              قائمتي <span className={s.num}>{list.length}</span>
            </Link>
          </nav>
          <label className={x.search}>
            <Icon name="search" />
            <span className={x.srOnly}>ابحث في الأعمال</span>
            <input
              type="search"
              value={query}
              placeholder="ابحث عن عمل أو ممثل"
              onChange={(e) => {
                setQuery(e.target.value);
                if (page !== 'browse') go('browse');
              }}
            />
          </label>
          <Link to={href('profiles')} go={() => go('profiles')} className={x.who}>
            <span className={x.avatar} style={{ '--h': profile.hue } as CSSProperties} aria-hidden="true">
              {initial(profile.name)}
            </span>
            <span className={x.whoName}>{profile.name}</span>
            <span className={x.srOnly}>تبديل الملف</span>
          </Link>
        </header>
      )}
      {body}
      {removing && (
        <Dialog title="إزالة من متابعة المشاهدة؟" onClose={() => setRemoving(null)}>
          <p className={x.hint}>يُمسح موضع المشاهدة لكل حلقات «{removing.show.name}» في هذا الملف.</p>
          <div className={s.row}>
            <button
              type="button"
              className={s.btnDanger}
              onClick={() => {
                setProgress((all) => ({
                  ...all,
                  [profile.id]: Object.fromEntries(Object.entries(all[profile.id] ?? {}).filter(([k]) => !k.startsWith(`${removing.show.id}.`))),
                }));
                showToast(`أُزيل «${removing.show.name}»`);
                setRemoving(null);
              }}
            >
              إزالة
            </button>
            <button type="button" className={s.btn} onClick={() => setRemoving(null)}>
              إلغاء
            </button>
          </div>
        </Dialog>
      )}
      <Toast toast={toast} />
    </div>
  );
}
