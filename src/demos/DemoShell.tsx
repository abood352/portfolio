import { lazy, Suspense, useEffect, useRef, useState, type ComponentType, type CSSProperties } from 'react';
import { projects } from '../data/projects';
import { scrollApi, useStore } from '../store/useStore';
import { ThemeToggle } from '../ui/ThemeToggle';
import { clearDemo } from './kit';
import { closeDemo, type DemoId } from './registry';
import s from './demo.module.css';
import ui from '../ui/ui.module.css';

const apps: Record<DemoId, ComponentType> = {
  jamiaty: lazy(() => import('./apps/jamiaty')),
  sarraf: lazy(() => import('./apps/sarraf')),
  kawader: lazy(() => import('./apps/kawader')),
  manhal: lazy(() => import('./apps/manhal')),
  masar: lazy(() => import('./apps/masar')),
  nabd: lazy(() => import('./apps/nabd')),
};

/** إطار كل نموذج: الاسم، تنبيه البيانات التجريبية، إعادة البيانات، الثيم، والإغلاق. */
export function DemoShell({ id }: { id: DemoId }) {
  const project = projects.find((p) => p.id === id)!;
  const App = apps[id];
  const [run, setRun] = useState(0);
  const closeRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    const root = document.documentElement;
    const previousOverflow = root.style.overflow;
    const previousFocus = document.activeElement as HTMLElement | null;
    root.style.overflow = 'hidden';
    scrollApi.lock(true);
    const title = document.title;
    document.title = `${project.name} — نموذج تفاعلي`;
    closeRef.current?.focus();
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== 'Escape' || (e.target as HTMLElement)?.closest('input, textarea, select')) return;
      closeDemo();
    };
    window.addEventListener('keydown', onKey);
    return () => {
      window.removeEventListener('keydown', onKey);
      root.style.overflow = previousOverflow;
      document.title = title;
      // لوحة التفاصيل (إن بقيت مفتوحة تحت النموذج) تملك قفل التمرير
      if (!useStore.getState().activeProject) scrollApi.lock(false);
      previousFocus?.focus?.();
    };
  }, [project.name]);

  const reset = () => {
    if (!confirm('إعادة النموذج إلى بياناته الأولى؟ ستُمسح التعديلات التي أجريتها.')) return;
    clearDemo(id);
    setRun((n) => n + 1);
  };

  const brand = { '--brand': project.colors[0], '--brand-2': project.colors[1] } as CSSProperties;

  return (
    <div className={s.root} style={brand} role="dialog" aria-modal="true" aria-labelledby="demo-title" data-lenis-prevent>
      <header className={s.shellHead}>
        <div className={s.shellBrand}>
          <span className={s.logo} aria-hidden="true">
            {project.name[0]}
          </span>
          <div style={{ minWidth: 0 }}>
            <h1 id="demo-title">{project.name}</h1>
            <p>{project.category} · بيانات تجريبية تُحفظ في متصفحك فقط</p>
          </div>
          <span className={s.badge}>نموذج تفاعلي</span>
        </div>
        <div className={s.shellActions}>
          <button className={`${s.btn} ${s.sm}`} onClick={reset} title="إعادة البيانات التجريبية">
            ↺ <span className={s.hideSm}>إعادة البيانات</span>
          </button>
          <ThemeToggle className={ui.icon} />
          <button ref={closeRef} className={`${s.btn} ${s.sm}`} onClick={closeDemo}>
            إغلاق ✕
          </button>
        </div>
      </header>
      <div className={s.shellBody}>
        <Suspense fallback={<p className={s.empty} style={{ margin: '2rem' }}>جارٍ تحميل النموذج…</p>}>
          <App key={run} />
        </Suspense>
      </div>
    </div>
  );
}
