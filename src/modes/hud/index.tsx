import { useCallback, useEffect, useId, useMemo, useRef, useState, type KeyboardEvent, type ReactNode } from 'react';
import { contactLinks, profile } from '../../data/profile';
import { projectKinds, projectStatus, projects, type ProjectKind, type ProjectStatus } from '../../data/projects';
import { categoryLabels, skills, type SkillCategory } from '../../data/skills';
import { hasDemo, openDemo } from '../../demos/registry';
import { pushDialog, popDialog } from '../../lib/dialogStack';
import { shouldIgnoreGlobalEvent } from '../../lib/overlay';
import { useStore } from '../../store/useStore';
import { EagleMark } from '../../ui/EagleMark';
import { ProjectCover } from '../../ui/ProjectCover';
import { openCase } from '../../ui/case/CaseHost';
import { Star } from '../../ui/simple/Ornaments';
import { ThemeToggle } from '../../ui/ThemeToggle';
import s from './hud.module.css';

const PANELS = ['identity', 'stats', 'projects', 'skills', 'timeline', 'status', 'contact', 'log'] as const;
type PanelId = (typeof PANELS)[number];

const pad = (n: number) => String(n).padStart(2, '0');
const statusColor: Record<ProjectStatus, string> = {
  concept: 'var(--text-muted)',
  prototype: 'var(--accent)',
  progress: '#d9a441',
  completed: 'var(--success)',
};

function useIsMobile() {
  const [m, setM] = useState(() => typeof matchMedia !== 'undefined' && matchMedia('(max-width: 759px)').matches);
  useEffect(() => {
    const q = matchMedia('(max-width: 759px)');
    const on = () => setM(q.matches);
    q.addEventListener('change', on);
    return () => q.removeEventListener('change', on);
  }, []);
  return m;
}

function Panel({
  id,
  index,
  tag,
  title,
  mobile,
  defaultOpen = false,
  registerRef,
  className,
  children,
}: {
  id: PanelId;
  index: number;
  tag: string;
  title: string;
  mobile: boolean;
  defaultOpen?: boolean;
  registerRef: (id: PanelId, el: HTMLElement | null) => void;
  className?: string;
  children: ReactNode;
}) {
  const [open, setOpen] = useState(defaultOpen);
  const hid = useId();
  const expanded = !mobile || open;
  return (
    <section
      ref={(el) => registerRef(id, el)}
      tabIndex={-1}
      className={`${s.panel} ${s["p_" + id]} ${className ?? ''}`}
      aria-labelledby={hid}
      id={id === 'contact' ? 'contact' : undefined}
      data-open={expanded}
    >
      <i className={`${s.corner} ${s.c1}`} aria-hidden="true" />
      <i className={`${s.corner} ${s.c2}`} aria-hidden="true" />
      <i className={`${s.corner} ${s.c3}`} aria-hidden="true" />
      <i className={`${s.corner} ${s.c4}`} aria-hidden="true" />
      <header className={s.panelHead}>
        <span className={s.tag} dir="ltr" aria-hidden="true">
          PANEL.{pad(index)} · {tag}
        </span>
        <h2 id={hid} className={s.panelTitle}>
          {mobile ? (
            <button type="button" className={s.collapse} aria-expanded={open} onClick={() => setOpen((v) => !v)}>
              {title}
              <span aria-hidden="true" className={s.chev} data-open={open} />
            </button>
          ) : (
            title
          )}
        </h2>
      </header>
      <div className={s.panelBody} hidden={!expanded}>
        {children}
      </div>
    </section>
  );
}

