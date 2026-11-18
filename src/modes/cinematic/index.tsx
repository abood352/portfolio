import { useCallback, useEffect, useMemo, useRef, useState, type CSSProperties } from 'react';
import { contactLinks, profile } from '../../data/profile';
import { projects, projectStatus } from '../../data/projects';
import { categoryLabels, skills, type SkillCategory } from '../../data/skills';
import { shouldIgnoreGlobalEvent } from '../../lib/overlay';
import { useStore } from '../../store/useStore';
import { openCase } from '../../ui/case/CaseHost';
import { EagleMark } from '../../ui/EagleMark';
import { ThemeToggle } from '../../ui/ThemeToggle';
import { Stage } from './Stage';
import s from './cinematic.module.css';

type Kind = 'intro' | 'about' | 'project' | 'skills' | 'contact';
interface SceneInfo {
  kind: Kind;
  title: string;
  project?: (typeof projects)[number];
}

const pad = (n: number) => String(n).padStart(2, '0');
const delay = (i: number): CSSProperties => ({ ['--i' as string]: i });

function hasWebgl() {
  try {
    const c = document.createElement('canvas');
    return !!(c.getContext('webgl2') || c.getContext('webgl'));
  } catch {
    return false;
  }
}

/** True when an inner scroller can still consume a gesture in the given direction (dir > 0 = towards the end). */
function innerScrollWins(target: EventTarget | null, root: HTMLElement, dir: number) {
  let el = target instanceof HTMLElement ? target : null;
  while (el && el !== root) {
    const oy = getComputedStyle(el).overflowY;
    if ((oy === 'auto' || oy === 'scroll') && el.scrollHeight > el.clientHeight + 2) {
      if (dir > 0 && el.scrollTop + el.clientHeight < el.scrollHeight - 2) return true;
      if (dir < 0 && el.scrollTop > 2) return true;
    }
    el = el.parentElement;
  }
  return false;
}

