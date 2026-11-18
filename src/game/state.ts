import { create } from 'zustand';

export interface StarSpot {
  id: string;
  hint: string;
}

/** ثمانية مواضع موزّعة على الجولة ثلاثية الأبعاد والموقع المبسط ونافذة المشروع ودراسة الحالة. */
export const STARS: StarSpot[] = [
  { id: 'hero', hint: 'في أول الصفحة، بجوار اسم المدينة، حيث تبدأ الحكاية بنجمة صغيرة.' },
  { id: 'about', hint: 'من يتأمل «من أنا» جيداً يجد نجمة تحت القوس الدمشقي، قرب الأرقام.' },
  { id: 'skills', hint: 'حيث تدور الوردة الهندسية قرب أدوات الصنعة، تلمع نجمة خجولة.' },
  { id: 'footer', hint: 'تنتهي الصفحة وتبدأ الروابط، وفي الذيل من ينتظرك.' },
  { id: 'project', hint: 'افتح باب أي مشروع، وابحث بجانب سنة الإصدار وحالته.' },
  { id: 'case', hint: 'في دراسة حالة كاملة، تحت جملة التعريف الصغيرة بجوار العنوان.' },
  { id: 'tour-caption', hint: 'في الجولة ثلاثية الأبعاد، بجانب وصف كل مشهد في الأسفل.' },
  { id: 'tour-contact', hint: 'في آخر محطة من الجولة، حيث تُعرض طرق الوصول إليّ.' },
];

export const TOTAL_STARS = STARS.length;

const STARS_KEY = 'pf-stars';
const BEST_KEY = 'pf-memory-best';
const DONE_KEY = 'pf-stars-celebrated';

function read(key: string): string | null {
  try {
    return localStorage.getItem(key);
  } catch {
    return null;
  }
}
function write(key: string, value: string | null) {
  try {
    if (value === null) localStorage.removeItem(key);
    else localStorage.setItem(key, value);
  } catch {
    /* التخزين غير متاح: تستمر اللعبة في الجلسة فقط */
  }
}

function loadFound(): string[] {
  try {
    const parsed: unknown = JSON.parse(read(STARS_KEY) ?? '[]');
    if (!Array.isArray(parsed)) return [];
    return parsed.filter((id): id is string => typeof id === 'string' && STARS.some((s) => s.id === id));
  } catch {
    return [];
  }
}

function loadBest(): number | null {
  const raw = read(BEST_KEY);
  const n = Number(raw);
  return raw !== null && Number.isFinite(n) && n > 0 ? n : null;
}

interface GameState {
  found: string[];
  memoryBest: number | null;
  panelOpen: boolean;
  celebrationOpen: boolean;
  celebrated: boolean;
  toast: { key: number; count: number } | null;
  find: (id: string) => void;
  reset: () => void;
  openPanel: () => void;
  closePanel: () => void;
  openCelebration: () => void;
  closeCelebration: () => void;
  submitMemoryTime: (seconds: number) => void;
}

export const useGame = create<GameState>((set, get) => ({
  found: loadFound(),
  memoryBest: loadBest(),
  panelOpen: false,
  celebrationOpen: false,
  celebrated: read(DONE_KEY) === '1',
  toast: null,
  find: (id) => {
    const { found, celebrated, toast } = get();
    if (found.includes(id) || !STARS.some((s) => s.id === id)) return;
    const next = [...found, id];
    write(STARS_KEY, JSON.stringify(next));
    const complete = next.length === TOTAL_STARS;
    if (complete && !celebrated) write(DONE_KEY, '1');
    set({
      found: next,
      toast: { key: (toast?.key ?? 0) + 1, count: next.length },
      ...(complete && !celebrated ? { celebrated: true, celebrationOpen: true } : {}),
    });
  },
  reset: () => {
    write(STARS_KEY, null);
    write(DONE_KEY, null);
    set({ found: [], celebrated: false, celebrationOpen: false, toast: null });
  },
  openPanel: () => set({ panelOpen: true }),
  closePanel: () => set({ panelOpen: false }),
  openCelebration: () => set({ celebrationOpen: true }),
  closeCelebration: () => set({ celebrationOpen: false }),
  submitMemoryTime: (seconds) => {
    const best = get().memoryBest;
    if (best === null || seconds < best) {
      write(BEST_KEY, String(seconds));
      set({ memoryBest: seconds });
    }
  },
}));
