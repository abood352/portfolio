import { create } from 'zustand';

export type Theme = 'dark' | 'light';

const THEME_KEY = 'pf-theme';
const FX_KEY = 'pf-fx';

interface State {
  fontsReady: boolean;
  activeProject: string | null;
  /** النموذج التفاعلي المفتوح لمشروع (انظر src/demos) */
  activeDemo: string | null;
  reducedMotion: boolean;
  /** Reduce effects (persisted under pf-fx). Use `reducedMotion || reduceEffects` as the effective flag. */
  reduceEffects: boolean;
  /** الثيم الحالي؛ يحدده public/theme.js قبل أول رسم ثم يُحفظ عند تغييره */
  theme: Theme;
  set: (partial: Partial<State>) => void;
}

const hasDom = typeof document !== 'undefined';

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

const initialFx = read(FX_KEY) === '1';
function reflectFx(on: boolean) {
  if (!hasDom) return;
  if (on) document.documentElement.dataset.reduceEffects = 'true';
  else delete document.documentElement.dataset.reduceEffects;
}
reflectFx(initialFx);

export const useStore = create<State>((set) => ({
  fontsReady: false,
  activeProject: null,
  activeDemo: null,
  reducedMotion: hasDom && matchMedia('(prefers-reduced-motion: reduce)').matches,
  reduceEffects: initialFx,
  theme: hasDom && document.documentElement.dataset.theme === 'light' ? 'light' : 'dark',
  set,
}));

let transitionTimer = 0;
/** يبدّل الثيم مع انتقال لوني سلس ويحفظ التفضيل. */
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

export function setReduceEffects(on: boolean) {
  write(FX_KEY, on ? '1' : '0');
  reflectFx(on);
  useStore.setState({ reduceEffects: on });
}
