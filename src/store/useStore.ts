import { create } from 'zustand';
import { READY_MODES, VIEW_MODES, type ViewMode } from '../modes/ids';

export type { ViewMode };

export type Quality = 'high' | 'low';
export type Theme = 'dark' | 'light';

const THEME_KEY = 'pf-theme';
const MODE_KEY = 'pf-mode';
const FX_KEY = 'pf-fx';

interface State {
  /** تحميل فعلي: عدد المهام المسجّلة والمنجزة (خطوط، صور، تجميع المظلّلات) */
  loadTotal: number;
  loadDone: number;
  fontsReady: boolean;
  sceneReady: boolean;
  entered: boolean;
  introDone: boolean;
  scene: number;
  activeProject: string | null;
  /** النموذج التفاعلي المفتوح لمشروع (انظر src/demos) */
  activeDemo: string | null;
  hoveredSkill: string | null;
  quality: Quality;
  reducedMotion: boolean;
  webglFailed: boolean;
  /** الوضع المبسط (HTML) باختيار الزائر؛ يُحفظ بين الزيارات */
  simpleMode: boolean;
  /** Current view mode (persisted under pf-mode). `simpleMode` is kept in sync for compatibility. */
  mode: ViewMode;
  /** Reduce effects (persisted under pf-fx). Use `reducedMotion || reduceEffects` as the effective flag. */
  reduceEffects: boolean;
  modeSwitcherOpen: boolean;
  /** A view mode can hide the floating dock while it shows its own full-screen gate/intro. */
  dockHidden: boolean;
  /** تجوّل حر: إخفاء نصوص الواجهة فوق مشهد 3D والإبقاء على التصفح فقط */
  cleanView: boolean;
  /** الثيم الحالي؛ يحدده سكربت index.html قبل أول رسم ثم يُحفظ عند تغييره */
  theme: Theme;
  set: (partial: Partial<State>) => void;
}

const hasDom = typeof document !== 'undefined';
const coarse = hasDom && matchMedia('(pointer: coarse)').matches;
const fewCores = typeof navigator !== 'undefined' && (navigator.hardwareConcurrency ?? 8) <= 4;

function read(key: string) {
  try {
    return localStorage.getItem(key);
  } catch {
    return null;
  }
}
function write(key: string, value: string) {
  try {
    localStorage.setItem(key, value);
  } catch {
    /* التخزين غير متاح (تصفح خاص مثلاً): التفضيل يبقى لهذه الجلسة فقط */
  }
}

const baseQuality: Quality = coarse || fewCores ? 'low' : 'high';
const initialFx = read(FX_KEY) === '1';
/** Quality to restore when reduce-effects is turned off. */
let qualityBeforeFx: Quality = baseQuality;
function reflectFx(on: boolean) {
  if (!hasDom) return;
  if (on) document.documentElement.dataset.reduceEffects = 'true';
  else delete document.documentElement.dataset.reduceEffects;
}
reflectFx(initialFx);

const stored = read(MODE_KEY) as ViewMode | null;
const initialMode: ViewMode = stored && VIEW_MODES.includes(stored) && READY_MODES.includes(stored) ? stored : '3d';

export const useStore = create<State>((set) => ({
  loadTotal: 0,
  loadDone: 0,
  fontsReady: false,
  sceneReady: false,
  entered: false,
  introDone: false,
  scene: 0,
  activeProject: null,
  activeDemo: null,
  hoveredSkill: null,
  quality: initialFx ? 'low' : baseQuality,
  reducedMotion: hasDom && matchMedia('(prefers-reduced-motion: reduce)').matches,
  webglFailed: false,
  simpleMode: initialMode === 'simple',
  mode: initialMode,
  reduceEffects: initialFx,
  modeSwitcherOpen: false,
  dockHidden: false,
  cleanView: false,
  theme: hasDom && document.documentElement.dataset.theme === 'light' ? 'light' : 'dark',
  set,
}));

/** يسجّل مهمة تحميل حقيقية ليُحتسب تقدّمها في شاشة التحميل. */
export function trackLoad<T>(task: Promise<T>): Promise<T> {
  useStore.setState((s) => ({ loadTotal: s.loadTotal + 1 }));
  const done = () => useStore.setState((s) => ({ loadDone: s.loadDone + 1 }));
  task.then(done, done);
  return task;
}

/** حالة تتغير كل إطار: تبقى خارج React لتجنب إعادة التصيير. */
export const motion = {
  /** تقدّم التمرير الخام 0–1 */
  scroll: 0,
  /** تقدّم الكاميرا الفعلي على المسار 0–1 */
  camera: 0,
  /** طلب تجاوز حركة الافتتاح */
  skipIntro: false,
  /** للاختبار: الكاميرا تلتصق بموضع التمرير فوراً دون تنعيم */
  snap: false,
};

/** واجهة التحكم بالتمرير، يملؤها ScrollController. */
export const scrollApi = {
  goToScene: (_index: number) => {},
  lock: (_locked: boolean) => {},
};

let transitionTimer = 0;
/** يبدّل الثيم مع انتقال لوني سلس ويحفظ التفضيل. يعمل في الوضعين 3D والمبسط. */
export function setTheme(theme: Theme) {
  const root = document.documentElement;
  root.classList.add('theme-transition');
  root.dataset.theme = theme;
  document.querySelector('meta[name="theme-color"]')?.setAttribute('content', theme === 'light' ? '#edebe0' : '#002623');
  write(THEME_KEY, theme);
  useStore.setState({ theme });
  clearTimeout(transitionTimer);
  transitionTimer = window.setTimeout(() => root.classList.remove('theme-transition'), 700);
}
export const toggleTheme = () => setTheme(useStore.getState().theme === 'dark' ? 'light' : 'dark');

/** Switches the view mode, persists it and resets the tour state. */
export function setMode(mode: ViewMode) {
  const next: ViewMode = READY_MODES.includes(mode) ? mode : '3d';
  write(MODE_KEY, next);
  motion.scroll = 0;
  motion.camera = 0;
  motion.skipIntro = false;
  document.documentElement.style.overflow = '';
  document.body.style.cursor = '';
  window.scrollTo(0, 0);
  // العودة إلى 3D تعيد بناء المشهد، فتبدأ شاشة التحميل والجولة من جديد
  useStore.setState({
    mode: next,
    simpleMode: next === 'simple',
    modeSwitcherOpen: false,
    dockHidden: false,
    cleanView: false,
    webglFailed: false,
    activeProject: null,
    hoveredSkill: null,
    scene: 0,
    sceneReady: false,
    entered: false,
    introDone: false,
    loadTotal: 0,
    loadDone: 0,
  });
}

/** Compat wrapper: toggles between the 3D and simple modes. */
export function setSimpleMode(simple: boolean) {
  setMode(simple ? 'simple' : '3d');
}

export function setReduceEffects(on: boolean) {
  write(FX_KEY, on ? '1' : '0');
  reflectFx(on);
  const { quality, reduceEffects } = useStore.getState();
  if (on) {
    if (!reduceEffects) qualityBeforeFx = quality;
    useStore.setState({ reduceEffects: true, quality: 'low' });
  } else {
    useStore.setState({ reduceEffects: false, quality: qualityBeforeFx });
  }
}
