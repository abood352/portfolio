import '@fontsource/cairo/400.css';
import '@fontsource/cairo/500.css';
import '@fontsource/cairo/600.css';
import '@fontsource/noto-kufi-arabic/700.css';
import '@fontsource/noto-naskh-arabic/500.css';
import '@fontsource/noto-naskh-arabic/700.css';
import { useEffect, useRef, useState, type CSSProperties, type FormEvent, type PointerEvent as ReactPointerEvent, type ReactNode } from 'react';
import x from './nagham.module.css';
import { PhoneStage, Sheet, arCount, usePending } from '../gulf';
import { Icon, type IconName } from '../icons';
import { uid, usePersisted, useRoute, useStartBlank, useTitle, useToast } from '../kit';
import { Link, Toast } from '../ui';

const PAGES = ['now', 'library', 'list', 'queue', 'lines'] as const;
type Page = (typeof PAGES)[number];

/* ───────── catalog (all invented, no audio) ───────── */
interface Track {
  id: string;
  title: string;
  artist: string;
  dur: number;
  /** cover color id from SWATCHES */
  cover: string;
  lines: string[];
  /** set only for the visitor's own files (in memory until the page closes) */
  url?: string;
}

const TRACKS: Track[] = [
  {
    id: 'matar', title: 'مطر على النافذة', artist: 'ليان الحربي', dur: 184, cover: 'palm',
    lines: ['طرق المطر زجاج غرفتي', 'فأيقظ في الدفاتر اسمك القديم', 'تركت الشاي يبرد على مهل', 'وقلت للغيم خذني معك', 'كل قطرة رسالة لم تصل', 'وكل نافذة تنتظر أحداً', 'إذا صحا الصباح على هدوئه', 'سأفتح الباب ولا أسأل أين كنت'],
  },
  {
    id: 'rimal', title: 'رمال المساء (حفلة الرياض، تسجيل مباشر)', artist: 'فرقة سدير', dur: 212, cover: 'dusk',
    lines: ['مشينا والرمل ما زال دافئاً', 'والشمس تطوي عباءتها', 'يا ليل لا تستعجل علينا', 'ففي الحكاية بقية', 'نار صغيرة وحديث طويل', 'وصوت بعيد ينادي الرفاق', 'من ضيّع الدرب فليتبع ضحكتنا'],
  },
  {
    id: 'qahwa', title: 'قهوة الفجر', artist: 'تركي السبيعي', dur: 156, cover: 'rose',
    lines: ['دلة على الجمر تهمس', 'وهيل يملأ الدار', 'صباحك يا من سبقت الضوء', 'فنجانك الأول ينتظر', 'لا خبر أجمل من وجهك', 'ولا عجلة في هذا الوقت'],
  },
  {
    id: 'mina', title: 'أضواء الميناء', artist: 'ليان الحربي', dur: 198, cover: 'sun',
    lines: ['السفن تنام على كتف الرصيف', 'والموج يعدّ المصابيح', 'واحد للذي سافر', 'وواحد للذي بقي', 'وثالث لي حين أعود', 'يا بحر كم خبأت من وداع', 'رد إلينا صوتاً واحداً'],
  },
  { id: 'sarab', title: 'سراب 2', artist: 'نواف العتيبي', dur: 231, cover: 'rose', lines: [] },
  {
    id: 'darb', title: 'درب العودة', artist: 'فرقة سدير', dur: 176, cover: 'sea',
    lines: ['هذا الطريق أعرف حجارته', 'وأعرف ظل السدرة في آخره', 'طال الغياب ولم يطل', 'ما دام في البيت قنديل', 'أمي تعدّ الخطى من بعيد', 'وأنا أعدّ الشبابيك'],
  },
  { id: 'ghaima', title: 'مسودة غيمة (بدون توزيع)', artist: 'ريم الدوسري', dur: 143, cover: 'sun', lines: [] },
  {
    id: 'sahra', title: 'سهرة على السطح', artist: 'ريم الدوسري', dur: 204, cover: 'palm',
    lines: ['فرشنا الليل على سطحنا', 'وعلقنا النجوم بخيط', 'قل شيئاً لا يكتب', 'أو دعنا نسكت معاً', 'المدينة تحتنا تغفو', 'ونحن أول الساهرين وآخرهم'],
  },
  { id: 'nabd', title: 'نبض الشارع - آلي', artist: 'فنان غير معروف', dur: 167, cover: 'sea', lines: [] },
  { id: 'dalla', title: 'دلّة', artist: 'تركي السبيعي', dur: 97, cover: 'sun', lines: [] },
  { id: 'tariq', title: 'على طريق القصيم بعد صلاة العشاء', artist: 'نواف العتيبي', dur: 263, cover: 'dusk', lines: [] },
  { id: 'shurfa', title: 'شرفة', artist: 'ليان الحربي مع ريم الدوسري', dur: 189, cover: 'rose', lines: [] },
  { id: 'samri', title: 'سامري الليلة الأخيرة (جلسة كاملة)', artist: 'فرقة سدير', dur: 428, cover: 'sea', lines: [] },
  { id: 'wasm', title: 'أول الوسم', artist: 'ريم الدوسري', dur: 171, cover: 'palm', lines: [] },
];

const byId = new Map(TRACKS.map((t) => [t.id, t]));

const SWATCHES = [
  { id: 'rose', label: 'طوبي', color: '#8a3b32' },
  { id: 'sun', label: 'قمحي', color: '#8f6420' },
  { id: 'sea', label: 'بحري', color: '#2b5876' },
  { id: 'palm', label: 'نخيلي', color: '#1f4d36' },
  { id: 'dusk', label: 'فحمي', color: '#4a4a42' },
];

interface Playlist {
  id: string;
  name: string;
  swatch: string;
  ids: string[];
}

const SEED_LISTS: Playlist[] = [
  { id: 'morning', name: 'دوام الصبح', swatch: 'sun', ids: ['qahwa', 'ghaima', 'darb', 'matar', 'sahra', 'rimal', 'mina'] },
  { id: 'drive', name: 'خط الدمام إلى الرياض', swatch: 'sea', ids: ['mina', 'rimal', 'nabd', 'sarab'] },
  { id: 'rain', name: 'مذاكرة آخر الليل', swatch: 'dusk', ids: ['matar', 'sahra'] },
];
const SEED_LIKED = ['matar', 'mina', 'darb', 'qahwa'];

const SLEEP = [
  { label: 'بعد 15 دقيقة', secs: 900 },
  { label: 'بعد 30 دقيقة', secs: 1800 },
  { label: 'بعد 45 دقيقة', secs: 2700 },
  { label: 'بعد 60 دقيقة', secs: 3600 },
];

