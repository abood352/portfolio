import { useEffect, useMemo, useRef, useState, type CSSProperties, type ReactNode } from 'react';
import { contactLinks, profile } from '../../data/profile';
import { projectKinds, projects, type ProjectKind } from '../../data/projects';
import { categoryLabels, skills, type SkillCategory } from '../../data/skills';
import { useStore } from '../../store/useStore';
import { shouldIgnoreGlobalEvent } from '../../lib/overlay';
import { ProjectCover } from '../ProjectCover';
import { ThemeToggle } from '../ThemeToggle';
import { EagleMark } from '../EagleMark';
import { HiddenStar } from '../../game';
import { Arrow, Lattice, Rosette, Star } from './Ornaments';
import styles from './simple.module.css';

const sections = [
  { id: 'about', label: 'من أنا' },
  { id: 'projects', label: 'المشاريع' },
  { id: 'skills', label: 'المهارات' },
  { id: 'contact', label: 'التواصل' },
] as const;

const categories = Object.keys(categoryLabels) as SkillCategory[];
const two = (n: number) => String(n).padStart(2, '0');
const delay = (i: number) => ({ '--i': i }) as CSSProperties;

/** توزيع غير متماثل لبطاقات المشاريع على شبكة من 12 عموداً */
const spans = [7, 5, 5, 7, 6, 6];

/** عدد البطاقات المعروضة أولاً، ومقدار الزيادة مع كل «عرض المزيد» */
const PAGE_SIZE = 12;

/** تمييز العدد بالعربية: مشروع، مشروعين، مشاريع (3–10)، مشروعاً (11–99) */
function projectNoun(n: number) {
  if (n === 2) return 'مشروعين';
  const rest = n % 100;
  if (rest >= 3 && rest <= 10) return 'مشاريع';
  return rest >= 11 ? 'مشروعاً' : 'مشروع';
}

/**
 * يُظهر العناصر الموسومة بـdata-reveal عند دخولها مجال الرؤية (مرة واحدة).
 * `watch` يعيد المسح عند تغيّر المحتوى (مثل تبديل فلتر المشاريع).
 */
function useReveal(watch: unknown) {
  const root = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const nodes = root.current?.querySelectorAll<HTMLElement>('[data-reveal]:not([data-in])');
    if (!nodes?.length) return;
    const observer = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          if (!entry.isIntersecting) continue;
          (entry.target as HTMLElement).dataset.in = 'true';
          observer.unobserve(entry.target);
        }
      },
      { rootMargin: '0px 0px -8% 0px', threshold: 0.08 },
    );
    nodes.forEach((node) => observer.observe(node));
    return () => observer.disconnect();
  }, [watch]);
  return root;
}

/** القسم الظاهر حالياً، لتمييز رابطه في شريط التنقل. */
function useActiveSection() {
  const [active, setActive] = useState('');
  useEffect(() => {
    const observer = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) if (entry.isIntersecting) setActive(entry.target.id);
      },
      { rootMargin: '-45% 0px -50% 0px' },
    );
    document.querySelectorAll('main > section[id]').forEach((s) => observer.observe(s));
    return () => observer.disconnect();
  }, []);
  return active;
}

function SectionHead({ id, index, label, title, children }: { id: string; index: number; label: string; title: string; children?: ReactNode }) {
  return (
    <header className={styles.sectionHead}>
      <p className={styles.eyebrow} data-reveal>
        <span dir="ltr">{two(index)}</span>
        <i />
        {label}
      </p>
      <h2 id={id} data-reveal style={delay(1)}>
        {title}
      </h2>
      {children}
    </header>
  );
}

/**
 * صفحة البورتفوليو: HTML كامل يقرأ بياناته من data/profile · projects · skills.
 */
