import { scenes } from '../config/camera';
import { contactLinks, contentIsDraft, profile } from '../data/profile';
import { motion, scrollApi, setSimpleMode, toggleTheme, useStore } from '../store/useStore';
import styles from './ui.module.css';

const projectsScene = scenes.findIndex((s) => s.id === 'projects');
const contactScene = scenes.findIndex((s) => s.id === 'contact');
const two = (n: number) => String(n).padStart(2, '0');

/** واجهة HTML فوق المشهد: الهوية، التنقل المباشر، مؤشر المرحلة، والتلميحات. */
export function UIOverlay() {
  const scene = useStore((s) => s.scene);
  const entered = useStore((s) => s.entered);
  const introDone = useStore((s) => s.introDone);
  const quality = useStore((s) => s.quality);
  const modalOpen = useStore((s) => s.activeProject !== null);
  const clean = useStore((s) => s.cleanView);
  const set = useStore((s) => s.set);

  const go = (index: number) => {
    motion.skipIntro = true;
    scrollApi.goToScene(index);
  };

  return (
    <div className={`${styles.overlay} ${entered && !modalOpen ? styles.overlayOn : ''} ${clean ? styles.clean : ''}`} inert={modalOpen || !entered}>
      {/* تجوّل حر: يخفي كل نصوص الواجهة ويبقى هذا الزر وحده لإعادتها */}
      <button
        className={styles.cleanToggle}
        onClick={() => set({ cleanView: !clean })}
        aria-pressed={clean}
        aria-label={clean ? 'إظهار نصوص الواجهة' : 'تجوّل حر: إخفاء نصوص الواجهة'}
        title={clean ? 'إظهار النصوص' : 'تجوّل حر'}
      >
        <svg viewBox="0 0 24 24" aria-hidden="true">
          <path d="M2.5 12S6 5.5 12 5.5 21.5 12 21.5 12 18 18.5 12 18.5 2.5 12 2.5 12Z" />
          <circle cx="12" cy="12" r="2.8" />
          {clean && <path d="M4 4l16 16" />}
        </svg>
      </button>
      <header className={styles.header}>
        <button className={styles.brand} onClick={() => go(0)} aria-label="العودة إلى المدخل">
          <svg viewBox="0 0 100 100" aria-hidden="true">
            <rect x="22" y="22" width="56" height="56" />
            <rect x="22" y="22" width="56" height="56" transform="rotate(45 50 50)" />
          </svg>
          <span>
            <strong>{profile.name}</strong>
            <small>{profile.role}</small>
          </span>
        </button>
        <div className={styles.actions}>
          {contentIsDraft && (
            <span className={styles.draft} title="عدّل ملفات src/data ثم اجعل contentIsDraft = false">
              محتوى تجريبي
            </span>
          )}
          <button className={styles.primary} onClick={() => go(projectsScene)}>
            المشاريع
          </button>
          <button className="sr-only" onClick={toggleTheme}>
            تبديل الإضاءة بين الداكن والفاتح
          </button>
          <button
            className={`${styles.ghost} ${styles.hideSm}`}
            onClick={() => set({ quality: quality === 'high' ? 'low' : 'high' })}
            aria-pressed={quality === 'low'}
            title="يخفّض الدقة ويوقف الظلال للأجهزة الضعيفة"
          >
            {quality === 'high' ? 'جودة عالية' : 'وضع خفيف'}
          </button>
          <button className={styles.ghost} onClick={() => setSimpleMode(true)} title="تصفح تقليدي خفيف بدون مشهد ثلاثي الأبعاد">
            <span className={styles.hideSm}>الوضع </span>المبسط
          </button>
        </div>
      </header>

      {/* مؤشر المرحلة والتنقل المباشر */}
      <nav className={styles.stages} aria-label="مراحل الجولة">
        {scenes.map((s, i) => (
          <button key={s.id} className={i === scene ? styles.stageOn : ''} aria-current={i === scene ? 'step' : undefined} onClick={() => go(i)}>
            <span className={styles.stageLabel}>{s.label}</span>
            <span className={styles.stageDot} aria-hidden="true" />
          </button>
        ))}
      </nav>

      {scene === 0 && (
        <div className={styles.hero} aria-hidden="true">
          <p className={styles.heroKicker}>{profile.location} · <span dir="ltr">{profile.roleLatin}</span></p>
          <p className={styles.heroName}>{profile.name}</p>
          <p className={styles.heroRole}>{profile.role}</p>
          <p className={styles.heroTagline}>{profile.tagline}</p>
        </div>
      )}

      <div className={styles.caption} key={scene}>
        <span className={styles.captionIndex} dir="ltr">
          {two(scene + 1)} <i>/ {two(scenes.length)}</i>
        </span>
        <strong>{scenes[scene].label}</strong>
        <span>{scenes[scene].caption}</span>
        {scene === 0 && (
          <span className={styles.switchHint}>
            <i aria-hidden="true" />
            مفتاح الإضاءة بجانب الباب
          </span>
        )}
      </div>

      {scene === contactScene && (
        <ul className={styles.contactLinks}>
          {contactLinks.map((link) => (
            <li key={link.id}>
              <a className={styles.ghost} href={link.href} target={link.href.startsWith('mailto:') ? undefined : '_blank'} rel="noreferrer">
                {link.label}
              </a>
            </li>
          ))}
        </ul>
      )}

      <div className={styles.footer}>
        {scene === 0 && !introDone && (
          <button className={styles.ghost} onClick={() => go(1)}>
            تخطي المقدمة
          </button>
        )}
        {scene === 0 && (
          <div className={styles.scrollHint} aria-hidden="true">
            <span className={styles.mouse} />
            <span className={styles.hintDesktop}>مرّر للدخول</span>
            <span className={styles.hintTouch}>اسحب للأعلى</span>
          </div>
        )}
        <div className={styles.stepper}>
          <button className={styles.ghost} onClick={() => go(scene - 1)} disabled={scene === 0}>
            السابق
          </button>
          <button className={styles.ghost} onClick={() => go(scene + 1)} disabled={scene === scenes.length - 1}>
            التالي
          </button>
        </div>
      </div>
    </div>
  );
}
