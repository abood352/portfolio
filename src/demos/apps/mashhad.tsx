import '@fontsource/noto-naskh-arabic/400.css';
import '@fontsource/noto-naskh-arabic/700.css';
import '@fontsource/reem-kufi/600.css';
import { useCallback, useEffect, useRef, useState, type CSSProperties, type FormEvent, type ReactNode } from 'react';
import { arCount, usePending } from '../gulf';
import { Icon } from '../icons';
import { addDays, shortDate, todayIso, uid, usePersisted, useRoute, useStartBlank, useTitle, useToast } from '../kit';
import { Dialog, Link, s, Toast } from '../ui';
import x from './mashhad.module.css';

const PAGES = ['profiles', 'browse', 'title', 'watch', 'list'] as const;
type Page = (typeof PAGES)[number];
type Go = (p: Page, param?: string) => void;
type Href = (p: Page, param?: string) => string;
type Nav = { go: Go; href: Href };

/* ───────── البيانات (كلها متخيلة) ───────── */
type Scene = 'moon' | 'dunes' | 'sea' | 'city' | 'peaks' | 'orbit';
/** three printed inks per show */
type Ink = 'ochre' | 'brown' | 'olive' | 'brick' | 'slate';

interface Show {
  id: string;
  name: string;
  kind: 'series' | 'film';
  genre: string;
  year: number;
  age: 'all' | '13' | '16';
  scene: Scene;
  ink: Ink;
  /** views in the current week */
  views: number;
  logline: string;
  plot: string;
  director: string;
  /** episodes already out in the last season (weekly shows) */
  released?: number;
  fresh?: boolean;
  leavesIn?: number;
  cast: string[];
  seasons: string[][];
  minutes: number;
}

