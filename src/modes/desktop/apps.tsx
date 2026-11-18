import { useState } from 'react';
import { contactLinks, profile } from '../../data/profile';
import { findProject, projects, projectKinds, projectStatus, type Project } from '../../data/projects';
import { categoryLabels, skills, type SkillCategory } from '../../data/skills';
import { hasDemo, openDemo } from '../../demos/registry';
import { useStore } from '../../store/useStore';
import { openCase } from '../../ui/case/CaseHost';
import { ProjectCover } from '../../ui/ProjectCover';
import { Terminal, type TerminalApi } from './Terminal';
import styles from './desktop.module.css';

export type AppKey = string;

export const SYSTEM_APPS = ['about', 'skills', 'terminal', 'contact'] as const;

export interface AppMeta {
  key: AppKey;
  title: string;
  glyph: string;
  tile: [string, string];
  size: [number, number];
}

const system: Record<(typeof SYSTEM_APPS)[number], AppMeta> = {
  about: { key: 'about', title: 'من أنا', glyph: '◈', tile: ['#428177', '#054239'], size: [520, 500] },
  skills: { key: 'skills', title: 'المهارات', glyph: '✦', tile: ['#b9a779', '#988561'], size: [580, 540] },
  terminal: { key: 'terminal', title: 'الطرفية', glyph: '>_', tile: ['#161616', '#3d3a3b'], size: [660, 440] },
  contact: { key: 'contact', title: 'تواصل', glyph: '✉', tile: ['#6b1f2a', '#4a151e'], size: [460, 400] },
};

export function appMeta(key: AppKey): AppMeta | null {
  if (key in system) return system[key as keyof typeof system];
  if (key.startsWith('p:')) {
    const p = findProject(key.slice(2));
    if (!p) return null;
    return { key, title: p.name, glyph: Array.from(p.name)[0] ?? '•', tile: p.colors, size: [740, 620] };
  }
  return null;
}

export const projectKey = (id: string) => `p:${id}`;

export function AppContent({ app, term, onOpen }: { app: AppKey; term: TerminalApi; onOpen: (key: AppKey) => void }) {
  if (app === 'about') return <About />;
  if (app === 'skills') return <Skills />;
  if (app === 'contact') return <Contact />;
  if (app === 'terminal') return <Terminal api={term} onOpen={onOpen} />;
  if (app.startsWith('p:')) {
    const p = findProject(app.slice(2));
    if (p) return <ProjectApp project={p} />;
  }
  return null;
}

function About() {
  return (
    <div className={styles.page}>
      <div className={styles.aboutHead}>
        <span className={styles.avatar} aria-hidden="true">
          {profile.monogram}
        </span>
        <div>
          <h2 className={styles.pageTitle}>{profile.name}</h2>
          <p className={styles.muted}>
            {profile.role} · {profile.location}
          </p>
        </div>
      </div>
      <p className={styles.lead}>{profile.tagline}</p>
      <p>{profile.bio}</p>
      <dl className={styles.stats}>
        {profile.stats.map((s) => (
          <div key={s.label}>
            <dt>{s.label}</dt>
            <dd>{s.value}</dd>
          </div>
        ))}
      </dl>
      <p className={styles.available}>
        <span aria-hidden="true" className={styles.dot} /> {profile.available}
      </p>
    </div>
  );
}

function Skills() {
  const groups = (Object.keys(categoryLabels) as SkillCategory[])
    .map((c) => ({ c, items: skills.filter((s) => s.category === c) }))
    .filter((g) => g.items.length);
  return (
    <div className={styles.page}>
      {groups.map((g) => (
        <section key={g.c} className={styles.skillGroup}>
          <h3 className={styles.sectionTitle}>{categoryLabels[g.c]}</h3>
          <ul className={styles.skillList}>
            {g.items.map((s) => (
              <li key={s.id} title={s.note}>
                <span className={styles.mark} dir="ltr">
                  {s.mark}
                </span>
                <span className={styles.skillName}>
                  {s.name}
                  <small>{s.note}</small>
                </span>
                <span className={styles.meter} role="img" aria-label={`إتقان ${s.level}%`}>
                  <i style={{ width: `${s.level}%` }} />
                </span>
              </li>
            ))}
          </ul>
        </section>
      ))}
    </div>
  );
}