export default function ModeView() {
  const reducedMotion = useStore((st) => st.reducedMotion);
  const reduceEffects = useStore((st) => st.reduceEffects);
  const quality = useStore((st) => st.quality);
  const theme = useStore((st) => st.theme);
  const calm = reducedMotion || reduceEffects;
  const low = quality === 'low';

  const [webgl] = useState(hasWebgl);
  useEffect(() => {
    if (!webgl) useStore.getState().set({ webglFailed: true });
  }, [webgl]);

  const scenes = useMemo<SceneInfo[]>(
    () => [
      { kind: 'intro', title: 'المقدمة' },
      { kind: 'about', title: 'من أنا' },
      ...projects.map((p) => ({ kind: 'project' as const, title: p.name, project: p })),
      { kind: 'skills', title: 'المهارات' },
      { kind: 'contact', title: 'التواصل' },
    ],
    [],
  );
  const last = scenes.length - 1;
  const [index, setIndex] = useState(0);
  const indexRef = useRef(0);
  const rootRef = useRef<HTMLDivElement>(null);
  const lockUntil = useRef(0);

  const goto = useCallback(
    (to: number) => {
      const next = Math.max(0, Math.min(last, to));
      if (next === indexRef.current) return;
      indexRef.current = next;
      lockUntil.current = performance.now() + (calm ? 250 : 1100);
      setIndex(next);
    },
    [last, calm],
  );

  useEffect(() => {
    const root = rootRef.current;
    if (!root) return;

    const onWheel = (e: WheelEvent) => {
      if (shouldIgnoreGlobalEvent(e)) return;
      const dir = Math.sign(e.deltaY);
      if (!dir || innerScrollWins(e.target, root, dir)) return;
      e.preventDefault();
      if (performance.now() < lockUntil.current || Math.abs(e.deltaY) < 8) return;
      goto(indexRef.current + dir);
    };

    let startY = 0;
    let startX = 0;
    const onTouchStart = (e: TouchEvent) => {
      startY = e.touches[0].clientY;
      startX = e.touches[0].clientX;
    };
    const onTouchEnd = (e: TouchEvent) => {
      if (shouldIgnoreGlobalEvent(e)) return;
      const dy = startY - e.changedTouches[0].clientY;
      const dx = startX - e.changedTouches[0].clientX;
      if (Math.abs(dy) < 50 || Math.abs(dx) > Math.abs(dy)) return;
      if (performance.now() < lockUntil.current || innerScrollWins(e.target, root, Math.sign(dy))) return;
      goto(indexRef.current + Math.sign(dy));
    };

    const onKey = (e: KeyboardEvent) => {
      if (shouldIgnoreGlobalEvent(e) || e.altKey || e.ctrlKey || e.metaKey) return;
      const t = e.target as HTMLElement | null;
      if (t && /^(INPUT|TEXTAREA|SELECT)$/.test(t.tagName)) return;
      const onControl = !!t && /^(BUTTON|A)$/.test(t.tagName);
      let to: number | null = null;
      if (e.key === 'ArrowDown' || e.key === 'PageDown') to = indexRef.current + 1;
      else if (e.key === 'ArrowUp' || e.key === 'PageUp') to = indexRef.current - 1;
      else if (e.key === ' ' && !onControl) to = indexRef.current + (e.shiftKey ? -1 : 1);
      else if (e.key === 'Home') to = 0;
      else if (e.key === 'End') to = last;
      if (to === null) return;
      e.preventDefault();
      goto(to);
    };

    const onHash = () => {
      if (location.hash === '#contact') goto(last);
    };
    onHash();

    root.addEventListener('wheel', onWheel, { passive: false });
    root.addEventListener('touchstart', onTouchStart, { passive: true });
    root.addEventListener('touchend', onTouchEnd, { passive: true });
    window.addEventListener('keydown', onKey);
    window.addEventListener('hashchange', onHash);
    return () => {
      root.removeEventListener('wheel', onWheel);
      root.removeEventListener('touchstart', onTouchStart);
      root.removeEventListener('touchend', onTouchEnd);
      window.removeEventListener('keydown', onKey);
      window.removeEventListener('hashchange', onHash);
    };
  }, [goto, last]);

  const openProject = (id: string) => useStore.getState().set({ activeProject: id });
  const grouped = useMemo(() => {
    const m = new Map<SkillCategory, typeof skills>();
    for (const sk of skills) m.set(sk.category, [...(m.get(sk.category) ?? []), sk]);
    return [...m.entries()];
  }, []);
  const email = contactLinks.find((l) => l.id === 'email') ?? contactLinks[0];
  const others = contactLinks.filter((l) => l !== email);

  return (
    <div ref={rootRef} className={s.root} data-calm={calm || undefined} data-scene={scenes[index].kind}>
      <div className={s.canvas} aria-hidden="true">
        {webgl && (
          <Stage
            index={index}
            calm={calm}
            low={low}
            theme={theme}
            onFail={() => useStore.getState().set({ webglFailed: true })}
          />
        )}
      </div>
      <div className={s.vignette} aria-hidden="true" />
      <div className={`${s.bar} ${s.barTop}`} aria-hidden="true" />
      <div className={`${s.bar} ${s.barBottom}`} aria-hidden="true" />
      {!calm && <div className={s.grain} aria-hidden="true" />}

      <p className={s.sr} role="status" aria-live="polite">
        {`المشهد ${index + 1} من ${scenes.length}: ${scenes[index].title}`}
      </p>

      <header className={s.top}>
        <div className={s.brand}>
          <EagleMark className={s.eagle} />
          <span>{profile.name}</span>
        </div>
        <span className={s.current} aria-hidden="true">
          {scenes[index].title}
        </span>
        <ThemeToggle className={s.themeBtn} />
      </header>

      <main className={s.stageText}>
        {scenes.map((sc, i) => {
          const on = i === index;
          const common = { className: s.scene, 'data-on': on, 'data-kind': sc.kind } as const;
          if (sc.kind === 'intro') {
            return (
              <section key="intro" {...common} aria-label={sc.title}>
                <div className={`${s.col} ${s.colWide}`}>
                  <p className={`${s.kicker} ${s.rv}`} style={delay(0)} dir="ltr">
                    {profile.roleLatin}
                  </p>
                  <h1 className={`${s.title} ${s.titleBig} ${s.rv}`} style={delay(1)}>
                    {profile.name}
                  </h1>
                  <p className={`${s.lead} ${s.rv}`} style={delay(2)}>
                    {profile.tagline}
                  </p>
                  <button className={`${s.btn} ${s.btnPrimary} ${s.rv}`} style={delay(3)} onClick={() => goto(1)}>
                    ابدأ العرض
                  </button>
                </div>
              </section>
            );
          }
          if (sc.kind === 'about') {
            return (
              <section key="about" {...common} aria-label={sc.title}>
                <div className={s.col}>
                  <p className={`${s.kicker} ${s.rv}`} style={delay(0)}>
                    {profile.role} · {profile.location}
                  </p>
                  <h2 className={`${s.title} ${s.rv}`} style={delay(1)}>
                    من أنا
                  </h2>
                  <p className={`${s.lead} ${s.rv}`} style={delay(2)}>
                    {profile.bio}
                  </p>
                  <ul className={`${s.stats} ${s.rv}`} style={delay(3)}>
                    {profile.stats.map((st) => (
                      <li key={st.label}>
                        <strong>{st.value}</strong>
                        <span>{st.label}</span>
                      </li>
                    ))}
                  </ul>
                </div>
              </section>
            );
          }
          if (sc.kind === 'project' && sc.project) {
            const p = sc.project;
            const n = i - 1;
            return (
              <section key={p.id} {...common} aria-label={p.name}>
                <div className={s.col}>
                  <p className={`${s.kicker} ${s.rv}`} style={delay(0)}>
                    <span dir="ltr">{`${pad(n)} / ${pad(projects.length)}`}</span>
                  </p>
                  <h2 className={`${s.title} ${s.rv}`} style={delay(1)}>
                    {p.name}
                  </h2>
                  <p className={`${s.meta} ${s.rv}`} style={delay(2)}>
                    {p.category} · {p.year} · {projectStatus[p.status]}
                  </p>
                  <p className={`${s.lead} ${s.rv}`} style={delay(3)}>
                    {p.summary}
                  </p>
                  <ul className={`${s.tags} ${s.rv}`} style={delay(4)} dir="ltr">
                    {p.tech.map((t) => (
                      <li key={t}>{t}</li>
                    ))}
                  </ul>
                  <div className={`${s.actions} ${s.rv}`} style={delay(5)}>
                    <button className={`${s.btn} ${s.btnPrimary}`} onClick={() => openProject(p.id)}>
                      التفاصيل
                    </button>
                    {p.caseStudy && (
                      <button className={s.btn} onClick={() => openCase(p.id)}>
                        دراسة الحالة
                      </button>
                    )}
                  </div>
                </div>
              </section>
            );
          }
          if (sc.kind === 'skills') {
            return (
              <section key="skills" {...common} aria-label={sc.title}>
                <div className={`${s.col} ${s.scroll}`}>
                  <p className={`${s.kicker} ${s.rv}`} style={delay(0)}>
                    الأدوات والتقنيات
                  </p>
                  <h2 className={`${s.title} ${s.rv}`} style={delay(1)}>
                    المهارات
                  </h2>
                  <div className={s.skillGroups}>
                    {grouped.map(([cat, list], g) => (
                      <div key={cat} className={s.rv} style={delay(2 + g)}>
                        <h3 className={s.groupTitle}>{categoryLabels[cat]}</h3>
                        <ul className={s.chips}>
                          {list.map((sk) => (
                            <li key={sk.id} title={sk.note}>
                              {sk.name}
                            </li>
                          ))}
                        </ul>
                      </div>
                    ))}
                  </div>
                </div>
              </section>
            );
          }
          return (
            <section key="contact" {...common} id="contact" aria-label={sc.title}>
              <div className={`${s.col} ${s.colWide} ${s.scroll}`}>
                <p className={`${s.kicker} ${s.rv}`} style={delay(0)}>
                  {profile.available}
                </p>
                <h2 className={`${s.title} ${s.titleBig} ${s.rv}`} style={delay(1)}>
                  لنبنِ شيئاً معاً
                </h2>
                <a className={`${s.mail} ${s.rv}`} style={delay(2)} href={email.href} dir="ltr">
                  {email.value}
                </a>
                <ul className={`${s.links} ${s.rv}`} style={delay(3)}>
                  {others.map((l) => (
                    <li key={l.id}>
                      <a href={l.href} target="_blank" rel="noopener noreferrer">
                        <span>{l.label}</span>
                        <bdi dir="ltr">{l.value}</bdi>
                      </a>
                    </li>
                  ))}
                </ul>
              </div>
            </section>
          );
        })}
      </main>

      <nav className={s.index} aria-label="مشاهد العرض">
        <button className={s.step} onClick={() => goto(index - 1)} disabled={index === 0} aria-label="المشهد السابق">
          <svg viewBox="0 0 24 24" aria-hidden="true">
            <path d="m6 15 6-6 6 6" />
          </svg>
        </button>
        <ol className={s.dots}>
          {scenes.map((sc, i) => (
            <li key={i}>
              <button
                className={s.dot}
                onClick={() => goto(i)}
                aria-current={i === index ? 'step' : undefined}
                aria-label={`${pad(i + 1)} ${sc.title}`}
              >
                <span className={s.dotLabel}>{sc.title}</span>
                <span className={s.dotMark} aria-hidden="true" />
              </button>
            </li>
          ))}
        </ol>
        <span className={s.count} dir="ltr" aria-hidden="true">{`${pad(index + 1)} / ${pad(scenes.length)}`}</span>
        <button className={s.step} onClick={() => goto(index + 1)} disabled={index === last} aria-label="المشهد التالي">
          <svg viewBox="0 0 24 24" aria-hidden="true">
            <path d="m6 9 6 6 6-6" />
          </svg>
        </button>
      </nav>
    </div>
  );
}