const SHOWS: Show[] = [
  {
    id: 'lighthouse', name: 'منارة الشمال', kind: 'series', genre: 'غموض', year: 2026, age: '13', scene: 'sea', ink: 'slate', views: 16902,
    logline: 'مهندسة اتصالات ترجع لبلدتها الساحلية لإصلاح منارة معطلة.',
    director: 'سلمان الفارس',
    released: 5,
    plot: 'تعود مهندسة اتصالات إلى بلدة ساحلية لتصلح منارة مهجورة، فتكتشف أن انطفاءها المتكرر رسالة من شخص اختفى قبل عشرين عاماً.',
    cast: ['لجين العتيبي', 'فراس الدوسري', 'عبدالرحمن بن سعد آل مبارك'],
    seasons: [
      ['العودة', 'إشارة ثالثة', 'دفتر الحارس', 'المدّ العالي', 'غرفة المولّد', 'آخر وميض'],
      ['رسالة من البحر', 'خريطة ناقصة', 'القارب الأبيض', 'ضباب', 'الشاهد', 'مفتاح الغرفة', 'ليلة العاصفة', 'فنار جديد'],
    ],
    minutes: 44,
  },
  {
    id: 'caravan', name: 'قافلة الرمل', kind: 'series', genre: 'مغامرة', year: 2025, age: '13', scene: 'dunes', ink: 'ochre', views: 12765,
    logline: 'دليلة شابة تقود قافلة تجارية عبر الصحراء وأحد المسافرين يعطّلها.',
    director: 'هند العسيري',
    plot: 'دليلة شابة تقود قافلة عبر صحراء متحولة، وكل محطة تكشف أن أحد المسافرين لا يريد للقافلة أن تصل.',
    cast: ['نواف القحطاني', 'ريم الحربي', 'فراس الدوسري'],
    seasons: [['أول الطريق', 'النجم المرشد', 'العاصفة', 'بئر مردومة', 'الغريب', 'الوصول', 'ما بعد الكثيب']],
    minutes: 48,
  },
  {
    id: 'orbit', name: 'مدار 9', kind: 'film', genre: 'خيال علمي', year: 2026, age: '13', scene: 'orbit', ink: 'brown', views: 1296,
    logline: 'رائدة فضاء على محطة متقاعدة تتلقى نداءً من مركبة لم تُطلق بعد.',
    director: 'سلمان الفارس',
    fresh: true,
    plot: 'رائدة فضاء وحيدة على متن محطة متقاعدة تتلقى نداءً من مركبة لم تُطلق بعد.',
    cast: ['هيا السبيعي', 'تركي العنزي', 'وعد'],
    seasons: [['الفيلم']],
    minutes: 112,
  },
  {
    id: 'roofs', name: 'سطوح الحارة', kind: 'series', genre: 'كوميديا', year: 2024, age: 'all', scene: 'city', ink: 'brick', views: 14118,
    logline: 'جيران عمارة قديمة يحوّلون السطح إلى مقهى ويختلفون على إدارته.',
    director: 'مشاعل الدخيل',
    leavesIn: 9,
    plot: 'جيران في عمارة قديمة يقررون تحويل السطح إلى مقهى، فيبدأ خلاف على الكراسي ولا ينتهي.',
    cast: ['نورة الزهراني', 'عادل الغامدي', 'ريم الحربي'],
    seasons: [['الفكرة', 'الكرسي الأزرق', 'ليلة الافتتاح', 'شكوى الجيران', 'المنيو']],
    minutes: 28,
  },
  {
    id: 'falcon', name: 'جناح فوق الجبل', kind: 'film', genre: 'وثائقي', year: 2025, age: 'all', scene: 'peaks', ink: 'olive', views: 5286,
    logline: 'وثائقي يتابع فرخ صقر في جبال الجنوب من أول طيران إلى أول صيد.',
    director: 'ماجد الشهري',
    plot: 'رحلة هادئة بين قمم الجنوب تتابع فرخ صقر من أول محاولة للطيران إلى أول صيد.',
    cast: ['الراوي: عبدالرحمن بن سعد آل مبارك'],
    seasons: [['الفيلم']],
    minutes: 76,
  },
  {
    id: 'nightshift', name: 'وردية الليل', kind: 'series', genre: 'إثارة', year: 2026, age: '16', scene: 'moon', ink: 'slate', views: 18437,
    logline: 'موظف بلاغات ليلي يربط بين مكالمات متباعدة تقوده إلى جاره.',
    director: 'هند العسيري',
    fresh: true,
    plot: 'موظف استقبال نداءات في وردية ليلية يربط بين بلاغات متباعدة تقوده إلى جاره.',
    cast: ['بدر الرشيدي', 'وعد', 'يزيد الفيفي'],
    seasons: [['النداء الأول', 'العنوان', 'الخط المقطوع', 'ساعة الفجر', 'التسجيل']],
    minutes: 41,
  },
  {
    id: 'stars', name: 'دانة وحارس النجوم', kind: 'series', genre: 'رسوم متحركة', year: 2025, age: 'all', scene: 'orbit', ink: 'brown', views: 8307,
    logline: 'دانة وقطها يطيران كل ليلة بطائرة ورقية لإعادة النجوم إلى أماكنها.',
    director: 'مشاعل الدخيل',
    plot: 'دانة وقطّها يسافران كل ليلة بطائرة ورقية لإعادة النجوم إلى أماكنها.',
    cast: ['بصوت لين العمري', 'بصوت سامي الحازمي'],
    seasons: [['النجمة الصغيرة', 'طائرة الورق', 'القمر الزعلان', 'سباق المذنبات', 'ليلة بلا غيوم', 'العودة إلى البيت']],
    minutes: 14,
  },
  {
    id: 'reef', name: 'أصدقاء الشعاب', kind: 'series', genre: 'رسوم متحركة', year: 2024, age: 'all', scene: 'sea', ink: 'olive', views: 4033,
    logline: 'سلحفاة وأخطبوط يحميان الشعاب التي يعيشان فيها.',
    director: 'عمر باوزير',
    fresh: true,
    plot: 'مغامرات قصيرة تحت الماء يتعلم فيها الأصدقاء كيف يحمون بيتهم المرجاني.',
    cast: ['بصوت غلا الأحمدي', 'بصوت سامي الحازمي'],
    seasons: [['الصدفة المفقودة', 'تيار سريع', 'حفلة المرجان', 'الزائر الكبير']],
    minutes: 12,
  },
  {
    id: 'horse', name: 'مهرة', kind: 'film', genre: 'عائلي', year: 2023, age: 'all', scene: 'dunes', ink: 'brick', views: 9841,
    logline: 'طفلة ترث مهرة وتدربها لسباق القرية رغم اعتراض والدها.',
    director: 'عمر باوزير',
    plot: 'طفلة ترث مهرة مشاكسة وتقرر تدريبها لسباق القرية رغم اعتراض والدها.',
    cast: ['تالا الخالدي', 'منصور السهلي'],
    seasons: [['الفيلم']],
    minutes: 94,
  },
  {
    id: 'ledger', name: 'دفتر الدكان', kind: 'series', genre: 'دراما', year: 2023, age: '13', scene: 'city', ink: 'brown', views: 6519,
    logline: 'ابن يرث دكان أبيه ومعه دفتر ديون لأهل الحي.',
    director: 'ماجد الشهري',
    plot: 'يفتح سالم دفتر الديون بعد وفاة أبيه، ويكتشف أن بعض الأسماء فيه سددت أكثر مما عليها.',
    cast: ['منصور السهلي', 'نورة الزهراني'],
    seasons: [['الصفحة الأولى', 'حساب قديم', 'رمضان', 'الممحاة']],
    minutes: 37,
  },
  {
    id: 'salt', name: 'ملّاحو القصب', kind: 'film', genre: 'وثائقي', year: 2022, age: 'all', scene: 'sea', ink: 'slate', views: 2958,
    logline: 'موسم كامل مع عائلة تجمع الملح من الساحل بالطريقة القديمة.',
    director: 'عمر باوزير',
    plot: 'يرافق الفيلم ثلاثة أجيال من عائلة واحدة في أحواض الملح من أول المد إلى يوم البيع.',
    cast: [],
    seasons: [['الفيلم']],
    minutes: 58,
  },
  {
    id: 'bus', name: 'آخر باص', kind: 'film', genre: 'دراما', year: 2025, age: '13', scene: 'moon', ink: 'brick', views: 3471,
    logline: 'سائق باص ليلي وراكبة لا تعرف أين تنزل.',
    director: 'مشاعل الدخيل',
    plot: 'في آخر رحلة قبل الفجر يقرر سائق أن يغير خطه ليساعد راكبة مسنّة على تذكر بيتها.',
    cast: ['عادل الغامدي', 'وعد'],
    seasons: [['الفيلم']],
    minutes: 87,
  },
  {
    id: 'camp', name: 'مخيم الشتاء', kind: 'series', genre: 'عائلي', year: 2024, age: 'all', scene: 'peaks', ink: 'ochre', views: 1744,
    logline: 'ثلاثة إخوة يديرون مخيم العائلة لأول مرة بلا والدهم.',
    director: 'هند العسيري',
    plot: 'موسم مطر واحد يكفي ليختلف الإخوة على الخيمة والقهوة ومن يصحو قبل الجميع.',
    cast: [],
    seasons: [['نصب الخيمة', 'الحطب المبلول', 'ضيوف', 'ليلة البرد', 'الرحيل']],
    minutes: 23,
  },
  {
    id: 'clock', name: 'ساعاتي البلد', kind: 'film', genre: 'غموض', year: 2021, age: '16', scene: 'city', ink: 'olive', views: 887,
    logline: 'مصلح ساعات في جدة القديمة يجد رسالة داخل ساعة جاءته للتصليح.',
    director: 'سلمان الفارس',
    plot: 'تقوده الرسالة إلى بيوت أغلقت منذ سنين، وإلى صاحب ساعة لا يريد أن تُفتح.',
    cast: ['بدر الرشيدي'],
    seasons: [['الفيلم']],
    minutes: 101,
  },
];

const byId = (id: string) => SHOWS.find((t) => t.id === id);
const ageLabel = { all: 'للجميع', '13': '+13', '16': '+16' } as const;

const ranked = (items: Show[]) => [...items].sort((a, b) => b.views - a.views);
const castLabel = (t: Show) => t.cast.join('، ') || 'لم يُذكر';
const count = (n: number) => n.toLocaleString('en-US');