function Counter({ value, still }: { value: string; still: boolean }) {
  const target = parseInt(value, 10);
  const [n, setN] = useState(still || Number.isNaN(target) ? target : 0);
  useEffect(() => {
    if (still || Number.isNaN(target)) {
      setN(target);
      return;
    }
    let raf = 0;
    const t0 = performance.now();
    const tick = (t: number) => {
      const p = Math.min(1, (t - t0) / 1000);
      setN(Math.round(target * (1 - Math.pow(1 - p, 3))));
      if (p < 1) raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [target, still]);
  return <>{Number.isNaN(target) ? value : pad(n)}</>;
}

function Clock() {
  const [now, setNow] = useState(() => new Date());
  useEffect(() => {
    const t = setInterval(() => setNow(new Date()), 1000);
    return () => clearInterval(t);
  }, []);
  return (
    <time className={s.clock} dir="ltr" dateTime={now.toISOString()}>
      {now.toLocaleTimeString('en-GB')}
    </time>
  );
}

function Radar() {
  const cats = Object.keys(categoryLabels) as SkillCategory[];
  const counts = cats.map((c) => skills.filter((k) => k.category === c).length);
  const max = Math.max(1, ...counts);
  const R = 70;
  const cx = 110;
  const cy = 100;
  const pt = (i: number, f: number): [number, number] => {
    const a = (Math.PI * 2 * i) / cats.length - Math.PI / 2;
    return [cx + Math.cos(a) * R * f, cy + Math.sin(a) * R * f];
  };
  const ring = (f: number) => cats.map((_, i) => pt(i, f).join(',')).join(' ');
  const data = counts.map((c, i) => pt(i, 0.18 + 0.82 * (c / max)).join(',')).join(' ');
  const label = cats.map((c, i) => `${categoryLabels[c]}: ${counts[i]}`).join('، ');
  return (
    <figure className={s.chart}>
      <svg viewBox="0 0 220 200" role="img" aria-label={`مخطط رادار للمهارات حسب المجال — ${label}`}>
        {[0.33, 0.66, 1].map((f) => (
          <polygon key={f} points={ring(f)} className={s.ring} />
        ))}
        {cats.map((_, i) => (
          <line key={i} x1={cx} y1={cy} x2={pt(i, 1)[0]} y2={pt(i, 1)[1]} className={s.ring} />
        ))}
        <polygon points={data} className={s.radarFill} />
        {counts.map((c, i) => {
          const [x, y] = pt(i, 0.18 + 0.82 * (c / max));
          return <circle key={i} cx={x} cy={y} r="3" className={s.radarDot} />;
        })}
        {cats.map((c, i) => {
          const [x, y] = pt(i, 1.25);
          return (
            <text key={c} x={x} y={y} textAnchor="middle" dominantBaseline="middle" className={s.svgLabel}>
              {categoryLabels[c]}
            </text>
          );
        })}
      </svg>
      <table className={s.vh}>
        <caption>عدد المهارات في كل مجال</caption>
        <tbody>
          {cats.map((c, i) => (
            <tr key={c}>
              <th scope="row">{categoryLabels[c]}</th>
              <td>{counts[i]}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </figure>
  );
}

function Donut() {
  const keys = Object.keys(projectStatus) as ProjectStatus[];
  const rows = keys.map((k) => ({ k, n: projects.filter((p) => p.status === k).length })).filter((r) => r.n > 0);
  const total = projects.length || 1;
  const C = 2 * Math.PI * 40;
  let acc = 0;
  const label = rows.map((r) => `${projectStatus[r.k]}: ${r.n}`).join('، ');
  return (
    <figure className={s.donutWrap}>
      <svg viewBox="0 0 100 100" className={s.donut} role="img" aria-label={`توزيع المشاريع حسب الحالة — ${label}`}>
        <circle cx="50" cy="50" r="40" className={s.donutTrack} />
        {rows.map((r) => {
          const len = (r.n / total) * C;
          const el = (
            <circle
              key={r.k}
              cx="50"
              cy="50"
              r="40"
              fill="none"
              stroke={statusColor[r.k]}
              strokeWidth="12"
              strokeDasharray={`${Math.max(0, len - 1.5)} ${C}`}
              strokeDashoffset={-acc}
              transform="rotate(-90 50 50)"
            />
          );
          acc += len;
          return el;
        })}
        <text x="50" y="50" textAnchor="middle" dominantBaseline="central" className={s.donutNum}>
          {projects.length}
        </text>
      </svg>
      <ul className={s.legend}>
        {rows.map((r) => (
          <li key={r.k}>
            <i style={{ background: statusColor[r.k] }} aria-hidden="true" />
            <span>{projectStatus[r.k]}</span>
            <b>{r.n}</b>
          </li>
        ))}
      </ul>
      <table className={s.vh}>
        <caption>عدد المشاريع حسب الحالة</caption>
        <tbody>
          {rows.map((r) => (
            <tr key={r.k}>
              <th scope="row">{projectStatus[r.k]}</th>
              <td>{r.n}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </figure>
  );
}

function ProjectsExplorer({ filterRef }: { filterRef: React.RefObject<HTMLButtonElement | null> }) {
  const [kind, setKind] = useState<ProjectKind | 'all'>('all');
  const list = useMemo(() => projects.filter((p) => kind === 'all' || p.kind === kind), [kind]);
  const [sel, setSel] = useState(projects[0]?.id ?? '');
  const itemRefs = useRef<Record<string, HTMLButtonElement | null>>({});
  const current = list.find((p) => p.id === sel) ?? list[0];

  const move = (e: KeyboardEvent, i: number) => {
    let n = i;
    if (e.key === 'ArrowDown') n = Math.min(list.length - 1, i + 1);
    else if (e.key === 'ArrowUp') n = Math.max(0, i - 1);
    else if (e.key === 'Home') n = 0;
    else if (e.key === 'End') n = list.length - 1;
    else if (e.key === 'Enter') {
      e.preventDefault();
      useStore.getState().set({ activeProject: list[i].id });
      return;
    } else return;
    e.preventDefault();
    setSel(list[n].id);
    itemRefs.current[list[n].id]?.focus();
  };

  const chips: Array<[ProjectKind | 'all', string]> = [['all', 'الكل'], ...(Object.entries(projectKinds) as Array<[ProjectKind, string]>)];
  const idx = current ? projects.findIndex((p) => p.id === current.id) : 0;

  return (
    <div className={s.explorer}>
      <div className={s.chips} role="group" aria-label="تصفية المشاريع حسب النوع">
        {chips.map(([k, l], i) => (
          <button
            key={k}
            ref={i === 0 ? filterRef : undefined}
            type="button"
            className={s.chip}
            aria-pressed={kind === k}
            onClick={() => setKind(k)}
          >
            {l}
          </button>
        ))}
      </div>
      <div className={s.split}>
        <ul className={s.list} aria-label="قائمة المشاريع">
          {list.length === 0 && (
            <li className={s.empty} role="status">
              لا توجد مشاريع في هذا النوع
            </li>
          )}
          {list.map((p, i) => (
            <li key={p.id}>
              <button
                type="button"
                ref={(el) => {
                  itemRefs.current[p.id] = el;
                }}
                className={s.row}
                aria-current={current?.id === p.id}
                tabIndex={current?.id === p.id ? 0 : -1}
                onClick={() => setSel(p.id)}
                onDoubleClick={() => useStore.getState().set({ activeProject: p.id })}
                onKeyDown={(e) => move(e, i)}
              >
                <span className={s.rowIdx} dir="ltr">
                  {pad(projects.indexOf(p) + 1)}
                </span>
                <span className={s.rowName}>{p.name}</span>
                <span className={s.rowYear} dir="ltr">
                  {p.year}
                </span>
                <span className={s.status} style={{ color: statusColor[p.status] }}>
                  {projectStatus[p.status]}
                </span>
              </button>
            </li>
          ))}
        </ul>
        {!current && <p className={s.empty}>لا توجد مشاريع في هذا النوع</p>}
        {current && (
          <article className={s.preview} aria-live="polite">
            <ProjectCover project={current} index={idx} className={s.cover} width={640} height={360} />
            <h3 className={s.pvTitle}>{current.name}</h3>
            <p className={s.pvText}>{current.summary}</p>
            <ul className={s.tech} aria-label="التقنيات">
              {current.tech.map((t) => (
                <li key={t} dir="ltr">
                  {t}
                </li>
              ))}
            </ul>
            <div className={s.actions}>
              <button type="button" className={s.btn} data-primary onClick={() => useStore.getState().set({ activeProject: current.id })}>
                التفاصيل
              </button>
              {hasDemo(current.id) && (
                <button type="button" className={s.btn} onClick={() => openDemo(current.id as Parameters<typeof openDemo>[0])}>
                  جرّب النموذج
                </button>
              )}
              {current.caseStudy && (
                <button type="button" className={s.btn} onClick={() => openCase(current.id)}>
                  دراسة الحالة
                </button>
              )}
            </div>
          </article>
        )}
      </div>
    </div>
  );
}

function SkillsPanel() {
  const [picked, setPicked] = useState<string | null>(null);
  const [hover, setHover] = useState<string | null>(null);
  const noteId = useId();
  const shown = hover ?? picked;
  const shownSkill = skills.find((k) => k.id === shown);
  const note = shownSkill ? `${shownSkill.name}: ${shownSkill.note}` : '';
  const cats = Object.keys(categoryLabels) as SkillCategory[];
  return (
    <>
      <Radar />
      <div className={s.skillGroups}>
        {cats.map((c) => (
          <div key={c} className={s.skillGroup}>
            <h3 className={s.groupTitle}>{categoryLabels[c]}</h3>
            <ul className={s.skillList}>
              {skills
                .filter((k) => k.category === c)
                .map((k) => (
                  <li key={k.id}>
                    <button
                      type="button"
                      className={s.skill}
                      aria-pressed={picked === k.id}
                      aria-controls={noteId}
                      onClick={() => setPicked((p) => (p === k.id ? null : k.id))}
                      onMouseEnter={() => setHover(k.id)}
                      onMouseLeave={() => setHover(null)}
                      onFocus={() => setHover(k.id)}
                      onBlur={() => setHover(null)}
                    >
                      {k.name}
                    </button>
                  </li>
                ))}
            </ul>
          </div>
        ))}
      </div>
      <p id={noteId} className={s.note} role="status" aria-live="polite">
        {note || 'اختر مهارة لعرض تفاصيلها'}
      </p>
    </>
  );
}

function Timeline() {
  const years = useMemo(() => {
    const m = new Map<string, typeof projects>();
    for (const p of projects) m.set(p.year, [...(m.get(p.year) ?? []), p]);
    return [...m.entries()].sort((a, b) => a[0].localeCompare(b[0]));
  }, []);
  return (
    <ol className={s.timeline}>
      {years.map(([y, ps]) => (
        <li key={y} className={s.tlYear}>
          <span className={s.tlLabel} dir="ltr">
            {y}
          </span>
          <ul className={s.tlDots}>
            {ps.map((p) => (
              <li key={p.id}>
                <button
                  type="button"
                  className={s.dot}
                  style={{ background: p.colors[0] }}
                  title={p.name}
                  aria-label={`${p.name} — ${y}`}
                  onClick={() => useStore.getState().set({ activeProject: p.id })}
                />
              </li>
            ))}
          </ul>
        </li>
      ))}
    </ol>
  );
}

function ShortcutsDialog({ onClose }: { onClose: () => void }) {
  const ref = useRef<HTMLDivElement>(null);
  const titleId = useId();
  useEffect(() => {
    const token = Symbol('hud-shortcuts');
    pushDialog(token);
    const prev = document.activeElement as HTMLElement | null;
    ref.current?.focus();
    const onKey = (e: globalThis.KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.stopPropagation();
        onClose();
      } else if (e.key === 'Tab') {
        e.preventDefault();
        ref.current?.focus();
      }
    };
    window.addEventListener('keydown', onKey, true);
    return () => {
      window.removeEventListener('keydown', onKey, true);
      popDialog(token);
      prev?.focus?.();
    };
  }, [onClose]);
  const rows: Array<[string, string]> = [
    ['1 – 7', 'الانتقال إلى اللوحة'],
    ['/', 'التركيز على تصفية المشاريع'],
    ['↑ ↓', 'التنقل في قائمة المشاريع'],
    ['Enter', 'فتح تفاصيل المشروع'],
    ['?', 'إظهار هذه القائمة'],
    ['Esc', 'إغلاق'],
  ];
  return (
    <div className={s.backdrop} onClick={onClose}>
      <div ref={ref} role="dialog" aria-modal="true" aria-labelledby={titleId} tabIndex={-1} className={s.dialog} onClick={(e) => e.stopPropagation()}>
        <h2 id={titleId} className={s.dlgTitle}>
          اختصارات لوحة المفاتيح
        </h2>
        <dl className={s.keys}>
          {rows.map(([k, d]) => (
            <div key={k}>
              <dt dir="ltr">
                <kbd>{k}</kbd>
              </dt>
              <dd>{d}</dd>
            </div>
          ))}
        </dl>
        <button type="button" className={s.btn} data-primary onClick={onClose}>
          إغلاق
        </button>
      </div>
    </div>
  );
}

export default function ModeView() {
  const still = useStore((st) => st.reducedMotion || st.reduceEffects);
  const mobile = useIsMobile();
  const [help, setHelp] = useState(false);
  const refs = useRef<Partial<Record<PanelId, HTMLElement | null>>>({});
  const filterRef = useRef<HTMLButtonElement>(null);
  const registerRef = useCallback((id: PanelId, el: HTMLElement | null) => {
    refs.current[id] = el;
  }, []);
  const closeHelp = useCallback(() => setHelp(false), []);

  const email = contactLinks.find((c) => c.id === 'email');
  // لا ملف سيرة ذاتية في public حالياً، فلا يُعرض زر التحميل.

  useEffect(() => {
    const onKey = (e: globalThis.KeyboardEvent) => {
      if (shouldIgnoreGlobalEvent(e)) return;
      if (e.ctrlKey || e.metaKey || e.altKey) return;
      const t = e.target as HTMLElement | null;
      if (t && (t.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(t.tagName))) return;
      if (e.key === '?') {
        e.preventDefault();
        setHelp(true);
      } else if (e.key === '/') {
        e.preventDefault();
        const el = filterRef.current;
        if (el) {
          el.closest('section')?.scrollIntoView({ block: 'nearest', behavior: still ? 'auto' : 'smooth' });
          el.focus();
        }
      } else if (/^[1-7]$/.test(e.key)) {
        const el = refs.current[PANELS[Number(e.key) - 1]];
        if (el) {
          el.scrollIntoView({ block: 'nearest', behavior: still ? 'auto' : 'smooth' });
          el.focus({ preventScroll: true });
        }
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [still]);

  const latest = projects[projects.length - 1];
  const log = [
    `تم تحميل ${projects.length} مشاريع`,
    `تم تحميل ${skills.length} مهارة في ${Object.keys(categoryLabels).length} مجالات`,
    latest ? `آخر مشروع: ${latest.name}` : '',
    `الحالة: ${profile.available}`,
    `الموقع: ${profile.location}`,
    'كل الأنظمة تعمل بشكل طبيعي',
  ].filter(Boolean);

  const common = { mobile, registerRef };

  return (
    <div className={s.root} data-still={still} dir="rtl">
      <header className={s.top}>
        <h1 className={s.title}>
          <Star className={s.titleStar} />
          لوحة القيادة
        </h1>
        <p className={s.hint}>
          اضغط <kbd dir="ltr">?</kbd> للاختصارات
        </p>
        <Clock />
        <ThemeToggle className={s.themeBtn} />
      </header>

      <main className={s.grid}>
        <Panel id="identity" index={1} tag="IDENTITY" title="من أنا" defaultOpen {...common}>
          <div className={s.idRow}>
            <EagleMark className={s.eagle} />
            <div>
              <p className={s.name}>{profile.name}</p>
              <p className={s.role}>
                {profile.role} · <span dir="ltr">{profile.roleLatin}</span>
              </p>
              <p className={s.muted}>{profile.location}</p>
            </div>
          </div>
          <p className={s.tagline}>{profile.tagline}</p>
          <p className={s.avail}>
            <span className={s.pulse} aria-hidden="true" />
            {profile.available}
          </p>
          <div className={s.actions}>
            {email && (
              <a className={s.btn} data-primary href={email.href}>
                راسلني
              </a>
            )}
          </div>
        </Panel>

        <Panel id="stats" index={2} tag="STATS" title="الأرقام" defaultOpen {...common}>
          <ul className={s.statList}>
            {profile.stats.map((st) => (
              <li key={st.label}>
                <b className={s.statNum} dir="ltr">
                  <Counter value={st.value} still={still} />
                </b>
                <span>{st.label}</span>
              </li>
            ))}
          </ul>
        </Panel>

        <Panel id="projects" index={3} tag="PROJECTS" title="المشاريع" defaultOpen {...common}>
          <ProjectsExplorer filterRef={filterRef} />
        </Panel>

        <Panel id="skills" index={4} tag="SKILLS" title="المهارات" {...common}>
          <SkillsPanel />
        </Panel>

        <Panel id="timeline" index={5} tag="TIMELINE" title="الخط الزمني" {...common}>
          <Timeline />
        </Panel>

        <Panel id="status" index={6} tag="STATUS" title="حالة المشاريع" {...common}>
          <Donut />
        </Panel>

        <Panel id="contact" index={7} tag="CONTACT" title="التواصل" {...common}>
          <ul className={s.contacts}>
            {contactLinks.map((c) => (
              <li key={c.id}>
                <a href={c.href} target={c.href.startsWith('http') ? '_blank' : undefined} rel="noopener noreferrer" className={s.contact}>
                  <span>{c.label}</span>
                  <b dir="ltr">{c.value}</b>
                </a>
              </li>
            ))}
          </ul>
        </Panel>

        <div className={`${s.panel} ${s.p_log}`} aria-hidden="true">
          <span className={s.tag} dir="ltr">
            LOG
          </span>
          <div className={s.ticker}>
            <div className={s.tickerTrack} data-still={still}>
              {(still ? log.slice(0, 1) : [...log, ...log]).map((m, i) => (
                <span key={i}>
                  <span dir="ltr" aria-hidden="true">›</span> {m}
                </span>
              ))}
            </div>
          </div>
        </div>
      </main>
      {help && <ShortcutsDialog onClose={closeHelp} />}
    </div>
  );
}
