import { create } from 'zustand';

export type Quality = 'high' | 'low';
export type Theme = 'dark' | 'light';

const THEME_KEY = 'pf-theme';
const MODE_KEY = 'pf-mode';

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
  quality: coarse || fewCores ? 'low' : 'high',
  reducedMotion: hasDom && matchMedia('(prefers-reduced-motion: reduce)').matches,
  webglFailed: false,
  simpleMode: read(MODE_KEY) === 'simple',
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

/** يبدّل بين الوضع ثلاثي الأبعاد والمبسط مع الاحتفاظ بالثيم، ويحفظ الاختيار. */
export function setSimpleMode(simple: boolean) {
  write(MODE_KEY, simple ? 'simple' : '3d');
  motion.scroll = 0;
  motion.camera = 0;
  motion.skipIntro = false;
  document.documentElement.style.overflow = '';
  document.body.style.cursor = '';
  window.scrollTo(0, 0);
  // العودة إلى 3D تعيد بناء المشهد، فتبدأ شاشة التحميل والجولة من جديد
  useStore.setState({
    simpleMode: simple,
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
