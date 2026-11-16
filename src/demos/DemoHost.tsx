import { lazy, Suspense, useEffect } from 'react';
import { useStore } from '../store/useStore';
import { demoFromHash, hasDemo } from './registry';

const DemoShell = lazy(() => import('./DemoShell').then((m) => ({ default: m.DemoShell })));

/**
 * يفتح النموذج التفاعلي فوق أي وضع (3D أو المبسط). الحالة في المتجر،
 * والرابط #demo/<id> يتبعها: يفتح النموذج مباشرة، وزر الرجوع في المتصفح يغلقه.
 */
export function DemoHost() {
  const active = useStore((s) => s.activeDemo);

  useEffect(() => {
    const sync = () => useStore.setState({ activeDemo: demoFromHash() });
    sync();
    window.addEventListener('popstate', sync);
    window.addEventListener('hashchange', sync);
    return () => {
      window.removeEventListener('popstate', sync);
      window.removeEventListener('hashchange', sync);
    };
  }, []);

  if (!active || !hasDemo(active)) return null;
  return (
    <Suspense fallback={<div style={{ position: 'fixed', inset: 0, zIndex: 40, background: 'var(--bg)' }} />}>
      <DemoShell id={active} />
    </Suspense>
  );
}
