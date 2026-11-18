import { Component, lazy, Suspense, useEffect, useState, type ReactNode } from 'react';
import { fontFamily } from './config/tokens';
import { scrollApi, trackLoad, useStore } from './store/useStore';
import { DemoHost } from './demos/DemoHost';
import { GameHost } from './game';
import { isModeAvailable } from './modes/registry';
import { isExtraMode, ModeHost } from './modes/ModeHost';
import { Dock } from './ui/dock/Dock';
import { CaseHost } from './ui/case/CaseHost';
import { LoadingScreen } from './ui/LoadingScreen';
import { ProjectDetails } from './ui/ProjectDetails';
import { ScrollController } from './ui/ScrollController';
import { SimpleSite } from './ui/simple/SimpleSite';
import { StaticSite } from './ui/StaticSite';
import { UIOverlay } from './ui/UIOverlay';

// حزمة Three.js تُحمَّل بشكل منفصل، فلا تدفع ثمنها النسخة المبسطة
const Scene = lazy(() => trackLoad(import('./scene/Scene')).then((m) => ({ default: m.Scene })));

function detectWebGL() {
  try {
    const canvas = document.createElement('canvas');
    return !!(canvas.getContext('webgl2') || canvas.getContext('webgl'));
  } catch {
    return false;
  }
}

class SceneBoundary extends Component<{ children: ReactNode }> {
  componentDidCatch(error: unknown) {
    console.error('[scene]', error);
    useStore.getState().set({ webglFailed: true });
  }
  render() {
    return this.props.children;
  }
}

/** الخطوط تُحمَّل قبل بناء المشهد لأن نصوص الشاشات تُرسم بها على Canvas. */
function useFonts() {
  useEffect(() => {
    const sample = 'أبجد Abc 123';
    const loads = ([400, 700, 800] as const).map((weight) =>
      trackLoad(document.fonts.load(`${weight} 32px ${fontFamily}`, sample).catch(() => [])),
    );
    Promise.all(loads).then(() => useStore.getState().set({ fontsReady: true }));
  }, []);
}

export default function App() {
  const [webgl] = useState(detectWebGL);
  const fontsReady = useStore((s) => s.fontsReady);
  const webglFailed = useStore((s) => s.webglFailed);
  const mode = useStore((s) => s.mode);
  const entered = useStore((s) => s.entered);
  useFonts();

  useEffect(() => {
    const query = matchMedia('(prefers-reduced-motion: reduce)');
    const onChange = () => useStore.getState().set({ reducedMotion: query.matches });
    query.addEventListener('change', onChange);
    return () => query.removeEventListener('change', onChange);
  }, []);

  const canUse3D = webgl && !webglFailed;
  // Effective mode: unavailable -> simple without WebGL, 3D otherwise (not-ready modes fall back)
  const effective = isModeAvailable(mode, canUse3D) ? mode : canUse3D ? '3d' : 'simple';
  const immersive = effective === '3d';

  // لا تمرير قبل اكتمال التحميل
  useEffect(() => {
    if (!immersive || entered) return;
    scrollApi.lock(true);
    return () => scrollApi.lock(false);
  }, [immersive, entered]);

  if (isExtraMode(effective)) {
    return (
      <>
        <ModeHost mode={effective} />
        <ProjectDetails variant="modal" />
        <DemoHost />
        <CaseHost />
        <Dock mode={effective} />
        <GameHost />
      </>
    );
  }

  if (!immersive) {
    return (
      <>
        <SimpleSite canUse3D={canUse3D} />
        <ProjectDetails variant="modal" />
        <DemoHost />
        <CaseHost />
        <Dock mode="simple" />
        <GameHost />
      </>
    );
  }

  return (
    <>
      <div style={{ position: 'fixed', inset: 0, zIndex: 0 }}>
        {/* طبقة تعتيم يتحكم بها متحكم الكاميرا: إضاءة الافتتاح والتركيز على مشروع */}
        <div id="stage-dim" style={{ position: 'absolute', inset: 0, zIndex: 1, background: '#161616', opacity: 1, pointerEvents: 'none' }} />
        {fontsReady && (
          <SceneBoundary>
            <Suspense fallback={null}>
              <Scene />
            </Suspense>
          </SceneBoundary>
        )}
      </div>
      <ScrollController />
      <UIOverlay />
      <ProjectDetails />
      {/* المحتوى النصي كاملاً لقارئات الشاشة ومحركات البحث */}
      <StaticSite />
      <LoadingScreen />
      <DemoHost />
      <CaseHost />
      <Dock mode="3d" />
      <GameHost />
    </>
  );
}
