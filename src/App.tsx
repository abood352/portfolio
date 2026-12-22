import { useEffect } from 'react';
import { fontFamily } from './config/tokens';
import { useStore } from './store/useStore';
import { DemoHost } from './demos/DemoHost';
import { GameHost } from './game';
import { Dock } from './ui/dock/Dock';
import { CaseHost } from './ui/case/CaseHost';
import { ProjectDetails } from './ui/ProjectDetails';
import { SimpleSite } from './ui/simple/SimpleSite';

/** أغلفة المشاريع تُرسم بخط الموقع على Canvas، فيُعاد رسمها بعد اكتمال تحميله. */
function useFonts() {
  useEffect(() => {
    const sample = 'أبجد Abc 123';
    const loads = ([400, 700, 800] as const).map((weight) =>
      document.fonts.load(`${weight} 32px ${fontFamily}`, sample).catch(() => []),
    );
    Promise.all(loads).then(() => useStore.getState().set({ fontsReady: true }));
  }, []);
}

export default function App() {
  useFonts();

  useEffect(() => {
    const query = matchMedia('(prefers-reduced-motion: reduce)');
    const onChange = () => useStore.getState().set({ reducedMotion: query.matches });
    query.addEventListener('change', onChange);
    return () => query.removeEventListener('change', onChange);
  }, []);

  return (
    <>
      <SimpleSite />
      <ProjectDetails />
      <DemoHost />
      <CaseHost />
      <Dock />
      <GameHost />
    </>
  );
}