// weekly episodes drop on Thursdays
const toThursday = (4 - new Date().getDay() + 7) % 7 || 7;
const releasedIn = (t: Show, season: number) => (season === t.seasons.length && t.released !== undefined ? t.released : (t.seasons[season - 1]?.length ?? 0));
const releaseDate = (t: Show, season: number, ep: number) => shortDate(addDays(todayIso(), toThursday + 7 * (ep - releasedIn(t, season) - 1)));

function note(t: Show) {
  if (t.released !== undefined) return 'حلقة جديدة الخميس';
  if (t.leavesIn) return `يغادر مشهد خلال ${arCount(t.leavesIn, 'يوم', 'يومين', 'أيام', 'يوماً')}`;
  return t.fresh ? 'جديد' : '';
}

const LANGS = ['العربية', 'الإنجليزية', 'متوقفة'] as const;
const norm = (v: string) => v.toLowerCase().replace(/[أإآ]/g, 'ا').replace(/ة/g, 'ه').replace(/ى/g, 'ي');

interface Profile {
  id: string;
  name: string;
  kids: boolean;
  audio: string;
  subs: string;
}
const SEED_PROFILES: Profile[] = [
  { id: 'p1', name: 'عبدالله', kids: false, audio: 'العربية', subs: 'متوقفة' },
  { id: 'p2', name: 'سارة', kids: false, audio: 'الإنجليزية', subs: 'العربية' },
  { id: 'kids', name: 'الصغار', kids: true, audio: 'العربية', subs: 'متوقفة' },
];

/** مفتاح الحلقة: `<show>.<season>.<episode>` */
interface Watch {
  pos: number;
  at: number;
}
type Progress = Record<string, Record<string, Watch>>;
const SEED_PROGRESS: Progress = {
  p1: { 'lighthouse.1.3': { pos: 1420, at: 3 }, 'orbit.1.1': { pos: 2650, at: 2 }, 'caravan.1.1': { pos: 1900, at: 1 } },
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
  if (!show || !name || en > releasedIn(show, sn)) return null;
  return { show, season: sn, ep: en, name, duration: epDuration(show, sn, en) };
}
type Episode = NonNullable<ReturnType<typeof parseKey>>;

function nextKey(e: Episode) {
  if (e.ep < releasedIn(e.show, e.season)) return epKey(e.show.id, e.season, e.ep + 1);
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
    <span className={`${x.art} ${x[show.scene]} ${x[show.ink]} ${className ?? ''}`} aria-hidden="true">
      <i className={x.orb} />
      <i className={x.far} />
      <i className={x.near} />
    </span>
  );
}

