// font specimens for the project's own type system (loaded with this chunk only)
import '@fontsource/reem-kufi/arabic-600.css';
import '@fontsource/ibm-plex-sans-arabic/arabic-400.css';
import { useEffect, useRef, useState, type CSSProperties } from 'react';
import { projects, projectStatus } from '../../data/projects';
import { hasOpenDialog } from '../../lib/dialogStack';
import { trapTab } from '../../lib/focusTrap';
import { scrollApi, useStore } from '../../store/useStore';
import { HiddenStar } from '../../game';
import { closeCase } from './CaseHost';
import s from './case.module.css';

const GITHUB = 'https://github.com/abood352';

function Section({ id, index, title, children }: { id: string; index: number; title: string; children: React.ReactNode }) {
  return (
    <section className={s.section} id={`case-${id}`} aria-labelledby={`case-${id}-t`}>
      <header className={s.sectionHead}>
        <span dir="ltr">{String(index).padStart(2, '0')}</span>
        <h2 id={`case-${id}-t`}>{title}</h2>
      </header>
      {children}
    </section>
  );
}

function Score({ value, label }: { value: number; label: string }) {
  const tone = value >= 90 ? s.good : value >= 50 ? s.ok : s.bad;
  return (
    <div className={`${s.score} ${tone}`} style={{ '--v': value } as CSSProperties}>
      <svg viewBox="0 0 36 36" aria-hidden="true">
        <circle cx="18" cy="18" r="15.5" />
        <circle cx="18" cy="18" r="15.5" pathLength={100} />
      </svg>
      <b dir="ltr">{value}</b>
      <span>{label}</span>
    </div>
  );
}

/**
 * دراسة حالة كاملة لمشروع مبني كتطبيق مستقل: المشكلة والمستخدمون، قرارات تجربة المستخدم،
 * نظام التصميم، والتقنيات (الواجهة المبنية + الخادم المقترح) مع مخطط المعمارية.
 */