export function SimpleSite() {
  const set = useStore((s) => s.set);
  const reducedMotion = useStore((s) => s.reducedMotion);
  const [filter, setFilter] = useState<ProjectKind | 'all'>('all');
  const [limit, setLimit] = useState(PAGE_SIZE);
  /** أول بطاقة جديدة تنتظر التركيز بعد «عرض المزيد» */
  const pendingFocus = useRef<{ index: number; preventScroll: boolean } | null>(null);
  const grid = useRef<HTMLUListElement>(null);
  const [menuOpen, setMenuOpen] = useState(false);
  const menuButton = useRef<HTMLButtonElement>(null);
  const active = useActiveSection();

  const kinds = useMemo(() => (Object.keys(projectKinds) as ProjectKind[]).filter((k) => projects.some((p) => p.kind === k)), []);
  const shown = useMemo(() => projects.map((p, i) => ({ project: p, index: i })).filter(({ project }) => filter === 'all' || project.kind === filter), [filter]);
  const visible = shown.slice(0, limit);
  // يعيد المسح عند تغيّر الفلتر أو عدد البطاقات، وإلا بقيت البطاقات الجديدة مخفية
  const root = useReveal(`${filter}:${limit}`);

  const chooseFilter = (next: ProjectKind | 'all') => {
    setFilter(next);
    setLimit(PAGE_SIZE);
  };

  useEffect(() => {
    const target = pendingFocus.current;
    if (!target) return;
    pendingFocus.current = null;
    grid.current?.children[target.index]?.querySelector<HTMLButtonElement>('button')?.focus({ preventScroll: target.preventScroll });
  }, [limit]);

  useEffect(() => {
    document.documentElement.style.scrollBehavior = reducedMotion ? '' : 'smooth';
    return () => {
      document.documentElement.style.scrollBehavior = '';
    };
  }, [reducedMotion]);

  // Esc closes the mobile menu and hands focus back to its button (unless a modal layer owns the keyboard)
  useEffect(() => {
    if (!menuOpen) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== 'Escape' || shouldIgnoreGlobalEvent(e)) return;
      e.preventDefault();
      setMenuOpen(false);
      menuButton.current?.focus();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [menuOpen]);

  const [first, ...rest] = profile.name.split(' ');
  const email = contactLinks.find((l) => l.id === 'email');
  const marquee = skills.map((s) => s.name);

  return (
    <div className={styles.site} ref={root}>
      <a className={styles.skip} href="#projects">
        تخطَّ إلى المشاريع
      </a>

      {/* ───────── شريط التنقل ───────── */}
      <nav className={styles.nav} aria-label="التنقل الرئيسي">
        <a className={styles.brand} href="#top" onClick={() => setMenuOpen(false)}>
          <EagleMark className={styles.brandMark} />
          <span>{profile.name}</span>
        </a>
        <ul id="simple-nav-links" className={`${styles.navLinks} ${menuOpen ? styles.navOpen : ''}`}>
          {sections.map((s) => (
            <li key={s.id}>
              <a href={`#${s.id}`} aria-current={active === s.id ? 'true' : undefined} onClick={() => setMenuOpen(false)}>
                {s.label}
              </a>
            </li>
          ))}
        </ul>
        <div className={styles.navActions}>
          <ThemeToggle className={styles.iconButton} />
          <button
            ref={menuButton}
            className={`${styles.iconButton} ${styles.menuButton}`}
            onClick={() => setMenuOpen((v) => !v)}
            aria-expanded={menuOpen}
            aria-controls="simple-nav-links"
            aria-label="القائمة"
          >
            <svg viewBox="0 0 24 24" aria-hidden="true">
              <path d={menuOpen ? 'M6 6l12 12M18 6 6 18' : 'M4 8h16M4 16h16'} />
            </svg>
          </button>
        </div>
      </nav>

      <main>
        {/* ───────── Hero ───────── */}
        <section className={styles.hero} id="top" aria-label="تعريف">
          <Lattice className={styles.heroLattice} />
          <Rosette className={styles.heroRosette} />
          <div className={styles.heroText}>
            <p className={styles.heroKicker}>
              <Star />
              {profile.location}
              <HiddenStar id="hero" />
              <i />
              <span dir="ltr">{profile.roleLatin}</span>
            </p>
            <h1 className={styles.heroName}>
              <span className={styles.line}>
                <span>{first}</span>
              </span>
              {rest.length > 0 && (
                <span className={styles.line}>
                  <span className={styles.heroAccent}>{rest.join(' ')}</span>
                </span>
              )}
            </h1>
            <p className={styles.heroRole}>{profile.role}</p>
            <p className={styles.heroTagline}>{profile.tagline}</p>
            <ul className={styles.heroDomains} aria-label="المجالات المهنية">
              {categories.map((c) => (
                <li key={c}>{categoryLabels[c]}</li>
              ))}
            </ul>
            <div className={styles.heroActions}>
              <a className={styles.cta} href="#projects">
                استعرض المشاريع
                <Arrow />
              </a>
              <a className={styles.ctaGhost} href="#contact">
                تواصل معي
              </a>
            </div>
          </div>
          <a className={styles.scrollCue} href="#about" aria-label="انتقل إلى قسم من أنا">
            <span />
            مرّر
          </a>
        </section>

        {/* شريط تقنيات متحرك يفصل الافتتاح عن المحتوى */}
        <div className={styles.marquee} aria-hidden="true" dir="ltr">
          <div>
            {[...marquee, ...marquee].map((name, i) => (
              <span key={i}>
                {name}
                <Star />
              </span>
            ))}
          </div>
        </div>

        {/* ───────── من أنا ───────── */}
        <section className={styles.section} id="about" aria-labelledby="about-title">
          <div className={styles.about}>
            <div className={styles.aboutText}>
              <p className={styles.eyebrow} data-reveal>
                <span dir="ltr">01</span>
                <i />
                من أنا
              </p>
              <h2 id="about-title" className={styles.statement} data-reveal style={delay(1)}>
                {profile.tagline}
              </h2>
              <p className={styles.lead} data-reveal style={delay(2)}>
                {profile.bio}
              </p>
              <ul className={styles.stats}>
                {profile.stats.map((s, i) => (
                  <li key={s.label} data-reveal style={delay(3 + i)}>
                    <strong dir="ltr">{s.value}</strong>
                    {s.label}
                  </li>
                ))}
              </ul>
              <HiddenStar id="about" />
            </div>
            {/* قوس دمشقي بمشربية ونجمة: العنصر البصري للقسم */}
            <div className={styles.archWrap} data-reveal style={delay(2)} aria-hidden="true">
              <div className={styles.archOuter} />
              <div className={styles.arch}>
                <Lattice cell={64} />
                <span className={styles.archMonogram}>{profile.monogram}</span>
                <Star className={styles.archStar} />
              </div>
              <div className={styles.ablaq} />
            </div>
          </div>

          <ul className={styles.specialties}>
            {categories.map((c, i) => (
              <li key={c} data-reveal style={delay(i)} data-cat={c}>
                <span className={styles.specialtyIndex} dir="ltr">
                  {two(i + 1)}
                </span>
                <h3>{categoryLabels[c]}</h3>
                <p dir="ltr">
                  {skills
                    .filter((s) => s.category === c)
                    .map((s) => s.name)
                    .join(' · ')}
                </p>
              </li>
            ))}
          </ul>
        </section>

        {/* ───────── المشاريع ───────── */}
        <section className={`${styles.section} ${styles.sectionAlt}`} id="projects" aria-labelledby="projects-title">
          <SectionHead id="projects-title" index={2} label="المشاريع" title="أعمال مختارة">
            <div className={styles.filters} role="group" aria-label="تصفية المشاريع حسب النوع" data-reveal style={delay(2)}>
              <button aria-pressed={filter === 'all'} onClick={() => chooseFilter('all')}>
                الكل <span dir="ltr">{projects.length}</span>
              </button>
              {kinds.map((k) => (
                <button key={k} aria-pressed={filter === k} onClick={() => chooseFilter(k)}>
                  {projectKinds[k]} <span dir="ltr">{projects.filter((p) => p.kind === k).length}</span>
                </button>
              ))}
            </div>
          </SectionHead>
          <ul className={styles.projectGrid} ref={grid}>
            {visible.map(({ project, index }, i) => (
              <li key={project.id} style={{ '--span': spans[i % spans.length], ...delay(i % 2) } as CSSProperties} data-reveal>
                <article className={styles.card}>
                  <div className={styles.cardCover}>
                    <ProjectCover project={project} index={index} bare />
                    <span className={styles.cardIndex} dir="ltr">
                      {two(index + 1)}
                    </span>
                    <span className={styles.cardOpen}>
                      <Arrow />
                    </span>
                  </div>
                  <div className={styles.cardBody}>
                    <p className={styles.cardMeta}>
                      {project.category}
                      <i />
                      <span dir="ltr">{project.year}</span>
                    </p>
                    <h3>
                      <button className={styles.cardLink} onClick={() => set({ activeProject: project.id })} aria-label={`عرض تفاصيل ${project.name}`}>
                        {project.name}
                      </button>
                    </h3>
                    <p className={styles.cardSummary}>{project.summary}</p>
                    <span className={styles.cardMore} aria-hidden="true">
                      التفاصيل والنموذج التفاعلي
                    </span>
                    <ul className={styles.tags}>
                      {project.tech.map((t) => (
                        <li key={t} dir="ltr">
                          {t}
                        </li>
                      ))}
                    </ul>
                  </div>
                </article>
              </li>
            ))}
          </ul>
          <div className={styles.more}>
            <p aria-live="polite">
              يُعرض {visible.length} من {shown.length} {projectNoun(shown.length)}
            </p>
            {visible.length < shown.length && (
              <button
                type="button"
                className={`${styles.ctaGhost} ${styles.moreButton}`}
                onClick={(e) => {
                  // النقر بالمؤشر لا يقفز بالصفحة؛ لوحة المفاتيح (detail = 0) تمرّر إلى البطاقة
                  pendingFocus.current = { index: visible.length, preventScroll: e.detail > 0 };
                  setLimit((n) => n + PAGE_SIZE);
                }}
              >
                عرض المزيد
              </button>
            )}
          </div>
        </section>

        {/* ───────── المهارات ───────── */}
        <section className={styles.section} id="skills" aria-labelledby="skills-title">
          <div className={styles.skills}>
            <div className={styles.skillsIntro}>
              <p className={styles.eyebrow} data-reveal>
                <span dir="ltr">03</span>
                <i />
                المهارات
              </p>
              <h2 id="skills-title" data-reveal style={delay(1)}>
                أدوات أبني بها
              </h2>
              <p className={styles.lead} data-reveal style={delay(2)}>
                من تصميم الواجهة حتى قاعدة البيانات: مجموعة تقنيات أستخدمها معاً لتسليم منتج متكامل.
              </p>
              <Rosette className={styles.skillsRosette} />
              <HiddenStar id="skills" />
            </div>
            <div className={styles.skillGroups}>
              {categories.map((c, gi) => (
                <div key={c} className={styles.skillGroup} data-reveal style={delay(gi)} data-cat={c}>
                  <h3>
                    <i />
                    {categoryLabels[c]}
                  </h3>
                  <ul>
                    {skills
                      .filter((s) => s.category === c)
                      .map((s) => (
                        <li key={s.id} title={s.note}>
                          <span className={styles.skillMark} dir="ltr">
                            {s.mark}
                          </span>
                          <span dir="ltr">{s.name}</span>
                        </li>
                      ))}
                  </ul>
                </div>
              ))}
            </div>
          </div>
        </section>

        {/* ───────── التواصل ───────── */}
        <section className={styles.contact} id="contact" aria-labelledby="contact-title">
          <Lattice className={styles.contactLattice} cell={96} />
          <div className={styles.contactInner}>
            <p className={styles.eyebrow} data-reveal>
              <span dir="ltr">04</span>
              <i />
              التواصل
            </p>
            <h2 id="contact-title" className={styles.contactTitle} data-reveal style={delay(1)}>
              لنبنِ شيئاً <em>معاً</em>
            </h2>
            <p className={styles.contactLead} data-reveal style={delay(2)}>
              لديك فكرة أو مشروع؟ يسعدني سماع تفاصيله والعمل عليه معك.
            </p>
            {email && (
              <a className={styles.contactEmail} href={email.href} data-reveal style={delay(3)}>
                <span dir="ltr">{email.value}</span>
                <Arrow />
              </a>
            )}
            <ul className={styles.contactGrid}>
              {contactLinks
                .filter((l) => l.id !== 'email')
                .map((l, i) => (
                  <li key={l.id} data-reveal style={delay(i)}>
                    <a href={l.href} target="_blank" rel="noreferrer">
                      <span>{l.label}</span>
                      <strong dir="ltr">{l.value}</strong>
                      <Arrow />
                    </a>
                  </li>
                ))}
            </ul>
          </div>

          <footer className={styles.footer}>
            <div className={styles.footerBrand}>
              <EagleMark className={styles.brandMark} />
              <div>
                <strong>{profile.name}</strong>
                <span>
                  {profile.role} · {profile.location}
                </span>
              </div>
            </div>
            <ul className={styles.footerLinks}>
              {sections.map((s) => (
                <li key={s.id}>
                  <a href={`#${s.id}`}>{s.label}</a>
                </li>
              ))}
              <li>
                <a href="#top">العودة للأعلى ↑</a> <HiddenStar id="footer" />
              </li>
            </ul>
            <p className={styles.footerNote}>
              <span dir="ltr">© {new Date().getFullYear()}</span> {profile.name}
            </p>
          </footer>
        </section>
      </main>
    </div>
  );
}
