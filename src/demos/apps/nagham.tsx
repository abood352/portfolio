import '@fontsource/rubik/400.css';
import '@fontsource/rubik/500.css';
import '@fontsource/rubik/700.css';
import '@fontsource/reem-kufi/700.css';
import { useEffect, useRef, useState, type CSSProperties, type FormEvent, type PointerEvent as ReactPointerEvent, type ReactNode } from 'react';
import x from './nagham.module.css';
import { Empty, PhoneStage, Sheet, TabBar, arCount, usePending } from '../gulf';
import { Icon } from '../icons';
import { uid, usePersisted, useRoute, useTitle, useToast } from '../kit';
import { Dialog, Link, Toast, s } from '../ui';

const PAGES = ['now', 'library', 'list', 'queue', 'lines'] as const;
type Page = (typeof PAGES)[number];

/* ───────── catalog (all invented, no audio) ───────── */
interface Track {
  id: string;
  title: string;
  artist: string;
  dur: number;
  from: string;
  to: string;
  lines: string[];
}

const TRACKS: Track[] = [
  {
    id: 'matar', title: 'مطر على النافذة', artist: 'ليان الحربي', dur: 184, from: '#ff4d6d', to: '#5b2a86',
    lines: ['طرق المطر زجاج غرفتي', 'فأيقظ في الدفاتر اسمك القديم', 'تركت الشاي يبرد على مهل', 'وقلت للغيم خذني معك', 'كل قطرة رسالة لم تصل', 'وكل نافذة تنتظر أحداً', 'إذا صحا الصباح على هدوئه', 'سأفتح الباب ولا أسأل أين كنت'],
  },
  {
    id: 'rimal', title: 'رمال المساء', artist: 'فرقة سدير', dur: 212, from: '#ffb24d', to: '#c2255c',
    lines: ['مشينا والرمل ما زال دافئاً', 'والشمس تطوي عباءتها', 'يا ليل لا تستعجل علينا', 'ففي الحكاية بقية', 'نار صغيرة وحديث طويل', 'وصوت بعيد ينادي الرفاق', 'من ضيّع الدرب فليتبع ضحكتنا'],
  },
  {
    id: 'qahwa', title: 'قهوة الفجر', artist: 'تركي السبيعي', dur: 156, from: '#d9a066', to: '#6b2d1f',
    lines: ['دلة على الجمر تهمس', 'وهيل يملأ الدار', 'صباحك يا من سبقت الضوء', 'فنجانك الأول ينتظر', 'لا خبر أجمل من وجهك', 'ولا عجلة في هذا الوقت'],
  },
  {
    id: 'mina', title: 'أضواء الميناء', artist: 'ليان الحربي', dur: 198, from: '#3ec6c0', to: '#1d3f8f',
    lines: ['السفن تنام على كتف الرصيف', 'والموج يعدّ المصابيح', 'واحد للذي سافر', 'وواحد للذي بقي', 'وثالث لي حين أعود', 'يا بحر كم خبأت من وداع', 'رد إلينا صوتاً واحداً'],
  },
  { id: 'sarab', title: 'سراب', artist: 'نواف العتيبي', dur: 231, from: '#f4d35e', to: '#ee6c4d', lines: [] },
  {
    id: 'darb', title: 'درب العودة', artist: 'فرقة سدير', dur: 176, from: '#7bd389', to: '#14555a',
    lines: ['هذا الطريق أعرف حجارته', 'وأعرف ظل السدرة في آخره', 'طال الغياب ولم يطل', 'ما دام في البيت قنديل', 'أمي تعدّ الخطى من بعيد', 'وأنا أعدّ الشبابيك'],
  },
  { id: 'ghaima', title: 'غيمة صغيرة', artist: 'ريم الدوسري', dur: 143, from: '#8ec5ff', to: '#7048e8', lines: [] },
  {
    id: 'sahra', title: 'سهرة على السطح', artist: 'ريم الدوسري', dur: 204, from: '#e879f9', to: '#3b1d6e',
    lines: ['فرشنا الليل على سطحنا', 'وعلقنا النجوم بخيط', 'قل شيئاً لا يكتب', 'أو دعنا نسكت معاً', 'المدينة تحتنا تغفو', 'ونحن أول الساهرين وآخرهم'],
  },
  { id: 'nabd', title: 'نبض الشارع', artist: 'نواف العتيبي', dur: 167, from: '#ff7a45', to: '#86144a', lines: [] },
];

