import { Component, useEffect, useState, type ReactNode } from 'react';
import { clearDemo, useBlankStart } from './kit';
import { App, project } from './project';
import s from './demo.module.css';
import shell from './shell.module.css';

const galleryUrl = 'https://abdulhadi.review/';

class DemoBoundary extends Component<{ onReset: () => void; children: ReactNode }, { failed: boolean }> {
  state = { failed: false };

  static getDerivedStateFromError() {
    return { failed: true };
  }

  render() {
    if (!this.state.failed) return this.props.children;
    return (
      <div data-demo-error role="alert" style={{ display: 'grid', justifyItems: 'center', gap: 12, padding: '3rem 1rem', textAlign: 'center' }}>
        <p>تعذّر عرض هذا النموذج</p>
        <button className={s.btn} onClick={this.props.onReset}>
          إعادة البيانات
        </button>
      </div>
    );
  }
}

/**
 * إطار النموذج: شريط معاينة رفيع في الأعلى (مثل أشرطة بيئات المعاينة) يذكّر بأنه نموذج من المعرض،
 * وما تحته ملك التطبيق بالكامل: هويته وخطوطه وألوانه وتنقله.
 */
export function Shell() {
  const { id, name } = project;
  const [run, setRun] = useState(0);
  const startBlank = useBlankStart();

  // The frame is fixed and scrolls on its own: the document must not add a second scrollbar.
  useEffect(() => {
    const root = document.documentElement;
    const previousOverflow = root.style.overflow;
    root.style.overflow = 'hidden';
    return () => {
      root.style.overflow = previousOverflow;
    };
  }, []);

  const reset = () => {
    if (!confirm('إعادة النموذج إلى بياناته الأولى؟ ستُمسح التعديلات التي أجريتها.')) return;
    clearDemo(id);
    setRun((n) => n + 1);
  };

  const blank = () => {
    if (!startBlank) return;
    if (!confirm('تبدأ بتطبيق فارغ تدخل فيه بياناتك؟ تُمسح البيانات التجريبية، وتستعيدها متى شئت من «إعادة البيانات».')) return;
    startBlank();
  };

  return (
    <div className={s.root}>
      <div className={`${s.banner} ${shell.frameBar}`} role="region" aria-label="شريط المعاينة">
        <i className={s.bannerDot} aria-hidden="true" />
        <span>
          <b>{name}</b>
          <span className={s.bannerText}> نموذج تفاعلي من معرض الأعمال. البيانات تجريبية وتُحفظ في متصفحك فقط.</span>
        </span>
        <small className={shell.sample}>تجريبي</small>
        <div className={s.bannerActions}>
          {startBlank && (
            <button onClick={blank} title="امسح البيانات التجريبية وأدخل بياناتك" aria-label="ابدأ ببياناتك">
              <svg viewBox="0 0 16 16" width="13" height="13" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M4 2.5h5l3 3v8H4z" /><path d="M9 2.5v3h3" /></svg>
              <span className={s.hideSm}>ابدأ ببياناتك</span>
              <span className={s.showSm}>بياناتك</span>
            </button>
          )}
          <button onClick={reset} title="إعادة البيانات التجريبية" aria-label="إعادة البيانات">
            <svg viewBox="0 0 16 16" width="13" height="13" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M3 8a5 5 0 1 0 1.6-3.7" /><path d="M3 2.8v2.4h2.4" /></svg>
            <span className={s.hideSm}>إعادة البيانات</span>
          </button>
          <a className={shell.galleryLink} href={galleryUrl}>
            معرض الأعمال
            <svg viewBox="0 0 16 16" width="13" height="13" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M3 3h4v4H3zM9 3h4v4H9zM3 9h4v4H3zM9 9h4v4H9z" /></svg>
          </a>
        </div>
      </div>
      <div className={s.shellBody} data-demo-scroll>
        <DemoBoundary key={run} onReset={reset}>
          <App />
        </DemoBoundary>
      </div>
    </div>
  );
}