function Contact() {
  return (
    <div className={styles.page} id="contact">
      <h2 className={styles.pageTitle}>لنتحدث</h2>
      <p className={styles.muted}>{profile.available}</p>
      <ul className={styles.contactList}>
        {contactLinks.map((l) => (
          <li key={l.id}>
            <a href={l.href} target={l.href.startsWith('http') ? '_blank' : undefined} rel="noopener noreferrer">
              <span>{l.label}</span>
              <bdi dir="ltr">{l.value}</bdi>
            </a>
          </li>
        ))}
      </ul>
    </div>
  );
}

function ProjectApp({ project: p }: { project: Project }) {
  const [tab, setTab] = useState<'info' | 'live'>('info');
  const index = Math.max(0, projects.findIndex((x) => x.id === p.id));
  const live = !!p.liveUrl && import.meta.env.PROD;
  return (
    <div className={styles.projectApp}>
      {live && (
        <div className={styles.tabs} role="tablist">
          <button role="tab" aria-selected={tab === 'info'} onClick={() => setTab('info')}>
            نظرة عامة
          </button>
          <button role="tab" aria-selected={tab === 'live'} onClick={() => setTab('live')}>
            معاينة حيّة
          </button>
        </div>
      )}
      {tab === 'live' && live ? (
        <iframe
          className={styles.frame}
          src={p.liveUrl}
          title={`معاينة حيّة: ${p.name}`}
          loading="lazy"
          // same-origin first-party demo apps: allow-same-origin is required so they keep their own storage / service worker
          sandbox="allow-scripts allow-same-origin allow-forms"
          referrerPolicy="no-referrer"
        />
      ) : (
        <div className={styles.page}>
          <ProjectCover project={p} index={index} className={styles.cover} />
          <h2 className={styles.pageTitle}>{p.name}</h2>
          <p className={styles.muted}>
            {p.category} · {p.year} · {projectStatus[p.status]} · {projectKinds[p.kind]}
          </p>
          <p className={styles.lead}>{p.summary}</p>
          <div className={styles.split}>
            <section>
              <h3 className={styles.sectionTitle}>المشكلة</h3>
              <p>{p.problem}</p>
            </section>
            <section>
              <h3 className={styles.sectionTitle}>الحل</h3>
              <p>{p.solution}</p>
            </section>
          </div>
          <h3 className={styles.sectionTitle}>المزايا</h3>
          <ul className={styles.features}>
            {p.features.map((f) => (
              <li key={f}>{f}</li>
            ))}
          </ul>
          <ul className={styles.tags} aria-label="التقنيات">
            {p.tech.map((t) => (
              <li key={t}>{t}</li>
            ))}
          </ul>
          <div className={styles.actions}>
            <button className={styles.primary} onClick={() => useStore.getState().set({ activeProject: p.id })}>
              التفاصيل الكاملة
            </button>
            {hasDemo(p.id) && (
              <button className={styles.ghost} onClick={() => openDemo(p.id as Parameters<typeof openDemo>[0])}>
                جرّب النموذج
              </button>
            )}
            {p.caseStudy && (
              <button className={styles.ghost} onClick={() => openCase(p.id)}>
                دراسة الحالة
              </button>
            )}
            {p.liveUrl && (
              <a className={styles.ghost} href={p.liveUrl} target="_blank" rel="noopener noreferrer">
                النسخة الحيّة
              </a>
            )}
            {p.liveUrl && !live && <span className={styles.liveNote}>المعاينة الحيّة تظهر في النسخة المنشورة</span>}
          </div>
        </div>
      )}
    </div>
  );
}