/** programme listing: the catalogue, search results and the saved list */
function ProgrammeTable({ shows, nav, list, toggle, removing }: { shows: Show[]; nav: Nav; list: string[]; toggle: (id: string) => void; removing?: boolean }) {
  return (
    <div className={x.tableWrap}>
      <table className={x.programme}>
        <thead>
          <tr>
            <th scope="col">العمل</th>
            <th scope="col" className={x.wide}>النوع</th>
            <th scope="col" className={x.wide}>السنة</th>
            <th scope="col" className={x.wide}>العمر</th>
            <th scope="col" className={x.wide}>المدة</th>
            <th scope="col">
              <span className={x.srOnly}>قائمتي</span>
            </th>
          </tr>
        </thead>
        <tbody>
          {shows.map((t) => {
            const saved = list.includes(t.id);
            return (
              <tr key={t.id}>
                <td>
                  <Link to={nav.href('title', t.id)} go={() => nav.go('title', t.id)} className={x.entry}>
                    <span className={x.thumb}>
                      <Art show={t} />
                    </span>
                    <span className={x.entryText}>
                      <strong>{t.name}</strong>
                      <span className={x.line}>{t.logline}</span>
                      <span className={x.narrowMeta}>
                        {t.genre}، <span className={s.num}>{t.year}</span>، {ageLabel[t.age]}، {lengthLabel(t)}
                      </span>
                      {note(t) && <span className={x.badge}>{note(t)}</span>}
                    </span>
                  </Link>
                </td>
                <td className={x.wide}>{t.genre}</td>
                <td className={x.wide}>
                  <span className={s.num}>{t.year}</span>
                </td>
                <td className={x.wide}>
                  <span className={x.age}>{ageLabel[t.age]}</span>
                </td>
                <td className={x.wide}>{lengthLabel(t)}</td>
                <td className={x.actCell}>
                  <button
                    type="button"
                    className={x.iconBtn}
                    aria-pressed={removing ? undefined : saved}
                    aria-label={removing || saved ? `احذف ${t.name} من القائمة` : `أضف ${t.name} إلى قائمتي`}
                    onClick={() => toggle(t.id)}
                  >
                    <Icon name={removing ? 'x' : saved ? 'check' : 'plus'} />
                  </button>
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}

function Blank({ title, hint, action }: { title: string; hint: string; action: ReactNode }) {
  return (
    <div className={x.blank}>
      <strong>{title}</strong>
      <p>{hint}</p>
      {action}
    </div>
  );
}

const KINDS = [
  ['all', 'الكل'],
  ['series', 'مسلسلات'],
  ['film', 'أفلام'],
] as const;

function Catalogue({ shows, query, clearQuery, nav, list, toggle }: { shows: Show[]; query: string; clearQuery: () => void; nav: Nav; list: string[]; toggle: (id: string) => void }) {
  const [kind, setKind] = useState<(typeof KINDS)[number][0]>('all');
  const [genre, setGenre] = useState('');
  const rows = shows.filter(
    (t) => (kind === 'all' || t.kind === kind) && (!genre || t.genre === genre) && norm(`${t.name} ${t.genre} ${t.director} ${t.cast.join(' ')}`).includes(norm(query)),
  );
  const reset = () => {
    setKind('all');
    setGenre('');
    clearQuery();
  };
  return (
    <section className={x.catalogue}>
      <h1 className={x.pageTitle}>{query ? `نتائج «${query}»` : 'البرنامج'}</h1>
      <div className={x.filters}>
        <div className={x.kinds} role="group" aria-label="نوع العمل">
          {KINDS.map(([id, label]) => (
            <button key={id} type="button" aria-pressed={kind === id} onClick={() => setKind(id)}>
              {label}
            </button>
          ))}
        </div>
        <label className={x.genrePick}>
          <span>التصنيف</span>
          <select className={x.input} value={genre} onChange={(e) => setGenre(e.target.value)}>
            <option value="">كل التصنيفات</option>
            {[...new Set(shows.map((t) => t.genre))].map((g) => (
              <option key={g}>{g}</option>
            ))}
          </select>
        </label>
        <p className={x.hint} role="status">
          {rows.length ? arCount(rows.length, 'عمل واحد', 'عملان', 'أعمال', 'عملاً') : 'لا نتائج'}
        </p>
      </div>
      {rows.length ? (
        <ProgrammeTable shows={rows} nav={nav} list={list} toggle={toggle} />
      ) : (
        <Blank
          title="لا يوجد ما يطابق البحث"
          hint="جرّب اسم العمل أو أحد الممثلين، أو غيّر التصفية."
          action={
            <button type="button" className={x.btn} onClick={reset}>
              مسح التصفية
            </button>
          }
        />
      )}
    </section>
  );
}

/** ticket stub torn at the watched fraction */
function Stub({ fraction }: { fraction: number }) {
  return <span className={x.stub} style={{ '--p': `${Math.min(96, Math.max(4, fraction * 100))}%` } as CSSProperties} aria-hidden="true" />;
}

function Missing({ title, hint, nav }: { title: string; hint: string; nav: Nav }) {
  return (
    <main className={x.missing}>
      <h1 className={x.pageTitle}>{title}</h1>
      <p>{hint}</p>
      <Link to={nav.href('browse')} go={() => nav.go('browse')} className={x.btnPrimary}>
        العودة إلى التصفح
      </Link>
    </main>
  );
}

/* ───────── شاشة الملفات ───────── */
function Profiles({
  profiles,
  lastSeen,
  onPick,
  onAdd,
  onDelete,
  onEdit,
  pin,
  setPin,
  locked,
}: {
  profiles: Profile[];
  lastSeen: (p: Profile) => string;
  onEdit: (p: Profile) => void;
  pin: string;
  setPin: (v: string) => void;
  /** a kids profile is active */
  locked: boolean;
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
  const [editing, setEditing] = useState<Profile | null>(null);
  const [audio, setAudio] = useState<string>(LANGS[0]);
  const [subs, setSubs] = useState<string>(LANGS[2]);
  const [ask, setAsk] = useState<(() => void) | null>(null);
  const [code, setCode] = useState('');
  const [wrong, setWrong] = useState(false);
  const [newPin, setNewPin] = useState('');
  const guard = (needed: boolean, fn: () => void) => {
    if (!pin || !needed) return fn();
    setCode('');
    setWrong(false);
    setAsk(() => fn);
  };
  const openForm = (p: Profile | null) => {
    setEditing(p);
    setName(p?.name ?? '');
    setKids(p?.kids ?? false);
    setAudio(p?.audio ?? LANGS[0]);
    setSubs(p?.subs ?? LANGS[2]);
    setAdding(true);
  };
  const [pending, run] = usePending();
  const close = () => {
    setAdding(false);
    setEditing(null);
    setName('');
    setKids(false);
    setError('');
  };
  const submit = (e: FormEvent) => {
    e.preventDefault();
    const v = name.trim();
    if (v.length < 2) return setError('اكتب اسماً من حرفين على الأقل.');
    if (profiles.some((p) => p.name === v && p.id !== editing?.id)) return setError('هذا الاسم مستخدم في ملف آخر.');
    run(() => {
      if (editing) onEdit({ ...editing, name: v, kids, audio, subs });
      else onAdd({ id: uid(), name: v, kids, audio, subs });
      close();
    });
  };
  return (
    <main className={x.gate}>
      <p className={x.logoBig}>مشهد</p>
      <h1 className={x.pageTitle}>من يشاهد الآن؟</h1>
      <ul className={x.register}>
        {profiles.map((p) => (
          <li key={p.id}>
            <button type="button" className={x.entryRow} onClick={() => guard(!p.kids, () => onPick(p))}>
              <strong>{p.name}</strong>
              <span>{p.kids ? 'محتوى للأطفال فقط' : 'كل المحتوى'}</span>
              <small>{lastSeen(p)}</small>
            </button>
            {managing && (
              <div className={x.manageBtns}>
                <button type="button" className={x.btn} onClick={() => openForm(p)}>
                  تعديل {p.name}
                </button>
                {!['p1', 'kids'].includes(p.id) && (
                  <button type="button" className={x.btnDanger} onClick={() => setVictim(p)}>
                    احذف {p.name}
                  </button>
                )}
              </div>
            )}
          </li>
        ))}
      </ul>
      <div className={x.actions}>
        {profiles.length < 5 && (
          <button type="button" className={x.btn} onClick={() => guard(locked, () => openForm(null))}>
            <Icon name="plus" /> ملف جديد
          </button>
        )}
        <button type="button" className={x.btn} aria-pressed={managing} onClick={() => (managing ? setManaging(false) : guard(locked, () => setManaging(true)))}>
          {managing ? 'إنهاء الإدارة' : 'إدارة الملفات'}
        </button>
      </div>
      {managing && <p className={x.hint}>الملف الرئيسي وملف الصغار ثابتان ولا يُحذفان.</p>}
      {profiles.length >= 5 && <p className={x.hint}>وصلت إلى 5 ملفات. احذف ملفاً لتضيف غيره.</p>}
      {managing && (
        <form
          className={x.pinForm}
          onSubmit={(e) => {
            e.preventDefault();
            if (newPin.length !== 4) return;
            setPin(newPin);
            setNewPin('');
          }}
        >
          <label className={x.field}>
            <span>{pin ? 'رمز جديد للوالدين' : 'رمز الوالدين'} (4 أرقام)</span>
            <input className={x.input} type="password" inputMode="numeric" autoComplete="off" maxLength={4} value={newPin} onChange={(e) => setNewPin(e.target.value.replace(/\D/g, ''))} />
          </label>
          <button type="submit" className={x.btn} disabled={newPin.length !== 4}>
            احفظ الرمز
          </button>
          {pin && (
            <button type="button" className={x.btn} onClick={() => setPin('')}>
              ألغِ الرمز
            </button>
          )}
          <p className={x.hint}>{pin ? 'الرمز مفعّل.' : 'يُطلب لفتح ملفات الكبار.'} يُحفظ على هذا الجهاز فقط.</p>
        </form>
      )}
      {ask && (
        <Dialog title="أدخل رمز الوالدين" onClose={() => setAsk(null)}>
          <form
            className={x.form}
            onSubmit={(e) => {
              e.preventDefault();
              if (code !== pin) return setWrong(true);
              setAsk(null);
              ask();
            }}
          >
            <label className={x.field}>
              <span>الرمز</span>
              <input
                className={x.input}
                type="password"
                inputMode="numeric"
                autoComplete="off"
                maxLength={4}
                value={code}
                aria-invalid={wrong}
                onChange={(e) => {
                  setCode(e.target.value.replace(/\D/g, ''));
                  setWrong(false);
                }}
              />
              {wrong && (
                <em className={x.error} role="alert">
                  الرمز غير صحيح.
                </em>
              )}
            </label>
            <button type="submit" className={x.btnPrimary} disabled={code.length !== 4}>
              متابعة
            </button>
          </form>
        </Dialog>
      )}
      {adding && (
        <Dialog title={editing ? `تعديل ملف ${editing.name}` : 'ملف مشاهدة جديد'} onClose={close}>
          <form onSubmit={submit} noValidate className={x.form}>
            <label className={x.field}>
              <span>الاسم</span>
              <input
                className={x.input}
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
              <input type="checkbox" checked={kids} disabled={!!editing && ['p1', 'kids'].includes(editing.id)} onChange={(e) => setKids(e.target.checked)} />
              ملف أطفال: يعرض المحتوى المصنف للجميع فقط
            </label>
            {(
              [
                ['لغة الصوت', audio, setAudio, LANGS.slice(0, 2)],
                ['لغة الترجمة', subs, setSubs, LANGS],
              ] as const
            ).map(([label, value, set, options]) => (
              <label key={label} className={x.field}>
                <span>{label}</span>
                <select className={x.input} value={value} onChange={(e) => set(e.target.value)}>
                  {options.map((o) => (
                    <option key={o}>{o}</option>
                  ))}
                </select>
              </label>
            ))}
            <div className={x.actions}>
              <button type="submit" className={x.btnPrimary} disabled={pending}>
                {pending ? 'جارٍ الحفظ…' : editing ? 'احفظ' : 'أنشئ الملف'}
              </button>
              <button type="button" className={x.btn} onClick={close}>
                إلغاء
              </button>
            </div>
          </form>
        </Dialog>
      )}
      {victim && (
        <Dialog title={`حذف ملف ${victim.name}؟`} onClose={() => setVictim(null)}>
          <p className={x.hint}>تُحذف القائمة وسجل المشاهدة ولا يمكن استرجاعهما.</p>
          <div className={x.actions}>
            <button
              type="button"
              className={x.btnDanger}
              onClick={() => {
                onDelete(victim);
                setVictim(null);
              }}
            >
              احذف الملف
            </button>
            <button type="button" className={x.btn} onClick={() => setVictim(null)}>
              إلغاء
            </button>
          </div>
        </Dialog>
      )}
    </main>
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
      <section className={x.about}>
        <span className={x.posterFrame}>
          <Art show={show} />
        </span>
        <div className={x.aboutText}>
          <h1 className={x.pageTitle}>{show.name}</h1>
          <p className={x.facts}>
            {note(show) && <span className={x.badge}>{note(show)}</span>}
            <span className={s.num}>{show.year}</span>
            <span className={x.age}>{ageLabel[show.age]}</span>
            <span>{lengthLabel(show)}</span>
          </p>
          <p className={x.plot}>{show.plot}</p>
          <dl className={x.credits}>
            <dt>بطولة</dt>
            <dd>{castLabel(show)}</dd>
            <dt>إخراج</dt>
            <dd>{show.director}</dd>
            <dt>النوع</dt>
            <dd>{show.genre}</dd>
          </dl>
          <div className={x.actions}>
            <Link to={nav.href('watch', resume)} go={() => nav.go('watch', resume)} className={x.btnPrimary}>
              <Icon name="play" /> {started ? 'أكمل' : 'شاهد'}
              {current && show.kind === 'series' && <span>م{current.season} ح{current.ep}</span>}
            </Link>
            <button type="button" className={x.btn} aria-pressed={saved} onClick={toggle}>
              <Icon name={saved ? 'check' : 'plus'} /> {saved ? 'في قائمتي' : 'أضف إلى قائمتي'}
            </button>
          </div>
        </div>
      </section>
      {show.kind === 'series' && (
        <section className={x.episodes}>
          <div className={x.sectionHead}>
            <h2>الحلقات</h2>
            <label className={x.seasonPick}>
              <span>الموسم</span>
              <select className={x.input} value={season} onChange={(e) => setSeason(Number(e.target.value))}>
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
              if (n + 1 > releasedIn(show, season))
                return (
                  <li key={key}>
                    <div className={`${x.ep} ${x.epSoon}`}>
                      <span className={x.epNum}>{n + 1}</span>
                      <span className={x.epText}>
                        <strong>{name}</strong>
                        <small>تنزل {releaseDate(show, season, n + 1)}</small>
                      </span>
                    </div>
                  </li>
                );
              return (
                <li key={key}>
                  <Link to={nav.href('watch', key)} go={() => nav.go('watch', key)} className={x.ep}>
                    <span className={x.epNum}>{n + 1}</span>
                    <span className={x.epText}>
                      <strong>{name}</strong>
                      <small>{done ? 'شوهدت' : pos > 0 ? `بقي ${minsLeft(dur - pos)}` : ''}</small>
                    </span>
                    <b className={s.num}>{Math.round(dur / 60)} د</b>
                  </Link>
                </li>
              );
            })}
          </ol>
        </section>
      )}
      {similar.length > 0 && (
        <section className={x.similar}>
          <h2>من نفس النوع</h2>
          <ul>
            {similar.map((t) => (
              <li key={t.id}>
                <Link to={nav.href('title', t.id)} go={() => nav.go('title', t.id)}>
                  <strong>{t.name}</strong>
                  <span>
                    <span className={s.num}>{t.year}</span>، {lengthLabel(t)}
                  </span>
                </Link>
              </li>
            ))}
          </ul>
        </section>
      )}
    </main>
  );
}

/* ───────── المشغّل ───────── */
const INTRO_FROM = 20;
const INTRO_TO = 110;

function Player({ ep, start, save, nav, profile }: { ep: Episode; start: number; save: (pos: number) => void; nav: Nav; profile: Profile }) {
  const { duration, show } = ep;
  const [pos, setPos] = useState(() => (start >= duration * 0.97 ? 0 : start));
  const [playing, setPlaying] = useState(true);
  const [stay, setStay] = useState(false);
  const next = nextKey(ep);
  const ended = pos >= duration;
  const running = playing && !ended;

  useEffect(() => {
    if (!running) return;
    const t = setInterval(() => setPos((p) => Math.min(duration, p + 0.5)), 500);
    return () => clearInterval(t);
  }, [running, duration]);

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

  return (
    <main className={x.player}>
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
      <div className={x.stage}>
      <button type="button" className={`${x.screen} ${running ? '' : x.halted}`} onClick={() => setPlaying((p) => !p)} aria-label={running ? 'إيقاف مؤقت' : 'تشغيل'}>
        <Art show={show} className={x.film} />
        {!running && !ended && (
          <span className={x.bigPlay}>
            <Icon name="play" size={40} />
          </span>
        )}
      </button>
      <p className={x.demoNote}>الصوت المفضل: {profile.audio}، الترجمة: {profile.subs}.</p>
      <div className={x.floating}>
        {inIntro && (
          <button type="button" className={x.btnPrimary} onClick={() => seek(INTRO_TO)}>
            تخطي المقدمة
          </button>
        )}
        {nearEnd && next && (
          <div className={x.upNext}>
            <p>
              <small>الحلقة التالية</small>
              <strong>{parseKey(next)?.name}</strong>
            </p>
            <Link to={nav.href('watch', next)} go={() => nav.go('watch', next)} className={x.btnPrimary}>
              شاهد
            </Link>
            <button type="button" className={x.btn} onClick={() => setStay(true)}>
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
              className={x.btnPrimary}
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
        </div>
      </div>
    </main>
  );
}

/* ───────── ملف من الجهاز ───────── */
interface LocalFile {
  id: string;
  name: string;
  pos: number;
  duration: number;
}
const toVtt = (srt: string) => `WEBVTT\n\n${srt.replace(/^\uFEFF/, '').replace(/\r/g, '').replace(/(\d{2}:\d{2}:\d{2}),(\d{3})/g, '$1.$2')}`;

function LocalPlayer({ files, save, nav }: { files: LocalFile[]; save: (f: LocalFile) => void; nav: Nav }) {
  const [video, setVideo] = useState<{ id: string; name: string; url: string } | null>(null);
  const [track, setTrack] = useState('');
  const [error, setError] = useState('');
  const last = useRef(0);
  useEffect(() => () => void (video && URL.revokeObjectURL(video.url)), [video]);
  useEffect(() => () => void (track && URL.revokeObjectURL(track)), [track]);
  const keep = (el: HTMLVideoElement) => {
    if (!video || !el.duration || !el.currentTime) return;
    last.current = el.currentTime;
    save({ id: video.id, name: video.name, pos: el.currentTime, duration: el.duration });
  };
  return (
    <main className={x.local}>
      <Link to={nav.href('browse')} go={() => nav.go('browse')} className={x.btn}>
        <Icon name="arrowR" /> الرئيسية
      </Link>
      <h1 dir="auto">{video ? video.name : 'شغّل ملفاً من جهازك'}</h1>
      <p className={x.hint}>الملف يبقى على جهازك ولا يُرفع. نحفظ اسمه وموضع المشاهدة فقط.</p>
      <div className={x.pickers}>
        <label className={x.field}>
          <span>ملف الفيديو</span>
          <input
            className={x.input}
            type="file"
            accept="video/*"
            onChange={(e) => {
              const f = e.target.files?.[0];
              if (!f) return;
              setError('');
              setTrack('');
              last.current = 0;
              setVideo({ id: `${f.name}|${f.size}`, name: f.name, url: URL.createObjectURL(f) });
            }}
          />
        </label>
        <label className={x.field}>
          <span>ترجمة SRT (اختياري)</span>
          <input
            className={x.input}
            type="file"
            accept=".srt,.vtt"
            disabled={!video}
            onChange={(e) => {
              const f = e.target.files?.[0];
              if (!f) return;
              f.text().then(
                (text) => setTrack(URL.createObjectURL(new Blob([/^\uFEFF?WEBVTT/.test(text) ? text : toVtt(text)], { type: 'text/vtt' }))),
                () => setError('تعذرت قراءة ملف الترجمة.'),
              );
            }}
          />
        </label>
      </div>
      {error && (
        <p className={x.error} role="alert">
          {error}
        </p>
      )}
      {video && (
        <video
          key={video.url}
          className={x.video}
          src={video.url}
          controls
          onLoadedMetadata={(e) => {
            const saved = files.find((f) => f.id === video.id);
            if (saved && saved.pos < saved.duration * 0.97) e.currentTarget.currentTime = saved.pos;
          }}
          onTimeUpdate={(e) => Math.abs(e.currentTarget.currentTime - last.current) >= 5 && keep(e.currentTarget)}
          onPause={(e) => keep(e.currentTarget)}
          onError={() => setError('المتصفح لا يشغّل هذا النوع. جرّب MP4 أو WebM.')}
        >
          {track && <track key={track} kind="subtitles" src={track} srcLang="ar" label="الترجمة" default />}
        </video>
      )}
    </main>
  );
}

/* ───────── التطبيق ───────── */
export default function Mashhad() {
  const { page, param, go, href } = useRoute('mashhad', PAGES, PAGES[0]);
  const nav: Nav = { go, href };
  const [profiles, setProfiles] = usePersisted<Profile[]>('mashhad:profiles2', SEED_PROFILES);
  const [activeId, setActiveId] = usePersisted('mashhad:active', 'p1');
  const [progress, setProgress] = usePersisted<Progress>('mashhad:progress2', SEED_PROGRESS);
  const [lists, setLists] = usePersisted<Record<string, string[]>>('mashhad:list', SEED_LIST);
  const [toast, showToast] = useToast();
  const [query, setQuery] = useState('');
  const [pin, setPin] = usePersisted('mashhad:pin', '');
  const [hidden, setHidden] = usePersisted<Record<string, Record<string, number>>>('mashhad:hidden', {});
  const [files, setFiles] = usePersisted<Record<string, LocalFile[]>>('mashhad:files', {});
  const [undo, setUndo] = useState<{ text: string; run: () => void } | null>(null);
  useEffect(() => {
    if (!undo) return;
    const t = setTimeout(() => setUndo(null), 8000);
    return () => clearTimeout(t);
  }, [undo]);

  // clears the seeded watch history and lists; entries the visitor changed stay
  useStartBlank(() => {
    setProgress((all) =>
      Object.fromEntries(
        Object.entries(all).map(([pid, mine]) => [
          pid,
          Object.fromEntries(Object.entries(mine).filter(([key, w]) => SEED_PROGRESS[pid]?.[key]?.pos !== w.pos || SEED_PROGRESS[pid]?.[key]?.at !== w.at)),
        ]),
      ),
    );
    setLists((all) => Object.fromEntries(Object.entries(all).map(([pid, ids]) => [pid, ids.filter((id) => !SEED_LIST[pid]?.includes(id))])));
    setUndo(null);
  });

  const profile = profiles.find((p) => p.id === activeId) ?? profiles[0];
  const catalog = SHOWS.filter((t) => !profile.kids || t.age === 'all');
  const watched = progress[profile.id] ?? {};
  const list = (lists[profile.id] ?? []).filter((id) => catalog.some((t) => t.id === id));
  const listShows = list.map(byId).filter((t): t is Show => !!t);

  const history = Object.entries(watched)
    .sort((a, b) => b[1].at - a[1].at)
    .flatMap(([key, w]) => {
      const ep = parseKey(key);
      return ep && catalog.includes(ep.show) ? [{ key, ep, pos: w.pos, at: w.at }] : [];
    });
  // latest episode per show; a finished one offers the next
  const continuing = history.flatMap((h, n) => {
    if (history.findIndex((o) => o.ep.show === h.ep.show) !== n) return [];
    if (h.at <= (hidden[profile.id]?.[h.ep.show.id] ?? 0)) return [];
    if (h.pos < h.ep.duration * 0.95) return [{ ...h, isNext: false }];
    const key = nextKey(h.ep);
    const ep = key ? parseKey(key) : null;
    return key && ep ? [{ ...h, key, ep, pos: 0, isNext: true }] : [];
  });
  const myFiles = profile.kids ? [] : (files[profile.id] ?? []).filter((f) => f.pos < f.duration * 0.95);

  const resume = (t: Show) => {
    const last = history.find((h) => h.ep.show === t);
    if (!last) return epKey(t.id, 1, 1);
    return last.pos >= last.ep.duration * 0.95 ? (nextKey(last.ep) ?? last.key) : last.key;
  };

  const toggle = (id: string) => {
    const has = list.includes(id);
    setLists((all) => ({ ...all, [profile.id]: has ? (all[profile.id] ?? []).filter((v) => v !== id) : [id, ...(all[profile.id] ?? [])] }));
    if (!has) return showToast(`أُضيف «${byId(id)?.name}» إلى قائمتك`);
    const before = lists[profile.id] ?? [];
    const owner = profile.id;
    setUndo({ text: `حُذف «${byId(id)?.name}» من قائمتك`, run: () => setLists((all) => ({ ...all, [owner]: before })) });
  };

  const episode = page === 'watch' ? parseKey(param) : null;
  const local = page === 'watch' && param === 'local';
  const titled = page === 'title' ? byId(param) : undefined;
  const allowed = (t: Show) => catalog.includes(t);
  const pageName = { profiles: 'الملفات', browse: 'التصفح', title: titled?.name ?? 'غير موجود', watch: local ? 'ملف من جهازك' : (episode?.show.name ?? 'غير موجود'), list: 'قائمتي' }[page];
  useTitle(`مشهد: ${pageName}`);

  const q = query.trim();
  const lastSeen = (p: Profile) => {
    const latest = Object.entries(progress[p.id] ?? {}).sort((a, b) => b[1].at - a[1].at)[0];
    const ep = latest ? parseKey(latest[0]) : null;
    return ep ? `آخر مشاهدة: ${ep.show.name}` : 'لا مشاهدات بعد';
  };
  const save = (key: string, pos: number) =>
    setProgress((all) => {
      const mine = all[profile.id] ?? {};
      const at = Math.max(0, ...Object.values(mine).map((w) => w.at)) + 1;
      return { ...all, [profile.id]: { ...mine, [key]: { pos: Math.floor(pos), at } } };
    });

  const copyList = () => {
    const text = listShows.map((t) => `${t.name}، ${t.kind === 'film' ? 'فيلم' : 'مسلسل'}، ${lengthLabel(t)}`).join('\n');
    Promise.resolve()
      .then(() => navigator.clipboard.writeText(text))
      .then(
        () => showToast('نُسخت القائمة. الصقها في واتساب.'),
        () => showToast('تعذر النسخ من هذا المتصفح', 'err'),
      );
  };

  let body: ReactNode;
  if (page === 'profiles') {
    body = (
      <Profiles
        profiles={profiles}
        lastSeen={lastSeen}
        pin={pin}
        setPin={(v) => {
          setPin(v);
          showToast(v ? 'حُفظ رمز الوالدين' : 'أُلغي رمز الوالدين');
        }}
        locked={profile.kids}
        onEdit={(p) => {
          setProfiles((all) => all.map((v) => (v.id === p.id ? p : v)));
          showToast(`حُفظ ملف ${p.name}`);
        }}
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
          setFiles((all) => ({ ...all, [p.id]: [] }));
          showToast(`حُذف ملف ${p.name}`);
        }}
      />
    );
  } else if (local && !profile.kids) {
    body = (
      <LocalPlayer
        key={profile.id}
        files={files[profile.id] ?? []}
        save={(f) => setFiles((all) => ({ ...all, [profile.id]: [f, ...(all[profile.id] ?? []).filter((v) => v.id !== f.id)].slice(0, 6) }))}
        nav={nav}
      />
    );
  } else if (page === 'watch') {
    body =
      episode && allowed(episode.show) ? (
        <Player profile={profile} key={param} ep={episode} start={watched[param]?.pos ?? 0} save={(pos) => save(param, pos)} nav={nav} />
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
          similar={catalog.filter((t) => t !== titled && t.genre === titled.genre).slice(0, 4)}
        />
      ) : (
        <Missing nav={nav} title="العمل غير متاح" hint="الرابط غير صحيح أو أن العمل غير مناسب لهذا الملف." />
      );
  } else if (page === 'list') {
    body = (
      <main className={x.listPage}>
        <h1 className={x.pageTitle}>قائمة {profile.name}</h1>
        {listShows.length ? (
          <>
            <ProgrammeTable shows={listShows} nav={nav} list={list} toggle={toggle} removing />
            <div className={x.tableFoot}>
              <p className={x.hint}>{arCount(listShows.length, 'عمل واحد', 'عملان', 'أعمال', 'عملاً')}</p>
              <button type="button" className={x.btn} onClick={copyList}>
                نسخ للواتساب
              </button>
            </div>
          </>
        ) : (
          <Blank
            title="قائمتك فارغة"
            hint="أضف أي عمل بزر + في البرنامج ليظهر هنا."
            action={
              <Link to={href('browse')} go={() => go('browse')} className={x.btnPrimary}>
                تصفّح البرنامج
              </Link>
            }
          />
        )}
      </main>
    );
  } else {
    body = (
      <main className={x.browse}>
        {!q &&
          (continuing.length + myFiles.length > 0 ? (
            <section className={x.contSection}>
              <h2>تابع المشاهدة</h2>
              <ul className={x.stubs}>
                {myFiles.map((f) => (
                  <li key={f.id} className={x.cont}>
                    <div className={x.contHead}>
                      <Link to={href('watch', 'local')} go={() => go('watch', 'local')} className={x.contLink}>
                        <strong dir="auto">{f.name}</strong>
                        <small>ملف من جهازك، اختره مرة ثانية</small>
                      </Link>
                      <button
                        type="button"
                        className={x.iconBtn}
                        aria-label={`احذف ${f.name} من تابع المشاهدة`}
                        onClick={() => {
                          const before = files[profile.id] ?? [];
                          const owner = profile.id;
                          setFiles((all) => ({ ...all, [owner]: before.filter((v) => v.id !== f.id) }));
                          setUndo({ text: 'حُذف الملف من الصف', run: () => setFiles((all) => ({ ...all, [owner]: before })) });
                        }}
                      >
                        <Icon name="x" />
                      </button>
                    </div>
                    <Stub fraction={f.pos / f.duration} />
                    <p className={x.left}>بقي {minsLeft(f.duration - f.pos)}</p>
                  </li>
                ))}
                {continuing.map((h) => (
                  <li key={h.key} className={x.cont}>
                    <div className={x.contHead}>
                      <Link to={href('watch', h.key)} go={() => go('watch', h.key)} className={x.contLink}>
                        <strong>{h.ep.show.name}</strong>
                        <small>{epLabel(h.ep)}</small>
                      </Link>
                      <button
                        type="button"
                        className={x.iconBtn}
                        aria-label={`احذف ${h.ep.show.name} من تابع المشاهدة`}
                        onClick={() => {
                          const before = hidden;
                          setHidden((all) => ({ ...all, [profile.id]: { ...all[profile.id], [h.ep.show.id]: h.at } }));
                          setUndo({ text: `أُخفي «${h.ep.show.name}» من الصف`, run: () => setHidden(before) });
                        }}
                      >
                        <Icon name="x" />
                      </button>
                    </div>
                    <Stub fraction={h.pos / h.ep.duration} />
                    <p className={x.left}>{h.isNext ? 'الحلقة التالية' : `بقي ${minsLeft(h.ep.duration - h.pos)}`}</p>
                  </li>
                ))}
              </ul>
            </section>
          ) : (
            <p className={x.noCont}>لا يوجد ما تتابعه بعد. ابدأ أي حلقة وستجدها هنا.</p>
          ))}
        <div className={x.columns}>
          <Catalogue key={profile.id} shows={catalog} query={q} clearQuery={() => setQuery('')} nav={nav} list={list} toggle={toggle} />
          {!q && (
            <aside className={x.chart}>
              <h2>{profile.kids ? 'للصغار هذا الأسبوع' : 'الأكثر مشاهدة هذا الأسبوع'}</h2>
              <ol>
                {ranked(catalog)
                  .slice(0, 5)
                  .map((t, n) => (
                    <li key={t.id}>
                      <Link to={href('title', t.id)} go={() => go('title', t.id)}>
                        <b className={s.num}>{n + 1}</b>
                        <span>
                          <strong>{t.name}</strong>
                          <small>
                            <span className={s.num}>{count(t.views)}</span> مشاهدة
                          </small>
                        </span>
                      </Link>
                    </li>
                  ))}
              </ol>
            </aside>
          )}
        </div>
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
          {!profile.kids && (
            <Link to={href('watch', 'local')} go={() => go('watch', 'local')} className={x.localBtn}>
              <Icon name="play" /> شغّل ملفاً من جهازك
            </Link>
          )}
          <Link to={href('profiles')} go={() => go('profiles')} className={x.who}>
            <span className={x.whoLabel}>الملف:</span>
            <span className={x.whoName}>{profile.name}</span>
            <span className={x.srOnly}>تبديل الملف</span>
          </Link>
        </header>
      )}
      {body}
      {undo && (
        <div className={x.undoBar} role="status">
          <span>{undo.text}</span>
          <button
            type="button"
            className={x.btn}
            onClick={() => {
              undo.run();
              setUndo(null);
            }}
          >
            تراجع
          </button>
        </div>
      )}
      <div className={x.toastHost}>
        <Toast toast={toast} />
      </div>
    </div>
  );
}