const byId = new Map(TRACKS.map((t) => [t.id, t]));

const SWATCHES = [
  { id: 'rose', label: 'وردي', from: '#ff4d6d', to: '#4c1d5f' },
  { id: 'sun', label: 'كهرماني', from: '#ffc24d', to: '#b5305c' },
  { id: 'sea', label: 'بحري', from: '#4fd1c5', to: '#23408e' },
  { id: 'palm', label: 'نخيلي', from: '#9be564', to: '#12615c' },
  { id: 'dusk', label: 'بنفسجي', from: '#b794f4', to: '#2a1b5e' },
];

interface Playlist {
  id: string;
  name: string;
  swatch: string;
  ids: string[];
}

const SEED_LISTS: Playlist[] = [
  { id: 'morning', name: 'صباح هادئ', swatch: 'sun', ids: ['qahwa', 'ghaima', 'darb'] },
  { id: 'drive', name: 'طريق الليل', swatch: 'sea', ids: ['mina', 'rimal', 'nabd', 'sarab'] },
  { id: 'rain', name: 'أيام المطر', swatch: 'dusk', ids: ['matar', 'sahra'] },
];

const SLEEP = [
  { label: 'بعد 20 ثانية (للتجربة)', secs: 20 },
  { label: 'بعد 15 دقيقة', secs: 900 },
  { label: 'بعد 30 دقيقة', secs: 1800 },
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

const ROW = 64;
const clock = (sec: number) => `${Math.floor(sec / 60)}:${String(Math.floor(sec % 60)).padStart(2, '0')}`;
const tracksLabel = (n: number) => arCount(n, 'مقطوعة واحدة', 'مقطوعتان', 'مقطوعات', 'مقطوعة');
const totalMin = (ids: string[]) => Math.round(ids.reduce((a, id) => a + (byId.get(id)?.dur ?? 0), 0) / 60);
const swatchOf = (id: string) => SWATCHES.find((w) => w.id === id) ?? SWATCHES[0];
const grad = (from: string, to: string) => ({ '--from': from, '--to': to }) as CSSProperties;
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

/** stable pseudo-random bar heights for a track */
function barsOf(id: string) {
  let seed = [...id].reduce((a, c) => a * 31 + c.charCodeAt(0), 7) % 9973;
  return Array.from({ length: 40 }, () => {
    seed = (seed * 137 + 71) % 9973;
    return 0.25 + (seed % 75) / 100;
  });
}

/* ───────── small pieces ───────── */
function Skip({ dir }: { dir: 'prev' | 'next' }) {
  return (
    <svg width="26" height="26" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
      {dir === 'next' ? <path d="M5 5l10 7-10 7zM16 5h3v14h-3z" /> : <path d="M19 5L9 12l10 7zM5 5h3v14H5z" />}
    </svg>
  );
}

function Art({ from, to, size = 48 }: { from: string; to: string; size?: number }) {
  return <span className={x.art} style={{ ...grad(from, to), inlineSize: size, blockSize: size }} aria-hidden="true" />;
}

function Disc({ track, playing }: { track: Track; playing: boolean }) {
  return (
    <div className={`${x.deck} ${playing ? x.on : ''}`} style={grad(track.from, track.to)} aria-hidden="true">
      <div className={x.disc}>
        <span className={x.label}>
          <b>{track.title}</b>
        </span>
      </div>
      <svg className={x.arm} viewBox="0 0 60 150">
        <circle cx="42" cy="16" r="12" className={x.armBase} />
        <path d="M42 16 L42 96 L22 128" className={x.armRod} />
        <rect x="12" y="122" width="16" height="22" rx="4" transform="rotate(32 20 133)" className={x.armHead} />
      </svg>
    </div>
  );
}

function Wave({ track, pos, playing, onSeek }: { track: Track; pos: number; playing: boolean; onSeek: (v: number) => void }) {
  const bars = barsOf(track.id);
  const done = (pos / track.dur) * bars.length;
  return (
    <div className={x.seek}>
      <div className={`${x.wave} ${playing ? x.on : ''}`}>
        {bars.map((h, i) => (
          <i key={i} className={i < done ? x.played : undefined} style={{ blockSize: `${h * 100}%`, animationDelay: `${(i % 7) * -130}ms` }} />
        ))}
        <input type="range" min={0} max={track.dur - 1} value={pos} onChange={(e) => onSeek(Number(e.target.value))} aria-label="موضع التشغيل" aria-valuetext={`${clock(pos)} من ${clock(track.dur)}`} />
      </div>
      <div className={x.times}>
        <span>{clock(pos)}</span>
        <span>{clock(track.dur)}</span>
      </div>
    </div>
  );
}

function TrackRow({ track, active, playing, onPlay, children }: { track: Track; active: boolean; playing: boolean; onPlay: () => void; children?: ReactNode }) {
  return (
    <li className={`${x.row} ${active ? x.rowActive : ''}`}>
      <button type="button" className={x.rowMain} onClick={onPlay} aria-label={`تشغيل ${track.title}`}>
        <Art from={track.from} to={track.to} />
        <span className={x.rowText}>
          <strong>{track.title}</strong>
          <small>
            {active ? (playing ? 'تعمل الآن، ' : 'متوقفة، ') : ''}
            {track.artist}
          </small>
        </span>
        <span className={`${s.num} ${x.rowTime}`}>{clock(track.dur)}</span>
      </button>
      {children}
    </li>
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
      <label className={s.field}>
        <span>اسم القائمة</span>
        <input
          className={s.input}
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
            <Art from={w.from} to={w.to} size={44} />
            <span>{w.label}</span>
          </label>
        ))}
      </fieldset>
      <button type="submit" className={`${s.btn} ${s.btnPrimary}`} disabled={pending}>{pending ? 'جارٍ الحفظ' : initial ? 'حفظ التعديلات' : 'إنشاء القائمة'}</button>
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
        <li key={t.id} className={`${x.qRow} ${drag?.from === i ? x.dragging : ''}`} style={{ transform: `translateY(${shift(i)}px)`, transition: drag && drag.from !== i ? 'transform 160ms' : 'none' }}>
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
  const [lists, setLists] = usePersisted<Playlist[]>('nagham:lists', SEED_LISTS);
  const [liked, setLiked] = usePersisted<string[]>('nagham:liked', ['matar', 'mina']);
  const [queue, setQueue] = usePersisted<string[]>('nagham:queue', ['matar', 'rimal', 'qahwa', 'mina', 'sahra']);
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

  const current = byId.get(currentId) ?? TRACKS[0];
  const index = queue.indexOf(current.id);
  const upcoming = tracksOf(queue.slice(index + 1));
  const lineCount = current.lines.length;
  /* the first few seconds are the intro, then lines are spread evenly */
  const intro = 6;
  const step = lineCount ? (current.dur - intro) / lineCount : 0;
  const lineIndex = lineCount && pos >= intro ? Math.min(lineCount - 1, Math.floor((pos - intro) / step)) : -1;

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
    if (delta === -1 && pos > 4) return setPos(0);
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
    if (!playing) return;
    const t = setTimeout(() => (pos + 1 >= current.dur ? finish() : setPos(pos + 1)), 1000);
    return () => clearTimeout(t);
    // finish() reads the latest state on every tick because the effect re-runs with it
  }, [playing, pos, current.id, sleep, repeat, queue]); // eslint-disable-line react-hooks/exhaustive-deps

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
    const still = matchMedia('(prefers-reduced-motion: reduce)').matches;
    box.scrollBy({ top: delta, behavior: still ? 'auto' : 'smooth' });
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

  const patchList = (id: string, patch: Partial<Playlist>) => setLists((all) => all.map((l) => (l.id === id ? { ...l, ...patch } : l)));

  const listId = page === 'list' ? param : '';
  const openList = lists.find((l) => l.id === listId);
  const isLiked = listId === 'liked';
  const listIds = isLiked ? liked : (openList?.ids ?? []);
  const listName = isLiked ? 'المقطوعات المفضلة' : openList?.name;

  const titles: Record<Page, string> = { now: current.title, library: 'المكتبة', list: listName ?? 'قائمة غير موجودة', queue: 'دور التشغيل', lines: 'كلمات متزامنة' };
  useTitle(`${titles[page]} — نغم`);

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
  const found = TRACKS.filter((t) => !q || t.title.includes(q) || t.artist.includes(q));

  let body: ReactNode;

  if (page === 'now') {
    body = (
      <div className={x.now} style={grad(current.from, current.to)}>
        <header className={x.nowHead}>
          <span className={x.brand}>نغم</span>
          <button type="button" className={`${x.chip} ${sleep !== null ? x.chipOn : ''}`} onClick={() => setSheet({ kind: 'sleep' })}>
            <Icon name="moon" size={18} />
            {sleep === null ? 'مؤقت النوم' : sleep === 'end' ? 'حتى نهاية المقطوعة' : <span className={s.num}>{clock(sleep)}</span>}
          </button>
        </header>
        <Disc track={current} playing={playing} />
        <div className={x.meta}>
          <div>
            <h1>{current.title}</h1>
            <p>{current.artist}</p>
          </div>
          {likeButton(current)}
          {moreButton(current)}
        </div>
        <Wave track={current} pos={pos} playing={playing} onSeek={setPos} />
        <div className={x.transport}>
          <button type="button" className={x.icon} onClick={() => skip(-1)} aria-label="السابقة">
            <Skip dir="prev" />
          </button>
          {playButton(x.big)}
          <button type="button" className={x.icon} onClick={() => skip(1)} aria-label="التالية">
            <Skip dir="next" />
          </button>
        </div>
        <div className={x.under}>
          <button type="button" className={`${x.chip} ${repeat !== 'off' ? x.chipOn : ''}`} onClick={() => setRepeat(repeat === 'off' ? 'all' : repeat === 'all' ? 'one' : 'off')}>
            <Icon name="refresh" size={18} />
            {REPEAT_LABEL[repeat]}
          </button>
          <Link to={href('lines')} go={() => go('lines')} className={x.chip}>
            <Icon name="mic" size={18} />
            الكلمات
          </Link>
        </div>
        <Link to={href('queue')} go={() => go('queue')} className={x.peek}>
          <span>
            <small>التالية</small>
            <strong>{upcoming[0]?.title ?? 'لا شيء في الدور'}</strong>
          </span>
          <Icon name="chevL" size={20} />
        </Link>
      </div>
    );
  } else if (page === 'library') {
    body = (
      <div className={x.page}>
        <header className={x.head}>
          <h1>المكتبة</h1>
          <button type="button" className={`${s.btn} ${s.btnPrimary} ${s.sm}`} onClick={() => setSheet({ kind: 'new' })}>
            <Icon name="plus" size={18} />
            قائمة جديدة
          </button>
        </header>
        <div className={s.segmented} role="group" aria-label="عرض المكتبة">
          <button type="button" aria-pressed={tab === 'lists'} onClick={() => setTab('lists')}>القوائم</button>
          <button type="button" aria-pressed={tab === 'tracks'} onClick={() => setTab('tracks')}>كل المقطوعات</button>
        </div>
        {tab === 'lists' ? (
          <>
            <Link to={href('list', 'liked')} go={() => go('list', 'liked')} className={x.likedCard}>
              <Icon name="heart" size={28} />
              <span>
                <strong>المقطوعات المفضلة</strong>
                <small>{tracksLabel(liked.length)}</small>
              </span>
            </Link>
            {lists.length === 0 ? (
              <Empty icon="layers" title="لا توجد قوائم بعد" hint="أنشئ قائمة واجمع فيها ما تحب سماعه." />
            ) : (
              <ul className={x.crates}>
                {lists.map((l) => (
                  <li key={l.id}>
                    <Link to={href('list', l.id)} go={() => go('list', l.id)} className={x.crate}>
                      <span className={x.sleeve} style={grad(swatchOf(l.swatch).from, swatchOf(l.swatch).to)} aria-hidden="true">
                        <i />
                      </span>
                      <strong>{l.name}</strong>
                      <small>{tracksLabel(l.ids.length)}</small>
                    </Link>
                  </li>
                ))}
              </ul>
            )}
          </>
        ) : (
          <>
            <label className={x.search}>
              <Icon name="search" size={18} />
              <input value={query} onChange={(e) => setQuery(e.target.value)} placeholder="ابحث باسم المقطوعة أو الفنان" aria-label="بحث في المقطوعات" />
            </label>
            {found.length === 0 ? (
              <Empty
                icon="search"
                title="لا توجد نتائج"
                hint={`لا مقطوعة تطابق «${q}».`}
                action={
                  <button type="button" className={`${s.btn} ${s.sm}`} onClick={() => setQuery('')}>مسح البحث</button>
                }
              />
            ) : (
              <ul className={x.tracks}>
                {found.map((t) => (
                  <TrackRow key={t.id} track={t} active={t.id === current.id} playing={playing} onPlay={() => playFrom(t.id, found.map((f) => f.id))}>
                    {likeButton(t)}
                    {moreButton(t)}
                  </TrackRow>
                ))}
              </ul>
            )}
          </>
        )}
      </div>
    );
  } else if (page === 'list') {
    if (!listName) {
      body = (
        <div className={x.page}>
          <h1 className={x.srTitle}>قائمة غير موجودة</h1>
          <Empty
            icon="layers"
            title="هذه القائمة غير موجودة"
            hint="ربما حذفتها أو أن الرابط غير صحيح."
            action={
              <Link to={href('library')} go={() => go('library')} className={`${s.btn} ${s.btnPrimary}`}>العودة إلى المكتبة</Link>
            }
          />
        </div>
      );
    } else {
      const look = isLiked ? SWATCHES[0] : swatchOf(openList!.swatch);
      const rows = tracksOf(listIds);
      body = (
        <div className={x.page}>
          <div className={x.hero} style={grad(look.from, look.to)}>
            <Link to={href('library')} go={() => go('library')} className={x.back}>
              <Icon name="arrowR" size={20} />
              المكتبة
            </Link>
            <h1>{listName}</h1>
            <p>
              {tracksLabel(rows.length)}، <span className={s.num}>{totalMin(listIds)}</span> دقيقة تقريباً
            </p>
          </div>
          <div className={x.actions}>
            <button type="button" className={`${s.btn} ${s.btnPrimary}`} disabled={!rows.length} onClick={() => playFrom(listIds[0], listIds)}>
              <Icon name="play" size={18} />
              تشغيل الكل
            </button>
            <button type="button" className={s.btn} disabled={rows.length < 2} onClick={() => { const mix = shuffled(listIds); playFrom(mix[0], mix); }}>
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
          {rows.length === 0 ? (
            <Empty
              icon={isLiked ? 'heart' : 'layers'}
              title="القائمة فارغة"
              hint={isLiked ? 'اضغط القلب بجانب أي مقطوعة لتظهر هنا.' : 'أضف مقطوعات من زر الإضافة.'}
              action={
                openList && (
                  <button type="button" className={`${s.btn} ${s.sm}`} onClick={() => setSheet({ kind: 'add' })}>إضافة مقطوعات</button>
                )
              }
            />
          ) : (
            <ul className={x.tracks}>
              {rows.map((t, i) => (
                <TrackRow key={t.id} track={t} active={t.id === current.id} playing={playing} onPlay={() => playFrom(t.id, listIds)}>
                  {openList && (
                    <button type="button" className={`${x.icon} ${x.up}`} disabled={i === 0} aria-label={`تقديم ${t.title} في القائمة`} onClick={() => patchList(openList.id, { ids: move(openList.ids, i, i - 1) })}>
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
            className={`${s.btn} ${s.sm}`}
            disabled={upcoming.length < 2}
            onClick={() => { const before = queue; setQueue([...queue.slice(0, index + 1), ...shuffled(queue.slice(index + 1))]); offerUndo('خلطنا ترتيب القادم', () => setQueue(before)); }}
          >
            <Icon name="swap" size={18} />
            خلط القادم
          </button>
        </header>
        <h2 className={x.sub}>الحالية</h2>
        <ul className={x.tracks}>
          <TrackRow track={current} active playing={playing} onPlay={() => setPlaying(!playing)}>
            {likeButton(current)}
          </TrackRow>
        </ul>
        <h2 className={x.sub}>القادم، {tracksLabel(upcoming.length)}</h2>
        {upcoming.length === 0 ? (
          <Empty
            icon="layers"
            title="لا شيء بعد هذه المقطوعة"
            hint="أضف من المكتبة أو شغّل قائمة كاملة."
            action={
              <Link to={href('library')} go={() => go('library')} className={`${s.btn} ${s.sm}`}>فتح المكتبة</Link>
            }
          />
        ) : (
          <>
            <p className={x.hint}>اسحب المقبض أو استخدم السهمين لإعادة الترتيب.</p>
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
      <div className={x.lyrics} style={grad(current.from, current.to)}>
        <header className={x.lyricsHead}>
          <div>
            <h1>{current.title}</h1>
            <p>{current.artist}</p>
          </div>
          {lineCount > 0 && (
            <button type="button" className={`${x.chip} ${follow ? x.chipOn : ''}`} aria-pressed={follow} onClick={() => setFollow(!follow)}>
              {follow && <Icon name="check" size={16} />}
              تتبع السطر
            </button>
          )}
        </header>
        {lineCount === 0 ? (
          <Empty
            icon="mic"
            title="مقطوعة موسيقية بلا كلمات"
            action={
              <button type="button" className={`${s.btn} ${s.sm}`} onClick={() => start(TRACKS[0].id)}>جرّب «{TRACKS[0].title}»</button>
            }
          />
        ) : (
          <ol className={x.lines}>
            {current.lines.map((text, i) => (
              <li key={text} ref={i === lineIndex ? activeLine : undefined}>
                <button
                  type="button"
                  className={i === lineIndex ? x.lineOn : i < lineIndex ? x.linePast : undefined}
                  aria-current={i === lineIndex ? 'true' : undefined}
                  onClick={() => { setPos(Math.ceil(intro + i * step)); setPlaying(true); }}
                >
                  {text}
                </button>
              </li>
            ))}
          </ol>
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
              <button key={o.secs} type="button" onClick={() => { setSleep(o.secs); setSheet(null); say('ضبطنا مؤقت النوم'); }}>
                {o.label}
              </button>
            ))}
            <button type="button" aria-pressed={sleep === 'end'} onClick={() => { setSleep('end'); setSheet(null); say('سيتوقف التشغيل بنهاية المقطوعة'); }}>
              عند نهاية المقطوعة
            </button>
            {sleep !== null && (
              <button type="button" className={x.optionDanger} onClick={() => { setSleep(null); setSheet(null); say('ألغي مؤقت النوم'); }}>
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
              say('أنشأنا القائمة');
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
              say('حفظنا التعديلات');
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
                    <Art from={t.from} to={t.to} size={40} />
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
        <Dialog title="حذف القائمة" onClose={() => setConfirmDelete(false)}>
          <p>ستحذف قائمة «{openList.name}». تبقى المقطوعات في المكتبة.</p>
          <div className={s.row}>
            <button type="button" className={`${s.btn} ${s.btnDanger}`} onClick={() => { setLists(lists.filter((l) => l.id !== openList.id)); setConfirmDelete(false); say('حذفنا القائمة'); go('library'); }}>
              حذف
            </button>
            <button type="button" className={s.btn} onClick={() => setConfirmDelete(false)}>إبقاء القائمة</button>
          </div>
        </Dialog>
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
    </>
  );

  const tabs = (
    <>
      {page !== 'now' && (
        <div className={x.mini} style={grad(current.from, current.to)}>
          <Link to={href('now')} go={() => go('now')} className={x.miniMain}>
            <span className={`${x.miniDisc} ${playing ? x.on : ''}`} aria-hidden="true" />
            <span className={x.rowText}>
              <strong>{current.title}</strong>
              <small>{current.artist}</small>
            </span>
          </Link>
          {playButton(x.small)}
          <button type="button" className={x.icon} onClick={() => skip(1)} aria-label="التالية">
            <Skip dir="next" />
          </button>
          <i className={x.miniBar} style={{ transform: `scaleX(${pos / current.dur})` }} aria-hidden="true" />
        </div>
      )}
      <TabBar<Page>
        current={page === 'list' ? 'library' : page}
        href={(p) => href(p)}
        go={(p) => go(p)}
        items={[
          { id: 'now', label: 'الآن', icon: 'play' },
          { id: 'library', label: 'المكتبة', icon: 'layers' },
          { id: 'queue', label: 'الدور', icon: 'grid' },
          { id: 'lines', label: 'الكلمات', icon: 'mic' },
        ]}
      />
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
          <p>مشغّل موسيقى تجريبي بلا صوت: المقطوعات والفنانون من الخيال، والتقدم محاكاة.</p>
        </div>
      }
    >
      {body}
    </PhoneStage>
  );
}