type Repeat = 'off' | 'all' | 'one';
const REPEAT_LABEL: Record<Repeat, string> = { off: 'بلا تكرار', all: 'تكرار القائمة', one: 'تكرار المقطوعة' };
type Sleep = number | 'end' | null;
interface Undo {
  n: number;
  text: string;
  run: () => void;
}

const TABS: { id: Page; label: string; icon: IconName }[] = [
  { id: 'now', label: 'الآن', icon: 'play' },
  { id: 'library', label: 'المكتبة', icon: 'layers' },
  { id: 'queue', label: 'الدور', icon: 'grid' },
  { id: 'lines', label: 'الكلمات', icon: 'mic' },
];

const ROW = 64;
const clock = (sec: number) => `${Math.floor(sec / 60)}:${String(Math.floor(sec % 60)).padStart(2, '0')}`;
const tracksLabel = (n: number) => arCount(n, 'مقطوعة واحدة', 'مقطوعتان', 'مقطوعات', 'مقطوعة');
const minutesLabel = (n: number) => arCount(n, 'دقيقة واحدة', 'دقيقتان', 'دقائق', 'دقيقة');
const totalText = (ids: string[]) => {
  const secs = ids.reduce((a, id) => a + (byId.get(id)?.dur ?? 0), 0);
  if (secs < 60) return clock(secs);
  const min = Math.round(secs / 60);
  if (min < 60) return minutesLabel(min);
  const hours = arCount(Math.floor(min / 60), 'ساعة', 'ساعتان', 'ساعات', 'ساعة');
  return min % 60 ? `${hours} و${minutesLabel(min % 60)}` : hours;
};
/** search ignores diacritics and common Arabic spelling variants */
const fold = (v: string) =>
  v.toLowerCase().replace(/[\u064B-\u065F\u0670\u0640]/g, '').replace(/[أإآ]/g, 'ا').replace(/ى/g, 'ي').replace(/ة/g, 'ه');

interface Lyrics {
  lines: string[];
  at: (number | null)[];
}

/** plain lines or LRC lines such as [01:02.50] text */
function parseLyrics(text: string): Lyrics {
  const out: Lyrics = { lines: [], at: [] };
  for (const raw of text.split('\n')) {
    const line = raw.trim();
    if (/^\[[a-z]+:.*\]$/i.test(line)) continue;
    const m = /^\[(\d+):(\d{1,2}(?:\.\d+)?)\]\s*(.*)$/.exec(line);
    const words = m ? m[3] : line;
    if (!words) continue;
    out.lines.push(words);
    out.at.push(m ? Number(m[1]) * 60 + Number(m[2]) : null);
  }
  return out;
}

function stamp(sec: number) {
  const cs = Math.round(sec * 100);
  const two = (n: number) => String(n).padStart(2, '0');
  return `[${two(Math.floor(cs / 6000))}:${two(Math.floor(cs / 100) % 60)}.${two(cs % 100)}]`;
}

