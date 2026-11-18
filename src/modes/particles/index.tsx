import { useEffect, useMemo, useRef, useState } from 'react';
import { contactLinks, profile } from '../../data/profile';
import { projects } from '../../data/projects';
import { categoryLabels, skills, type SkillCategory } from '../../data/skills';
import { setReduceEffects, useStore } from '../../store/useStore';
import { EagleMark } from '../../ui/EagleMark';
import { ThemeToggle } from '../../ui/ThemeToggle';
import { createEngine, type Engine } from './engine';
import s from './particles.module.css';

const STATION_NAMES: Record<string, string> = {
  name: 'الاسم',
  eagle: 'النسر',
  star: 'نجمة ثمانية',
  dust: 'حقل الغبار',
  words: 'المشاريع',
  contact: 'التواصل',
};

const stationName = (key: string) => (key.startsWith('p:') ? (projects.find((p) => p.id === key.slice(2))?.name ?? '') : (STATION_NAMES[key] ?? ''));

export default function ModeView() {
  const theme = useStore((st) => st.theme);
  const reduced = useStore((st) => st.reducedMotion || st.reduceEffects);
  const quality = useStore((st) => st.quality);
  const [entered, setEntered] = useState(false);
  const [shape, setShape] = useState('name');
  const [count, setCount] = useState(0);

  const canvasHostRef = useRef<HTMLDivElement>(null);
  const trackRef = useRef<HTMLElement>(null);
  const depthRef = useRef<HTMLElement>(null);
  const gateBtn = useRef<HTMLButtonElement>(null);
  const engineRef = useRef<Engine | null>(null);
  const stateRef = useRef({ theme, reduced });
  stateRef.current = { theme, reduced };

  const groups = useMemo(() => {
    const order = Object.keys(categoryLabels) as SkillCategory[];
    return order.map((c) => ({ id: c, label: categoryLabels[c], items: skills.filter((k) => k.category === c) })).filter((g) => g.items.length);
  }, []);

  // Engine lifecycle: built once per quality tier, disposed on unmount.
  useEffect(() => {
    const host = canvasHostRef.current;
    const track = trackRef.current;
    if (!host || !track) return;
    // A fresh canvas per engine: dispose() force-loses its WebGL context, so a canvas can never be
    // reused (StrictMode's double effect in dev, or a rebuild when quality changes).
    const canvas = document.createElement('canvas');
    canvas.className = s.canvas;
    canvas.setAttribute('aria-hidden', 'true');
    host.appendChild(canvas);
    const coarse = matchMedia('(pointer: coarse)').matches;
    const n = quality === 'low' || coarse ? 12000 : 40000;
    let engine: Engine;
    try {
      engine = createEngine(canvas, n);
    } catch (e) {
      console.error('[particles] WebGL unavailable', e);
      canvas.remove();
      useStore.getState().set({ webglFailed: true });
      return;
    }
    engineRef.current = engine;
    setCount(engine.count);
    engine.setTheme(stateRef.current.theme);
    engine.setReduced(stateRef.current.reduced);
    engine.resize();

    let lastKey = '';
    let ticking = false;
    let alive = true;
    let raf = 0;
    const update = () => {
      ticking = false;
      if (!alive) return;
      const mid = window.innerHeight * 0.5;
      let key = lastKey || 'name';
      const stations = track.querySelectorAll<HTMLElement>('[data-st]');
      for (const el of stations) {
        const r = el.getBoundingClientRect();
        if (r.top <= mid && r.bottom > mid) {
          key = el.dataset.st ?? key;
          break;
        }
      }
      if (depthRef.current) depthRef.current.textContent = String(Math.round(window.scrollY * 0.08));
      if (key !== lastKey) {
        lastKey = key;
        const p = key.startsWith('p:') ? projects.find((x) => x.id === key.slice(2)) : undefined;
        engine.show(key, p ? p.colors : null);
        setShape(key);
      }
    };
    const onScroll = () => {
      if (!ticking) {
        ticking = true;
        raf = requestAnimationFrame(update);
      }
    };
    const onResize = () => {
      if (!alive) return;
      engine.resize();
      onScroll();
    };
    const onMove = (e: PointerEvent) => alive && engine.pointer((e.clientX / window.innerWidth) * 2 - 1, -((e.clientY / window.innerHeight) * 2 - 1), true);
    const onLeave = () => {
      if (alive) engine.pointer(0, 0, false);
    };

    window.addEventListener('scroll', onScroll, { passive: true });
    window.addEventListener('resize', onResize);
    window.addEventListener('pointermove', onMove, { passive: true });
    document.documentElement.addEventListener('pointerleave', onLeave);
    update();
    return () => {
      alive = false;
      cancelAnimationFrame(raf);
      ticking = false;
      window.removeEventListener('scroll', onScroll);
      window.removeEventListener('resize', onResize);
      window.removeEventListener('pointermove', onMove);
      document.documentElement.removeEventListener('pointerleave', onLeave);
      engine.dispose();
      canvas.remove();
      engineRef.current = null;
    };
  }, [quality]);

  useEffect(() => engineRef.current?.setTheme(theme), [theme]);
  useEffect(() => engineRef.current?.setReduced(reduced), [reduced]);

  // Lock scrolling and hide the content from keyboard/AT while the entry gate is open.
  useEffect(() => {
    if (entered) return;
    const html = document.documentElement;
    const prev = html.style.overflow;
    html.style.overflow = 'hidden';
    gateBtn.current?.focus();
    useStore.getState().set({ dockHidden: true });
    return () => {
      html.style.overflow = prev;
      useStore.getState().set({ dockHidden: false });
    };
  }, [entered]);
  useEffect(() => {
    const el = trackRef.current as (HTMLElement & { inert?: boolean }) | null;
    if (el) el.inert = !entered;
  }, [entered]);

  const onGateKey = (e: React.KeyboardEvent<HTMLDivElement>) => {
    if (e.key === 'Escape') {
      e.preventDefault();
      enter(true);
    } else if (e.key === 'Tab') {
      const btns = e.currentTarget.querySelectorAll<HTMLButtonElement>('button');
      const first = btns[0];
      const last = btns[btns.length - 1];
      const active = document.activeElement;
      if (!e.currentTarget.contains(active)) {
        e.preventDefault();
        first?.focus();
      } else if (e.shiftKey && active === first) {
        e.preventDefault();
        last?.focus();
      } else if (!e.shiftKey && active === last) {
        e.preventDefault();
        first?.focus();
      }
    }
  };

  const enter = (calm: boolean) => {
    if (calm) setReduceEffects(true);
    setEntered(true);
  };

  return (
    <div className={s.root} dir="rtl" lang="ar">
      <div ref={canvasHostRef} style={{ display: 'contents' }} />

      <header className={s.bar}>
        <div className={s.brand}>
          <EagleMark className={s.brandMark} />
          <span>{profile.name}</span>
        </div>
        <ThemeToggle className={s.themeBtn} />
      </header>

      <div className={s.hud} aria-hidden="true">
        <span>
          العمق<b><bdi dir="ltr"><span ref={depthRef}>0</span> m</bdi></b>
        </span>
        <span>
          الشكل<b>{stationName(shape)}</b>
        </span>
        <span>
          الجسيمات<b><bdi dir="ltr">{count.toLocaleString('en-US')}</bdi></b>
        </span>
      </div>

      {!entered && (
        <div className={s.gate} onKeyDown={onGateKey} role="dialog" aria-modal="true" aria-labelledby="pt-gate-title">
          <div className={s.gateBox}>
            <h2 id="pt-gate-title">{profile.name}</h2>
            <p>{profile.role}. تجربة من آلاف الجسيمات تتشكل أمامك أثناء التمرير.</p>
            <div className={s.gateActions}>
              <button ref={gateBtn} type="button" className={s.btn} onClick={() => enter(false)}>
                ادخل مع الحركة
              </button>
              <button type="button" className={`${s.btn} ${s.ghost}`} onClick={() => enter(true)}>
                ادخل بحركة أقل
              </button>
            </div>
          </div>
        </div>
      )}

      <main ref={trackRef} className={s.track}>
        <section className={`${s.station} ${s.center}`} data-st="name" aria-labelledby="pt-h1">
          <div className={s.panel}>
            <h1 id="pt-h1" className="sr-only">
              {profile.name}
            </h1>
            <p className={s.kicker}>{profile.roleLatin}</p>
            <p className={s.lead}>{profile.tagline}</p>
            <p className={s.hint}>مرّر للأسفل ↓</p>
          </div>
        </section>

        <section className={s.station} data-st="eagle" aria-labelledby="pt-about">
          <div className={s.panel}>
            <p className={s.kicker}>{profile.role}</p>
            <h2 id="pt-about" className={s.h2}>
              من أنا
            </h2>
            <p className={s.lead}>{profile.bio}</p>
            <dl className={s.stats}>
              {profile.stats.map((st) => (
                <div key={st.label}>
                  <dt>{st.value}</dt>
                  <dd>{st.label}</dd>
                </div>
              ))}
            </dl>
          </div>
        </section>

        <section className={s.station} data-st="star" aria-labelledby="pt-skills">
          <div className={`${s.panel} ${s.wide}`}>
            <h2 id="pt-skills" className={s.h2}>
              المهارات
            </h2>
            {groups.map((g) => (
              <div key={g.id} className={s.group}>
                <h3>{g.label}</h3>
                <ul className={s.chips}>
                  {g.items.map((k) => (
                    <li key={k.id} title={k.note}>
                      {k.name}
                    </li>
                  ))}
                </ul>
              </div>
            ))}
          </div>
        </section>

        <div className={s.spacer} data-st="dust" aria-hidden="true" />

        <section className={`${s.station} ${s.center}`} data-st="words" aria-labelledby="pt-projects">
          <div className={s.panel}>
            <h2 id="pt-projects" className={s.h2}>
              المشاريع
            </h2>
            <p className={s.lead}>{projects.length} مشاريع مختارة، مرّر لاستعراضها واحدًا تلو الآخر.</p>
          </div>
        </section>

        {projects.map((p) => (
          <section key={p.id} className={`${s.station} ${s.center}`} data-st={`p:${p.id}`} aria-labelledby={`pt-p-${p.id}`}>
            <article className={s.panel}>
              <h3 id={`pt-p-${p.id}`} className={s.h2}>
                {p.name}
              </h3>
              <p className={s.meta}>
                {p.category} · {p.year}
              </p>
              <p className={s.lead}>{p.summary}</p>
              <ul className={s.chips} style={{ justifyContent: 'center', margin: '1rem 0' }} aria-label="التقنيات">
                {p.tech.map((t) => (
                  <li key={t}>{t}</li>
                ))}
              </ul>
              <button type="button" className={s.btn} onClick={() => useStore.getState().set({ activeProject: p.id })}>
                التفاصيل
              </button>
            </article>
          </section>
        ))}

        <section id="contact" className={`${s.station} ${s.center}`} data-st="contact" aria-labelledby="pt-contact">
          <div className={s.panel}>
            <h2 id="pt-contact" className={s.h2}>
              التواصل
            </h2>
            {contactLinks[0] && (
              <a className={s.mail} href={contactLinks[0].href} dir="ltr">
                {contactLinks[0].value}
              </a>
            )}
            <ul className={s.links}>
              {contactLinks.slice(1).map((l) => (
                <li key={l.id}>
                  <a className={s.link} href={l.href} target="_blank" rel="noopener noreferrer">
                    {l.label}: <bdi dir="ltr">{l.value}</bdi>
                  </a>
                </li>
              ))}
            </ul>
            <p className={s.avail}>{profile.available}</p>
          </div>
        </section>
      </main>
    </div>
  );
}