export function CaseStudy({ id }: { id: string }) {
  const project = projects.find((p) => p.id === id)!;
  const c = project.caseStudy!;
  const closeRef = useRef<HTMLButtonElement>(null);
  const rootRef = useRef<HTMLDivElement>(null);
  const zoomBox = useRef<HTMLDivElement>(null);
  const [zoom, setZoom] = useState<string | null>(null);
  const zoomRef = useRef(zoom);
  zoomRef.current = zoom;

  useEffect(() => {
    const root = document.documentElement;
    const previousOverflow = root.style.overflow;
    const previousFocus = document.activeElement as HTMLElement | null;
    const title = document.title;
    root.style.overflow = 'hidden';
    scrollApi.lock(true);
    document.title = `${project.name} — دراسة حالة | عبدالهادي المحمد`;
    closeRef.current?.focus({ preventScroll: true });
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Tab') {
        // a game/mode dialog on top keeps its own trap
        if (e.defaultPrevented || hasOpenDialog()) return;
        // the zoomed preview is its own dialog layer: trap inside it while it is open
        const scope = (zoomRef.current && zoomBox.current) || rootRef.current;
        if (scope) trapTab(e, scope);
        return;
      }
      if (e.key !== 'Escape') return;
      if (zoomRef.current) setZoom(null);
      else closeCase();
    };
    window.addEventListener('keydown', onKey);
    return () => {
      window.removeEventListener('keydown', onKey);
      root.style.overflow = previousOverflow;
      document.title = title;
      if (!useStore.getState().activeProject) scrollApi.lock(false);
      previousFocus?.focus?.();
    };
  }, [project.name]);

  const desktop = c.screens.filter((x) => x.device === 'desktop');
  const mobile = c.screens.filter((x) => x.device === 'mobile');

  return (
    <div ref={rootRef} className={s.root} role="dialog" aria-modal="true" aria-label={`${project.name} — دراسة حالة`} data-lenis-prevent>
      <div className={s.bar}>
        <button ref={closeRef} className={s.back} onClick={closeCase}>
          → العودة إلى المعرض
        </button>
        <nav className={s.toc} aria-label="أقسام دراسة الحالة">
          <a href="#case-problem" onClick={(e) => jump(e, 'problem')}>المشكلة</a>
          <a href="#case-ux" onClick={(e) => jump(e, 'ux')}>تجربة المستخدم</a>
          <a href="#case-design" onClick={(e) => jump(e, 'design')}>نظام التصميم</a>
          <a href="#case-stack" onClick={(e) => jump(e, 'stack')}>التقنيات</a>
        </nav>
        {project.liveUrl && (
          <a className={s.live} href={project.liveUrl} target="_blank" rel="noopener">
            النسخة الحية ↗
          </a>
        )}
      </div>

      <article className={s.page}>
        <header className={s.hero}>
          <p className={s.meta}>
            {project.category} · <span dir="ltr">{project.year}</span> · {projectStatus[project.status]} <HiddenStar id="case" />
          </p>
          <h1>
            {project.name}
            {project.nameEn && (
              <span lang="en" dir="ltr">
                {project.nameEn}
              </span>
            )}
          </h1>
          <p className={s.tagline}>
            <span lang="en" dir="ltr">
              {c.tagline}
            </span>
          </p>
          <p className={s.pitch}>{c.pitch}</p>
          <div className={s.ctas}>
            {project.liveUrl && (
              <a className={s.primary} href={project.liveUrl} target="_blank" rel="noopener">
                جرّب النسخة الحية ↗
              </a>
            )}
            <a className={s.ghost} href={c.backendRepo ?? GITHUB} target="_blank" rel="noopener" aria-describedby="repo-note">
              مستودع الخادم <span dir="ltr">GitHub</span>
            </a>
            {!c.backendRepo && (
              <span id="repo-note" className={s.soon}>
                قريباً — الخادم قيد البناء وفق العقد الموثّق
              </span>
            )}
          </div>
          <dl className={s.metrics}>
            {c.metrics.map((m) => (
              <div key={m.label}>
                <dt>{m.label}</dt>
                <dd dir="ltr">{m.value}</dd>
              </div>
            ))}
          </dl>
          {project.image && (
            <figure className={s.cover}>
              <img src={project.image} alt={`الصفحة الرئيسية لـ${project.name}`} width={1280} height={720} />
            </figure>
          )}
        </header>

        <Section id="problem" index={1} title="المشكلة والحل">
          <div className={s.two}>
            <div>
              <h3>المشكلة</h3>
              <p>{project.problem}</p>
            </div>
            <div>
              <h3>الحل</h3>
              <p>{project.solution}</p>
            </div>
          </div>
          <h3>لمن صُمّم</h3>
          <ul className={s.users}>
            {c.targetUsers.map((u) => (
              <li key={u.who}>
                <b>{u.who}</b>
                <p>{u.need}</p>
              </li>
            ))}
          </ul>
          <h3>أهم الميزات</h3>
          <ul className={s.features}>
            {project.features.map((f) => (
              <li key={f}>{f}</li>
            ))}
          </ul>
          <p className={s.note}>
            مستوحى من أنماط منتجات السوق السعودي ({c.inspiredBy.join('، ')}) — مشروع مستقل بهوية وبيانات خيالية.
          </p>
        </Section>

        <Section id="screens" index={2} title="الشاشات">
          <div className={s.shots}>
            {desktop.map((x) => (
              <figure key={x.src}>
                <button onClick={() => setZoom(x.src)} aria-label={`تكبير: ${x.caption}`}>
                  <img src={x.src} alt={x.caption} width={1440} height={900} loading="lazy" decoding="async" />
                </button>
                <figcaption>{x.caption}</figcaption>
              </figure>
            ))}
          </div>
          {mobile.length > 0 && (
            <div className={s.phones}>
              {mobile.map((x) => (
                <figure key={x.src}>
                  <img src={x.src} alt={x.caption} width={390} height={844} loading="lazy" decoding="async" />
                  <figcaption>{x.caption}</figcaption>
                </figure>
              ))}
            </div>
          )}
        </Section>

        <Section id="ux" index={3} title="قرارات تجربة المستخدم">
          <h3>رحلات المستخدم</h3>
          <div className={s.flows}>
            {c.flows.map((f) => (
              <div key={f.title} className={s.flow}>
                <b>{f.title}</b>
                <ol>
                  {f.steps.map((st) => (
                    <li key={st}>{st}</li>
                  ))}
                </ol>
              </div>
            ))}
          </div>
          <h3>تفاعلات مميزة</h3>
          <ul className={s.interactions}>
            {c.interactions.map((x) => (
              <li key={x.title}>
                <b>{x.title}</b>
                <p>{x.body}</p>
              </li>
            ))}
          </ul>
        </Section>

        <Section id="design" index={4} title="نظام التصميم">
          <p className={s.lead}>{c.designSystem.summary}</p>
          <ul className={s.swatches}>
            {c.designSystem.colors.map((col) => (
              <li key={col.name}>
                <i style={{ background: col.hex }} />
                <b>{col.name}</b>
                <code dir="ltr">{col.hex}</code>
                <small>{col.role}</small>
              </li>
            ))}
          </ul>
          <div className={s.types}>
            {c.designSystem.type.map((t) => (
              <div key={t.family}>
                <span className={s.specimen} style={{ fontFamily: `'${t.family}', var(--font)` }}>
                  {t.sample}
                </span>
                <b dir="ltr">{t.family}</b>
                <small>{t.use}</small>
              </div>
            ))}
          </div>
          <h3>المكوّنات</h3>
          <ul className={s.chips}>
            {c.designSystem.components.map((x) => (
              <li key={x}>{x}</li>
            ))}
          </ul>
        </Section>

        <Section id="stack" index={5} title="التقنيات">
          <p className={s.lead}>
            الواجهة مبنية بالكامل وتعمل الآن بخادم محاكى داخل المتصفح. كل طلب يمر عبر طبقة خدمات واحدة، فيتحول المشروع إلى الخادم الحقيقي بتغيير متغير واحد
            (<code dir="ltr">VITE_USE_MOCK=false</code>).
          </p>
          <div className={s.stack}>
            <div>
              <h3>
                الواجهة <span className={s.tag}>مبنية</span>
              </h3>
              <ul>
                {c.frontend.map((x) => (
                  <li key={x.name}>
                    <b dir="auto">{x.name}</b>
                    <small>{x.why}</small>
                  </li>
                ))}
              </ul>
            </div>
            <div>
              <h3>
                الخادم <span className={`${s.tag} ${s.tagPlan}`}>مخطط وموثّق</span>
              </h3>
              <ul>
                {c.backend.map((x) => (
                  <li key={x.name}>
                    <b dir="auto">{x.name}</b>
                    <small>{x.why}</small>
                  </li>
                ))}
              </ul>
            </div>
          </div>

          <h3>المعمارية</h3>
          <div className={s.arch} role="img" aria-label={c.architecture.map((l) => `${l.title}: ${l.nodes.join('، ')}`).join(' ← ')}>
            {c.architecture.map((layer, i) => (
              <div key={layer.title} className={s.layer} data-built={layer.built || undefined} style={{ '--i': i } as CSSProperties}>
                <span className={s.layerTitle}>{layer.title}</span>
                {layer.nodes.map((n) => (
                  <span key={n} className={s.node} dir="auto">
                    {n}
                  </span>
                ))}
              </div>
            ))}
          </div>
          <p className={s.note}>
            المخطط التفصيلي (Mermaid)، عقد الـAPI بكل نقطة، ومخطط قاعدة البيانات في <code dir="ltr">{c.docsPath}</code>.
          </p>

          <h3>الأداء</h3>
          <div className={s.scores}>
            <div>
              <span className={s.scoreGroup}>الجوال</span>
              {c.performance.map((p) => (
                <Score key={p.label} value={p.mobile} label={p.label} />
              ))}
            </div>
            <div>
              <span className={s.scoreGroup}>سطح المكتب</span>
              {c.performance.map((p) => (
                <Score key={p.label} value={p.desktop} label={p.label} />
              ))}
            </div>
          </div>
          <p className={s.note}>Lighthouse 12، قياس محلي على البناء النهائي بمحاكاة شبكة الجوال.</p>
        </Section>

        <footer className={s.end}>
          {project.liveUrl && (
            <a className={s.primary} href={project.liveUrl} target="_blank" rel="noopener">
              جرّب {project.name} ↗
            </a>
          )}
          <button className={s.ghost} onClick={closeCase}>
            → العودة إلى المعرض
          </button>
        </footer>
      </article>

      {zoom && (
        <div ref={zoomBox} className={s.zoom} onClick={() => setZoom(null)} role="dialog" aria-modal="true" aria-label="معاينة مكبّرة">
          <img src={zoom} alt="" />
          <button className={s.zoomClose} onClick={() => setZoom(null)} autoFocus>
            إغلاق <span aria-hidden="true">✕</span>
          </button>
        </div>
      )}
    </div>
  );
}

function jump(e: React.MouseEvent, id: string) {
  e.preventDefault();
  document.getElementById(`case-${id}`)?.scrollIntoView({ behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth', block: 'start' });
}