function downloadLrc(name: string, lyrics: Lyrics) {
  const body = lyrics.lines.map((line, i) => `${lyrics.at[i] === null ? '' : stamp(lyrics.at[i]!)}${line}`).join('\n');
  const url = URL.createObjectURL(new Blob([body], { type: 'text/plain;charset=utf-8' }));
  const a = document.createElement('a');
  a.href = url;
  a.download = `${name}.lrc`;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

/** duration in seconds, or null when the browser cannot read the file */
const probe = (url: string) =>
  new Promise<number | null>((resolve) => {
    const a = new Audio();
    a.preload = 'metadata';
    a.onloadedmetadata = () => resolve(Number.isFinite(a.duration) ? Math.max(1, Math.round(a.duration)) : null);
    a.onerror = () => resolve(null);
    a.src = url;
  });
const swatchOf = (id: string) => SWATCHES.find((w) => w.id === id) ?? SWATCHES[0];
const coverStyle = (id: string) => ({ '--cover': swatchOf(id).color }) as CSSProperties;
const tracksOf = (ids: string[]) => ids.flatMap((id) => byId.get(id) ?? []);

function move<T>(list: T[], from: number, to: number) {
  const next = [...list];
  const [item] = next.splice(from, 1);
  next.splice(to, 0, item);
  return next;
}

function shuffled<T>(list: T[]) {
  const next = [...list];
  for (let i = next.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [next[i], next[j]] = [next[j], next[i]];
  }
  return next;
}

/* ───────── small pieces ───────── */
function Skip({ dir }: { dir: 'prev' | 'next' }) {
  return (
    <svg width="26" height="26" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
      {dir === 'next' ? <path d="M5 5l10 7-10 7zM16 5h3v14h-3z" /> : <path d="M19 5L9 12l10 7zM5 5h3v14H5z" />}
    </svg>
  );
}

const REEL_MIN = 28;
const REEL_MAX = 80;
/** wound tape area grows linearly with time, so the diameter follows a square root */
const reelSize = (share: number) => Math.sqrt(REEL_MIN ** 2 + (REEL_MAX ** 2 - REEL_MIN ** 2) * Math.max(0, Math.min(1, share)));

function Cassette({ track, pos }: { track: Track; pos: number }) {
  const done = pos / track.dur;
  return (
    <div className={x.cassette} style={coverStyle(track.cover)} aria-hidden="true">
      <div className={x.paper}>
        <b>{track.title}</b>
        <span>
          {track.artist}
          <span className={x.num}>{clock(track.dur)}</span>
        </span>
      </div>
      <div className={x.reels}>
        {[1 - done, done].map((share, i) => (
          <span key={i} className={x.slot}>
            <span className={x.reel} style={{ inlineSize: reelSize(share), blockSize: reelSize(share) }}>
              <i className={x.hub} />
            </span>
          </span>
        ))}
      </div>
    </div>
  );
}

function Seek({ track, pos, onSeek }: { track: Track; pos: number; onSeek: (v: number) => void }) {
  const share = `${(pos / track.dur) * 100}%`;
  return (
    <div className={x.seek}>
      <div className={x.seekBar}>
        <i />
        <i className={x.seekFill} style={{ inlineSize: share }} />
        <i className={x.knob} style={{ insetInlineStart: share }} />
        <input type="range" min={0} max={track.dur - 1} value={pos} onChange={(e) => onSeek(Number(e.target.value))} aria-label="موضع التشغيل" aria-valuetext={`${clock(pos)} من ${clock(track.dur)}`} />
      </div>
      <div className={x.times}>
        <span className={x.num}>{clock(pos)}</span>
        <span className={x.num}>{clock(track.dur)}</span>
      </div>
    </div>
  );
}

function TrackRow({ n, track, active, playing, onPlay, children }: { n: number; track: Track; active: boolean; playing: boolean; onPlay: () => void; children?: ReactNode }) {
  return (
    <li className={`${x.row} ${active ? x.rowActive : ''}`}>
      <button type="button" className={x.rowMain} onClick={onPlay} aria-label={`تشغيل ${track.title}`}>
        <span className={`${x.num} ${x.rowNo}`}>{n}</span>
        <span className={x.rowText}>
          <strong>{track.title}</strong>
          <small>
            {active ? (playing ? 'تعمل الآن، ' : 'متوقفة، ') : ''}
            {track.artist}
          </small>
        </span>
        <span className={`${x.num} ${x.rowTime}`}>{clock(track.dur)}</span>
      </button>
      {children}
    </li>
  );
}

function Total({ ids }: { ids: string[] }) {
  return (
    <p className={x.total}>
      <span>{tracksLabel(ids.length)}</span>
      <span>{totalText(ids)}</span>
    </p>
  );
}

function Blank({ title, hint, action }: { title: string; hint?: string; action?: ReactNode }) {
  return (
    <div className={x.empty}>
      <strong>{title}</strong>
      {hint && <p>{hint}</p>}
      {action}
    </div>
  );
}

function ListForm({ initial, taken, onSave }: { initial?: Playlist; taken: string[]; onSave: (name: string, swatch: string) => void }) {
  const [name, setName] = useState(initial?.name ?? '');
  const [swatch, setSwatch] = useState(initial?.swatch ?? 'rose');
  const [error, setError] = useState('');
  const [pending, run] = usePending();
  const submit = (e: FormEvent) => {
    e.preventDefault();
    const clean = name.trim();
    if (clean.length < 2) return setError('اكتب اسماً من حرفين على الأقل.');
    if (taken.includes(clean)) return setError('لديك قائمة بهذا الاسم. اختر اسماً مختلفاً.');
    run(() => onSave(clean, swatch), 500);
  };
  return (
    <form className={x.form} onSubmit={submit} noValidate>
      <label className={x.field}>
        <span>اسم القائمة</span>
        <input
          className={x.input}
          value={name}
          maxLength={30}
          aria-invalid={!!error}
          onChange={(e) => {
            setName(e.target.value);
            setError('');
          }}
        />
      </label>
      {error && (
        <p className={x.error} role="alert">{error}</p>
      )}
      <fieldset className={x.swatches}>
        <legend>لون الغلاف</legend>
        {SWATCHES.map((w) => (
          <label key={w.id}>
            <input type="radio" name="swatch" checked={swatch === w.id} onChange={() => setSwatch(w.id)} />
            <i style={coverStyle(w.id)} />
            <span>{w.label}</span>
          </label>
        ))}
      </fieldset>
      <button type="submit" className={x.primary} disabled={pending}>{pending ? 'جارٍ الحفظ' : initial ? 'حفظ التعديلات' : 'إنشاء القائمة'}</button>
    </form>
  );
}

/** pointer drag to reorder, with the same moves available as buttons */
function QueueList({ items, onMove, onRemove, onPlay }: { items: Track[]; onMove: (from: number, to: number) => void; onRemove: (i: number) => void; onPlay: (id: string) => void }) {
  const [drag, setDrag] = useState<{ from: number; start: number; dy: number } | null>(null);
  const clamp = (i: number) => Math.max(0, Math.min(items.length - 1, i));
  const to = drag ? clamp(drag.from + Math.round(drag.dy / ROW)) : 0;
  const shift = (i: number) => {
    if (!drag) return 0;
    if (i === drag.from) return drag.dy;
    if (i > drag.from && i <= to) return -ROW;
    if (i < drag.from && i >= to) return ROW;
    return 0;
  };
  const down = (e: ReactPointerEvent<HTMLSpanElement>, from: number) => {
    e.currentTarget.setPointerCapture(e.pointerId);
    setDrag({ from, start: e.clientY, dy: 0 });
  };
  const up = () => {
    if (drag && to !== drag.from) onMove(drag.from, to);
    setDrag(null);
  };
  return (
    <ol className={x.queue}>
      {items.map((t, i) => (
        <li key={t.id} className={`${x.qRow} ${drag?.from === i ? x.dragging : ''}`} style={{ transform: `translateY(${shift(i)}px)`, transition: drag && drag.from !== i ? 'transform 150ms' : 'none' }}>
          <span className={x.grip} aria-hidden="true" onPointerDown={(e) => down(e, i)} onPointerMove={(e) => drag && setDrag({ ...drag, dy: e.clientY - drag.start })} onPointerUp={up} onPointerCancel={() => setDrag(null)}>
            <i />
            <i />
            <i />
          </span>
          <button type="button" className={x.qMain} onClick={() => onPlay(t.id)} aria-label={`تشغيل ${t.title}`}>
            <strong>{t.title}</strong>
            <small>{t.artist}</small>
          </button>
          <button type="button" className={`${x.icon} ${x.up}`} disabled={i === 0} onClick={() => onMove(i, i - 1)} aria-label={`تقديم ${t.title}`}>
            <Icon name="chevD" size={18} />
          </button>
          <button type="button" className={x.icon} disabled={i === items.length - 1} onClick={() => onMove(i, i + 1)} aria-label={`تأخير ${t.title}`}>
            <Icon name="chevD" size={18} />
          </button>
          <button type="button" className={x.icon} onClick={() => onRemove(i)} aria-label={`إزالة ${t.title} من الدور`}>
            <Icon name="x" size={18} />
          </button>
        </li>
      ))}
    </ol>
  );
}

type SheetState = { kind: 'sleep' } | { kind: 'track'; id: string } | { kind: 'new'; trackId?: string } | { kind: 'edit' } | { kind: 'add' } | null;

export default function Nagham() {
  const { page, param, go, href } = useRoute<Page>('nagham', PAGES, 'now');
  const [lists, setLists] = usePersisted<Playlist[]>('nagham:lists2', SEED_LISTS);
  const [liked, setLiked] = usePersisted<string[]>('nagham:liked2', SEED_LIKED);
  const [queue, setQueue] = usePersisted<string[]>('nagham:queue2', ['matar', 'rimal', 'qahwa', 'mina', 'sahra']);
  const [currentId, setCurrentId] = usePersisted<string>('nagham:current', 'matar');
  const [pos, setPos] = usePersisted<number>('nagham:pos', 37);
  const [repeat, setRepeat] = usePersisted<Repeat>('nagham:repeat', 'off');
  const [playing, setPlaying] = useState(false);
  const [sleep, setSleep] = useState<Sleep>(null);
  const [sheet, setSheet] = useState<SheetState>(null);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [undo, setUndo] = useState<Undo | null>(null);
  const [tab, setTab] = useState<'lists' | 'tracks'>('lists');
  const [query, setQuery] = useState('');
  const [follow, setFollow] = useState(true);
  const [toast, say] = useToast();
  const activeLine = useRef<HTMLLIElement>(null);
  const audio = useRef<HTMLAudioElement>(null);
  const picker = useRef<HTMLInputElement>(null);
  const [, setAdded] = useState(0);
  const [ownLyrics, setOwnLyrics] = usePersisted<Record<string, Lyrics>>('nagham:lyrics', {});
  const [draft, setDraft] = useState<{ id: string; text: string } | null>(null);

  useStartBlank(() => {
    setLists((all) => all.filter((l) => !SEED_LISTS.some((seeded) => seeded.id === l.id)));
    setLiked((ids) => ids.filter((id) => !SEED_LIKED.includes(id)));
    setSheet(null);
    setConfirmDelete(false);
    setUndo(null);
    if (page === 'list') go('library');
  });

  // own files live in memory only: forget ids left over from an earlier visit
  useEffect(() => {
    const alive = (id: string) => byId.has(id);
    if (!queue.every(alive)) setQueue(queue.filter(alive));
    if (!liked.every(alive)) setLiked(liked.filter(alive));
    if (!lists.every((l) => l.ids.every(alive))) setLists(lists.map((l) => ({ ...l, ids: l.ids.filter(alive) })));
    if (!alive(currentId)) {
      setCurrentId(TRACKS[0].id);
      setPos(0);
    }
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  const current = byId.get(currentId) ?? TRACKS[0];
  const index = queue.indexOf(current.id);
  const upcoming = tracksOf(queue.slice(index + 1));
  const custom = ownLyrics[current.id];
  const lines = custom?.lines ?? current.lines;
  const lineCount = lines.length;
  const stamped = !!custom && custom.at.some((v) => v !== null);
  const nextStamp = custom ? custom.at.indexOf(null) : -1;
  const atEnd = index >= queue.length - 1 && repeat === 'off';
  // with list repeat on, the last track is followed by the first
  const nextUp = upcoming[0] ?? (repeat === 'all' ? byId.get(queue[0]) : undefined);
  /* the first few seconds are the intro, then lines are spread evenly */
  const intro = 6;
  const step = lineCount ? (current.dur - intro) / lineCount : 0;
  const lineIndex = stamped
    ? custom.at.reduce<number>((last, v, i) => (v !== null && Math.floor(v) <= pos ? i : last), -1)
    : lineCount && pos >= intro ? Math.min(lineCount - 1, Math.floor((pos - intro) / step)) : -1;

  const start = (id: string) => {
    // a track started from outside the queue joins it right after the current one
    setQueue((q) => (q.includes(id) ? q : [...q.slice(0, q.indexOf(current.id) + 1), id, ...q.slice(q.indexOf(current.id) + 1)]));
    setCurrentId(id);
    setPos(0);
    setPlaying(true);
  };

  /** play a track from a context list, which becomes the queue */
  const playFrom = (id: string, ids: string[]) => {
    setQueue(ids);
    start(id);
  };

  const skip = (delta: 1 | -1) => {
    if (delta === -1 && (pos > 4 || (index <= 0 && repeat === 'off'))) return setPos(0);
    if (delta === 1 && atEnd) return;
    const next = queue[index + delta] ?? (delta === 1 ? queue[0] : queue[queue.length - 1]);
    if (next) {
      setCurrentId(next);
      setPos(0);
    }
  };

  const finish = () => {
    if (sleep === 'end') {
      setSleep(null);
      setPlaying(false);
      setPos(0);
      say('توقف التشغيل بنهاية المقطوعة');
    } else if (repeat === 'one') {
      setPos(0);
    } else if (index < queue.length - 1) {
      start(queue[index + 1]);
    } else if (repeat === 'all') {
      start(queue[0] ?? current.id);
    } else {
      setPlaying(false);
      setPos(0);
    }
  };

  useEffect(() => {
    if (!playing || current.url) return;
    const t = setTimeout(() => (pos + 1 >= current.dur ? finish() : setPos(pos + 1)), 1000);
    return () => clearTimeout(t);
    // finish() reads the latest state on every tick because the effect re-runs with it
  }, [playing, pos, current.id, sleep, repeat, queue]); // eslint-disable-line react-hooks/exhaustive-deps

  const unplayable = () => {
    setPlaying(false);
    say(`تعذر تشغيل ${current.title}، جرّب mp3`, 'err');
  };
  const playAudio = () => {
    audio.current?.play().catch((e: DOMException) => {
      if (e.name !== 'AbortError') unplayable();
    });
  };

  // the visitor's own files drive the position from the audio element
  useEffect(() => {
    const a = audio.current;
    if (!a) return;
    if (!current.url) return a.pause();
    if (a.getAttribute('src') !== current.url) {
      a.src = current.url;
      a.currentTime = pos;
    }
    if (playing) playAudio();
    else a.pause();
  }, [current.url, playing]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    const a = audio.current;
    if (!a || !current.url || Math.abs(a.currentTime - pos) <= 1.2) return;
    a.currentTime = pos;
    if (playing) playAudio();
  }, [pos]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    if (typeof sleep !== 'number') return;
    const t = setTimeout(() => {
      if (sleep > 1) return setSleep(sleep - 1);
      setSleep(null);
      setPlaying(false);
      say('انتهى مؤقت النوم وتوقف التشغيل');
    }, 1000);
    return () => clearTimeout(t);
  }, [sleep, say]);

  useEffect(() => {
    if (!undo) return;
    const t = setTimeout(() => setUndo(null), 6000);
    return () => clearTimeout(t);
  }, [undo]);

  useEffect(() => {
    if (page !== 'lines' || !follow) return;
    const el = activeLine.current;
    const box = el?.closest<HTMLElement>('[data-demo-scroll]');
    if (!el || !box) return;
    const delta = el.getBoundingClientRect().top - box.getBoundingClientRect().top - box.clientHeight / 2;
    box.scrollBy({ top: delta });
  }, [page, lineIndex, follow]);

  const toggleLike = (id: string) => {
    const has = liked.includes(id);
    setLiked(has ? liked.filter((l) => l !== id) : [id, ...liked]);
    say(has ? 'أزيلت من المفضلة' : 'أضيفت إلى المفضلة');
  };

  const offerUndo = (text: string, run: () => void) => setUndo({ n: Date.now(), text, run });

  const enqueue = (id: string, next: boolean) => {
    if (id === current.id) return say('هذه المقطوعة تعمل الآن', 'err');
    const rest = queue.filter((q) => q !== id);
    const at = next ? rest.indexOf(current.id) + 1 : rest.length;
    setQueue([...rest.slice(0, at), id, ...rest.slice(at)]);
    say(next ? 'ستعمل بعد الحالية' : 'أضيفت إلى آخر الدور');
  };

  const addFiles = async (files: File[]) => {
    let added = 0;
    const failed: string[] = [];
    for (const file of files) {
      const id = `f-${file.size}-${file.name}`;
      if (byId.has(id)) continue;
      const url = URL.createObjectURL(file);
      const dur = await probe(url);
      if (dur === null || byId.has(id)) {
        URL.revokeObjectURL(url);
        if (dur === null) failed.push(file.name);
        continue;
      }
      const name = file.name.replace(/\.[^.]+$/, '');
      const cut = name.indexOf(' - ');
      const look = SWATCHES[TRACKS.length % SWATCHES.length];
      const track: Track = {
        id,
        title: cut > 0 ? name.slice(cut + 3).trim() : name,
        artist: cut > 0 ? name.slice(0, cut).trim() : 'فنان غير معروف',
        dur, cover: look.id, lines: [], url,
      };
      TRACKS.push(track);
      byId.set(id, track);
      added++;
    }
    setAdded((n) => n + 1);
    if (added) {
      setTab('tracks');
      setQuery('');
    }
    if (failed.length) say(`تعذر تشغيل ${failed[0]}، جرّب mp3`, 'err');
    else say(added ? `أُضيفت ${tracksLabel(added)}` : 'الملفات مضافة من قبل');
  };

  const stampLine = () => {
    if (!custom || nextStamp < 0) return;
    const now = current.url && audio.current ? audio.current.currentTime : pos;
    setOwnLyrics({ ...ownLyrics, [current.id]: { ...custom, at: custom.at.map((v, i) => (i === nextStamp ? now : v)) } });
  };

  const saveLyrics = () => {
    if (!draft) return;
    const parsed = parseLyrics(draft.text);
    const rest = { ...ownLyrics };
    if (parsed.lines.length) rest[draft.id] = parsed;
    else delete rest[draft.id];
    setOwnLyrics(rest);
    setDraft(null);
    say(parsed.lines.length ? 'حُفظت الكلمات' : 'أُزيلت الكلمات المضافة');
  };

  const editLyrics = () =>
    setDraft({
      id: current.id,
      text: lines.map((line, i) => `${custom && custom.at[i] !== null ? stamp(custom.at[i]!) : ''}${line}`).join('\n'),
    });

  const copyList = async (name: string, rows: Track[]) => {
    const text = [name, ...rows.map((r, i) => `${i + 1}. ${r.title}، ${r.artist} (${clock(r.dur)})`), `المدة: ${totalText(rows.map((r) => r.id))}`].join('\n');
    try {
      await navigator.clipboard.writeText(text);
      say('نُسخت');
    } catch {
      say(`تعذر نسخ ${name}، اسمح بالوصول إلى الحافظة`, 'err');
    }
  };

  const patchList = (id: string, patch: Partial<Playlist>) => setLists((all) => all.map((l) => (l.id === id ? { ...l, ...patch } : l)));

  const listId = page === 'list' ? param : '';
  const openList = lists.find((l) => l.id === listId);
  const isLiked = listId === 'liked';
  const listIds = isLiked ? liked : (openList?.ids ?? []);
  const listName = isLiked ? 'المقطوعات المفضلة' : openList?.name;

  const titles: Record<Page, string> = { now: current.title, library: 'المكتبة', list: listName ?? 'قائمة غير موجودة', queue: 'دور التشغيل', lines: 'الكلمات' };
  useTitle(`${titles[page]} | نغم`);

  const playButton = (size: string) => (
    <button type="button" className={`${x.play} ${size}`} onClick={() => setPlaying(!playing)} aria-label={playing ? 'إيقاف مؤقت' : 'تشغيل'}>
      <Icon name={playing ? 'pause' : 'play'} size={size === x.big ? 30 : 20} />
    </button>
  );

  const likeButton = (t: Track) => (
    <button type="button" className={`${x.icon} ${liked.includes(t.id) ? x.loved : ''}`} aria-pressed={liked.includes(t.id)} aria-label={`تفضيل ${t.title}`} onClick={() => toggleLike(t.id)}>
      <Icon name="heart" size={20} />
    </button>
  );

  const moreButton = (t: Track) => (
    <button type="button" className={x.icon} onClick={() => setSheet({ kind: 'track', id: t.id })} aria-label={`خيارات ${t.title}`}>
      <span className={x.dots} aria-hidden="true" />
    </button>
  );

  const q = query.trim();
  const found = TRACKS.filter((t) => !q || fold(t.title).includes(fold(q)) || fold(t.artist).includes(fold(q)));

  let body: ReactNode;

  if (page === 'now') {
    body = (
      <div className={x.now}>
        <header className={x.nowHead}>
          <span className={x.brand}>نغم</span>
          <button type="button" className={`${x.button} ${sleep !== null ? x.buttonOn : ''}`} onClick={() => setSheet({ kind: 'sleep' })}>
            <Icon name="moon" size={18} />
            {sleep === null ? 'مؤقت النوم' : sleep === 'end' ? 'حتى نهاية المقطوعة' : <span className={x.num}>{clock(sleep)}</span>}
          </button>
        </header>
        <Cassette track={current} pos={pos} />
        <div className={x.meta}>
          <div>
            <h1>{current.title}</h1>
            <p>{current.artist}</p>
          </div>
          {likeButton(current)}
          {moreButton(current)}
        </div>
        <Seek track={current} pos={pos} onSeek={setPos} />
        <div className={x.transport}>
          <button type="button" className={x.icon} onClick={() => skip(-1)} aria-label="السابق">
            <Skip dir="prev" />
          </button>
          {playButton(x.big)}
          <button type="button" className={x.icon} disabled={atEnd} onClick={() => skip(1)} aria-label="التالي">
            <Skip dir="next" />
          </button>
        </div>
        <div className={x.under}>
          <button type="button" className={repeat !== 'off' ? x.underOn : undefined} onClick={() => setRepeat(repeat === 'off' ? 'all' : repeat === 'all' ? 'one' : 'off')}>
            <Icon name="refresh" size={18} />
            {REPEAT_LABEL[repeat]}
          </button>
          <Link to={href('lines')} go={() => go('lines')}>
            <Icon name="mic" size={18} />
            الكلمات
          </Link>
        </div>
        <Link to={href('queue')} go={() => go('queue')} className={x.peek}>
          <small>التالية</small>
          <strong>{nextUp?.title ?? 'لا شيء في الدور'}</strong>
          <Icon name="chevL" size={20} />
        </Link>
      </div>
    );
  } else if (page === 'library') {
    body = (
      <div className={x.page}>
        <header className={x.head}>
          <h1>المكتبة</h1>
          <div className={x.headActions}>
            <button type="button" className={x.button} onClick={() => setSheet({ kind: 'new' })}>
              قائمة جديدة
            </button>
            <button type="button" className={x.primary} onClick={() => picker.current?.click()}>
              <Icon name="plus" size={18} />
              أضف ملفات
            </button>
            <input
              ref={picker}
              type="file"
              accept="audio/*"
              multiple
              hidden
              onChange={(e) => {
                addFiles([...(e.target.files ?? [])]);
                e.target.value = '';
              }}
            />
          </div>
        </header>
        <p className={x.filesNote}>المقطوعات المدرجة بلا صوت. تبقى ملفاتك حتى إغلاق الصفحة.</p>
        <div className={x.viewTabs} role="group" aria-label="عرض المكتبة">
          <button type="button" aria-pressed={tab === 'lists'} onClick={() => setTab('lists')}>القوائم</button>
          <button type="button" aria-pressed={tab === 'tracks'} onClick={() => setTab('tracks')}>كل المقطوعات</button>
        </div>
        {tab === 'lists' ? (
          <>
            <ul className={x.shelf}>
              {[{ id: 'liked', name: 'المفضلة', swatch: 'palm', ids: liked }, ...lists].map((l) => (
                <li key={l.id}>
                  <Link to={href('list', l.id)} go={() => go('list', l.id)}>
                    <span className={x.spine} style={coverStyle(l.swatch)} aria-hidden="true" />
                    <span className={x.shelfName}>{l.name}</span>
                    <span className={x.shelfMeta}>
                      <span>{tracksLabel(l.ids.length)}</span>
                      {l.ids.length > 0 && <span>{totalText(l.ids)}</span>}
                    </span>
                  </Link>
                </li>
              ))}
            </ul>
            {lists.length === 0 && <Blank title="لا توجد قوائم بعد" hint="أنشئ أول قائمة" />}
          </>
        ) : (
          <>
            <label className={x.search}>
              <Icon name="search" size={18} />
              <input value={query} onChange={(e) => setQuery(e.target.value)} placeholder="ابحث باسم المقطوعة أو الفنان" aria-label="بحث في المقطوعات" />
            </label>
            {found.length === 0 ? (
              <Blank
                title="لا توجد نتائج"
                hint={`لا مقطوعة تطابق «${q}».`}
                action={
                  <button type="button" className={x.button} onClick={() => setQuery('')}>مسح البحث</button>
                }
              />
            ) : (
              <ul>
                {found.map((t, i) => (
                  <TrackRow key={t.id} n={i + 1} track={t} active={t.id === current.id} playing={playing} onPlay={() => playFrom(t.id, found.map((f) => f.id))}>
                    {likeButton(t)}
                    {moreButton(t)}
                  </TrackRow>
                ))}
              </ul>
            )}
            {found.length > 0 && <Total ids={found.map((f) => f.id)} />}
          </>
        )}
      </div>
    );
  } else if (page === 'list') {
    if (!listName) {
      body = (
        <div className={x.page}>
          <h1 className={x.srTitle}>قائمة غير موجودة</h1>
          <Blank
            title="هذه القائمة غير موجودة"
            hint="ربما حذفتها أو أن الرابط غير صحيح."
            action={
              <Link to={href('library')} go={() => go('library')} className={x.primary}>العودة إلى المكتبة</Link>
            }
          />
        </div>
      );
    } else {
      const look = swatchOf(isLiked ? 'palm' : openList!.swatch);
      const rows = tracksOf(listIds);
      body = (
        <div className={x.page}>
          <div className={x.hero}>
            <Link to={href('library')} go={() => go('library')} className={x.back}>
              <Icon name="arrowR" size={20} />
              المكتبة
            </Link>
            <div className={x.heroTitle}>
              <span className={x.spine} style={coverStyle(look.id)} aria-hidden="true" />
              <h1>{listName}</h1>
            </div>
            <p>
              {tracksLabel(rows.length)}
              {rows.length > 0 && `، ${totalText(listIds)}`}
            </p>
          </div>
          <div className={x.actions}>
            <button type="button" className={x.primary} disabled={!rows.length} onClick={() => playFrom(listIds[0], listIds)}>
              <Icon name="play" size={18} />
              تشغيل الكل
            </button>
            <button type="button" className={x.button} disabled={rows.length < 2} onClick={() => { const mix = shuffled(listIds); playFrom(mix[0], mix); }}>
              <Icon name="swap" size={18} />
              تشغيل عشوائي
            </button>
            {openList && (
              <>
                <button type="button" className={x.icon} onClick={() => setSheet({ kind: 'add' })} aria-label="إضافة مقطوعات">
                  <Icon name="plus" />
                </button>
                <button type="button" className={x.icon} onClick={() => setSheet({ kind: 'edit' })} aria-label="تعديل القائمة">
                  <Icon name="edit" />
                </button>
                <button type="button" className={x.icon} onClick={() => setConfirmDelete(true)} aria-label="حذف القائمة">
                  <Icon name="trash" />
                </button>
              </>
            )}
          </div>
          {rows.length > 0 && (
            <button type="button" className={x.textLink} onClick={() => copyList(listName, rows)}>نسخ القائمة</button>
          )}
          {rows.length === 0 ? (
            <Blank
              title="القائمة فارغة"
              hint={isLiked ? 'اضغط القلب بجانب أي مقطوعة لتظهر هنا.' : undefined}
              action={
                openList && (
                  <button type="button" className={x.button} onClick={() => setSheet({ kind: 'add' })}>إضافة مقطوعات</button>
                )
              }
            />
          ) : (
            <ul>
              {rows.map((t, i) => (
                <TrackRow key={t.id} n={i + 1} track={t} active={t.id === current.id} playing={playing} onPlay={() => playFrom(t.id, listIds)}>
                  {openList && (
                    <button type="button" className={`${x.icon} ${x.up}`} disabled={i === 0} aria-label={`تقديم ${t.title} في القائمة`} onClick={() => patchList(openList.id, { ids: move(openList.ids, i, i - 1) })}>
                      <Icon name="chevD" size={18} />
                    </button>
                  )}
                  {openList && (
                    <button type="button" className={x.icon} disabled={i === rows.length - 1} aria-label={`تأخير ${t.title} في القائمة`} onClick={() => patchList(openList.id, { ids: move(openList.ids, i, i + 1) })}>
                      <Icon name="chevD" size={18} />
                    </button>
                  )}
                  {openList ? (
                    <button
                      type="button"
                      className={x.icon}
                      aria-label={`إزالة ${t.title} من القائمة`}
                      onClick={() => {
                        const before = openList.ids;
                        patchList(openList.id, { ids: before.filter((id) => id !== t.id) });
                        offerUndo(`أزيلت «${t.title}» من القائمة`, () => patchList(openList.id, { ids: before }));
                      }}
                    >
                      <Icon name="x" size={18} />
                    </button>
                  ) : (
                    likeButton(t)
                  )}
                </TrackRow>
              ))}
            </ul>
          )}
          {rows.length > 0 && <Total ids={listIds} />}
        </div>
      );
    }
  } else if (page === 'queue') {
    body = (
      <div className={x.page}>
        <header className={x.head}>
          <h1>دور التشغيل</h1>
          <button
            type="button"
            className={x.button}
            disabled={upcoming.length < 2}
            onClick={() => { const before = queue; setQueue([...queue.slice(0, index + 1), ...shuffled(queue.slice(index + 1))]); offerUndo('خُلط الدور', () => setQueue(before)); }}
          >
            <Icon name="swap" size={18} />
            خلط القادم
          </button>
        </header>
        <h2 className={x.sub}>الحالية</h2>
        <ul>
          <TrackRow n={index + 1 || 1} track={current} active playing={playing} onPlay={() => setPlaying(!playing)}>
            {likeButton(current)}
          </TrackRow>
        </ul>
        <h2 className={x.sub}>القادم، {tracksLabel(upcoming.length)}</h2>
        {upcoming.length === 0 ? (
          <Blank
            title="لا شيء بعد هذه المقطوعة"
            hint="أضف من المكتبة أو شغّل قائمة كاملة."
            action={
              <Link to={href('library')} go={() => go('library')} className={x.button}>فتح المكتبة</Link>
            }
          />
        ) : (
          <>
            <QueueList
              items={upcoming}
              onPlay={start}
              onMove={(from, to) => setQueue([...queue.slice(0, index + 1), ...move(queue.slice(index + 1), from, to)])}
              onRemove={(i) => {
                const before = queue;
                setQueue(queue.filter((id) => id !== upcoming[i].id));
                offerUndo(`أزيلت «${upcoming[i].title}» من الدور`, () => setQueue(before));
              }}
            />
          </>
        )}
      </div>
    );
  } else {
    body = (
      <div className={x.lyrics}>
        <header className={x.lyricsHead}>
          <div>
            <h1>{current.title}</h1>
            <p>{current.artist}</p>
          </div>
          {lineCount > 0 && draft?.id !== current.id && (
            <button type="button" className={`${x.button} ${follow ? x.buttonOn : ''}`} aria-pressed={follow} onClick={() => setFollow(!follow)}>
              {follow && <Icon name="check" size={16} />}
              تتبع السطر
            </button>
          )}
        </header>
        {draft?.id === current.id ? (
          <form className={x.lyricsForm} onSubmit={(e) => { e.preventDefault(); saveLyrics(); }}>
            <label className={x.field}>
              <span>الكلمات، سطر لكل جملة (تُقبل صيغة LRC)</span>
              <textarea className={x.input} rows={10} value={draft.text} onChange={(e) => setDraft({ ...draft, text: e.target.value })} />
            </label>
            <div className={x.lyricsTools}>
              <button type="submit" className={x.primary}>حفظ</button>
              <button type="button" className={x.button} onClick={() => setDraft(null)}>إلغاء</button>
            </div>
          </form>
        ) : lineCount === 0 ? (
          <Blank
            title="لا توجد كلمات"
            action={
              <button type="button" className={x.button} onClick={editLyrics}>أضف الكلمات</button>
            }
          />
        ) : (
          <>
            <div className={x.lyricsTools}>
              <button type="button" className={x.button} onClick={editLyrics}>{custom ? 'تعديل الكلمات' : 'أضف الكلمات'}</button>
              {nextStamp >= 0 && (
                <button type="button" className={x.primary} disabled={!playing} onClick={stampLine}>السطر التالي</button>
              )}
              {stamped && (
                <>
                  <button type="button" className={x.button} onClick={() => downloadLrc(current.title, custom)}>تنزيل LRC</button>
                  <button type="button" className={x.textLink} onClick={() => {
                    const before = ownLyrics;
                    setOwnLyrics({ ...ownLyrics, [current.id]: { ...custom, at: custom.lines.map(() => null) } });
                    offerUndo('مُسح التوقيت', () => setOwnLyrics(before));
                  }}>مسح التوقيت</button>
                </>
              )}
            </div>
            {nextStamp >= 0 && (
              <p className={x.stampHint}>{playing ? `اضغط «السطر التالي» عند بداية: ${lines[nextStamp]}` : 'شغّل المقطوعة لضبط توقيت الأسطر.'}</p>
            )}
            <ol className={x.lines}>
              {lines.map((text, i) => (
                <li key={i} ref={i === lineIndex ? activeLine : undefined}>
                  <button
                    type="button"
                    className={i === lineIndex ? x.lineOn : i < lineIndex ? x.linePast : undefined}
                    aria-current={i === lineIndex ? 'true' : undefined}
                    onClick={() => {
                      const at = stamped ? custom.at[i] : intro + i * step;
                      if (at === null) return;
                      setPos(Math.ceil(at));
                      setPlaying(true);
                    }}
                  >
                    {text}
                  </button>
                </li>
              ))}
            </ol>
          </>
        )}
      </div>
    );
  }

  const sheetTrack = sheet?.kind === 'track' ? byId.get(sheet.id) : undefined;

  const overlay = (
    <>
      {sheet?.kind === 'sleep' && (
        <Sheet title="مؤقت النوم" onClose={() => setSheet(null)}>
          <div className={x.options}>
            {SLEEP.map((o) => (
              <button key={o.secs} type="button" onClick={() => { setSleep(o.secs); setSheet(null); say(`يتوقف ${o.label}`); }}>
                {o.label}
              </button>
            ))}
            <button type="button" aria-pressed={sleep === 'end'} onClick={() => { setSleep('end'); setSheet(null); say('يتوقف بنهاية المقطوعة'); }}>
              عند نهاية المقطوعة
            </button>
            {sleep !== null && (
              <button type="button" className={x.optionDanger} onClick={() => { setSleep(null); setSheet(null); say('أُلغي مؤقت النوم'); }}>
                إلغاء المؤقت
              </button>
            )}
          </div>
        </Sheet>
      )}
      {sheetTrack && (
        <Sheet title={sheetTrack.title} onClose={() => setSheet(null)}>
          <div className={x.options}>
            <button type="button" onClick={() => { enqueue(sheetTrack.id, true); setSheet(null); }}>تشغيلها تالياً</button>
            <button type="button" onClick={() => { enqueue(sheetTrack.id, false); setSheet(null); }}>إضافتها إلى آخر الدور</button>
            <p className={x.hint}>أضفها إلى قائمة</p>
            {lists.map((l) => {
              const inside = l.ids.includes(sheetTrack.id);
              return (
                <button
                  key={l.id}
                  type="button"
                  disabled={inside}
                  onClick={() => {
                    patchList(l.id, { ids: [...l.ids, sheetTrack.id] });
                    setSheet(null);
                    say(`أضيفت إلى «${l.name}»`);
                  }}
                >
                  {l.name}
                  {inside && <small>موجودة فيها</small>}
                </button>
              );
            })}
            <button type="button" onClick={() => setSheet({ kind: 'new', trackId: sheetTrack.id })}>
              <span>قائمة جديدة</span>
              <Icon name="plus" size={18} />
            </button>
          </div>
        </Sheet>
      )}
      {sheet?.kind === 'new' && (
        <Sheet title="قائمة جديدة" onClose={() => setSheet(null)}>
          <ListForm
            taken={lists.map((l) => l.name)}
            onSave={(name, swatch) => {
              const id = `pl-${uid()}`;
              setLists([...lists, { id, name, swatch, ids: sheet.trackId ? [sheet.trackId] : [] }]);
              setSheet(null);
              say('أُنشئت القائمة');
              go('list', id);
            }}
          />
        </Sheet>
      )}
      {sheet?.kind === 'edit' && openList && (
        <Sheet title="تعديل القائمة" onClose={() => setSheet(null)}>
          <ListForm
            initial={openList}
            taken={lists.filter((l) => l.id !== openList.id).map((l) => l.name)}
            onSave={(name, swatch) => {
              patchList(openList.id, { name, swatch });
              setSheet(null);
              say('حُفظت');
            }}
          />
        </Sheet>
      )}
      {sheet?.kind === 'add' && openList && (
        <Sheet title="إضافة مقطوعات" onClose={() => setSheet(null)}>
          <ul className={x.picker}>
            {TRACKS.map((t) => {
              const inside = openList.ids.includes(t.id);
              return (
                <li key={t.id}>
                  <button type="button" aria-pressed={inside} onClick={() => patchList(openList.id, { ids: inside ? openList.ids.filter((id) => id !== t.id) : [...openList.ids, t.id] })}>
                    <span className={x.spine} style={coverStyle(t.cover)} aria-hidden="true" />
                    <span className={x.rowText}>
                      <strong>{t.title}</strong>
                      <small>{t.artist}</small>
                    </span>
                    <span className={x.mark}>
                      <Icon name={inside ? 'check' : 'plus'} size={18} />
                    </span>
                  </button>
                </li>
              );
            })}
          </ul>
        </Sheet>
      )}
      {confirmDelete && openList && (
        <Sheet title="حذف القائمة" onClose={() => setConfirmDelete(false)}>
          <p>ستحذف قائمة «{openList.name}». تبقى المقطوعات في المكتبة.</p>
          <div className={x.actions}>
            <button type="button" className={x.danger} onClick={() => {
              const gone = openList;
              const at = lists.indexOf(gone);
              setLists(lists.filter((l) => l.id !== gone.id));
              setConfirmDelete(false);
              offerUndo(`حُذفت «${gone.name}»`, () => setLists((all) => [...all.slice(0, at), gone, ...all.slice(at)]));
              go('library');
            }}>
              حذف
            </button>
            <button type="button" className={x.button} onClick={() => setConfirmDelete(false)}>إبقاء القائمة</button>
          </div>
        </Sheet>
      )}
      {undo && (
        <div key={undo.n} className={x.undo} role="status">
          <span>{undo.text}</span>
          <button type="button" onClick={() => { undo.run(); setUndo(null); }}>
            تراجع
          </button>
        </div>
      )}
      <Toast toast={toast} />
      <audio
        ref={audio}
        preload="metadata"
        onTimeUpdate={(e) => current.url && setPos(Math.min(current.dur - 1, Math.floor(e.currentTarget.currentTime)))}
        onEnded={() => {
          finish();
          // repeating the same file: the position effect may see no change
          if (repeat === 'one' && sleep !== 'end') {
            if (audio.current) audio.current.currentTime = 0;
            playAudio();
          }
        }}
        onError={() => current.url && unplayable()}
      />
    </>
  );

  const tabs = (
    <>
      {page !== 'now' && (
        <div className={x.mini}>
          <Link to={href('now')} go={() => go('now')} className={x.miniMain}>
            <span className={x.rowText}>
              <strong>{current.title}</strong>
              <small>{current.artist}</small>
            </span>
          </Link>
          {playButton(x.small)}
          <button type="button" className={x.icon} disabled={atEnd} onClick={() => skip(1)} aria-label="التالي">
            <Skip dir="next" />
          </button>
          <i className={x.miniBar} style={{ transform: `scaleX(${pos / current.dur})` }} aria-hidden="true" />
        </div>
      )}
      <nav className={x.tabs} aria-label="أقسام التطبيق">
        {TABS.map((tabItem) => (
          <Link key={tabItem.id} to={href(tabItem.id)} go={() => go(tabItem.id)} current={tabItem.id === (page === 'list' ? 'library' : page)}>
            <Icon name={tabItem.icon} size={20} />
            {tabItem.label}
          </Link>
        ))}
      </nav>
    </>
  );

  return (
    <PhoneStage
      className={x.theme}
      scrollKey={`${page}:${listId}`}
      tabs={tabs}
      overlay={overlay}
      aside={
        <div className={x.aside}>
          <p className={x.asideName}>نغم</p>
          <p>المقطوعات المدرجة بلا صوت. أضف ملفاتك لتسمعها.</p>
        </div>
      }
    >
      {body}
    </PhoneStage>
  );
}
