import { useEffect, useRef } from 'react';
import { scenes } from '../config/camera';
import { contactLinks, profile } from '../data/profile';
import { projects } from '../data/projects';
import { motion, scrollApi, useStore } from '../store/useStore';
import styles from './ui.module.css';
import { EagleMark } from './EagleMark';
import { ThemeToggle } from './ThemeToggle';
import { HiddenStar } from '../game';

const projectsScene = scenes.findIndex((s) => s.id === 'projects');
const contactScene = scenes.findIndex((s) => s.id === 'contact');
const two = (n: number) => String(n).padStart(2, '0');

/** HTML layer above the 3D scene: identity, one primary action per scene, and step navigation. */
export function UIOverlay() {
  const scene = useStore((s) => s.scene);
  const entered = useStore((s) => s.entered);
  const modalOpen = useStore((s) => s.activeProject !== null);
  const clean = useStore((s) => s.cleanView);
  const set = useStore((s) => s.set);

  const go = (index: number) => {
    motion.skipIntro = true;
    scrollApi.goToScene(index);
  };
  // Return focus to the free-roam trigger when free-roam ends (its exit pill unmounts)
  const roamTrigger = useRef<HTMLButtonElement>(null);
  const wasClean = useRef(clean);
  useEffect(() => {
    if (wasClean.current && !clean) roamTrigger.current?.focus({ preventScroll: true });
    wasClean.current = clean;
  }, [clean]);

  const isEntrance = scene === 0;
  const next = scenes[scene + 1];

  return (
    <>
      <div
        className={`${styles.overlay} ${isEntrance ? styles.entranceOverlay : styles.interiorOverlay} ${entered && !modalOpen ? styles.overlayOn : ''} ${clean ? styles.clean : ''}`}
        inert={clean || modalOpen || !entered}
      >
        <header className={styles.header}>
          <button className={styles.brand} onClick={() => go(0)} aria-label="العودة إلى المدخل">
            <EagleMark />
            <span>
              <strong>{profile.name}</strong>
              <small>{profile.role}</small>
            </span>
          </button>
          <div className={styles.actions}>
            {!isEntrance && (
              <button className={`${styles.ghost} ${styles.hideMobile}`} onClick={() => go(projectsScene)}>
                المشاريع
              </button>
            )}
            <button
              ref={roamTrigger}
              className={styles.ghost}
              onClick={() => set({ cleanView: true, hoveredSkill: null })}
              aria-label="تجوّل حر: إخفاء نصوص الواجهة والتجوّل في المعرض"
            >
              <svg className={styles.btnIcon} viewBox="0 0 24 24" aria-hidden="true">
                <path d="M2.5 12S6 5.5 12 5.5 21.5 12 21.5 12 18 18.5 12 18.5 2.5 12 2.5 12Z" />
                <circle cx="12" cy="12" r="2.8" />
              </svg>
              <span className={styles.hideSm}>تجوّل حر</span>
            </button>
            <ThemeToggle className={styles.icon} />
          </div>
        </header>

        {/* Stage dots (desktop only) */}
        <nav className={styles.stages} aria-label="مراحل الجولة">
          {scenes.map((s, i) => (
            <button key={s.id} className={i === scene ? styles.stageOn : ''} aria-current={i === scene ? 'step' : undefined} onClick={() => go(i)}>
              <span className={styles.stageLabel}>{s.label}</span>
              <span className={styles.stageDot} aria-hidden="true" />
            </button>
          ))}
        </nav>

        {isEntrance ? (
          <div className={styles.hero}>
            <div aria-hidden="true">
              <p className={styles.heroName}>{profile.name}</p>
              <p className={styles.heroRole}>{profile.role}</p>
              <p className={styles.heroTagline}>{profile.tagline}</p>
            </div>
            <div className={styles.ctaRow}>
              <button className={styles.primary} onClick={() => go(1)}>
                ابدأ الجولة
              </button>
              <button className={styles.ghost} onClick={() => go(projectsScene)}>
                المشاريع مباشرة
              </button>
              <span className={styles.ctaHint} aria-hidden="true">
                <span className={styles.hintDesktop}>أو مرّر للأسفل</span>
                <span className={styles.hintTouch}>أو اسحب للأعلى</span>
              </span>
            </div>
          </div>
        ) : (
          <>
            <div className={styles.caption} key={scene}>
              <span className={styles.captionIndex} dir="ltr">
                {two(scene + 1)} <i>/ {two(scenes.length)}</i>
              </span>
              <strong>{scenes[scene].label}</strong>
              <span>
                {scenes[scene].caption} <HiddenStar id="tour-caption" />
              </span>
            </div>

            <div className={styles.footer}>
              <div className={styles.stepper}>
                <button className={styles.ghost} onClick={() => go(scene - 1)}>
                  → السابق
                </button>
                {next && (
                  <button className={styles.primary} onClick={() => go(scene + 1)}>
                    التالي<span className={styles.hideSm}>: {next.label}</span> ←
                  </button>
                )}
              </div>
            </div>
          </>
        )}

        {scene === projectsScene && (
          <ul className={`${styles.contactLinks} ${styles.projectLinks}`} aria-label="فتح تفاصيل مشروع">
            {projects.map((p) => (
              <li key={p.id}>
                <button className={styles.ghost} onClick={() => set({ activeProject: p.id })}>
                  {p.name}
                </button>
              </li>
            ))}
          </ul>
        )}

        {scene === contactScene && (
          <ul className={styles.contactLinks}>
            {contactLinks.map((link) => (
              <li key={link.id}>
                <a className={styles.ghost} href={link.href} target={link.href.startsWith('mailto:') ? undefined : '_blank'} rel="noreferrer">
                  {link.label}
                </a>
              </li>
            ))}
            <li>
              <HiddenStar id="tour-contact" />
            </li>
          </ul>
        )}
      </div>

      {/* Free-roam exit lives outside the inert overlay so it stays reachable */}
      {clean && entered && (
        <div className={styles.roam}>
          <button className={styles.roamExit} onClick={() => set({ cleanView: false })} autoFocus>
            إنهاء التجوّل الحر <span aria-hidden="true">✕</span>
          </button>
          <p className={styles.roamHint}>
            <span className={styles.hintDesktop}>اسحب للدوران · الأسهم للحركة · Esc للخروج</span>
            <span className={styles.hintTouch}>اسحب للدوران · نقرتان للخروج</span>
          </p>
        </div>
      )}
    </>
  );
}
