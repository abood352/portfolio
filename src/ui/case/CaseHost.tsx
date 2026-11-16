import { lazy, Suspense, useEffect, useState } from 'react';
import { projects } from '../../data/projects';

const CaseStudy = lazy(() => import('./CaseStudy').then((m) => ({ default: m.CaseStudy })));

const HASH = '#case/';

export function caseFromHash() {
  if (typeof location === 'undefined' || !location.hash.startsWith(HASH)) return null;
  const id = decodeURIComponent(location.hash.slice(HASH.length).split('/')[0]);
  return projects.some((p) => p.id === id && p.caseStudy) ? id : null;
}

export function openCase(id: string) {
  history.pushState(null, '', HASH + id);
  window.dispatchEvent(new HashChangeEvent('hashchange'));
}

export function closeCase() {
  if (location.hash.startsWith(HASH)) history.pushState(null, '', location.pathname + location.search);
  window.dispatchEvent(new HashChangeEvent('hashchange'));
}

/**
 * صفحة دراسة الحالة فوق أي وضع (3D أو المبسط)، بالرابط #case/<id>.
 * زر الرجوع في المتصفح يغلقها، وتُحمَّل حزمتها عند فتحها فقط.
 */
export function CaseHost() {
  const [id, setId] = useState(caseFromHash);
  useEffect(() => {
    const sync = () => setId(caseFromHash());
    window.addEventListener('hashchange', sync);
    window.addEventListener('popstate', sync);
    return () => {
      window.removeEventListener('hashchange', sync);
      window.removeEventListener('popstate', sync);
    };
  }, []);
  if (!id) return null;
  return (
    <Suspense fallback={<div style={{ position: 'fixed', inset: 0, zIndex: 45, background: 'var(--bg)' }} />}>
      <CaseStudy id={id} />
    </Suspense>
  );
}
