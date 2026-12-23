import { Component, lazy, Suspense, useEffect, useRef, useState, type ComponentType, type ReactNode } from 'react';
import { findProject } from '../data/projects';
import { clearDemo } from './kit';
import { closeDemo, demoIds, type DemoId } from './registry';
import s from './demo.module.css';

const files = import.meta.glob<{ default: ComponentType }>('./apps/*.tsx');

/** فشل تحميل ملف النموذج (انقطاع اتصال أو نشر قديم)، ويختلف عن خطأ العرض: البيانات سليمة. */
class DemoLoadError extends Error {}

// مكوّن كسول لكل نموذج يُنشأ مرة واحدة؛ الملف المفقود يرفض التحميل فيعرضه حاجز الأخطاء.
const apps: Record<string, ComponentType> = Object.fromEntries(
  demoIds.map((id) => {
    const load = files[`./apps/${id}.tsx`] ?? (() => Promise.reject(new Error(`Missing demo file: src/demos/apps/${id}.tsx`)));
    return [id, lazy(() => load().catch((cause: unknown) => Promise.reject(new DemoLoadError(id, { cause }))))];
  }),
);

type Failure = 'load' | 'render' | null;

class DemoBoundary extends Component<{ onReset: () => void; children: ReactNode }, { failure: Failure }> {
  state: { failure: Failure } = { failure: null };

  static getDerivedStateFromError(error: unknown): { failure: Failure } {
    return { failure: error instanceof DemoLoadError ? 'load' : 'render' };
  }

  render() {
    const { failure } = this.state;
    if (!failure) return this.props.children;
    const load = failure === 'load';
    return (
      <div data-demo-error role="alert" style={{ display: 'grid', justifyItems: 'center', gap: 12, padding: '3rem 1rem', textAlign: 'center' }}>
        <p>{load ? 'تعذّر تحميل النموذج. تحقق من الاتصال ثم أعد المحاولة.' : 'تعذّر عرض هذا النموذج'}</p>
        {/* React.lazy يحتفظ بالرفض، لذا لا تنجح إعادة المحاولة إلا بإعادة تحميل الصفحة */}
        <button className={s.btn} onClick={load ? () => location.reload() : this.props.onReset}>
          {load ? 'إعادة المحاولة' : 'إعادة البيانات'}
        </button>
      </div>
    );
  }
}

/**
 * إطار النموذج: شريط معاينة رفيع في الأعلى (مثل أشرطة بيئات المعاينة) يذكّر بأنه نموذج من المعرض،
 * وما تحته ملك التطبيق بالكامل: هويته وخطوطه وألوانه وتنقله.
 */
export function DemoShell({ id }: { id: DemoId }) {
  const name = findProject(id)?.name ?? id;
  const App = apps[id];
  const [run, setRun] = useState(0);
  const closeRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    const root = document.documentElement;
    const previousOverflow = root.style.overflow;
    const previousFocus = document.activeElement as HTMLElement | null;
    root.style.overflow = 'hidden';
    const title = document.title;
    closeRef.current?.focus({ preventScroll: true });
    return () => {
      root.style.overflow = previousOverflow;
      document.title = title;
      previousFocus?.focus?.();
    };
  }, []);

  const reset = () => {
    if (!confirm('إعادة النموذج إلى بياناته الأولى؟ ستُمسح التعديلات التي أجريتها.')) return;
    clearDemo(id);
    setRun((n) => n + 1);
  };

  return (
    <div className={s.root} role="dialog" aria-modal="true" aria-label={`${name} — نموذج تفاعلي`}>
      <div className={s.banner}>
        <i className={s.bannerDot} aria-hidden="true" />
        <span>
          <b>{name}</b>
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
          <DemoBoundary key={`${id}-${run}`} onReset={reset}>
            <App />
          </DemoBoundary>
        </Suspense>
      </div>
    </div>
  );
}
