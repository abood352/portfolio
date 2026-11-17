import { lazy, Suspense, useEffect, useRef, useState, type ComponentType } from 'react';
import { findProject } from '../data/projects';
import { scrollApi, useStore } from '../store/useStore';
import { clearDemo } from './kit';
import { closeDemo, type DemoId } from './registry';
import s from './demo.module.css';

const apps: Record<DemoId, ComponentType> = {
  jamiaty: lazy(() => import('./apps/jamiaty')),
  sarraf: lazy(() => import('./apps/sarraf')),
  kawader: lazy(() => import('./apps/kawader')),
  manhal: lazy(() => import('./apps/manhal')),
  masar: lazy(() => import('./apps/masar')),
  nabd: lazy(() => import('./apps/nabd')),
  mawid: lazy(() => import('./apps/mawid')),
  midad: lazy(() => import('./apps/midad')),
};

/**
 * إطار النموذج: شريط معاينة رفيع في الأعلى (مثل أشرطة بيئات المعاينة) يذكّر بأنه نموذج من المعرض،
 * وما تحته ملك التطبيق بالكامل: هويته وخطوطه وألوانه وتنقله.
 */
export function DemoShell({ id }: { id: DemoId }) {
  const project = findProject(id)!;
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
    closeRef.current?.focus({ preventScroll: true });
    return () => {
      root.style.overflow = previousOverflow;
      document.title = title;
      // لوحة التفاصيل (إن بقيت مفتوحة تحت النموذج) تملك قفل التمرير
      if (!useStore.getState().activeProject) scrollApi.lock(false);
      previousFocus?.focus?.();
    };
  }, []);

  const reset = () => {
    if (!confirm('إعادة النموذج إلى بياناته الأولى؟ ستُمسح التعديلات التي أجريتها.')) return;
    clearDemo(id);
    setRun((n) => n + 1);
  };

  return (
    <div className={s.root} role="dialog" aria-modal="true" aria-label={`${project.name} — نموذج تفاعلي`} data-lenis-prevent>
      <div className={s.banner}>
        <i className={s.bannerDot} aria-hidden="true" />
        <span>
          <b>{project.name}</b>
          <span className={s.bannerText}> — نموذج تفاعلي من معرض الأعمال. البيانات تجريبية وتُحفظ في متصفحك فقط.</span>
        </span>
        <div className={s.bannerActions}>
          <button onClick={reset} title="إعادة البيانات التجريبية">
            ↺ <span className={s.hideSm}>إعادة البيانات</span>
          </button>
          <button ref={closeRef} onClick={closeDemo}>
            العودة إلى المعرض ✕
          </button>
        </div>
      </div>
      <div className={s.shellBody} data-demo-scroll>
        <Suspense fallback={<p style={{ padding: '2rem', color: '#999' }}>جارٍ تحميل النموذج…</p>}>
          <App key={run} />
        </Suspense>
      </div>
    </div>
  );
}
