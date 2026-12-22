import { useEffect, useRef, useState } from 'react';
import { projects, projectStatus } from '../data/projects';
import { hasOpenDialog } from '../lib/dialogStack';
import { trapTab } from '../lib/focusTrap';
import { useStore } from '../store/useStore';
import { hasDemo, openDemo } from '../demos/registry';
import { openCase } from './case/CaseHost';
import { ProjectCover } from './ProjectCover';
import { HiddenStar } from '../game';
import styles from './ui.module.css';

const EXIT_MS = 420;

/**
 * تفاصيل المشروع في نافذة وسطية. أثناء فتحه يتوقف التمرير،
 * وعند الإغلاق ينسحب بحركة خروج قبل إزالته.
 */
export function ProjectDetails() {
  const activeId = useStore((s) => s.activeProject);
  const set = useStore((s) => s.set);
  // المشروع المعروض يبقى مرسوماً أثناء حركة الخروج بعد أن يصبح activeId فارغاً
  const [shownId, setShownId] = useState<string | null>(null);
  const closeButton = useRef<HTMLButtonElement>(null);
  const panel = useRef<HTMLElement>(null);
  const open = activeId !== null;

  useEffect(() => {
    if (activeId) {
      setShownId(activeId);
      return;
    }
    const timer = setTimeout(() => setShownId(null), EXIT_MS);
    return () => clearTimeout(timer);
  }, [activeId]);

  const index = projects.findIndex((p) => p.id === shownId);
  const project = projects[index];

  useEffect(() => {
    if (!open) return;
    const previousFocus = document.activeElement as HTMLElement | null;
    document.documentElement.style.overflow = 'hidden';
    const onKey = (e: KeyboardEvent) => {
      // a game dialog on top owns the keyboard
      if (e.defaultPrevented || hasOpenDialog()) return;
      const { activeProject, activeDemo } = useStore.getState();
      // النموذج التفاعلي المفتوح فوق اللوحة يملك لوحة المفاتيح
      if (!activeProject || activeDemo || location.hash.startsWith('#case/')) return;
      // an aria-modal dialog behind a full-viewport backdrop: keep Tab inside the panel
      if (e.key === 'Tab') {
        if (panel.current) trapTab(e, panel.current);
        return;
      }
      const at = projects.findIndex((p) => p.id === activeProject);
      if (e.key === 'Escape') set({ activeProject: null });
      // في واجهة RTL السهم الأيسر يعني «التالي»
      else if (e.key === 'ArrowLeft') set({ activeProject: projects[(at + 1) % projects.length].id });
      else if (e.key === 'ArrowRight') set({ activeProject: projects[(at - 1 + projects.length) % projects.length].id });
    };
    window.addEventListener('keydown', onKey);
    return () => {
      window.removeEventListener('keydown', onKey);
      document.documentElement.style.overflow = '';
      previousFocus?.focus?.();
    };
  }, [open, set]);

  useEffect(() => {
    if (project && open) closeButton.current?.focus();
  }, [project, open]);

  if (!project) return null;
  const demoId = hasDemo(project.id) ? project.id : null;
  const step = (delta: number) => set({ activeProject: projects[(index + delta + projects.length) % projects.length].id });

  return (
    <div className={`${styles.modalRoot} ${styles.modalCentered} ${open ? '' : styles.modalOut}`}>
      <div className={styles.backdrop} onClick={() => set({ activeProject: null })} />
      <aside ref={panel} className={styles.panel} role="dialog" aria-modal="true" aria-labelledby="project-title" inert={!open}>
        <div className={styles.panelHead}>
          <span className={styles.captionIndex} dir="ltr">
            {String(index + 1).padStart(2, '0')} <i>/ {String(projects.length).padStart(2, '0')}</i>
          </span>
          <button ref={closeButton} className={styles.ghost} onClick={() => set({ activeProject: null })}>
            إغلاق <span aria-hidden="true">✕</span>
          </button>
        </div>
        {/* المفتاح يعيد تشغيل حركة الدخول المتتابعة عند التنقل بين المشاريع */}
        <div className={styles.panelContent} key={project.id}>
          <ProjectCover project={project} index={index} className={styles.preview} bare />
          <p className={styles.panelMeta}>
            {project.category} · <span dir="ltr">{project.year}</span> · {projectStatus[project.status]} <HiddenStar id="project" />
          </p>
          <h2 id="project-title">{project.name}</h2>
          <p className={styles.panelSummary}>{project.summary}</p>
          {(project.caseStudy || project.liveUrl) && (
            <div className={styles.demoCta}>
              {project.caseStudy && (
                <button className={styles.primary} onClick={() => openCase(project.id)}>
                  دراسة الحالة كاملة
                </button>
              )}
              {project.liveUrl && (
                <a className={styles.ghost} href={project.liveUrl} target="_blank" rel="noopener">
                  النسخة الحية ↗
                </a>
              )}
              <span>تطبيق كامل منشور يعمل في المتصفح</span>
            </div>
          )}
          {demoId && (
            <div className={styles.demoCta}>
              <button className={styles.primary} onClick={() => openDemo(demoId)}>
                ▶ جرّب النموذج التفاعلي
              </button>
              <span>نسخة تعمل فعلياً ببيانات تجريبية</span>
            </div>
          )}
          <p className={styles.panelBody}>{project.description}</p>
          <section className={styles.panelSection}>
            <h3>المشكلة</h3>
            <p>{project.problem}</p>
            <h3>الحل</h3>
            <p>{project.solution}</p>
            <h3>أهم الميزات</h3>
            <ul>
              {project.features.map((f) => (
                <li key={f}>{f}</li>
              ))}
            </ul>
          </section>
          <ul className={styles.chips} aria-label="التقنيات المستخدمة">
            {project.tech.map((t) => (
              <li key={t} dir="ltr">
                {t}
              </li>
            ))}
          </ul>
        </div>
        <div className={styles.panelNav}>
          <button className={styles.ghost} onClick={() => step(-1)}>
            → السابق
          </button>
          <button className={styles.ghost} onClick={() => step(1)}>
            التالي ←
          </button>
        </div>
      </aside>
    </div>
  );
}
