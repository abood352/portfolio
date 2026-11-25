import type { CSSProperties } from 'react';
import { contactLinks, profile } from '../data/profile';
import { projects } from '../data/projects';
import { categoryLabels, skills } from '../data/skills';
import { setMode, useStore } from '../store/useStore';
import styles from './StaticSite.module.css';

interface Props {
  /** true: صفحة كاملة مرئية (نسخة مبسطة). false: محتوى مخفي بصرياً لقارئات الشاشة والفهرسة. */
  visible?: boolean;
  reason?: 'unsupported' | 'chosen';
}

/**
 * المحتوى نفسه بصيغة HTML دلالية. يُستخدم كـ:
 * 1) بديل كامل عند تعذر WebGL أو اختيار «نسخة مبسطة».
 * 2) طبقة وصول وفهرسة مخفية بصرياً خلف المشهد ثلاثي الأبعاد.
 */
export function StaticSite({ visible = false, reason }: Props) {
  const set = useStore((s) => s.set);
  return (
    <main className={visible ? styles.page : 'sr-only'}>
      {visible && (
        <p className={styles.notice}>
          {reason === 'unsupported' ? 'تعذّر تشغيل العرض ثلاثي الأبعاد على هذا الجهاز، فهذا تصفح مبسط للمعرض.' : 'أنت في التصفح المبسط.'}
          {reason === 'chosen' && (
            <button className={styles.link} onClick={() => setMode('3d')}>
              العودة إلى المعرض ثلاثي الأبعاد
            </button>
          )}
        </p>
      )}

      <header className={styles.hero}>
        <h1>{profile.name}</h1>
        <p className={styles.role}>
          {profile.role} — <span dir="ltr">{profile.roleLatin}</span>
        </p>
        <p>{profile.tagline}</p>
      </header>

      <section aria-labelledby="s-about">
        <h2 id="s-about">من أنا</h2>
        <p>{profile.bio}</p>
        <ul className={styles.stats}>
          {profile.stats.map((s) => (
            <li key={s.label}>
              <strong dir="ltr">{s.value}</strong> {s.label}
            </li>
          ))}
        </ul>
      </section>

      <section aria-labelledby="s-projects">
        <h2 id="s-projects">المشاريع</h2>
        <ul className={styles.grid}>
          {projects.map((p) => (
            <li key={p.id} style={{ '--from': p.colors[0], '--to': p.colors[1] } as CSSProperties}>
              <article>
                {visible && (p.image ? <img src={p.image} alt="" loading="lazy" /> : <div className={styles.cover} aria-hidden="true" />)}
                <h3>{p.name}</h3>
                <p className={styles.meta}>
                  {p.category} · <span dir="ltr">{p.year}</span>
                </p>
                <p>{visible ? p.description : p.summary}</p>
                <p className={styles.tech} dir="ltr">
                  {p.tech.join(' · ')}
                </p>
                {visible ? (
                  <ul>
                    {p.features.map((f) => (
                      <li key={f}>{f}</li>
                    ))}
                  </ul>
                ) : (
                  // مخفي بصرياً: يبقى متاحاً لقارئات الشاشة لكنه خارج ترتيب Tab حتى لا يختفي التركيز خلف المشهد
                  <button tabIndex={-1} onClick={() => set({ activeProject: p.id })}>
                    عرض تفاصيل {p.name}
                  </button>
                )}
              </article>
            </li>
          ))}
        </ul>
      </section>

      <section aria-labelledby="s-skills">
        <h2 id="s-skills">المهارات</h2>
        <ul className={styles.skills}>
          {skills.map((s) => (
            <li key={s.id}>
              <span dir="ltr">{s.name}</span>
              <small>
                {categoryLabels[s.category]} · <span dir="ltr">{s.level}%</span>
              </small>
            </li>
          ))}
        </ul>
      </section>

      <section aria-labelledby="s-contact">
        <h2 id="s-contact">التواصل</h2>
        <ul className={styles.contact}>
          {contactLinks.map((l) => (
            <li key={l.id}>
              <a href={l.href} tabIndex={visible ? undefined : -1} target={l.href.startsWith('mailto:') ? undefined : '_blank'} rel="noreferrer">
                {l.label}: <span dir="ltr">{l.value}</span>
              </a>
            </li>
          ))}
        </ul>
      </section>
    </main>
  );
}
